import { css } from '@emotion/react';
import DownloadOutlined from '@ant-design/icons/DownloadOutlined';
import { Button, Divider, Tooltip } from 'antd';
import { DebutMarker, debutMarker } from 'components/DebutMarker';
import { ISMOBILE } from 'const';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DataItem } from 'types';
import { getItemImageSrc } from 'utils';
import downloadCanvas from 'utils/downloadCanvas';
import renderPngTip from 'utils/renderPngTip';
import { getCharacterHistory, gradientStops, HistoryRow, layoutBars, statusText } from './history';
import { renderHistory } from './renderHistory';

const style = css`
  --portrait: 40px;
  --portrait-gap: 4px;
  --portrait-column: calc(2 * var(--portrait) + var(--portrait-gap));
  --marker-column: ${debutMarker.columnWidth}px;
  --total-column: 64px;
  max-width: 840px;
  padding: 0 20px;
  margin: 44px auto 32px;
  color: #253348;
  text-align: center;

  .marker-slot {
    display: grid;
    place-items: center;
  }
  dl {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    margin: 24px 0;
  }
  dl > div + div {
    border-left: 1px solid #e3e7ec;
  }
  dt, .total, .legend {
    font-size: 13px;
    color: #68768a;
  }
  dd {
    font-size: 22px;
    line-height: 1.2;
    margin: 4px 0 0;
  }
  dd small {
    font-size: 13px;
    margin-left: 4px;
  }
  .row {
    display: grid;
    grid-template-columns: var(--portrait-column) var(--marker-column) minmax(0, 1fr) var(--total-column);
    align-items: center;
    text-align: left;
  }
  ol {
    position: relative;
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .legend {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    margin: 12px 0 20px;
  }
  ol::before {
    content: '';
    position: absolute;
    left: calc(50% + (var(--portrait-column) + var(--marker-column) - var(--total-column)) / 2);
    inset-block: 0;
    border-left: 1px dashed #c7d0da;
    pointer-events: none;
  }
  button.row {
    width: 100%;
    padding: calc(var(--portrait-gap) / 2) 0;
    border: none;
    background: none;
    cursor: pointer;
    border-radius: 6px;
    color: inherit;
  }
  button.row:hover, button.row:focus-visible {
    background-color: #eef5fd;
    box-shadow: 4px 0 #eef5fd, -4px 0 #eef5fd;
  }
  .portraits {
    display: flex;
    justify-content: flex-end;
    gap: var(--portrait-gap);
  }
  .portraits.pending {
    justify-content: flex-start;
  }
  .rarity-5, img {
    display: block;
    width: var(--portrait);
    height: var(--portrait);
    line-height: var(--portrait);
    text-align: center;
    color: white;
    font-size: 12px;
  }
  .track {
    position: relative;
    display: flex;
    align-items: center;
    background: rgba(105, 129, 165, 0.075);
    border-radius: 5px;
    white-space: nowrap;
    font-size: 14px;
    color: #000;
  }
  .fill {
    display: flex;
    flex: none;
    border-radius: 5px;
    overflow: hidden;
    background-image: linear-gradient(to right, ${gradientStops.map(
      ({ offset, color }) => `${color} ${offset * 100}%`,
    ).join(', ')});
  }
  .bar {
    text-align: center;
    height: 26px;
    line-height: 26px;
  }
  .bar + .bar {
    box-shadow: -1px 0 #fff, inset 1px 0 #fff;
  }
  .outside {
    margin-left: 6px;
  }
  .status {
    margin-left: auto;
    margin-right: 8px;
    font-size: 12px;
    color: #647389;
  }
  .total {
    display: flex;
    justify-content: flex-end;
    gap: 2px;
    align-items: baseline;
    white-space: nowrap;
  }
  .total span {
    color: #253348;
  }
  @media (max-width: 599px) {
    --portrait: 32px;
    --marker-column: ${debutMarker.compactColumnWidth}px;
    --total-column: 54px;
    padding: 0 12px;
    dl {
      margin: 18px 0;
    }
    dd {
      font-size: 18px;
    }
    .total {
      gap: 1px;
    }
    dt, dd small, .total, .track, .legend {
      font-size: 12px;
    }
    .bar {
      height: 22px;
      line-height: 22px;
    }
  }
`;

