import { css } from '@emotion/react';
import primogem from 'resource/primogem.png';

export const debutMarker = {
  label: '首次 UP 期间获得',
  image: primogem,
  size: 18,
  columnWidth: 30,
  compactColumnWidth: 24,
  scale: 2.4, // 原图四周有大面积透明留白。
};

const style = css`
  display: block;
  margin: 0 auto;
  width: ${debutMarker.size}px;
  height: ${debutMarker.size}px;
  background: url(${debutMarker.image}) center / ${debutMarker.scale * 100}% no-repeat;
  @media (max-width: 599px) {
    width: 16px;
    height: 16px;
  }
`;

export function DebutMarker() {
  return <span css={style} className='debut-icon' role='img' aria-label={debutMarker.label} />;
}
