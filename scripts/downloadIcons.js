const { createHash } = require('node:crypto');
const { mkdir, readFile, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { PNG } = require('pngjs');

const concurrency = 24;
const retries = 3;
const pngEnd = Buffer.from('0000000049454e44ae426082', 'hex');

async function readCache(file) {
  let bytes;
  try {
    bytes = await readFile(file);
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  try {
    PNG.sync.read(bytes);
    return bytes;
  } catch {
    // 缓存可能来自中断的下载，也需要完整解码并校验 CRC。
    return;
  }
}

async function download(url, fetchIcon) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetchIcon(url, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`HTTP ${response.status}`);
      }
      // 流浪者的官网头像在完整的 PNG 后仍有多余数据。只保留并校验到 IEND。
      const bytes = Buffer.from(await response.arrayBuffer());
      const end = bytes.indexOf(pngEnd);
      if (end < 0) throw new Error('Missing PNG end chunk');
      const png = bytes.subarray(0, end + pngEnd.length);
      PNG.sync.read(png);
      return png;
    } catch (error) {
      if (attempt === retries) throw new Error(`Failed to download ${url}`, { cause: error });
      await delay(250 * 2 ** attempt);
    }
  }
}

async function downloadIcons({
  buildDir = 'build',
  cacheDir = '.cache/icons',
  fetchIcon = fetch,
} = {}) {
  const pools = path.join(buildDir, 'pools-v2.js');
  const source = await readFile(pools, 'utf8');
  // 只读取 generateData.js 输出的 JSON，不能执行卡池脚本。
  const assignment = /^window\.DATA_INFO\s*=\s*(\{[\s\S]*?\})\s*;/m;
  const match = source.match(assignment);
  if (!match) throw new Error(`Missing window.DATA_INFO in ${pools}`);
  const info = JSON.parse(match[1]);
  const jobs = [];
  for (const [key, item] of Object.entries(info)) {
    const urls = [...new Set([item.icon, item.gachaIcon].filter(Boolean))];
    delete item.gachaIcon;
    if (!urls.length) continue;
    if (!/^[\w-]+$/.test(key)) throw new Error(`Invalid item key: ${key}`);
    jobs.push({ key, item, urls });
  }

  const output = path.join(buildDir, 'icons');
  await mkdir(output, { recursive: true });
  await mkdir(cacheDir, { recursive: true });
  const queue = jobs.values();
  const downloads = new Map();
  let cached = 0;
  let prepared = 0;
  let fallbacks = 0;
  const failures = [];

  async function prepare(url, key) {
    if (!/^https?:\/\//.test(url))
      throw new Error(`Invalid icon URL for ${key}. Run yarn build first.`);
    const hash = createHash('sha256').update(url).digest('hex');
    const cacheFile = path.join(cacheDir, `${hash}.png`);
    let bytes = await readCache(cacheFile);
    if (bytes) {
      cached++;
    } else {
      bytes = await download(url, fetchIcon);
      await writeFile(cacheFile, bytes);
    }
    await writeFile(path.join(output, `${key}.png`), bytes);
    prepared++;
    return `./icons/${key}.png`;
  }

  async function worker() {
    for (const { key, item, urls } of queue) {
      const errors = [];
      for (const url of urls) {
        // 同一地址共用下载、重试及校验结果。仅在主图不可用时尝试祈愿图。
        if (!downloads.has(url)) downloads.set(url, prepare(url, key));
        try {
          const localIcon = await downloads.get(url);
          if (url !== item.icon) fallbacks++;
          item.icon = localIcon;
          break;
        } catch (error) {
          errors.push(`${error.message} (${error.cause?.message ?? url})`);
        }
      }
      if (errors.length === urls.length) failures.push(`${key}.png: ${errors.join(', ')}`);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  if (failures.length)
    throw new Error(`Failed to prepare ${failures.length} icons:\n${failures.join('\n')}`);

  const updated = source.replace(
    assignment,
    () => `window.DATA_INFO = ${JSON.stringify(info, null, '\t')};`,
  );
  await writeFile(pools, updated);
  console.log(`Prepared ${prepared} icons (${cached} cached, ${fallbacks} items using gacha icons) in ${output}`);
}

module.exports = { downloadIcons };

if (require.main === module) {
  downloadIcons().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
