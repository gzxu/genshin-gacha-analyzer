import { xlsxSourceList, jsonSourceList } from './source';
import { baseParseJson, parseSheets } from './parse';
import type { CellValue } from 'exceljs';
import { TSheets } from './type';

function cellText(value: CellValue): string {
  if (value == null) return '';
  // Excel 日期是无时区的本地钟面时间，ExcelJS 用 UTC 表示这些字段。
  if (value instanceof Date) {
    return Number.isFinite(+value) ? value.toISOString().slice(0, 19).replace('T', ' ') : '';
  }
  if (typeof value === 'object') {
    if ('richText' in value) return value.richText.map((part) => part.text).join('');
    if ('text' in value) return value.text;
    if ('result' in value) return cellText(value.result);
    return '';
  }
  // 数字单元格中的超长 ID 已经丢失精度，不能作为去重依据。
  if (typeof value === 'number' && !Number.isSafeInteger(value)) return '';
  return String(value);
}

export async function parseExcel(arrayBuffer: ArrayBuffer) {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(arrayBuffer);
  const sheets: TSheets = workbook.worksheets.map((sheet) => {
    const columns = new Map<number, string>();
    const data: Record<string, string>[] = [];
    sheet.eachRow((row) => {
      if (!columns.size) {
        row.eachCell((cell, index) => {
          const header = cellText(cell.value).trim();
          if (header) columns.set(index, header);
        });
        return;
      }
      const item: Record<string, string> = Object.create(null);
      row.eachCell((cell, index) => {
        const header = columns.get(index);
        if (header) item[header] = cellText(cell.value);
      });
      data.push(item);
    });
    return { name: sheet.name, headers: [...columns.values()], data };
  });

  const parsedData = parseSheets(sheets, xlsxSourceList);
  if (typeof parsedData === 'string') throw new Error(parsedData);
  return parsedData;
}

export function parseJson(data: any) {
  try {
    const parsedData = baseParseJson(data, jsonSourceList);
    if (typeof parsedData === 'string') throw new Error(parsedData);
    return parsedData;
  } catch (e) {
    console.error(e);
    throw e;
  }
}
