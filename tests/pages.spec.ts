import { readFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';
import { expect, test, type Locator, type Page } from '@playwright/test';

const repo = 'https://github.com/gzxu/genshin-gacha-analyzer';
function wishes(name: string, list: object[]) {
  return {
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ list })),
  };
}

const known = [
  { name: '钟离', time: '2024-01-02 01:02:03', gacha_type: '301' },
  { name: '香菱', time: '2024-01-02 01:02:04', gacha_type: '400' },
  { name: '弓藏', time: '2024-01-02 01:02:05', gacha_type: '302' },
];
const records = wishes('wishes.json', known);
const chronicled = [
  { name: '未收录甲', time: '2025-01-01 01:00:00', gacha_type: '500', id: '10', item_type: '角色', rank_type: '5' },
  { name: '未收录剑', time: '2025-01-01 01:00:00', gacha_type: 500, id: '9', item_type: 'Weapon', rank_type: 4 },
  { name: '未收录乙', time: '2025-01-01 01:00:01', gacha_type: 500, item_type: 'Character', rank_type: 5 },
  { name: '资料不全', time: '2025-01-01 01:00:02', gacha_type: '500' },
];
const allPools = wishes('mixed.json', [
  ...known, ...chronicled,
  { name: '香菱', time: '2024-01-02 01:02:06', gacha_type: '100' },
  { name: '弓藏', time: '2024-01-02 01:02:07', gacha_type: '200' },
]);

