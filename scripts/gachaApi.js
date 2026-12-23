const { setTimeout: delay } = require('node:timers/promises');

const base = 'https://operation-webstatic.mihoyo.com/gacha_info/hk4e/cn_gf01';
const iconPattern = /^https:\/\/operation-webstatic\.mihoyo\.com\/gacha_info\/hk4e\/_pic_source_\/[\w-]+\.png$/;
const languages = {
  ChineseTraditional: 'zh-tw', English: 'en-us', French: 'fr-fr', German: 'de-de',
  Indonesian: 'id-id', Japanese: 'ja-jp', Korean: 'ko-kr', Portuguese: 'pt-pt',
  Russian: 'ru-ru', Spanish: 'es-es', Thai: 'th-th', Vietnamese: 'vi-vn',
};

async function request(fetchImpl, path) {
  for (let attempt = 0; ; attempt++) {
    let status;
    try {
      const res = await fetchImpl(`${base}/${path}`, {
        signal: AbortSignal.timeout(15_000), redirect: 'error',
      });
      if (!res.ok) {
        status = res.status;
        await res.body?.cancel();
        throw new Error(`HTTP ${status}`);
      }
      return await res.json();
    } catch (error) {
      if (attempt === 2 || (status && status < 500 && status !== 408 && status !== 429)) {
        throw new Error(`${path} 请求失败，${error.message}`, { cause: error });
      }
      await delay(250 * 2 ** attempt);
    }
  }
}

function validTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(value)) return false;
  const iso = value.replace(' ', 'T') + '.000Z';
  const date = new Date(iso);
  return Number.isFinite(+date) && date.toISOString() === iso;
}

// item_id 仅在同一卡池的不同语言间用于对照，同一物品在其他池中可能有不同 ID。
function readRows(detail, type) {
  if (Number(detail.gacha_type) !== type) throw new Error('卡池类型与列表不符');
  const rows = new Map();
  for (const rank of [5, 4, 3]) {
    let list = detail[`r${rank}_prob_list`];
    if (rank === 5 && type === 500) {
      const split = [...(detail.r5_2_prob_list ?? []), ...(detail.r5_4_prob_list ?? [])];
      if (split.length) list = split;
    }
    if (rank === 3 && list == null) continue;
    if (!Array.isArray(list) || (rank !== 3 && !list.length)) throw new Error(`缺少 ${rank} 星物品列表`);
    for (const row of list) {
      const id = String(row.item_id);
      if (!/^-?\d+$/.test(id) || rows.has(id) || Number(row.rank) !== rank ||
          typeof row.item_name !== 'string' || !row.item_name.trim()) {
        throw new Error(`${rank} 星物品数据异常，ID ${id}`);
      }
      rows.set(id, { ...row, item_name: row.item_name.trim(), rank });
    }
  }
  return rows;
}

function readUp(detail, rank, items, rows, expectedType) {
  const marked = [...rows.values()].filter(r => r.rank === rank && Number(r.is_up) === 1);
  const up = detail[`r${rank}_up_items`] ?? marked;
  if (!Array.isArray(up) || (expectedType && !up.length)) throw new Error(`${rank} 星 UP 列表异常`);
  const names = new Set();
  for (const { item_name: name, item_img: icon, item_type, item_type_cn, rank: star } of up) {
    const item = items.get(name);
    if (!item || item.rarity !== rank || (expectedType && item.type !== expectedType) || names.has(name)) {
      throw new Error(`UP 物品异常，${name}`);
    }
    const expectedLabel = item.type === 'character' ? '角色' : '武器';
    if ((star != null && Number(star) !== rank) ||
        [item_type, item_type_cn].some(label => label != null && label !== expectedLabel)) {
      throw new Error(`UP 物品类型或星级冲突，${name}`);
    }
    names.add(name);
    if (icon) {
      if (typeof icon !== 'string' || !iconPattern.test(icon)) throw new Error(`非官方祈愿图片，${name}`);
      item.gachaIcon = icon;
    }
  }
  if (expectedType && marked.length && (marked.length !== names.size || marked.some(r => !names.has(r.item_name)))) {
    throw new Error(`${rank} 星 UP 列表与物品标记不符`);
  }
  return [...names];
}

async function translate(fetchImpl, pool, unknown, warnings) {
  const locales = Object.entries(languages);
  for (let i = 0; i < locales.length; i += 4) {
    const results = await Promise.allSettled(locales.slice(i, i + 4).map(async ([, lang]) =>
      readRows(await request(fetchImpl, `${pool.id}/${lang}.json`), pool.type)));
    for (const [j, result] of results.entries()) {
      const [locale, lang] = locales[i + j];
      if (result.status === 'rejected') {
        warnings.push(`${pool.name} ${lang} 翻译不可用，${result.reason.message}`);
        continue;
      }
      for (const [id, item] of unknown) {
        const row = result.value.get(id);
        if (row?.rank === item.rarity) item.locales[locale] = row.item_name;
        else warnings.push(`${item.name} 缺少匹配的 ${lang} 翻译`);
      }
    }
  }
}

async function fetchGacha({ fetchImpl = fetch, knownItems = new Map() } = {}) {
  const { retcode, data } = await request(fetchImpl, 'gacha/list.json');
  if (retcode !== 0 || !Array.isArray(data?.list) || !data.list.length) throw new Error('卡池列表异常');
  const pools = [];
  const items = new Map();
  const warnings = [];
  for (const { gacha_id: id, gacha_type, begin_time: from, end_time: to } of data.list) {
    const type = Number(gacha_type);
    if (![200, 301, 400, 302, 500].includes(type)) {
      warnings.push(`跳过未支持的卡池类型 ${gacha_type}`);
      continue;
    }
    if (typeof id !== 'string' || !/^[\w-]{1,128}$/.test(id) || pools.some(p => p.id === id) ||
        !validTime(from) || !validTime(to) || from >= to) throw new Error(`卡池 ID 或时间异常，${id}`);
    const detail = await request(fetchImpl, `${id}/zh-cn.json`);
    const title = detail.title?.replace(/<[^>]*>/g, '').trim();
    if (!title) throw new Error(`缺少卡池标题，${id}`);
    const name = title.match(/「([^」]+)」/)?.[1] ?? title;
    const rows = readRows(detail, type);
    const current = new Map();
    const unknown = new Map();
    for (const [rowId, { item_name, item_type, rank }] of rows) {
      const kind = item_type === '角色' ? 'character' : item_type === '武器' ? 'weapon' : null;
      const item = items.get(item_name) ?? { name: item_name, type: kind, rarity: rank };
      if (!kind || item.type !== kind || item.rarity !== rank || current.has(item_name)) {
        throw new Error(`物品类型、星级或名称冲突，${item_name}`);
      }
      if (!knownItems.has(item_name) && !item.locales) {
        item.locales = { ChineseSimplified: item_name };
        unknown.set(rowId, item);
      }
      items.set(item_name, item);
      current.set(item_name, item);
    }
    const expectedType = { 301: 'character', 400: 'character', 302: 'weapon' }[type];
    const pool = {
      id, type, from, to, name,
      five: readUp(detail, 5, current, rows, expectedType),
      four: readUp(detail, 4, current, rows, expectedType),
      inventory: expectedType ? [] : [...current.keys()],
    };
    if (unknown.size) await translate(fetchImpl, pool, unknown, warnings);
    pools.push(pool);
  }
  if (!pools.length) throw new Error('未找到支持的卡池');
  return { pools, items: [...items.values()], warnings };
}

module.exports = { fetchGacha };
