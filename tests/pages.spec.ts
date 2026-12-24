import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';
import { expect, test, type Locator, type Page } from '@playwright/test';

const localIcons = process.env.EXPECT_LOCAL_ICONS === '1' ||
  readFileSync('build/pools-v2.js', 'utf8').includes('"./icons/');
const repo = 'https://github.com/gzxu/genshin-gacha-analyzer';
type IconInfo = { type: string; icon?: string; gachaIcon?: string };

async function sourceItems(): Promise<Record<string, IconInfo>> {
  const source = await readFile('public/pools-v2.js', 'utf8');
  const match = source.match(/^window\.DATA_INFO\s*=\s*(\{[\s\S]*?\})\s*;/m);
  if (!match) throw new Error('缺少 window.DATA_INFO');
  return JSON.parse(match[1]);
}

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
  // 普通 yarn build 仍使用原始地址，只有这种构建需要模拟图片服务。
  if (!localIcons) {
    await page.route(/^https:\/\/(?:[\w.-]+\.(?:mihoyo|hoyoverse)\.com|enka\.network)\//, (route) => {
      if (route.request().resourceType() !== 'image') return route.fallback();
      return route.fulfill({
        path: 'src/resource/rarity_5_background.png',
        headers: { 'access-control-allow-origin': '*' },
      });
    });
  }
  await page.goto('./');
});

