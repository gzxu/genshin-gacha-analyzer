import { readFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';
import { expect, test } from '@playwright/test';

const scriptUrl = 'https://gzxu.github.io/genshin-gacha-analyzer/assets/excel-from-gacha.js';
const historyUrl = 'https://webstatic.mihoyo.com/hk4e/event/e20190909gacha-v3/index.html?init_type=301&authkey=test-only';
const headers = { 'access-control-allow-origin': '*' };

const wishes = [
  { id: '90071992547409923', time: '2026-11-25 10:00:00', name: '新角色', item_type: '角色', rank_type: '5', op_gacha_type: '500' },
  { id: '90071992547409922', time: '2026-07-01 12:00:00', name: '新武器', item_type: '武器', rank_type: '4', op_gacha_type: '5001' },
];

for (const { title, listed, records } of [
  { title: '配置缺少 500 时补查', listed: false, records: wishes },
  { title: '配置已有 500 时只查一次', listed: true, records: wishes },
  { title: '补查 500 返回空列表时保留表头', listed: false, records: [] },
]) {
  test(`控制台导出集录祈愿：${title}`, async ({ page }) => {
    const types: { key: string | number; name: string }[] = [{ key: '301', name: '角色活动祈愿' }];
    if (listed) types.push({ key: 500, name: '集录祈愿与溯光祈愿' });
    const cursors: string[] = [];
    await page.route(scriptUrl, (route) => route.fulfill({
      path: 'build/assets/excel-from-gacha.js', headers, contentType: 'application/javascript',
    }));
    await page.route('https://cdnjs.cloudflare.com/**', (route) => route.fulfill({
      path: 'node_modules/exceljs/dist/exceljs.min.js', headers, contentType: 'application/javascript',
    }));
    await page.route('https://public-operation-hk4e.mihoyo.com/gacha_info/api/**', (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/getConfigList')) {
        return route.fulfill({ headers, json: { retcode: 0, data: { gacha_type_list: types } } });
      }
      const cursor = url.searchParams.get('end_id')!;
      const chronicled = url.searchParams.get('gacha_type') === '500';
      if (chronicled) cursors.push(cursor);
      const list = chronicled && cursor === '0' ? records : [];
      return route.fulfill({ headers, json: { retcode: 0, data: { list } } });
    });

    // 独立模拟祈愿页，不指定页面编码，检查脚本中的中文表名和文件名。
    await page.route(historyUrl, (route) => route.fulfill({
      contentType: 'text/html', body: '<title>Wish History</title>',
    }));
    await page.goto('./export.html');
    const loader = await page.locator('pre code').first().innerText();
    await page.goto(historyUrl);
    const request = page.waitForRequest(scriptUrl);
    const pendingDownload = page.waitForEvent('download');
    await page.evaluate(loader);
    expect(await (await request).headerValue('referer')).toBeNull();
    const download = await pendingDownload;
    expect(download.suggestedFilename()).toMatch(/^原神抽卡记录导出_\d{8}_\d{6}\.xlsx$/);
    const buffer = await readFile(await download.path());
    expect(cursors).toEqual(records.length ? ['0', wishes[1].id] : ['0']);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(new Uint8Array(buffer).buffer);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual(['角色活动祈愿', '集录祈愿']);
    const sheet = workbook.getWorksheet('集录祈愿')!;
    expect(sheet.rowCount).toBe(records.length + 1);
    if (!records.length) return;
    expect(sheet.getColumn('G').values.slice(2)).toEqual([wishes[1].id, wishes[0].id]);
    expect(sheet.getColumn('F').values.slice(2)).toEqual([1, 2]);
    await page.goto('./');
    await page.locator('input[type=file]').setInputFiles({
      name: 'history.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer,
    });
    await expect(page.getByText('新角色[2]')).toBeVisible();
    await expect(page.locator('a[href*="genshin-gacha-export"]')).toHaveCount(0);
  });
}

test('短代码拒绝执行被替换的远程脚本', async ({ page }) => {
  await page.route(scriptUrl, (route) => route.fulfill({
    body: 'document.title = "unverified"', headers, contentType: 'application/javascript',
  }));
  await page.goto('./export-en.html');
  const loader = await page.locator('pre code').first().innerText();
  await page.goto('./');
  const failure = page.waitForEvent('console', (msg) => msg.text().includes('Could not load or verify'));
  await page.evaluate(loader);
  await failure;
  await expect(page).toHaveTitle('原神祈愿分析');
});
