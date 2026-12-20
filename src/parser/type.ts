import type { POOL_TYPES } from 'const';

export type TLocales = [
  'ChineseSimplified',
  'ChineseTraditional',
  'English',
  'French',
  'German',
  'Indonesian',
  'Japanese',
  'Korean',
  'Portuguese',
  'Russian',
  'Spanish',
  'Thai',
  'Vietnamese',
][number];

export type TItemKeys = string;

export type TPoolType = (typeof POOL_TYPES)[number];
export type TParsedData = Record<TPoolType | 'all', TParsedItem[]>;

export type TParsedItem = {
  id?: string;
  key: string;
  date: number;
  time: string;
  name: string;
  type: 'weapon' | 'character' | 'unknown';
  poolType: TPoolType;
  rarity: number | null;
  total: number;
  pity: number;
};

// 各种导入格式只提取文件里的原始字段，统一在解析层查询物品库。
export type TItem = {
  id?: string | number;
  time: string;
  name: string;
  type?: string;
  rarity?: string | number;
};

export type TSheets = Array<{
  name: string;
  headers: string[];
  data: Record<string, string>[];
}>;

export type TJsonSourceConfig<T = unknown> = {
  type: 'json';
  name: string;
  isCurrentSource: (data: unknown) => boolean;
  parseData: (data: T) => Record<TPoolType, TItem[]>;
};

export type TXlsxSourceConfig = {
  type: 'xlsx';
  name: string;
  isCurrentSource: (sheet: TSheets[number]) => boolean;
  parseItem: (item: TSheets[number]['data'][number], currentSheet: TSheets[number]) => TItem;
};
