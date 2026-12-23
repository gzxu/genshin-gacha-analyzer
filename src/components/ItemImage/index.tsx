import { FC } from 'react';
import { TParsedItem } from 'types';
import { getItemImageSrc } from 'utils';

export interface IItemImageProps {
  item: Pick<TParsedItem, 'name' | 'key' | 'rarity'>;
  size?: number;
}


const ItemImage: FC<IItemImageProps> = function ({ item, size = 48 }) {
  const src = getItemImageSrc(item.key, 'img');
  if (!src) return null;
  return (
    <div className={`rarity-${item.rarity}`}>
      <img src={src} alt={item.name} width={size} height={size} />
    </div>
  );
};

export default ItemImage;
