import { POOL_TYPES } from 'const';
import download from 'downloadjs';
import type { Row } from 'exceljs';
import { TParsedData } from 'types';
import { getItemNameByKey, getItemTypeName, getPoolName } from 'utils';

// from https://github.com/sunfkny/genshin-gacha-export-js
function pad(num: number) {
  return `${num}`.padStart(2, '0');
}
function getTimeString() {
  const d = new Date();
  const YYYY = d.getFullYear();
  const MM = pad(d.getMonth() + 1);
  const DD = pad(d.getDate());
  const HH = pad(d.getHours());
  const mm = pad(d.getMinutes());
  const ss = pad(d.getSeconds());
  return `${YYYY}${MM}${DD}_${HH}${mm}${ss}`;
}

function styleRow(row: Row, color: string, bold: boolean, background: string) {
  const edge = { style: 'thin', color: { argb: 'ffc4c2bf' } } as const;
  row.eachCell({ includeEmpty: true }, (cell) => {
    cell.border = { top: edge, left: edge, bottom: edge, right: edge };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: background } };
    cell.font = { name: '微软雅黑', color: { argb: color }, bold };
  });
}

export default async function downloadExcel(data: TParsedData) {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  for (const type of POOL_TYPES) {
    const sheet = workbook.addWorksheet(getPoolName(type), {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    sheet.columns = [
      { header: '时间', key: 'time', width: 24 },
      { header: '名称', key: 'name', width: 14 },
      { header: '类别', key: 'type', width: 8 },
      { header: '星级', key: 'rank', width: 8 },
      { header: '总次数', key: 'idx', width: 8 },
      { header: '保底内', key: 'pdx', width: 8 },
      { header: 'ID', key: 'id', width: 24 },
    ];
    styleRow(sheet.getRow(1), 'ff757575', true, 'ffdbd7d3');
    for (const item of data[type]) {
      const row = sheet.addRow([
        item.time,
        getItemNameByKey(item.key, undefined, item.name),
        getItemTypeName(item.type),
        item.rarity,
        item.total,
        item.pity,
        item.id,
      ]);
      const { rarity } = item;
      const color = rarity === 5 ? 'ffbd6932' : rarity === 4 ? 'ffa256e1' : 'ff8e8e8e';
      styleRow(row, color, rarity === 4 || rarity === 5, 'ffebebeb');
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  download(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    `原神抽卡记录_${getTimeString()}.xlsx`,
  );
}
