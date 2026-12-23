const fs = require('node:fs');
const http = require('node:http');
const { isDeepStrictEqual } = require('node:util');
const { fetchGacha } = require('./gachaApi');
const { refreshPortraits } = require('./updateCharacterIcons');
const { baseItems, files, generateData, locales, manual, readSnapshots, day } = require('./generateData');

const poolTypes = { 200: '常驻', 301: '角色', 400: '角色活动-2', 302: '武器', 500: '集录' };
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const familyOf = type => type === 302 ? 'weapon' : [301, 400].includes(type) ? 'character' : null;

function indexUnique(rows, key) {
  const result = new Map();
  for (const row of rows) {
    const value = row[key];
    if (typeof value !== 'string' || !value.trim() || result.has(value)) {
      throw new Error(`${key === 'id' ? '卡池 ID' : '物品名'}为空或重复，${value}`);
    }
    result.set(value, row);
  }
  return result;
}

function mergePools(archive, incoming, report) {
  const saved = indexUnique(archive, 'id');
  for (const pool of indexUnique(incoming, 'id').values()) {
    const old = saved.get(pool.id);
    if (old && (old.type !== pool.type || day(old.from) !== day(pool.from))) {
      throw new Error(`卡池 ID 对应多个档期，${pool.id}`);
    }
    // 上游只返回现有卡池。对同一个 ID 允许新增或调整顺序，移除物品需人工核实。
    if (old) {
      for (const field of ['five', 'four', 'inventory']) {
        const missing = old[field].filter(name => !pool[field].includes(name));
        if (missing.length) throw new Error(`卡池 ${pool.id} 缺少已收录物品，${missing.join('、')}`);
      }
    }
    // 保留国服日期，不经过运行环境的本地时区。同日换池的两个闭区间在 18 点交接。
    const family = familyOf(pool.type);
    const start = day(pool.from);
    const sameDay = family && (
      pool.from.endsWith(' 18:00:00') || manual[family].some(p => day(p.to) === start) ||
      [...archive, ...incoming].some(p => familyOf(p.type) === family &&
        day(p.to) === start && day(p.from) < start)
    );
    const from = start + (sameDay ? ' 18:00:00' : ' 06:00:00');
    const to = day(pool.to) + ' 17:59:59';
    if (from >= to) throw new Error(`标准化后时间异常，${pool.name}`);
    const entry = { ...pool, from, to };
    if (!isDeepStrictEqual(entry, old)) {
      report.push(`${old ? '更新' : '收录'}${poolTypes[pool.type]}「${pool.name}」 ${from} 至 ${to}`);
      if (from !== pool.from || to !== pool.to) report.push(`官方原始时间 ${pool.from} 至 ${pool.to}`);
    }
    saved.set(pool.id, entry);
  }
  return [...saved.values()].sort((a, b) => compare(a.from, b.from) || a.type - b.type || compare(a.id, b.id));
}

function mergeItems(archive, incoming, known, report) {
  const saved = indexUnique(archive, 'name');
  const additions = [];
  const pictures = [];
  for (const item of indexUnique(incoming, 'name').values()) {
    const old = saved.get(item.name);
    if (old && (old.type !== item.type || old.rarity !== item.rarity)) {
      throw new Error(`物品类型或星级发生变化，${item.name}`);
    }
    if (!old && !known.has(item.name)) additions.push(`${item.name}（${item.rarity} 星）`);
    if (item.gachaIcon && item.gachaIcon !== old?.gachaIcon) pictures.push(item.name);
    const merged = { ...old, ...item };
    if (item.locales) merged.locales = { ...old?.locales, ...item.locales };
    saved.set(item.name, merged);
  }
  if (additions.length) report.push(`新增物品 ${additions.join('、')}`);
  if (pictures.length) report.push(`更新祈愿图片 ${pictures.join('、')}`);
  return [...saved.values()].sort((a, b) => compare(a.name, b.name));
}

// 所有网络响应和生成结果都通过校验后再写入。旧快照中已结束的卡池和图片继续保留。
async function sync({ dryRun = false, fetchImpl = fetch, paths = files } = {}) {
  const saved = readSnapshots(paths);
  const knownItems = new Map(baseItems().map(item => [item.name, item]));
  for (const item of saved.items) {
    if (locales.every(lang => item.locales?.[lang])) knownItems.set(item.name, item);
  }
  const current = await fetchGacha({ fetchImpl, knownItems });
  const report = [`读取 ${current.pools.length} 个卡池、${current.items.length} 个物品`];
  const pools = mergePools(saved.pools, current.pools, report);
  const items = mergeItems(saved.items, current.items, knownItems, report);
  let portraits = saved.portraits;
  try {
    const server = portraits.locale === 'English' ? 'os' : 'cn';
    portraits = await refreshPortraits(server, portraits, fetchImpl);
    const changes = Object.keys(portraits.icons).filter(name => portraits.icons[name] !== saved.portraits.icons[name]);
    if (changes.length) report.push(`更新官网头像 ${changes.join('、')}`);
    else portraits = saved.portraits;
  } catch (error) {
    current.warnings.push(`保留上次官网头像，${error.message}`);
  }
  const snapshot = { pools, items, portraits };
  const output = generateData(snapshot);
  const changes = [];
  for (const [key, file] of Object.entries(paths)) {
    const content = key === 'output' ? output : JSON.stringify(snapshot[key], null, 2) + '\n';
    if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) continue;
    changes.push(key);
    if (!dryRun) fs.writeFileSync(file, content);
  }
  report.push(...current.warnings.map(w => '注意：' + w));
  report.push(changes.length ? `${dryRun ? '将更新' : '已更新'} ${changes.join(', ')}` : '数据无变化');
  return { changes, report };
}

function summary(lines, exitCode) {
  const markdown = '## 国服祈愿同步\n\n' +
    lines.map(line => '- ' + line.replace(/[\r\n]/g, ' ').replace(/[<>@]/g, '')).join('\n') + '\n';
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
  if (process.env.GACHA_REPORT_PATH) fs.writeFileSync(process.env.GACHA_REPORT_PATH, markdown);
  // 头像请求超时后，代理连接可能仍在等待响应。文件已同步写完，等控制台输出完成即可退出。
  process.stdout.write(markdown, () => process.exit(exitCode));
}

module.exports = { sync, mergePools, mergeItems };

if (require.main === module) {
  http.setGlobalProxyFromEnv?.();
  sync({ dryRun: process.argv.includes('--dry-run') }).then(
    ({ report }) => summary(report, 0),
    error => summary([`同步失败，${error.message}`], 1),
  );
}
