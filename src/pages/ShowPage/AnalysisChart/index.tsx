/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react';
import { Button } from 'antd';
import { useCacheContext } from 'context/CacheContext';
import { FC, useCallback, useEffect, useMemo, useRef } from 'react';
import DownloadOutlined from '@ant-design/icons/DownloadOutlined';
import { DataItem } from 'types';
import { PoolAnalysis } from './PoolAnalysis';
import { renderToCanvas } from './renderToCanvas';
import { ISMOBILE, POOL_TYPES } from 'const';
import { useGlobalContext } from 'context/GlobalContext';
import { IconButton } from 'components/IconButton';
import { FriendLinks } from 'components/FriendLinks';
import WordCloudCharts from './WordCloudCharts';
import { CharacterHistory } from './CharacterHistory';
import renderPngTip from 'utils/renderPngTip';
import downloadCanvas from 'utils/downloadCanvas';
import { DataActions } from 'components/DataActions';
import { schedulePagePreload } from '../secondaryPages';

interface AnalysisChartProps {}

export const AnalysisChart: FC<AnalysisChartProps> = ({}) => {
  const localCache = useCacheContext();
  const { isVertical, parsedData } = useGlobalContext();

  // Offscreen charts mount lazily. Only wait for the first visible pie.
  const cancelPreload = useRef<() => void>();
  const handleChartFinished = useCallback(() => {
    cancelPreload.current ??= schedulePagePreload();
  }, []);
  useEffect(() => () => cancelPreload.current?.(), []);

  const validSheetKeys = useMemo(() => {
    return POOL_TYPES.filter((sheetKey) => parsedData[sheetKey] && parsedData[sheetKey].length > 0);
  }, [parsedData]);

  const handleRenderPng = useCallback(() => {
    renderPngTip((resolve, reject) => {
      renderToCanvas(
        validSheetKeys.map((key: string) => localCache[key]),
        isVertical,
        (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) => {
          downloadCanvas(canvas, 'charts.png', resolve);
        },
      );
    });
  }, [isVertical]);
  return (
    <div>
      <DataActions />
      {ISMOBILE ? (
        <div
          css={css`
            position: absolute;
            right: 12px;
            z-index: 999;
          `}
        >
          <Button
            type='primary'
            onClick={handleRenderPng}
            icon={<DownloadOutlined />}
            size='middle'
            shape='circle'
          />
        </div>
      ) : (
        <div
          css={css`
            position: fixed;
            right: 64px;
            z-index: 999;
          `}
        >
          <IconButton
            icon={<DownloadOutlined />}
            onClick={handleRenderPng}
            tip='生成图片'
            placement='left'
          />
        </div>
      )}
      <div
        css={css`
          text-align: center;
          margin: 10px 0;
        `}
      >
        {validSheetKeys.map((key) => (
          <PoolAnalysis
            key={key}
            poolType={key}
            data={parsedData[key]}
            onChartFinished={handleChartFinished}
          />
        ))}
      </div>
      <div
        css={css`
          text-align: center;
          margin-bottom: 48px;
        `}
      >
        <Button type='primary' onClick={handleRenderPng} icon={<DownloadOutlined />} size='middle'>
          生成图片
        </Button>
      </div>
      <WordCloudCharts />
      <CharacterHistory wishes={parsedData.character} />
      <FriendLinks mode='bottom' />
    </div>
  );
};
