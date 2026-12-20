import { TJsonSourceConfig } from '../type';

type Wish = {
  gacha_type: string | number;
  time: string;
  name: string;
  item_type?: string;
  rank_type?: string | number;
  id?: string | number;
};

const uigf: TJsonSourceConfig<{ list: Wish[] }> = {
  type: 'json',
  name: 'uigf',
  isCurrentSource(data: any) {
    if (!Array.isArray(data?.list)) return false;
    const item = data.list[0];
    return !!data.info?.uigf_version || (item?.name != null && item.gacha_type != null);
  },
  parseData({ list }) {
    const byPool = (...codes: string[]) =>
      list
        .filter((item) => codes.includes(String(item.gacha_type)))
        .map(({ id, name, time, item_type, rank_type }) => ({
          id,
          name,
          time,
          type: item_type,
          rarity: rank_type,
        }));

    return {
      character: byPool('301', '400'),
      weapon: byPool('302'),
      novice: byPool('100'),
      permanent: byPool('200'),
      chronicled: byPool('500'),
    };
  },
};

export default uigf;
