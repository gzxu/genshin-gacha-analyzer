/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react';
import { Button, Divider } from 'antd';
// @ts-ignore
import LazyLoad from 'react-lazyload';
import { useCacheMemo } from 'context/CacheContext';
import { FC, useCallback, useRef } from 'react';
import DownloadOutlined from '@ant-design/icons/DownloadOutlined';
import { getItemNameByKey } from 'utils';
import { useGlobalContext } from 'context/GlobalContext';
import { WordCloudChart, WordCloudFrame, WordCloudItem } from './WordCloudChart';
import renderPngTip from 'utils/renderPngTip';
import downloadCanvas from 'utils/downloadCanvas';

interface WordCloudChartsProps {}

const WordCloudCharts: FC<WordCloudChartsProps> = () => {
  const wordCloudWrapperRef = useRef<HTMLDivElement>(null);
  const { isVertical, parsedData } = useGlobalContext();
  const wordCloudData = useCacheMemo(
    () => {
      const data = parsedData.all;
      const countMap: Record<string, WordCloudItem> = {};

      data.forEach((item) => {
        if (item.type === 'unknown' || item.rarity === null) return;
        if (item.key in countMap) {
          const info = countMap[item.key];
          info.count += 1;
        } else
          countMap[item.key] = {
            key: item.key,
            name: getItemNameByKey(item.key, undefined, item.name),
            rarity: item.rarity,
            type: item.type,
            count: 1,
          };
      });
      const weapons: WordCloudItem[] = [],
        characters: WordCloudItem[] = [];
      Object.values(countMap).forEach((v) => {
        if (v.type === 'character') {
          characters.push(v);
        } else {
          weapons.push(v);
        }
      });
      const sorter = (a: WordCloudItem, b: WordCloudItem) => b.count - a.count;
      weapons.sort(sorter);
      characters.sort(sorter);
      return {
        weaponList: weapons,
        characterList: characters,
      };
    },
    [],
    'wordCloudData',
  );
  const handleRenderWordCloudPng = useCallback(() => {
    renderPngTip((resolve, reject) => {
      if (!wordCloudWrapperRef.current) return reject();
      const canvasCollection = wordCloudWrapperRef.current.getElementsByTagName(
        'canvas',
      ) as HTMLCollectionOf<HTMLCanvasElement>;
      if (!canvasCollection.length) return reject();
      const { width, height } = canvasCollection[0];
      const canvas = document.createElement('canvas');
      canvas.width = isVertical ? width : width * canvasCollection.length;
      canvas.height = isVertical ? height * canvasCollection.length : height;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fdfdfd';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      Array.from(canvasCollection).forEach((source, index) => {
        ctx.drawImage(source, isVertical ? 0 : index * width, isVertical ? index * height : 0);
      });
      downloadCanvas(canvas, 'wordCloud.png', resolve);
    });
  }, [isVertical]);
  return (
    <div
      ref={wordCloudWrapperRef}
      css={css`
        text-align: center;
        margin: 24px 0;
      `}
    >
      <Divider>抽取数目展示图</Divider>
      <LazyLoad
        scrollContainer='.ant-layout-content'
        overflow
        placeholder={<><WordCloudFrame /><WordCloudFrame /></>}
      >
        <WordCloudChart type='character' dataSource={wordCloudData.characterList} />
        <WordCloudChart type='weapon' dataSource={wordCloudData.weaponList} />
      </LazyLoad>
      <br />
      <Button
        type='primary'
        onClick={handleRenderWordCloudPng}
        icon={<DownloadOutlined />}
        size='middle'
      >
        生成图片
      </Button>
    </div>
  );
};
export default WordCloudCharts;
