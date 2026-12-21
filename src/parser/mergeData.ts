import { DataItem, TParsedData } from 'types';
import { POOL_TYPES } from 'const';
import { formatParsedData } from 'parser/parse';

function fallbackKey(item: DataItem) {
  return `${item.date}:${item.key}`;
}

function mergePool(files: DataItem[][]) {
  // 独立收集有 ID 的记录，避免先导入的旧表吞掉同秒同名的不同抽卡。
  const byId = new Map<string, DataItem>();
  for (const rows of files) {
    for (const item of rows) {
      if (item.id && !byId.has(item.id)) byId.set(item.id, item);
    }
  }

  // 无 ID 的旧表按时间和物品匹配。每个文件内同名记录逐次匹配，保留最大出现次数。
  const result = [...byId.values()];
  const totals = new Map<string, number>();
  for (const item of result) {
    const key = fallbackKey(item);
    totals.set(key, (totals.get(key) ?? 0) + 1);
  }
  for (const rows of files) {
    const counts = new Map<string, number>();
    for (const item of rows) {
      if (!item.id) continue;
      const key = fallbackKey(item);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    for (const item of rows) {
      if (item.id) continue;
      const key = fallbackKey(item);
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      if (count > (totals.get(key) ?? 0)) {
        result.push(item);
        totals.set(key, count);
      }
    }
  }
  // 后续会重新计算保底和总次数，保留原文件的数据不变。
  return result.map((item) => ({ ...item }));
}

export default function mergeData(data: TParsedData[]) {
  const result = {} as Omit<TParsedData, 'all'>;
  for (const key of POOL_TYPES) {
    result[key] = mergePool(data.map((file) => file[key]));
  }
  return formatParsedData(result);
}
