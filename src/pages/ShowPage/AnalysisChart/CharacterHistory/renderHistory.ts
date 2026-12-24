import { debutMarker } from 'components/DebutMarker';
import { FONT_FAMILY } from 'const';
import background from 'resource/rarity_5_background.png';
import { getItemImageSrc } from 'utils';
import { CharacterHistoryData, gradientStops, layoutBars, statusText } from './history';

async function loadImage(src: string) {
  if (!src) return null;
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = src;
  return image.decode().then(() => image, () => null);
}

export async function renderHistory({ rows, summary }: CharacterHistoryData) {
  // 独立加载，避免长列表中尚未滚动到的懒加载头像在导出图中缺失。
  const keys = new Set(rows.flatMap(row => row.items.map(item => item.key)));
  const icons = new Map<string, HTMLImageElement | null>();
  const [bg, gem] = await Promise.all([
    loadImage(background),
    loadImage(debutMarker.image),
    document.fonts.ready,
    ...Array.from(keys, async key => icons.set(key, await loadImage(getItemImageSrc(key)))),
  ]);

  const width = 864;
  const markerX = 32 + 84 + debutMarker.columnWidth / 2;
  const start = markerX + debutMarker.columnWidth / 2;
  const trackWidth = width - 32 - 64 - start;
  const top = 130;
  const rowHeight = 44;
  const listBottom = top + rows.length * rowHeight;
  const legendY = listBottom + 22;
  const height = legendY + 30;
  const ratio = Math.min(2, 16384 / height, Math.sqrt(16000000 / (width * height)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * ratio);
  canvas.height = Math.ceil(height * ratio);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(ratio, ratio);
  ctx.imageSmoothingQuality = 'high';
  ctx.textBaseline = 'middle';
  const ink = '#253348';
  const muted = '#68768a';
  const gradient = ctx.createLinearGradient(start, 0, start + trackWidth, 0);
  gradientStops.forEach(({ offset, color }) => gradient.addColorStop(offset, color));

  function text(value: string | number, x: number, y: number, size = 14, color = ink, align: CanvasTextAlign = 'center') {
    ctx.font = `${size}px ${FONT_FAMILY}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(String(value), x, y);
  }

  function drawMarker(x: number, y: number) {
    if (!gem) return text('首', x, y, 12);
    const { size, scale } = debutMarker;
    const crop = gem.width / scale;
    const inset = (gem.width - crop) / 2;
    ctx.drawImage(gem, inset, inset, crop, crop, x - size / 2, y - size / 2, size, size);
  }

  ctx.fillStyle = '#fdfdfd';
  ctx.fillRect(0, 0, width, height);
  text('五星角色抽取记录', width / 2, 32, 21);
  summary.forEach(({ label, value, unit }, i) => {
    const x = 32 + (i + 0.5) * 200;
    text(label, x, 74, 14, muted);
    text(value === null ? '—' : value + ' ' + unit, x, 101, 20);
  });
  ctx.fillStyle = '#c7d0da';
  for (let y = top; y < listBottom; y += 6) {
    ctx.fillRect(start + trackWidth / 2, y, 1, 3);
  }

  rows.forEach((row, index) => {
    const y = top + rowHeight * (index + 0.5);
    row.items.forEach((item, i) => {
      const slot = row.status === 'pending' ? 0 : 2 - row.items.length + i;
      const x = 32 + slot * rowHeight;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y - 20, 40, 40, [4, 4, 8, 4]);
      ctx.clip();
      ctx.fillStyle = '#b57943';
      ctx.fill();
      if (bg) ctx.drawImage(bg, x, y - 20, 40, 40);
      const icon = icons.get(item.key);
      if (icon) ctx.drawImage(icon, x, y - 20, 40, 40);
      else text(item.name.slice(0, 2), x + 20, y, 12, '#fff');
      ctx.restore();
    });
    if (row.debut) drawMarker(markerX, y);

    const { bars, filled, outside } = layoutBars(row, trackWidth);
    ctx.fillStyle = 'rgba(105, 129, 165, 0.075)';
    ctx.beginPath();
    ctx.roundRect(start, y - 13, trackWidth, 26, 5);
    ctx.fill();
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.roundRect(start, y - 13, filled, 26, 5);
    ctx.fill();
    let x = start;
    bars.forEach((bar, i) => {
      if (i) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(x - 1, y - 13, 2, 26);
      }
      text(bar.label, x + bar.width / 2, y, 14, '#000');
      x += bar.width;
    });
    if (outside) text(outside, x + 6, y, 14, '#000', 'left');
    if (row.status !== 'up') text(statusText[row.status], start + trackWidth - 8, y, 13, muted, 'right');
    text('抽', width - 32, y, 13, muted, 'right');
    const numberEnd = width - 32 - ctx.measureText('抽').width - 2;
    text(row.total, numberEnd, y, 13, ink, 'right');
    text('总', numberEnd - ctx.measureText(String(row.total)).width - 2, y, 13, muted, 'right');
  });
  ctx.font = `13px ${FONT_FAMILY}`;
  const legendX = (width - debutMarker.size - 5 - ctx.measureText(debutMarker.label).width) / 2;
  drawMarker(legendX + debutMarker.size / 2, legendY);
  text(debutMarker.label, legendX + debutMarker.size + 5, legendY, 13, muted, 'left');
  return canvas;
}
