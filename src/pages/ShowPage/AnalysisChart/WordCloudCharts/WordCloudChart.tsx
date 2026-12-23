/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react';
import { Checkbox } from 'antd';
import { ItemCloud } from 'components/ItemCloud';
import { FC, useCallback, useMemo, useState } from 'react';

export type WordCloudItem = {
  key: string;
  name: string;
  type: 'character' | 'weapon';
  rarity: number;
  count: number;
};

export interface WordCloudChartProps {
  type: 'weapon' | 'character';
  dataSource: WordCloudItem[];
}

const options = [3, 4, 5].map((rarity) => ({
  label: `${rarity} 星`,
  value: rarity,
}));

// 懒加载前也保留两张词云的实际高度，避免换行时把下方的抽取记录挤出视口。
export const WordCloudFrame: FC = ({ children }) => (
  <div
    css={css`
      position: relative;
      display: inline-block;
      vertical-align: top;
      width: 100%;
      padding-top: 30px;
      max-width: 620px;
      canvas {
        display: block;
      }
    `}
  >
    {children ?? <div style={{ aspectRatio: '800 / 600' }} />}
  </div>
);

export const WordCloudChart: FC<WordCloudChartProps> = ({ dataSource, type }) => {
  const [checkedList, setCheckedList] = useState([4, 5]);
  const handleChange = useCallback((list) => {
    setCheckedList(list);
  }, []);

  const filteredDataSource = useMemo(() => {
    return dataSource.filter((item) => checkedList.includes(item.rarity));
  }, [dataSource, checkedList]);

  return (
    <WordCloudFrame>
      <Checkbox.Group
        options={type === 'character' ? options.slice(1) : options}
        value={checkedList}
        onChange={handleChange}
        css={css`
          position: absolute;
          right: 0px;
          top: 0px;
          z-index: 99;
          background-color: #f0f0f0;
          border-bottom-left-radius: 5px;
          padding: 5px 10px;
        `}
      />
      <ItemCloud dataSource={filteredDataSource} width={800} height={600} />
    </WordCloudFrame>
  );
};
