import dayjs from 'dayjs';
import { createStore, del, get, set } from 'idb-keyval';
import { pick } from 'lodash';
import { POOL_TYPES } from 'const';
import { formatParsedData } from 'parser/parse';
import type { TParsedData, TParsedItem, TPoolType } from 'types';

const VERSION = 1;
const KEY = 'latest';
// idb-keyval 在第一次读写时才打开数据库，禁用 IndexedDB 时仍可加载页面。
const store = createStore('genshin-gacha-analyzer', 'gacha');

interface CachedGachaData {
  version: number;
  updatedAt: number;
  data: Omit<TParsedData, 'all'>;
}

export class InvalidGachaDataError extends Error {}

function validItem(item: TParsedItem, pool: TPoolType) {
  // total 和 pity 将由 formatParsedData 重算。
  return item?.poolType === pool &&
    typeof item.key === 'string' && !!item.key &&
    typeof item.name === 'string' && !!item.name.trim() &&
    typeof item.time === 'string' && dayjs(item.time).isValid() &&
    Number.isFinite(item.date) && dayjs(item.date).isValid() &&
    ['character', 'weapon', 'unknown'].includes(item.type) &&
    (item.rarity === null || [3, 4, 5].includes(item.rarity)) &&
    (item.id === undefined || (typeof item.id === 'string' && /^[1-9]\d*$/.test(item.id)));
}

function validCache(cache: CachedGachaData) {
  if (cache?.version !== VERSION || !cache.data ||
      !Number.isFinite(cache.updatedAt) || !dayjs(cache.updatedAt).isValid()) return false;
  let count = 0;
  for (const pool of POOL_TYPES) {
    const items = cache.data[pool];
    if (!Array.isArray(items)) return false;
    for (const item of items) {
      if (!validItem(item, pool)) return false;
    }
    count += items.length;
  }
  return count > 0;
}

export async function saveGachaData(data: TParsedData) {
  const cache: CachedGachaData = {
    version: VERSION,
    updatedAt: Date.now(),
    data: pick(data, POOL_TYPES),
  };
  // 在一次事务内替换整份记录，写入失败时保留上次分析。
  await set(KEY, cache, store);
  return cache.updatedAt;
}

export async function loadGachaData() {
  const cache = await get<CachedGachaData>(KEY, store);
  if (cache === undefined) return undefined;
  if (!validCache(cache)) throw new InvalidGachaDataError('本地记录损坏或版本不兼容，请重新导入。');
  return { data: formatParsedData(cache.data), updatedAt: cache.updatedAt };
}

export async function clearGachaData() {
  await del(KEY, store);
}