test.beforeEach(async ({ page }) => {
  // CI 中用本地图片模拟图标服务，避免依赖外部网络。
  await page.route('https://*.{mihoyo,hoyoverse}.com/**', (route) => {
    if (route.request().resourceType() !== 'image') return route.fallback();
    return route.fulfill({
      path: 'src/resource/rarity_5_background.png',
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  await page.goto('./');
});

test('Pages 子路径只加载本地脚本，首页和合并页指向本仓库', async ({ page }) => {
  await expect(page).toHaveTitle('原神祈愿分析');
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    'href', 'https://avatars.githubusercontent.com/u/37564520?s=64&v=4',
  );
  await expect(page.locator('script[src$="pools-v2.js"]')).toHaveCount(1);
  expect(await page.evaluate(() => Array.from(document.scripts).every(
    (script) => script.src && new URL(script.src).origin === location.origin,
  ))).toBe(true);
  await expect(page.getByText(/如何获取抽卡记录/)).toHaveCount(0);
  const link = page.getByRole('link', { name: 'GitHub 仓库' });
  await expect(link).toHaveAttribute('href', repo);
  await page.getByRole('button', { name: '合并多个抽卡记录文件' }).click();
  await expect(page.getByText('导入 xlsx 文件或 json 文件')).toBeVisible();
  await expect(link).toHaveAttribute('href', repo);
});

test('赛索斯使用所选官网的角色头像', async ({ page }) => {
  const { locale } = JSON.parse(await readFile('scripts/character-icons.json', 'utf8'));
  const expected = locale === 'English'
    ? 'https://fastcdn.hoyoverse.com/content-v2/hk4e/123866/be909232b7ab3924affe5524b58bfa68_4552096941827253763.png'
    : 'https://fastcdn.mihoyo.com/content-v2/hk4e/123895/be909232b7ab3924affe5524b58bfa68_5389910610082045425.png';
  await page.locator('input[type=file]').setInputFiles(wishes('sethos.json', [
    { name: '赛索斯', time: '2024-06-06 12:00:00', gacha_type: '301' },
  ]));
  await page.getByText('原数据', { exact: true }).click();
  await expect(page.getByAltText('赛索斯')).toHaveAttribute('src', expected);
});

test('合并后导出 Excel，再从首页导入', async ({ page }) => {
  await page.getByRole('button', { name: '合并多个抽卡记录文件' }).click();
  await page.locator('input[type=file]').setInputFiles([records, allPools]);
  await expect(page.getByText(/共 3 抽/)).toHaveCount(1);
  await expect(page.getByText(/共 9 抽/)).toHaveCount(1);
  await page.getByRole('button', { name: '合并生成新文件' }).click();
  await expect(page.getByText(/共 9 抽/)).toHaveCount(2);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出Excel' }).click();
  const file = await download;
  await page.getByRole('button', { name: '前往分析页' }).click();
  await expect(page.getByText('未收录甲[2]')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
  await page.getByRole('button', { name: '更新数据' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: file.suggestedFilename(),
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: await readFile(await file.path()),
  });
  await expect(page.getByText('钟离[1]')).toBeVisible();
  await expect(page.getByText('未收录甲[2]')).toBeVisible();
  await expect(page.getByText('未收录乙[1]')).toBeVisible();
  await page.getByText('原数据', { exact: true }).click();
  await page.getByRole('tab', { name: '集录祈愿' }).click();
  await expect(page.locator('.ant-list-item')).toHaveCount(chronicled.length);
  await expect(page.getByText('未收录剑', { exact: true })).toBeVisible();
  await expect(page.getByText('资料不全', { exact: true })).toBeVisible();
});

async function exportPng(page: Page, button: Locator, filename: string) {
  const download = page.waitForEvent('download');
  await button.click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(filename);
  const png = await readFile(await file.path());
  expect(png.toString('ascii', 1, 4)).toBe('PNG');
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

test('导入 JSON 后可导出分析图、词云和成就图片', async ({ page }) => {
  await page.locator('input[type=file]').setInputFiles(records);
  await expect(page.getByText('钟离[1]')).toBeVisible();
  const corner = page.locator('a.github-corner');
  await expect(corner).toHaveAttribute('href', repo);
  await expect(corner.locator('svg')).toBeVisible();
  const buttons = page.getByRole('button', { name: '生成图片' });
  const [width] = await exportPng(page, buttons.first(), 'charts.png');
  expect(width).toBe(920);
  await buttons.last().scrollIntoViewIfNeeded();
  await expect(page.locator('canvas[width="800"]')).toHaveCount(2);
  expect(await exportPng(page, buttons.last(), 'wordCloud.png')).toEqual([1600, 600]);
  await page.getByText('成就表', { exact: true }).click();
  const [achievementWidth] = await exportPng(page, buttons.last(), 'achievements.png');
  expect(achievementWidth).toBe(750);
});

test('导入记录仅保存在内存，刷新回到首页', async ({ page }) => {
  const url = page.url();
  await page.locator('input[type=file]').setInputFiles(records);
  await expect(page.getByRole('button', { name: '更新数据' })).toBeVisible();
  await expect(page.getByRole('button', { name: '导出为 Excel 文件' })).toBeVisible();
  await expect(page.getByRole('button', { name: '复制链接' })).toHaveCount(0);
  await expect(page).toHaveURL(url);
  await page.reload();
  await expect(page.getByRole('button', { name: '合并多个抽卡记录文件' })).toBeVisible();
  await expect(page.getByText('钟离[1]')).toHaveCount(0);
});

test('原数据页支持筛选和重置', async ({ page }) => {
  await page.locator('input[type=file]').setInputFiles(records);
  await page.getByText('原数据', { exact: true }).click();
  const xiangling = page.getByText('香菱', { exact: true });
  await expect(xiangling).toBeVisible();
  await page.getByRole('button', { name: /筛选/ }).click();
  await page.getByPlaceholder('搜索名称请输入...').fill('钟离');
  await page.getByRole('button', { name: /确\s*认/ }).click();
  await expect(page.getByText('钟离', { exact: true })).toBeVisible();
  await expect(xiangling).toHaveCount(0);
  await page.getByRole('button', { name: /筛选/ }).click();
  await page.getByRole('button', { name: /重\s*置/ }).click();
  await expect(xiangling).toBeVisible();
  await page.getByRole('tab', { name: '武器活动祈愿' }).click();
  await expect(page.getByText('弓藏', { exact: true })).toBeVisible();
});

test('仅含 500 卡池时保留所有记录，五星按 ID 排序并重置保底', async ({ page }) => {
  await page.locator('input[type=file]').setInputFiles(wishes('500.json', chronicled));
  await expect(page.getByText('未收录甲[2]')).toBeVisible();
  await expect(page.getByText('未收录乙[1]')).toBeVisible();
  await expect(page.getByText(/一共抽取/)).toHaveCount(1);
  await page.getByText('原数据', { exact: true }).click();
  await expect(page.getByRole('tab', { name: '集录祈愿' })).toHaveAttribute('aria-selected', 'true');
  const rows = page.locator('.ant-list-item');
  await expect(rows).toHaveCount(chronicled.length);
  await expect(rows.locator('img')).toHaveCount(0);
  const character = rows.filter({ hasText: '未收录甲' });
  await expect(character.getByText('角色', { exact: true })).toBeVisible();
  await expect(character.getByText('5', { exact: true })).toBeVisible();
  const weapon = rows.filter({ hasText: '未收录剑' });
  await expect(weapon.getByText('武器', { exact: true })).toBeVisible();
  await expect(weapon.getByText('4', { exact: true })).toBeVisible();
  await expect(rows.filter({ hasText: '资料不全' }).getByText('未知')).toHaveCount(2);
  await page.getByText('成就表', { exact: true }).click();
  await expect(page.getByText('「欧皇时刻」')).toBeVisible();
  await expect(page.getByText(/双黄蛋/)).toHaveCount(0);
  await page.getByText('时间轴', { exact: true }).click();
  await expect(page.getByText(/点击图中数据/)).toBeVisible();
});

test('未收录物品可在普通卡池展示和导出图片', async ({ page }) => {
  const list = chronicled.slice(0, 3).map((item) => ({ ...item, gacha_type: '301' }));
  await page.locator('input[type=file]').setInputFiles(wishes('new.json', list));
  await expect(page.getByText('未收录甲[2]')).toBeVisible();
  const buttons = page.getByRole('button', { name: '生成图片' });
  expect((await exportPng(page, buttons.first(), 'charts.png'))[0]).toBe(470);
  await buttons.last().scrollIntoViewIfNeeded();
  await expect(page.locator('canvas[width="800"]')).toHaveCount(2);
  await exportPng(page, buttons.last(), 'wordCloud.png');
});

async function importWorkbook(page: Page, workbook: ExcelJS.Workbook) {
  await page.locator('input[type=file]').setInputFiles({
    name: 'wishes.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
  });
}

test('同一工作簿按各表的列名解析，集录与角色祈愿分别计算保底', async ({ page }) => {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet('角色活动祈愿').addRows([
    ['时间', '名称'],
    ['2025-01-01 01:00:00', '香菱'],
    ['2025-01-01 01:00:02', '钟离'],
  ]);
  workbook.addWorksheet('Chronicled Wish').addRows([
    ['Type', 'Name', '⭐', 'Time'],
    ['Character', '未收录角色', 5, '2025-01-01 01:00:01'],
  ]);
  await importWorkbook(page, workbook);
  await expect(page.getByText('钟离[2]')).toBeVisible();
  await expect(page.getByText('未收录角色[1]')).toBeVisible();
});

for (const [sheetName, headers, values] of [
  ['集录祈愿与溯光祈愿', ['时间', '名称', '类别', '星级'], ['2025-03-01 10:00:00', '新角色', '角色', 5]],
  ['Chronicled Wish', ['Type', 'Name', '⭐', 'Time'], ['Character', '新角色', 5, '2025-03-01 10:00:00']],
  ['集錄祈願', ['時間', '名稱', '類別', '星級'], ['2025-03-01 10:00:00', '新角色', '角色', 5]],
  ['500', ['日期', '物品', 'Type', 'Rarity'], ['2025-03-01 10:00:00', '新角色', 'Character', 5]],
] as const) {
  test(`单独导入 ${sheetName} 表时不重复计入角色池`, async ({ page }) => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet(sheetName).addRows([[...headers], [...values]]);
    await importWorkbook(page, workbook);
    await expect(page.getByText('新角色[1]')).toHaveCount(1);
    await page.getByText('原数据', { exact: true }).click();
    await expect(page.getByRole('tab', { name: '集录祈愿' })).toHaveAttribute('aria-selected', 'true');
  });
}

test('跨文件按长 ID 去重，同秒同名的不同抽卡保留并按 ID 计算保底', async ({ page }) => {
  const base = { name: '弓藏', time: '2026-12-18 10:00:00', gacha_type: '301' };
  const a = { ...base, id: '90071992547409920' };
  const b = { ...base, id: '90071992547409921' };
  const c = { ...base, id: '90071992547409922', name: '安娜丝塔夏' };
  const first = wishes('first.json', [c, b]);
  const second = wishes('second.json', [a, { ...c, gacha_type: '400' }]);
  await page.getByRole('button', { name: '合并多个抽卡记录文件' }).click();
  const input = page.locator('input[type=file]');
  await input.setInputFiles([first, second]);
  await expect(page.getByText(/共 2 抽/)).toHaveCount(2);
  await page.getByRole('button', { name: '合并生成新文件' }).click();
  await expect(page.getByText(/共 3 抽/)).toBeVisible();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出Excel' }).click();
  const buffer = await readFile(await (await download).path());
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(new Uint8Array(buffer).buffer);
  const sheet = workbook.getWorksheet('角色活动祈愿')!;
  expect(sheet.getColumn('G').values.slice(1)).toEqual(['ID', a.id, b.id, c.id]);
  expect(sheet.getCell('F4').value).toBe(3);

  // 再次合并导出的 Excel 和另一条同秒同名记录，必须能区分新旧 ID。
  await page.reload();
  await page.getByRole('button', { name: '合并多个抽卡记录文件' }).click();
  await input.setInputFiles([
    { name: 'export.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer },
    wishes('more.json', [b, { ...base, id: '90071992547409923' }]),
  ]);
  await expect(page.getByText(/共 3 抽/)).toBeVisible();
  await expect(page.getByText(/共 2 抽/)).toBeVisible();
  await page.getByRole('button', { name: '合并生成新文件' }).click();
  await expect(page.getByText(/共 4 抽/)).toBeVisible();
  await page.getByRole('button', { name: '前往分析页' }).click();
  await expect(page.getByText('安娜丝塔夏[3]')).toBeVisible();
  await page.getByText('成就表', { exact: true }).click();
  await expect(page.getByText('「不倒翁」')).toBeVisible();
});

test('无 ID 的旧记录按最大出现次数合并，保留同一文件内的重复物品', async ({ page }) => {
  const item = { name: '弓藏', time: '2026-02-03 10:00:00', gacha_type: '500' };
  await page.getByRole('button', { name: '合并多个抽卡记录文件' }).click();
  const input = page.locator('input[type=file]');
  await input.setInputFiles(wishes('short.json', [{ ...item, id: '0' }]));
  await expect(page.getByText(/共 1 抽/)).toBeVisible();
  const legacy = new ExcelJS.Workbook();
  legacy.addWorksheet('集录祈愿').addRows([
    ['时间', '名称'],
    [item.time, item.name],
    [item.time, item.name],
    [item.time, item.name],
  ]);
  await importWorkbook(page, legacy);
  await expect(page.getByText(/共 3 抽/)).toBeVisible();
  await input.setInputFiles(wishes('new.json', [{ ...item, id: '100' }, { ...item, id: '101' }]));
  await expect(page.getByText(/共 2 抽/)).toBeVisible();
  await page.getByRole('button', { name: '合并生成新文件' }).click();
  await expect(page.getByText(/共 3 抽/)).toHaveCount(2);
});

test.describe('Excel 日期和单元格兼容', () => {
  test.use({ timezoneId: 'Asia/Shanghai' });

  test('日期不随浏览器时区偏移，跳过空行并识别富文本和公式缓存', async ({ page }) => {
    const workbook = new ExcelJS.Workbook();
    workbook.properties.date1904 = true;
    const sheet = workbook.addWorksheet('Character Event');
    sheet.addRows([
      [],
      ['Type', 'Name', null, '⭐', 'Time'],
      ['Weapon', { richText: [{ text: '弓' }, { text: '藏' }] }, null, 4, new Date('2026-01-01T23:59:58Z')],
      [],
      ['Character', '新角色', null, { formula: '2+3', result: 5 }, new Date('2026-01-01T23:59:59Z')],
    ]);
    await importWorkbook(page, workbook);
    await expect(page.getByText('新角色[2]')).toBeVisible();
    await page.getByText('原数据', { exact: true }).click();
    await expect(page.getByText('弓藏', { exact: true })).toBeVisible();
    await expect(page.getByText('2026-01-01 23:59:59', { exact: true })).toBeVisible();
    await expect(page.locator('.ant-list-item')).toHaveCount(2);
  });
});

test('ExcelJS 加载失败时提示错误，导出按钮退出加载状态', async ({ page }) => {
  await page.route('**/exceljs*.js', (route) => route.abort());
  await page.getByRole('button', { name: '合并多个抽卡记录文件' }).click();
  await page.locator('input[type=file]').setInputFiles(records);
  await page.getByRole('button', { name: '合并生成新文件' }).click();
  const button = page.getByRole('button', { name: '导出Excel' });
  await button.click();
  await expect(page.locator('.ant-message-error')).toContainText('导出失败');
  await expect(button).not.toHaveClass(/ant-btn-loading/);
  await expect(button).toBeEnabled();
});

test('Excel 写入失败后可在原页面重新导出', async ({ page }) => {
  await page.getByRole('button', { name: '合并多个抽卡记录文件' }).click();
  const excelModule = page.waitForResponse('**/exceljs*.js');
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet('角色活动祈愿').addRows([
    ['时间', '名称'],
    ['2026-12-16 12:00:00', '达妮卡'],
  ]);
  await importWorkbook(page, workbook);
  await expect(page.getByText(/共 1 抽/)).toBeVisible();
  await page.getByRole('button', { name: '合并生成新文件' }).click();
  // 只让第一次写入失败，验证真实工作簿可以在恢复后下载。
  await page.evaluate(async (url) => {
    const { default: ExcelJS } = await import(url);
    const prototype = Object.getPrototypeOf(new ExcelJS.Workbook().xlsx);
    const writeBuffer = prototype.writeBuffer;
    prototype.writeBuffer = async () => {
      prototype.writeBuffer = writeBuffer;
      throw new Error('模拟写入失败');
    };
  }, (await excelModule).url());
  const button = page.getByRole('button', { name: '导出Excel' });
  await button.click();
  await expect(page.locator('.ant-message-error')).toContainText('导出失败');
  await expect(button).not.toHaveClass(/ant-btn-loading/);
  const download = page.waitForEvent('download');
  await button.click();
  expect((await download).suggestedFilename()).toMatch(/\.xlsx$/);
});

test('缺少当期卡池时不把已收录的角色判定为歪', async ({ page }) => {
  await page.locator('input[type=file]').setInputFiles(wishes('future.json', [
    { name: '钟离', time: '2099-01-01 10:00:00', gacha_type: '301' },
  ]));
  await page.getByText('成就表', { exact: true }).click();
  await expect(page.getByText('「欧皇时刻」')).toBeVisible();
  await expect(page.getByText('小保底歪的概率')).toHaveCount(0);
});
