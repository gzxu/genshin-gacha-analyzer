import { TXlsxSourceConfig } from '../type';
import { readRow } from './sheets';

const paimon: TXlsxSourceConfig = {
  type: 'xlsx',
  name: 'paimon-moe',
  isCurrentSource({ headers }) {
    return headers.includes('Time') && headers.includes('Name');
  },
  parseItem(item) {
    return readRow(item, 'Time', 'Name');
  },
};

export default paimon;
