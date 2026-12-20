import { TXlsxSourceConfig } from '../type';
import { readRow } from './sheets';

const normal: TXlsxSourceConfig = {
  type: 'xlsx',
  name: 'normal',
  isCurrentSource({ headers }) {
    return (
      (headers.includes('时间') && headers.includes('名称')) ||
      (headers.includes('時間') && headers.includes('名稱'))
    );
  },
  parseItem(item) {
    return '时间' in item ? readRow(item, '时间', '名称') : readRow(item, '時間', '名稱');
  },
};

export default normal;