test('Pages 子路径只加载本地脚本，首页使用统一导入区并指向本仓库', async ({ page, baseURL }) => {
  await expect(page).toHaveTitle('原神祈愿分析');
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    'href', 'https://avatars.githubusercontent.com/u/37564520?s=64&v=4',
  );
  await expect(page.locator('script[src$="pools-v2.js"]')).toHaveCount(1);
  expect(await page.evaluate(() => Array.from(document.scripts).every(
    (script) => script.src && new URL(script.src).origin === location.origin,
  ))).toBe(true);
  const guide = page.getByRole('link', { name: /如何获取祈愿历史记录/ });
  await expect(guide).toBeVisible();
  await expect(guide).toHaveAttribute('href', new URL('export.html', baseURL).href);
  await expect(guide).toHaveAttribute('target', '_blank');
  const link = page.getByRole('link', { name: 'GitHub 仓库' });
  await expect(link).toHaveAttribute('href', repo);
  await expect(page.locator('input[type=file][multiple]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /点击选择抽卡记录/ })).toBeVisible();
  await expect(page.getByText(/请只合并同一账号/)).toBeVisible();
  await expect(page.getByText(/文件不会上传/)).toBeVisible();
});

test('祈愿物品库排除旅行者和奇偶，武器主图来自 Enka', async ({ page }) => {
  const keys = await page.evaluate(() => {
    const { DATA_INFO, LOCALES_DATA } = window as any;
    return [...new Set([DATA_INFO, ...Object.values(LOCALES_DATA)].flatMap(Object.keys))];
  });
  for (const key of ['aether', 'lumine', 'manekin', 'manekina']) {
    expect(keys).not.toContain(key);
  }

  const info = await sourceItems();
  expect(info.absolution.icon).toMatch(/^https:\/\/enka\.network\/ui\/UI_EquipIcon_Sword_\w+\.png$/);
  const weapons = Object.values(info).filter((item) => item.type === 'weapon');
  expect(weapons.every(({ icon }) => !icon || icon.startsWith('https://enka.network/ui/'))).toBe(true);
  const gachaIcons = Object.values(info).flatMap(({ gachaIcon }) => gachaIcon ?? []);
  const base = 'https://operation-webstatic.mihoyo.com/gacha_info/hk4e/_pic_source_/';
  expect(gachaIcons.every((url) => url.startsWith(base))).toBe(true);
});

test('赛索斯使用所选官网的角色头像，刷新分析页后仍能解码', async ({ page, baseURL }) => {
  const { locale, icons } = JSON.parse(await readFile('scripts/character-icons.json', 'utf8'));
  const expected = icons[locale === 'English' ? 'Sethos' : '赛索斯'];
  expect(new URL(expected).hostname).toMatch(locale === 'English' ? /\.hoyoverse\.com$/ : /\.mihoyo\.com$/);
  await page.locator('input[type=file]').setInputFiles(wishes('sethos.json', [
    { name: '赛索斯', time: '2024-06-06 12:00:00', gacha_type: '301' },
  ]));
  const src = localIcons ? new URL('icons/sethos.png', baseURL).href : expected;
  for (const reload of [false, true]) {
    if (reload) await page.reload();
    await page.getByText('原数据', { exact: true }).click();
    const image = page.getByAltText('赛索斯');
    await expect(image).toHaveAttribute('src', src);
    await image.evaluate((el: HTMLImageElement) => el.decode());
  }
  expect((await sourceItems()).sethos.icon).toBe(expected);
});

test('只有祈愿图时，列表可以显示不支持跨域画布的远程图片', async ({ page }) => {
  const url = 'https://operation-webstatic.mihoyo.com/gacha_info/hk4e/_pic_source_/test.png';
  await page.route(url, (route) => route.fulfill({ path: 'src/resource/rarity_4_background.png' }));
  await page.evaluate((gachaIcon) => {
    const item = (window as any).DATA_INFO.sethos;
    delete item.icon;
    item.gachaIcon = gachaIcon;
  }, url);
  await page.locator('input[type=file]').setInputFiles(wishes('sethos.json', [
    { name: '赛索斯', time: '2024-06-06 12:00:00', gacha_type: '301' },
  ]));
  await page.getByText('原数据', { exact: true }).click();
  const image = page.getByAltText('赛索斯');
  await expect(image).toHaveAttribute('src', url);
  await image.evaluate((element: HTMLImageElement) => element.decode());
});

test('Pages 子路径下所有角色和武器图标都能在本站解码', async ({ page }) => {
  test.skip(!localIcons, '普通构建使用原始地址');
  const items = await page.evaluate(() => Object.values((window as any).DATA_INFO) as IconInfo[]);
  expect(items.some((item) => 'gachaIcon' in item)).toBe(false);
  const icons = [...new Set(items.flatMap((item) => item.icon ?? []))];
  expect(icons).toEqual(expect.arrayContaining(['./icons/zhongli.png', './icons/rust.png']));
  expect(icons.filter((icon) => !/^\.\/icons\/[\w-]+\.png$/.test(icon))).toEqual([]);
  const failed = await page.evaluate(async (urls) => {
    const failures: string[] = [];
    await Promise.all(urls.map(async (url) => {
      const image = new Image();
      image.src = url;
      try {
        await image.decode();
      } catch {
        failures.push(url);
      }
    }));
    return failures;
  }, icons);
  expect(failed).toEqual([]);
});

test('合并后导出 Excel，再从首页导入', async ({ page }) => {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /点击选择抽卡记录/ }).click();
  await (await chooser).setFiles([records, allPools]);
  await expect(page.getByText(/共 3 抽/)).toHaveCount(1);
  await expect(page.getByText('已去除 3 条重复记录', { exact: false })).toBeVisible();
  await expect(page.getByText(/共 9 抽/)).toHaveCount(2);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 Excel' }).click();
  const file = await download;
  await page.getByRole('button', { name: '继续分析' }).click();
  await expect(page.getByText('未收录甲[2]')).toBeVisible();
  await expect(page).toHaveURL('./analyze/');
  await page.getByRole('button', { name: '更新数据' }).click();
  await expect(page).toHaveURL('./');
  await page.locator('input[type=file]').setInputFiles({
    name: file.suggestedFilename(),
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: await readFile(await file.path()),
  });
  await expect(page).toHaveURL('./analyze/');
  await page.reload();
  await expect(page.getByText('钟离[1]')).toBeVisible();
  await expect(page.getByText('未收录甲[2]')).toBeVisible();
  await expect(page.getByText('未收录乙[1]')).toBeVisible();
  await page.getByText('原数据', { exact: true }).click();
  await page.getByRole('tab', { name: '集录祈愿' }).click();
  await expect(page.locator('.ant-list-item')).toHaveCount(chronicled.length);
  await expect(page.getByText('未收录剑', { exact: true })).toBeVisible();
  await expect(page.getByText('资料不全', { exact: true })).toBeVisible();
});

