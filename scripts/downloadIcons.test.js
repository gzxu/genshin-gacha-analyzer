const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { mkdtemp, mkdir, readFile, readdir, rm, writeFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { promisify } = require('node:util');
const { downloadIcons } = require('./downloadIcons');

const png = require('node:fs').readFileSync('src/resource/rarity_5_background.png');
const prefix = "throw new Error('not executable');\nwindow.DATA_INFO = ";
const suffix = ';\nwindow.OTHER = {};\n';

async function fixture(t, items) {
  const root = await mkdtemp(path.join(tmpdir(), 'wish-icons-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const buildDir = path.join(root, 'build');
  const cacheDir = path.join(root, 'cache');
  const pools = path.join(buildDir, 'pools-v2.js');
  await mkdir(buildDir);
  const source = prefix + JSON.stringify(items) + suffix;
  await writeFile(pools, source);
  return { root, pools, source, buildDir, cacheDir };
}

test('同一地址下载一次，最多并发 24 个，保留无图标物品和其他脚本', async (t) => {
  const items = {};
  for (let i = 0; i < 50; i++) items['item' + i] = { icon: 'https://example.com/' + i };
  items['item-02'] = { icon: items.item0.icon };
  items.unknown = { type: 'character' };
  const files = await fixture(t, items);
  const urls = [];
  let active = 0;
  let peak = 0;
  await downloadIcons({
    ...files,
    async fetchIcon(url) {
      urls.push(url);
      peak = Math.max(peak, ++active);
      await new Promise((resolve) => setTimeout(resolve, 30));
      active--;
      return new Response(png);
    },
  });
  assert.equal(peak, 24);
  assert.equal(urls.length, 50);
  assert.equal(new Set(urls).size, 50);
  const output = await readFile(files.pools, 'utf8');
  assert.ok(output.startsWith(prefix) && output.endsWith(suffix));
  const info = JSON.parse(output.slice(prefix.length, -suffix.length));
  assert.deepEqual(info.unknown, items.unknown);
  assert.equal(info.item0.icon, './icons/item0.png');
  assert.equal(info['item-02'].icon, info.item0.icon);
  assert.equal((await readdir(path.join(files.buildDir, 'icons'))).length, 50);
  assert.deepEqual(await readFile(path.join(files.buildDir, info.item0.icon)), png);
});

test('优先使用主图，主图缺失时才下载祈愿图，发布数据只保留本地地址', async (t) => {
  const icon = 'https://example.com/primary.png';
  const gachaIcon = 'https://example.com/gacha.png';
  const files = await fixture(t, {
    available: { icon, gachaIcon: 'https://example.com/unused.png' },
    missing: { type: 'weapon', gachaIcon },
    alias: { icon: gachaIcon },
    unknown: { type: 'character' },
  });
  const requests = [];
  await downloadIcons({
    ...files,
    async fetchIcon(url) {
      requests.push(url);
      return new Response(png);
    },
  });
  assert.deepEqual(requests.sort(), [gachaIcon, icon]);
  const output = await readFile(files.pools, 'utf8');
  assert.deepEqual(JSON.parse(output.slice(prefix.length, -suffix.length)), {
    available: { icon: './icons/available.png' },
    missing: { type: 'weapon', icon: './icons/missing.png' },
    alias: { icon: './icons/missing.png' },
    unknown: { type: 'character' },
  });
  assert.deepEqual(await readFile(path.join(files.buildDir, 'icons/missing.png')), png);
});

test('共享主图校验和重试均失败时按备用地址去重，下次发布仍优先获取主图', async (t) => {
  const icon = 'https://example.com/primary.png';
  const gachaIcon = 'https://example.com/gacha.png';
  const files = await fixture(t, {
    first: { icon, gachaIcon },
    second: { icon, gachaIcon },
  });
  const requests = [];
  await downloadIcons({
    ...files,
    async fetchIcon(url) {
      requests.push(url);
      return new Response(url === icon ? 'invalid PNG' : png);
    },
  });
  assert.deepEqual(requests, [icon, icon, icon, icon, gachaIcon]);
  const source = await readFile(files.pools, 'utf8');
  const info = JSON.parse(source.slice(prefix.length, -suffix.length));
  assert.equal(info.first.icon, info.second.icon);
  assert.deepEqual(await readFile(path.join(files.buildDir, info.first.icon)), png);
  assert.equal((await readdir(files.cacheDir)).length, 1);

  // 备用图片只能写到自己的缓存，主图恢复后自动切回。
  await writeFile(files.pools, files.source);
  requests.length = 0;
  await downloadIcons({
    ...files,
    async fetchIcon(url) {
      requests.push(url);
      return new Response(png);
    },
  });
  assert.deepEqual(requests, [icon]);
  assert.equal((await readdir(files.cacheDir)).length, 2);
});

test('按原始 URL 复用已验证的缓存，损坏的缓存重新下载，HTTP 错误和截断的 PNG 会重试', async (t) => {
  const icon = 'https://example.com/old.png';
  const files = await fixture(t, { old: { icon } });
  await downloadIcons({ ...files, fetchIcon: async () => new Response(png) });
  const [filename] = await readdir(files.cacheDir);
  const cache = path.join(files.cacheDir, filename);
  const changed = 'https://example.com/new.png';
  await writeFile(
    files.pools,
    prefix + JSON.stringify({ renamed: { icon }, old: { icon: changed } }) + suffix,
  );
  const requests = [];
  await downloadIcons({
    ...files,
    async fetchIcon(url) {
      requests.push(url);
      return new Response(png);
    },
  });
  assert.deepEqual(requests, [changed]);

  const broken = Buffer.from(png);
  broken[broken.length - 13] ^= 1; // 保留 PNG 头尾，破坏 IDAT 校验和。
  await writeFile(cache, broken);
  await writeFile(files.pools, files.source);
  const responses = [
    new Response(png, { status: 503 }),
    new Response(png.subarray(0, -12)),
    // 官网的流浪者头像在 IEND 后又附带了一段图片数据。
    new Response(Buffer.concat([png, png.subarray(-100)])),
  ];
  await downloadIcons({ ...files, fetchIcon: async () => responses.shift() });
  assert.equal(responses.length, 0);
  assert.deepEqual(await readFile(cache), png);
});

test('主图和备用图都不可用时命令退出，构建脚本不被改写', async (t) => {
  const calls = [];
  const server = createServer((req, res) => {
    calls.push(req.url);
    res.end('not a PNG');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const icon = `${base}/broken.png`;
  const gachaIcon = `${base}/fallback.png`;
  const files = await fixture(t, {
    broken: { icon, gachaIcon },
    noFallback: { icon },
    fallbackOnly: { gachaIcon },
  });
  await assert.rejects(
    promisify(execFile)(process.execPath, [require.resolve('./downloadIcons')], {
      cwd: files.root,
    }),
    { code: 1, stderr: /Failed to prepare 3 icons:[\s\S]*broken\.png: Failed to download.*broken\.png.*fallback\.png/ },
  );
  assert.deepEqual(calls.sort(), [...Array(4).fill('/broken.png'), ...Array(4).fill('/fallback.png')]);
  assert.equal(await readFile(files.pools, 'utf8'), files.source);
});
