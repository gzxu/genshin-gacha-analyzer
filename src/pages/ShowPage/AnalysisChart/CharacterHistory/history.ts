import { DataItem } from 'types';
import { isCharacterDebut, isCharacterUp } from 'utils/characterUp';
import { getColorByPercent, wishColorStops } from '../utils';

export type HistoryRow = {
  items: DataItem[];
  total: number;
  status: 'up' | 'pending' | 'unknown' | 'unpaired';
  debut?: boolean;
};

export const statusText = {
  up: '',
  pending: '等待大保底',
  unknown: 'UP 未知',
  unpaired: '未配对',
};

export function getCharacterHistory(wishes: DataItem[]) {
  // 解析层已将 301、400 按时间和祈愿 ID 混排，并计算每次出金的抽数。
  const stars = wishes.filter(item => item.rarity === 5);
  const rows: HistoryRow[] = [];
  for (let i = 0; i < stars.length; i++) {
    const item = stars[i];
    if (item.type !== 'character') continue;
    const up = isCharacterUp(item);
    const next = stars[i + 1];
    // 只配对相邻的两次出金，可跨档期，遇到未知记录时不跨过它推算保底。
    if (up === undefined) {
      rows.push({ items: [item], total: item.pity, status: 'unknown' });
    } else if (up) {
      rows.push({ items: [item], total: item.pity, status: 'up', debut: isCharacterDebut(item) });
    } else if (next?.type === 'character' && isCharacterUp(next)) {
      rows.push({ items: [item, next], total: item.pity + next.pity, status: 'up', debut: isCharacterDebut(next) });
      i++;
    } else {
      rows.push({ items: [item], total: item.pity, status: next ? 'unpaired' : 'pending' });
    }
  }
  const totals = rows.filter(row => row.status === 'up').map(row => row.total);
  const count = totals.length;
  const average = count ? (totals.reduce((a, b) => a + b) / count).toFixed(1) : null;
  const summary = [
    { label: '获得 UP', value: count, unit: '次' },
    { label: '平均抽数', value: average, unit: '抽' },
    { label: '最欧', value: count ? Math.min(...totals) : null, unit: '抽' },
    { label: '最非', value: count ? Math.max(...totals) : null, unit: '抽' },
  ];
  return { rows: rows.reverse(), summary };
}

export type CharacterHistoryData = ReturnType<typeof getCharacterHistory>;

// 仅色条混入 25% 白色，提示框圆点仍取原色。整行 180 抽，90 抽后保持最后一个颜色。
const mixWhite = (channel: number) => Math.round(channel * 0.75 + 255 * 0.25);
export const gradientStops = wishColorStops.map(({ pct, color: { r, g, b } }) => ({
  offset: pct / 2,
  color: `rgb(${[r, g, b].map(mixWhite).join(',')})`,
}));

// 页面与导出共用同一比例。短条放不下数字时，将剩余数字按头像顺序放在条尾。
export function layoutBars(row: HistoryRow, width: number) {
  let filled = 0;
  const outside: number[] = [];
  const bars = row.items.map(({ pity }) => {
    const size = Math.max(2, width * Math.min(pity, 90) / 180);
    const center = filled + size / 2;
    filled += size;
    const position = width ? Math.min(2 * center / width, 1) : 0;
    const inside = !outside.length && size >= String(pity).length * 8 + 8;
    if (!inside) outside.push(pity);
    return {
      width: size,
      dotColor: getColorByPercent(position),
      label: inside ? String(pity) : '',
    };
  });
  return { bars, filled, outside: outside.join(' + ') };
}