test('拖入混合格式后追加和删除，剩一个仍可合并，清空后恢复单文件分析', async ({ page }) => {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet('角色活动祈愿').addRows([
    ['时间', '名称'],
    [known[0].time, known[0].name],
    ['2026-12-01 12:00:00', '钟离'],
  ]);
  const drop = page.getByRole('button', { name: /点击选择抽卡记录/ });
  await drop.drop({ files: [records, await workbookFile(workbook)] });
  const result = page.getByRole('region', { name: '合并结果' });
  await expect(result).toContainText('2024-01-02 至 2026-12-01（共 4 抽）');
  await expect(result).toContainText('已去除 1 条重复记录');
  await page.getByRole('button', { name: '删除 wishes.xlsx' }).click();
  await expect(result).toContainText('共 3 抽');
  await expect(result).toContainText('已去除 0 条重复记录');
  await expect(result.getByRole('button', { name: '继续分析' })).toBeEnabled();
  await page.getByRole('button', { name: /追加文件/ }).drop({ files: allPools });
  await expect(result).toContainText('共 9 抽');
  await expect(result).toContainText('已去除 3 条重复记录');
  await page.getByRole('button', { name: '删除 wishes.json' }).click();
  await expect(result).toContainText('已去除 0 条重复记录');
  await page.getByRole('button', { name: '删除 mixed.json' }).click();
  await expect(result).toHaveCount(0);
  await drop.drop({ files: records });
  await expect(page.getByText('钟离[1]')).toBeVisible();
});

test('首次解析失败可重选，多文件需删除失败项才能操作', async ({ page }) => {
  const input = page.locator('input[type=file]');
  const invalid = { ...records, buffer: Buffer.from('{') };
  await input.setInputFiles(invalid);
  await expect(page.getByText(/wishes.json：JSON 格式错误/)).toBeVisible();
  await input.setInputFiles([records, wishes('empty.json', [])]);
  await expect(page.getByText(/JSON 格式错误/)).toHaveCount(0);
  await expect(page.getByText(/解析失败：没有在该文件中发现可以解析的内容/)).toBeVisible();
  await expect(page.getByText(/解析成功/)).toBeVisible();
  await expect(page.getByText(/共 3 抽/)).toBeVisible();
  const analyze = page.getByRole('button', { name: '继续分析' });
  const download = page.getByRole('button', { name: '导出 Excel' });
  await expect(analyze).toBeDisabled();
  await expect(download).toBeDisabled();
  await page.getByRole('button', { name: '删除 empty.json' }).click();
  await expect(download).toBeEnabled();
  await analyze.click();
  await expect(page.getByText('钟离[1]')).toBeVisible();
});

test('追加文件解析期间不能使用之前的合并结果', async ({ page }) => {
  const input = page.locator('input[type=file]');
  await input.setInputFiles([records, allPools]);
  const result = page.getByRole('region', { name: '合并结果' });
  await expect(result).toContainText('共 9 抽');
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet('武器活动祈愿').addRows([
    ['时间', '名称'],
    ['2026-01-01 12:00:00', '弓藏'],
  ]);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/exceljs*.js', async (route) => {
    await gate;
    await route.continue();
  });
  await input.setInputFiles(await workbookFile(workbook));
  await expect(result).not.toContainText('共 9 抽');
  await expect(result.getByRole('button', { name: '导出 Excel' })).toBeDisabled();
  await expect(result.getByRole('button', { name: '继续分析' })).toBeDisabled();
  release();
  await expect(result).toContainText('共 10 抽');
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

