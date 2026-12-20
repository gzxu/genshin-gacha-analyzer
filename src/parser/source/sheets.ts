import { POOL_TYPES } from 'const';
import { TItem, TPoolType, TSheets } from '../type';

const sheetNames: Record<TPoolType, string[]> = {
  character: [
    '301', '400', 'Character Event', 'Character Event Wish',
    'イベント祈願・キャラクター',
  ],
  weapon: [
    '302', '武器活动祈愿', '武器活動祈願', 'Weapon Event', 'Weapon Event Wish', 'イベント祈願・武器',
  ],
  permanent: ['200', '常驻祈愿', '常駐祈願', 'Standard', 'Permanent Wish', '通常祈願'],
  novice: ['100', '新手祈愿', '新手祈願', "Beginners' Wish", 'Novice Wishes', '初心者向け祈願'],
  chronicled: [
    '500', '集录祈愿', '集錄祈願', 'Chronicled Wish', 'Chronicled', '集録祈願',
    '集录祈愿与溯光祈愿', '集錄祈願與溯光祈願', '集録祈願と遡光祈願',
  ],
};

export function getSheetPool(name: string) {
  if (name.startsWith('角色活动祈愿') || name.startsWith('角色活動祈願')) return 'character';
  return POOL_TYPES.find((key) => sheetNames[key].includes(name));
}

export function groupSheets(sheets: TSheets) {
  const groups: Record<TPoolType, TSheets> = {
    character: [],
    weapon: [],
    permanent: [],
    novice: [],
    chronicled: [],
  };
  for (const sheet of sheets) {
    const pool = getSheetPool(sheet.name);
    if (pool) groups[pool].push(sheet);
  }
  // 旧文件可能只靠工作表顺序区分卡池。已识别的表（尤其是单独的 500 表）不能重复分配。
  const legacyOrder = ['character', 'weapon', 'permanent', 'novice'] as const;
  legacyOrder.forEach((key, index) => {
    const sheet = sheets[index];
    if (!groups[key].length && sheet && !getSheetPool(sheet.name)) groups[key].push(sheet);
  });
  return groups;
}

export function readRow(
  row: TSheets[number]['data'][number],
  timeKey: string,
  nameKey: string,
): TItem {
  return {
    id: row.ID ?? row.id ?? row.Id ?? row['记录ID'] ?? row['祈愿ID'],
    time: row[timeKey],
    name: row[nameKey],
    type: row['类别'] ?? row['類別'] ?? row['类型'] ?? row['類型'] ?? row.Type ?? row.item_type,
    rarity: row['星级'] ?? row['星級'] ?? row['⭐'] ?? row.Rarity ?? row.Rank ?? row.rank_type,
  };
}
