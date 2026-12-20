import { mapValues, sortBy } from 'lodash';
import dayjs from 'dayjs';
import { DATA_INFO, POOL_TYPES } from 'const';
import { i18n } from 'utils/i18n';
import { getItemKeyFromName } from './utils';
import { groupSheets } from './source/sheets';
import {
  TParsedItem,
  TXlsxSourceConfig,
  TSheets,
  TParsedData,
  TJsonSourceConfig,
  TItem,
  TPoolType,
} from './type';

function parseType(value: string | undefined): TParsedItem['type'] {
  if (typeof value !== 'string') return 'unknown';
  switch (value.trim().toLowerCase()) {
    case '角色':
    case 'character':
    case 'キャラクター':
      return 'character';
    case '武器':
    case 'weapon':
      return 'weapon';
    default:
      return 'unknown';
  }
}

function parseRarity(value: TItem['rarity']) {
  const rarity = Number(value);
  return [3, 4, 5].includes(rarity) ? rarity : null;
}

function parseWishId(value: TItem['id']) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? String(value) : undefined;
  }
  const id = typeof value === 'string' ? value.trim() : '';
  return /^[1-9]\d*$/.test(id) ? id : undefined;
}

function parseItem(item: TItem, poolType: TPoolType): TParsedItem | null {
  const { name, time } = item;
  if (typeof name !== 'string' || !name.trim() || typeof time !== 'string' || !time) return null;
  const date = +dayjs(time);
  if (!Number.isFinite(date)) return null;

  const key = getItemKeyFromName(name);
  const info = DATA_INFO[key];
  const type = info?.type ?? parseType(item.type);
  return {
    id: parseWishId(item.id),
    key: info ? key : `unknown:${type}:${name}`,
    name,
    time,
    date,
    type,
    rarity: info?.rarity ?? parseRarity(item.rarity),
    poolType,
    pity: 0,
    total: 0,
  };
}

export function formatParsedData(parsedData: Omit<TParsedData, 'all'>): TParsedData {
  POOL_TYPES.forEach((key) => {
    // 单文件和跨文件合并共用排序。长 ID 按位数、字典序比较，缺少 ID 时保留原顺序。
    parsedData[key] = sortBy(parsedData[key], [
      (item) => item.date,
      (item) => item.id?.length ?? 0,
      (item) => item.id ?? '',
    ]);
    let pity = 1;
    parsedData[key].forEach((item) => {
      item.pity = pity++;
      if (item.rarity === 5) pity = 1;
    });
  });

  const all = sortBy(POOL_TYPES.flatMap((key) => parsedData[key]), 'date');
  all.forEach((item, index) => {
    item.total = index + 1;
  });

  return { ...parsedData, all };
}

function parsePools(pools: Record<TPoolType, TItem[]>) {
  const parsed = {} as Omit<TParsedData, 'all'>;
  for (const key of POOL_TYPES) {
    parsed[key] = pools[key].map((item) => parseItem(item, key)).filter((item) => item !== null);
  }
  if (!POOL_TYPES.some((key) => parsed[key].length)) return i18n`没有在该文件中发现可以解析的内容`;
  return formatParsedData(parsed);
}

export function parseSheets(sheets: TSheets, parsers: TXlsxSourceConfig[]) {
  const pools = mapValues(groupSheets(sheets), (group) =>
    group.flatMap((sheet) => {
      const parser = parsers.find((source) => source.isCurrentSource(sheet));
      return parser ? sheet.data.map((row) => parser.parseItem(row, sheet)) : [];
    }),
  );
  return parsePools(pools);
}

export function baseParseJson(data: unknown, parsers: TJsonSourceConfig<any>[]) {
  const parser = parsers.find((parser) => parser.isCurrentSource(data));
  if (!parser) return i18n`没有在该文件中发现可以解析的内容`;
  return parsePools(parser.parseData(data));
}
