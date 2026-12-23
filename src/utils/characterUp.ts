import { CHARACTER_POOLS, DATA_INFO } from 'const';
import { DataItem } from 'types';

// 常驻角色也可能曾经是当期 UP。物品或档期缺失时，不能据此判定为歪。
export function isCharacterUp({ key, date }: DataItem): boolean | undefined {
  if (!DATA_INFO[key]) return undefined;
  const pool = CHARACTER_POOLS.find(({ from, to }) => from <= date && date <= to);
  return pool?.five.includes(key);
}