const detailStyle = css`
  display: grid;
  grid-template-columns: 9px auto auto auto;
  align-items: center;
  gap: 4px 10px;
  padding: 2px;
  overflow-wrap: anywhere;
  div {
    display: contents;
  }
  i {
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }
  time {
    color: #ced7e4;
    font-size: 12px;
    white-space: nowrap;
  }
  span:last-child {
    text-align: right;
    white-space: nowrap;
  }
`;

function Portrait({ item }: { item: DataItem }) {
  const [failed, setFailed] = useState(false);
  const src = getItemImageSrc(item.key, 'img');
  return (
    <span className='rarity-5'>
      {src && !failed ? (
        <img src={src} loading='lazy' alt={item.name} onError={() => setFailed(true)} />
      ) : item.name.slice(0, 2)}
    </span>
  );
}

function WishRow({ row, width }: { row: HistoryRow; width: number }) {
  const { bars, outside } = layoutBars(row, width);
  const status = statusText[row.status];
  const details = row.items.map(item => `${item.time.slice(0, 10)}　${item.name}　${item.pity} 抽`);
  return (
    <li>
      <Tooltip
        trigger={ISMOBILE ? 'click' : ['hover', 'focus']}
        color='#253348'
        title={
          <div css={detailStyle}>
            {row.items.map((item, i) => (
              <div key={item.total}>
                <i style={{ backgroundColor: bars[i].dotColor }} />
                <span>{item.name}</span>
                <time>{item.time.slice(0, 10)}</time>
                <span>{item.pity} 抽</span>
              </div>
            ))}
          </div>
        }
      >
        <button
          type='button'
          className='row'
          aria-label={`${details.join('，')}，总 ${row.total} 抽${status && '，' + status}${row.debut ? '，' + debutMarker.label : ''}`}
        >
          <span className={row.status === 'pending' ? 'portraits pending' : 'portraits'}>
            {row.items.map(item => <Portrait key={item.total} item={item} />)}
          </span>
          <span className='marker-slot' aria-hidden='true'>
            {row.debut && <DebutMarker />}
          </span>
          <span className='track'>
            <span className='fill' style={{ backgroundSize: `${width}px 100%` }}>
              {bars.map((bar, i) => (
                <span className='bar' key={i} style={{ width: bar.width }}>
                  {bar.label}
                </span>
              ))}
            </span>
            {outside && <span className='outside'>{outside}</span>}
            {status && <span className='status'>{status}</span>}
          </span>
          <span className='total'>总 <span>{row.total}</span> 抽</span>
        </button>
      </Tooltip>
    </li>
  );
}

export function CharacterHistory({ wishes }: { wishes: DataItem[] }) {
  const history = useMemo(() => getCharacterHistory(wishes), [wishes]);
  const list = useRef<HTMLOListElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const track = list.current?.querySelector('.track');
    if (!track) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(track);
    return () => observer.disconnect();
  }, [history]);

  if (!history.rows.length) return null;

  function exportImage() {
    renderPngTip((resolve, reject) => {
      renderHistory(history)
        .then(canvas => downloadCanvas(canvas, 'characterHistory.png', resolve))
        .catch(reject);
    });
  }

  return (
    <section aria-label='五星角色抽取记录' css={style}>
      <Divider>五星角色抽取记录</Divider>
      <dl>
        {history.summary.map(({ label, value, unit }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value ?? '—'}{value !== null && <small>{unit}</small>}</dd>
          </div>
        ))}
      </dl>
      <ol ref={list}>
        {history.rows.map(row => <WishRow key={row.items[0].total} row={row} width={width} />)}
      </ol>
      <p className='legend'>
        <span aria-hidden='true'><DebutMarker /></span>
        {debutMarker.label}
      </p>
      <Button
        type='primary'
        aria-label='生成五星角色抽取记录图片'
        icon={<DownloadOutlined />}
        onClick={exportImage}
      >
        生成图片
      </Button>
    </section>
  );
}