test('导入 JSON 后刷新分析页，字体、分析图、词云和成就图片正常加载和导出', async ({ page }) => {
  await page.locator('input[type=file]').setInputFiles(records);
  await expect(page).toHaveURL('./analyze/');
  await page.reload();
  await expect(page.getByText('钟离[1]')).toBeVisible();
  const fonts = await page.evaluate(async () => (await document.fonts.load('16px HYWenHei-65W')).length);
  expect(fonts).toBeGreaterThan(0);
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

test('JSON 进入独立分析页，刷新恢复统计，清除后无法再恢复', async ({ page }) => {
  await page.locator('input[type=file]').setInputFiles(records);
  await expect(page).toHaveURL('./analyze/');
  await expect(page.getByRole('button', { name: '更新数据' })).toBeVisible();
  await expect(page.getByRole('button', { name: '导出为 Excel 文件' })).toBeVisible();
  await expect(page.getByRole('button', { name: '复制链接' })).toHaveCount(0);
  await expect(page.getByText('钟离[1]')).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL('./analyze/');
  await expect(page.getByText('钟离[1]')).toBeVisible();
  await expect(page.locator('#main-container canvas').first()).toBeVisible();
  await page.getByRole('button', { name: '清除本地数据' }).click();
  await page.getByRole('button', { name: '确认清除' }).click();
  await expect(page).toHaveURL('./');
  await page.reload();
  await expect(page.getByRole('button', { name: /点击选择抽卡记录/ })).toBeVisible();
  await expect(page.getByRole('button', { name: '继续上次分析' })).toHaveCount(0);
  await expect(page.getByText('钟离[1]')).toHaveCount(0);
});

test('没有本地记录时直接访问分析页会替换当前历史并提示导入', async ({ page, baseURL }) => {
  const before = await page.evaluate(() => history.length);
  await page.goto('./analyze/?locale=English');
  await expect(page).toHaveURL('./?locale=English');
  await expect(page.getByText(/请导入抽卡记录/)).toBeVisible();
  await expect(page.getByRole('button', { name: /点击选择抽卡记录/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /如何获取祈愿历史记录/ }))
    .toHaveAttribute('href', new URL('export.html', baseURL).href);
  expect(await page.evaluate(() => history.length)).toBe(before + 1);
});

test('分析图绘制后等到空闲才预加载其他页面，切页复用脚本和粗体字体', async ({ page }) => {
  await page.evaluate(() => {
    // 暂停空闲回调，让测试可以分别检查调度和实际下载。
    const requestIdle = window.requestIdleCallback.bind(window);
    window.requestIdleCallback = (callback) => {
      (window as any).runIdle = () => requestIdle(callback);
      return 1;
    };
    window.cancelIdleCallback = () => { delete (window as any).runIdle; };
  });
  const assets = () => page.evaluate(() => performance.getEntriesByType('resource')
    .map(({ name }) => name.match(/\/(ShowData|Timeline|HYWenHei-85W)-/)?.[1])
    .filter(Boolean).sort());
  expect(await assets()).toEqual([]);
  await page.locator('input[type=file]').setInputFiles(records);
  await expect(page.locator('#main-container canvas').first()).toBeVisible();
  await page.waitForFunction(() => !!(window as any).runIdle);
  expect(await assets()).toEqual([]);
  await page.evaluate(() => (window as any).runIdle());
  await expect.poll(assets).toEqual(['HYWenHei-85W', 'ShowData', 'Timeline']);
  await page.waitForFunction(() => document.fonts.check('16px "HYWenHei-85W"'));

  const extra: string[] = [];
  page.on('request', (request) => {
    if (['script', 'font'].includes(request.resourceType())) extra.push(request.url());
  });
  await page.getByText('时间轴', { exact: true }).click();
  await expect(page.getByText(/点击图中数据/)).toBeVisible();
  await page.getByText('原数据', { exact: true }).click();
  await expect(page.getByText('香菱', { exact: true })).toBeVisible();
  await page.getByText('成就表', { exact: true }).click();
  await expect(page.getByText('「欧皇时刻」')).toBeVisible();
  expect(extra).toEqual([]);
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

async function workbookFile(workbook: ExcelJS.Workbook) {
  return {
    name: 'wishes.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
  };
}

async function importWorkbook(page: Page, workbook: ExcelJS.Workbook) {
  await page.locator('input[type=file]').setInputFiles(await workbookFile(workbook));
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
  const input = page.locator('input[type=file]');
  await input.setInputFiles([first, second]);
  await expect(page.getByText(/共 2 抽/)).toHaveCount(2);
  await expect(page.getByText(/共 3 抽/)).toBeVisible();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 Excel' }).click();
  const buffer = await readFile(await (await download).path());
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(new Uint8Array(buffer).buffer);
  const sheet = workbook.getWorksheet('角色活动祈愿')!;
  expect(sheet.getColumn('G').values.slice(1)).toEqual(['ID', a.id, b.id, c.id]);
  expect(sheet.getCell('F4').value).toBe(3);

  // 再次合并导出的 Excel 和另一条同秒同名记录，必须能区分新旧 ID。
  await page.reload();
  await input.setInputFiles([
    { name: 'export.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer },
    wishes('more.json', [b, { ...base, id: '90071992547409923' }]),
  ]);
  await expect(page.getByText(/共 3 抽/)).toBeVisible();
  await expect(page.getByText(/共 2 抽/)).toBeVisible();
  await expect(page.getByText(/共 4 抽/)).toBeVisible();
  await page.getByRole('button', { name: '继续分析' }).click();
  await expect(page.getByText('安娜丝塔夏[3]')).toBeVisible();
  await page.getByText('成就表', { exact: true }).click();
  await expect(page.getByText('「不倒翁」')).toBeVisible();
});

test('无 ID 的旧记录按最大出现次数合并，保留同一文件内的重复物品', async ({ page }) => {
  const item = { name: '弓藏', time: '2026-02-03 10:00:00', gacha_type: '500' };
  const input = page.locator('input[type=file]');
  const legacy = new ExcelJS.Workbook();
  legacy.addWorksheet('集录祈愿').addRows([
    ['时间', '名称'],
    [item.time, item.name],
    [item.time, item.name],
    [item.time, item.name],
  ]);
  await input.setInputFiles([
    wishes('short.json', [{ ...item, id: '0' }]),
    await workbookFile(legacy),
  ]);
  await expect(page.getByText(/共 1 抽/)).toBeVisible();
  await expect(page.getByText(/已去除 1 条重复记录/)).toBeVisible();
  await input.setInputFiles(wishes('new.json', [{ ...item, id: '100' }, { ...item, id: '101' }]));
  await expect(page.getByText(/共 2 抽/)).toBeVisible();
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
  await page.locator('input[type=file]').setInputFiles([records, allPools]);
  const button = page.getByRole('button', { name: '导出 Excel' });
  await button.click();
  await expect(page.locator('.ant-message-error')).toContainText('导出失败');
  await expect(button).not.toHaveClass(/ant-btn-loading/);
  await expect(button).toBeEnabled();
});

test('Excel 写入失败后可在原页面重新导出', async ({ page }) => {
  const excelModule = page.waitForResponse('**/exceljs*.js');
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet('角色活动祈愿').addRows([
    ['时间', '名称'],
    ['2026-12-16 12:00:00', '达妮卡'],
  ]);
  await page.locator('input[type=file]').setInputFiles([await workbookFile(workbook), records]);
  await expect(page.getByText(/共 1 抽/)).toBeVisible();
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
  const button = page.getByRole('button', { name: '导出 Excel' });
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

test.describe('祈愿明细的首次 UP 标记', () => {
  test('排除全部开服四星，保留同档期的新角色和首次 UP 的常驻五星', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1500 });
    const groups: [string, string[]][] = [
      ['2020-09-28', ['安柏', '凯亚', '丽莎', '芭芭拉', '菲谢尔', '香菱', '温迪']],
      ['2020-10-21', ['行秋', '诺艾尔', '砂糖']],
      ['2020-11-12', ['北斗', '凝光', '迪奥娜']],
      ['2020-12-02', ['雷泽', '重云']],
      ['2020-12-24', ['班尼特']],
      ['2021-02-18', ['刻晴']],
      ['2022-08-25', ['提纳里']],
      ['2023-03-02', ['迪希雅']],
      ['2025-02-13', ['梦见月瑞希', '刻晴']],
    ];
    const list = groups.flatMap(([day, names]) => names.map(name => ({
      name, time: day + ' 12:00:00', gacha_type: 301,
    })));
    await page.locator('input[type=file]').setInputFiles(wishes('launch.json', list));
    await page.getByText('原数据', { exact: true }).click();
    const rows = page.locator('.ant-list-item');
    await expect(rows).toHaveCount(list.length);
    await expect(rows.filter({ has: page.locator('.debut-icon') }))
      .toContainText(['温迪', '迪奥娜', '刻晴', '提纳里', '迪希雅', '梦见月瑞希']);
    await expect(rows.locator('.debut-icon')).toHaveCount(6);
  });

  test('首期包含起止时刻，复刻、武器及未收录角色不标记，滚动和排序保留标记', async ({ page }) => {
    const list = [
      { name: '嘉明', time: '2024-01-31 05:59:59', gacha_type: 301 },
      { name: 'Gaming', time: '2024-01-31 06:00:00', gacha_type: 400 },
      { name: '未收录角色', time: '2024-02-01 12:00:00', gacha_type: 301, item_type: '角色', rank_type: 4 },
      ...Array.from({ length: 40 }, () => ({ name: '弓藏', time: '2024-02-02 12:00:00', gacha_type: 301 })),
      { name: '嘉明', time: '2024-02-20 17:59:59', gacha_type: 301 },
      { name: '嘉明', time: '2024-02-20 18:00:00', gacha_type: 400 },
      { name: '嘉明', time: '2024-07-01 12:00:00', gacha_type: 400 },
    ];
    await page.locator('input[type=file]').setInputFiles(wishes('dates.json', list));
    await page.getByText('原数据', { exact: true }).click();
    const marked = page.locator('.ant-list-item').filter({ has: page.locator('.debut-icon') });
    await expect(marked).toContainText('Gaming');
    await page.locator('#main-container').evaluate(el => el.scrollTop = el.scrollHeight);
    await expect(marked).toContainText('2024-02-20 17:59:59');
    await page.locator('.list-table-header').getByText('时间').click();
    await expect(marked).toContainText('Gaming');
    await page.getByRole('button', { name: /筛选/ }).click();
    await page.getByPlaceholder('搜索名称请输入...').fill('嘉明');
    await page.getByRole('button', { name: /确\s*认/ }).click();
    await expect(marked).toContainText('2024-02-20 17:59:59');
  });

  test('原数据和时间轴共用无标题透明原石列，窄屏与宽屏都与头像对齐', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1150 });
    const list = ['嘉明', '闲云', '纳西妲', '弓藏', '嘉明', '闲云', '嘉明'].map((name, i) => ({
      name, time: '2024-02-01 12:00:0' + i, gacha_type: [301, 400, 301, 302, 200, 500, 100][i],
    }));
    await page.locator('input[type=file]').setInputFiles(wishes('details.json', list));
    const rows = page.locator('.ant-list-item');
    const marked = rows.filter({ has: page.getByRole('img', { name: '首次 UP 期间获得' }) });
    await page.getByText('时间轴', { exact: true }).click();
    await expect(page.getByText(/点击图中数据/)).toBeVisible();
    await page.locator('#main-container canvas').first().click();
    await expect(rows).toHaveCount(7);
    await expect(marked).toHaveCount(2);
    await expect(marked).toContainText(['嘉明', '闲云']);

    await page.getByText('原数据', { exact: true }).click();
    const header = page.locator('.list-table-header > div');
    await expect(header).toHaveText(['', '时间', '', '名称', '', '类别', '星级', '保底内']);
    await expect(marked).toHaveCount(2);
    await page.getByRole('tab', { name: '武器活动祈愿' }).click();
    await expect(header.nth(2)).toHaveText('名称');
    await page.getByRole('tab', { name: '全部' }).click();
    await expect(rows).toHaveCount(7);
    await expect(marked).toHaveCount(2);
    const icon = marked.first().locator('.debut-icon');
    await expect(icon).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(icon).toHaveCSS('background-image', /primogem/);
    for (const width of [1280, 600, 375, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(header.nth(2)).toHaveCSS('width', width >= 600 ? '30px' : '24px');
      await expect(icon).toHaveCSS('width', width >= 600 ? '18px' : '16px');
      const cells = await page.locator('.list-table-row').evaluateAll(elements => elements.map(row => ({
        avatar: row.children[3].getBoundingClientRect().left,
        overflow: row.scrollWidth - row.clientWidth,
      })));
      expect(cells).toEqual(Array(8).fill({ avatar: cells[0].avatar, overflow: 0 }));
    }
  });
});

test.describe('五星角色抽取记录', () => {
  async function importHistory(page: Page, pulls: [string, string, number, number][]) {
    let id = 0;
    const list = pulls.flatMap(([day, name, pity, pool]) =>
      Array.from({ length: pity }, (_, i) => ({
        id: String(++id), time: day + ' 12:00:00', gacha_type: pool,
        name: i === pity - 1 ? name : '冷刃',
      })),
    );
    await page.locator('input[type=file]').setInputFiles(wishes('history.json', list.reverse()));
    await expect(page.getByText('抽取数目展示图')).toBeAttached();
    return page.getByRole('region', { name: '五星角色抽取记录' });
  }

  test('跨池跨期配对，按时间和同秒 ID 倒序展示，统计只含已抽到 UP 的组合', async ({ page }) => {
    const chart = await importHistory(page, [
      ['2021-02-18', '刻晴', 12, 301], // 当期 UP
      ['2024-01-15', '七七', 76, 301],
      ['2024-01-16', '莫娜', 10, 200],
      ['2024-02-04', '闲云', 63, 400],
      ['2024-02-04', '闲云', 3, 400],
      ['2024-02-05', '琴', 33, 301],
      ['2024-02-06', '冷刃', 8, 400],
    ]);
    const rows = chart.getByRole('listitem');
    await expect(rows).toHaveCount(4);
    await expect(chart.locator('dd')).toHaveText(['3次', '51.3抽', '3抽', '139抽']);
    await expect(chart.getByText('总抽数')).toHaveCount(0);
    await expect(chart.locator('.total')).toHaveText(['总 33 抽', '总 3 抽', '总 139 抽', '总 12 抽']);
    await expect(rows.first()).toContainText('等待大保底');
    await expect(rows.nth(1).getByAltText('闲云')).toBeVisible();
    await expect(rows.last().getByAltText('刻晴')).toBeVisible();
    // 首期内直接抽到和歪后抽到的闲云都标记，刻晴首次 UP 也标记。
    await expect(chart.locator('.ant-divider')).toHaveText('五星角色抽取记录');
    await expect(chart.locator('.ant-divider .debut-icon')).toHaveCount(0);
    const legend = chart.locator('ol + .legend');
    await expect(legend).toHaveText('首次 UP 期间获得');
    await expect(legend.locator('.debut-icon')).toBeVisible();
    expect(await rows.evaluateAll(items => items.map(el => !!el.querySelector('.debut-icon'))))
      .toEqual([false, true, true, true]);

    const pair = rows.nth(2);
    await expect(pair.locator('.debut-icon')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(pair.locator('.debut-icon')).toHaveCSS('background-image', /primogem/);
    await expect(pair.locator('img').first()).toHaveAttribute('alt', '七七');
    await expect(pair.locator('img').last()).toHaveAttribute('alt', '闲云');
    await expect(pair.locator('.bar')).toHaveText(['76', '63']);
    const [pending, single, both] = await chart.locator('.portraits').evaluateAll(groups =>
      groups.map(group => Array.from(group.querySelectorAll('img'), img => img.getBoundingClientRect())),
    );
    expect(pending[0].left).toBe(both[0].left);
    expect(single[0].left).toBe(both[1].left);
    const gap = both[1].left - both[0].right;
    expect(gap).toBeGreaterThan(0);
    expect(both[1].top - single[0].bottom).toBe(gap);
    const marker = await pair.locator('.debut-icon').boundingBox();
    const track = await pair.locator('.track').boundingBox();
    expect(marker!.x).toBeGreaterThan(both[1].right);
    expect(marker!.x + marker!.width).toBeLessThan(track!.x);
    await pair.hover();
    const tooltip = page.getByRole('tooltip');
    await expect(tooltip).toContainText('2024-01-15');
    await expect(tooltip).toContainText('2024-02-04');
    await expect(tooltip).not.toContainText(/首次|复刻/);
    await expect(tooltip.locator('i').first()).toHaveCSS('background-color', 'rgb(57, 141, 139)');
    await expect(tooltip.locator('i').last()).toHaveCSS('background-color', 'rgb(255, 0, 0)');
    const button = chart.getByRole('button', { name: '生成五星角色抽取记录图片' });
    const [width, height] = await exportPng(page, button, 'characterHistory.png');
    expect(width).toBeGreaterThan(800);
    expect(height).toBeGreaterThan(400);
  });

  test('按每个角色的完整卡池历史判断首期，同期复刻和账号首次获得不触发标记', async ({ page }) => {
    const chart = await importHistory(page, [
      ['2024-02-01', '纳西妲', 66, 301],
      ['2024-02-05', 'Xianyun', 37, 400],
      ['2025-03-28', '闲云', 55, 400],
      ['2025-03-29', '瓦雷莎', 42, 301],
    ]);
    const rows = chart.getByRole('listitem');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0).locator('.debut-icon')).toBeVisible();
    await expect(rows.nth(1).locator('.debut-icon')).toHaveCount(0);
    await expect(rows.nth(2).locator('.debut-icon')).toBeVisible();
    await expect(rows.nth(3).locator('.debut-icon')).toHaveCount(0);
    const starts = await chart.locator('.track').evaluateAll(els => els.map(el => el.getBoundingClientRect().left));
    expect(new Set(starts).size).toBe(1);
  });

  test('两段共享混入 25% 白色的渐变，全程黑字，累计 90 抽之后保持同一红色', async ({ page }) => {
    const chart = await importHistory(page, [
      ['2024-01-12', '琴', 45, 301],
      ['2024-01-13', '宵宫', 89, 400],
    ]);
    const track = chart.locator('.track');
    await expect(track.locator('.bar')).toHaveText(['45', '89']);
    await expect(track.locator('.bar').first()).toHaveCSS('color', 'rgb(0, 0, 0)');
    await expect(track.locator('.bar').last()).toHaveCSS('color', 'rgb(0, 0, 0)');
    await expect(track.locator('.fill')).toHaveCSS('background-image', /rgb\(98, 214, 68\).*rgb\(114, 134, 251\)/);
    const { PNG } = require('pngjs');
    const { width, data } = PNG.sync.read(await track.screenshot());
    // 从数字上方采样，检查第二段没有重启渐变，且 90 抽之后不再变色。
    function rgb(pity: number) {
      const start = (4 * width + Math.round(width * pity / 180)) * 4;
      return Array.from(data.subarray(start, start + 3));
    }
    expect(rgb(5)[1]).toBeGreaterThan(170);
    expect(rgb(69)[2]).toBeGreaterThan(230);
    expect(rgb(85)[2]).toBeLessThan(120);
    expect(rgb(92)).toEqual([255, 64, 64]);
    expect(rgb(128)).toEqual(rgb(92));
  });

  test('未知角色与缺失档期不判歪，也不跨过未知记录配对', async ({ page }) => {
    await page.locator('input[type=file]').setInputFiles(wishes('unknown.json', [
      { name: '莫娜', time: '2024-02-01 12:00:00', gacha_type: 301 },
      { name: '未收录角色', time: '2024-02-02 12:00:00', gacha_type: 400, item_type: '角色', rank_type: 5 },
      { name: '冷刃', time: '2024-02-03 12:00:00', gacha_type: 400 },
      { name: '纳西妲', time: '2024-02-03 12:01:00', gacha_type: 301 },
      { name: '钟离', time: '2099-02-04 12:00:00', gacha_type: 400 },
    ]));
    const chart = page.getByRole('region', { name: '五星角色抽取记录' });
    await expect(chart.locator('.status')).toHaveText(['UP 未知', 'UP 未知', '未配对']);
    await expect(chart.locator('.row .debut-icon')).toHaveCount(0);
    await expect(chart.locator('dd')).toHaveText(['1次', '2.0抽', '2抽', '2抽']);
  });

  test('窄屏下头像和条形对齐，极短的色条仍显示抽数，180 抽正好占满整行', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    const chart = await importHistory(page, [
      ['2024-01-12', '琴', 90, 301],
      ['2024-01-13', '宵宫', 90, 400],
      ['2024-01-14', '雷电将军', 1, 301],
      ['2024-01-15', '七七', 1, 301],
      ['2024-01-15', '宵宫', 2, 400],
    ]);
    await expect(chart.locator('.outside')).toHaveText(['1 + 2', '1']);
    const tracks = chart.locator('.track');
    const geometry = await tracks.evaluateAll(els => els.map(el => {
      const rect = el.getBoundingClientRect();
      return { left: rect.left, right: rect.right, overflow: el.scrollWidth - el.clientWidth };
    }));
    expect(geometry).toEqual(Array(3).fill({ ...geometry[0], overflow: 0 }));
    const end = await tracks.last().locator('.bar').last().evaluate(el => el.getBoundingClientRect().right);
    expect(end).toBeCloseTo(geometry[0].right, 0);
  });

  test('其他池的五星不展示在角色活动记录中', async ({ page }) => {
    const chart = await importHistory(page, [
      ['2024-01-12', '琴', 1, 200],
      ['2024-01-13', '宵宫', 1, 500],
      ['2024-01-14', '香菱', 1, 301],
    ]);
    await expect(chart).toHaveCount(0);
  });
});
