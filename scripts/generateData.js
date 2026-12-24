const fs = require('node:fs');
const path = require('node:path');
const { data: database, image } = require('genshin-db/src/min/data.min.json');
const { CHARACTER_POOLS, WEAPON_POOLS } = require('../public/pools.js');

const locales = [
  'ChineseSimplified', 'ChineseTraditional', 'English', 'French', 'German',
  'Indonesian', 'Japanese', 'Korean', 'Portuguese', 'Russian', 'Spanish', 'Thai', 'Vietnamese',
];
const excluded = new Set(['aether', 'lumine', 'manekin', 'manekina']);
const manual = { character: CHARACTER_POOLS, weapon: WEAPON_POOLS };
const files = {
  pools: path.join(__dirname, 'data/gacha-pools.json'),
  items: path.join(__dirname, 'data/gacha-items.json'),
  portraits: path.join(__dirname, 'character-icons.json'),
  output: path.join(__dirname, '../public/pools-v2.js'),
};

function readSnapshots(paths = files) {
  const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  return { pools: read(paths.pools), items: read(paths.items), portraits: read(paths.portraits) };
}

// 名称只用于对照。官方 item_id 在不同池中会重复，不能用作物品库键。
function baseItems() {
  const result = [];
  for (const type of ['character', 'weapon']) {
    const table = type + 's';
    for (const [key, item] of Object.entries(database.ChineseSimplified[table])) {
      if (excluded.has(key)) continue;
      const names = Object.fromEntries(locales.map(lang => [lang, database[lang][table][key]?.name ?? item.name]));
      result.push({ key, type, name: item.name, rarity: Number(item.rarity), locales: names });
    }
  }
  return result;
}

function catalog(items, portraits, base = baseItems()) {
  const dataInfo = {};
  const localesData = Object.fromEntries(locales.map(lang => [lang, {}]));
  const byName = new Map();
  function add({ key, name, type, rarity, locales: names }) {
    for (const lang of locales) localesData[lang][key] = names?.[lang] ?? name;
    let icon;
    if (type === 'character') {
      icon = portraits.icons[localesData[portraits.locale][key]] ??
        (key === 'columbina' ? portraits.icons['Columbina Hyposelenia'] : undefined);
    } else {
      const images = image.weapons[key];
      const filename = images?.filename_icon ?? images?.filename_awakenIcon;
      if (filename) icon = `https://enka.network/ui/${filename}.png`;
    }
    dataInfo[key] = { type, rarity, icon };
    // 例如「一心传」名刀有多个版本，不自动匹配同名项。
    byName.set(name, byName.has(name) ? null : key);
  }
  base.forEach(add);
  for (const item of items) {
    const { name, type, rarity, gachaIcon } = item;
    let key = byName.get(name);
    if (key === null) throw new Error(`同名物品无法匹配，${name}`);
    if (!key) {
      key = `mh_${type}_${Buffer.from(name).toString('hex')}`;
      add({ ...item, key });
    }
    const entry = dataInfo[key];
    if (entry.type !== type || entry.rarity !== rarity) throw new Error(`物品类型或星级冲突，${name}`);
    if (gachaIcon) entry.gachaIcon = gachaIcon;
  }
  return { byName, dataInfo, localesData };
}

function day(time) {
  return time.trim().split(' ')[0].split('-').map(v => v.padStart(2, '0')).join('-');
}

function sameMembers(a, b) {
  return a.length === b.length && a.every(item => b.includes(item));
}

// 归档保留每个 gacha_id。只在生成统计档期时合并 301、400。
function periods(pools, type, history = manual[type]) {
  const groups = new Map();
  const types = type === 'character' ? [301, 400] : [302];
  for (const pool of pools.filter(p => types.includes(p.type)).sort((a, b) => a.type - b.type)) {
    const date = day(pool.from);
    const row = groups.get(date);
    if (!row) {
      groups.set(date, { ...pool });
    } else {
      if (row.type !== 301 || pool.type !== 400 || row.to !== pool.to || row.from !== pool.from) {
        throw new Error(`档期冲突，${date} ${type}`);
      }
      groups.set(date, {
        from: row.from, to: row.to, name: row.name + '|' + pool.name,
        five: [...new Set([...row.five, ...pool.five])],
        four: [...new Set([...row.four, ...pool.four])],
      });
    }
  }

  const result = [...history];
  const added = new Set();
  for (const [date, pool] of groups) {
    if (pool.type === 400) throw new Error(`缺少同期 301，${date}`);
    const existing = history.find(p => day(p.from) === date);
    if (existing) {
      if (day(existing.to) !== day(pool.to) || !sameMembers(existing.five, pool.five) ||
          !sameMembers(existing.four, pool.four)) throw new Error(`官方与历史档期冲突，${date} ${type}`);
      continue;
    }
    result.push(pool);
    added.add(pool);
  }
  // 手工补录可能晚于已同步的档期。只检查涉及新增档期的边界，保留旧记录的时间。
  result.sort((a, b) => day(a.from).localeCompare(day(b.from)));
  for (let i = 1; i < result.length; i++) {
    const prev = result[i - 1];
    const next = result[i];
    if (!added.has(prev) && !added.has(next)) continue;
    if (day(prev.to) + prev.to.slice(-9) >= day(next.from) + next.from.slice(-9)) {
      throw new Error(`档期重叠，${next.from} ${type}`);
    }
  }
  return result;
}

function generateData({ pools, items, portraits }) {
  const { byName, dataInfo, localesData } = catalog(items, portraits);
  // 常驻属性只描述物品库，角色首次 UP 按角色活动祈愿历史判断。
  for (const pool of pools) {
    if (pool.type !== 200) continue;
    for (const name of pool.inventory) {
      const item = dataInfo[byName.get(name)];
      if (item?.type === 'character' && item.rarity === 5) item.permanent = true;
    }
  }
  function keys(list) {
    return list.map(name => {
      const key = byName.get(name);
      if (!key || !/^[\w-]+$/.test(key)) throw new Error(`无法识别卡池物品，${name}`);
      return `'${key}'`;
    }).join(', ');
  }

  // 沿用公开脚本的排列和引号，更新时只产生有意义的差异。
  let text = '// generated by scripts/generateData.js\n';
  for (const type of ['character', 'weapon']) {
    text += `window.${type.toUpperCase()}_POOLS = [\n`;
    for (const { from, to, five, four } of periods(pools, type)) {
      if (![from, to].every(t => /^[0-9 :\-]+$/.test(t))) throw new Error('档期时间格式异常');
      text += `  {
    from: '${from}',
    to: '${to}',
    five: [${keys(five)}],
    four: [${keys(four)}],
  },
`;
    }
    text += ']\n';
  }
  return text + `\nwindow.LOCALES_DATA = ${JSON.stringify(localesData, null, '\t')};\n` +
    `window.DATA_INFO = ${JSON.stringify(dataInfo, null, '\t')};`;
}

module.exports = { files, readSnapshots, baseItems, catalog, manual, periods, generateData, locales, day };

if (require.main === module) fs.writeFileSync(files.output, generateData(readSnapshots()));
