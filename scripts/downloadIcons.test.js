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

test('无有效缓存时重试三次仍失败则命令退出，构建脚本不被改写', async (t) => {
  let calls = 0;
  const server = createServer((req, res) => {
    calls++;
    res.end('not a PNG');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const icon = `http://127.0.0.1:${server.address().port}/broken.png`;
  const files = await fixture(t, { broken: { icon } });
  await assert.rejects(
    promisify(execFile)(process.execPath, [require.resolve('./downloadIcons')], {
      cwd: files.root,
    }),
    { code: 1, stderr: /Failed to download.*broken.png/ },
  );
  assert.equal(calls, 4);
  assert.equal(await readFile(files.pools, 'utf8'), files.source);
});
