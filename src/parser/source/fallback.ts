import dayjs from 'dayjs';
import { getItemKeyFromName } from 'parser/utils';
import { TXlsxSourceConfig } from '../type';
import { getSheetPool, readRow } from './sheets';

const fallback: TXlsxSourceConfig = {
  type: 'xlsx',
  name: 'fallback',
  isCurrentSource({ name, headers, data }) {
    const pool = getSheetPool(name);
    return data.some((row) => {
      const item = readRow(row, headers[0], headers[1]);
      if (!item.time || !dayjs(item.time).isValid() || !item.name) return false;
      return !!(pool || getItemKeyFromName(item.name) || item.type || item.rarity);
    });
  },
  parseItem(item, { headers }) {
    return readRow(item, headers[0], headers[1]);
  },
};

export default fallback;
