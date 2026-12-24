import { CHARACTER_POOLS, DATA_INFO } from 'const';
import { DataItem, PoolType } from 'types';

// 常驻角色也可能曾经是当期 UP。物品或档期缺失时，不能据此判定为歪。
export function isCharacterUp({ key, date }: DataItem): boolean | undefined {
  if (!DATA_INFO[key]) return undefined;
  const pool = CHARACTER_POOLS.find(({ from, to }) => from <= date && date <= to);
  return pool?.five.includes(key);
}

// 开服就能抽到的四星不标记。五星一律按首次 UP 判断，包括刻晴。
const LAUNCH_FOUR_STARS = new Set([
  'amber', 'kaeya', 'lisa', 'barbara', 'beidou', 'bennett', 'chongyun',
  'fischl', 'ningguang', 'noelle', 'razor', 'sucrose', 'xiangling', 'xingqiu',
]);

// 角色活动档期已按开始时间排序。双卡池中每个角色的首期独立计算。
const firstUp = new Map<string, PoolType>();
for (const pool of CHARACTER_POOLS) {
  for (const key of [...pool.four, ...pool.five]) {
    if (!firstUp.has(key)) firstUp.set(key, pool);
  }
}

export function isCharacterDebut({ key, date, poolType, type, rarity }: DataItem) {
  if (poolType !== 'character' || type !== 'character' || !DATA_INFO[key]) return false;
  if (rarity !== 5 && (rarity !== 4 || LAUNCH_FOUR_STARS.has(key))) return false;
  const first = firstUp.get(key);
  return !!first && first.from <= date && date <= first.to;
}
