import { expect, test, type Page } from '@playwright/test';

function wishes(name: string, ...characters: string[]) {
  const list = characters.map((character, i) => ({
    name: character, time: `2024-02-0${i + 1} 12:00:00`, gacha_type: 301,
  }));
  return { name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ list })) };
}

const original = wishes('old.json', '钟离');
const replacement = wishes('new.json', '闲云');
const previous = (page: Page) => page.getByRole('region', { name: '上次分析记录' });

test.beforeEach(async ({ context }) => {
  await context.route(/^https:\/\/(?:[\w.-]+\.(?:mihoyo|hoyoverse)\.com|enka\.network)\//, route =>
    route.fulfill({ path: 'src/resource/rarity_5_background.png', headers: { 'access-control-allow-origin': '*' } }),
  );
});

async function start(page: Page, url = './') {
  await page.goto(url);
  await expect(page.getByRole('button', { name: /点击选择抽卡记录/ })).toBeEnabled();
  await page.locator('input[type=file]').setInputFiles(original);
  await expect(page.getByText('钟离[1]')).toBeVisible();
}

// 检查浏览器实际写入的记录，避免页面中的内存副本掩盖误覆盖或误删除。
function snapshot(page: Page, fault?: '版本不兼容' | '记录损坏') {
  return page.evaluate(problem => new Promise((resolve, reject) => {
    const open = indexedDB.open('genshin-gacha-analyzer');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('gacha', problem ? 'readwrite' : 'readonly');
      const store = tx.objectStore('gacha');
      const read = store.get('latest');
      read.onsuccess = () => {
        if (!problem) return;
        const cache = read.result;
        if (problem === '版本不兼容') cache.version = 999;
        else cache.data.character[0].date = NaN;
        store.put(cache, 'latest');
      };
      tx.oncomplete = () => resolve(read.result);
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  }), fault);
}

test('前进后退同步页面并保留 locale，关页后可直接打开分析地址', async ({ page, context }) => {
  const home = './?locale=ChineseSimplified';
  const analyze = './analyze/?locale=ChineseSimplified';
  await start(page, home);
  await expect(page).toHaveURL(analyze);
  await page.getByText('原数据', { exact: true }).click();
  await expect(page.getByText('钟离', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(analyze);
  await page.goBack();
  await expect(page).toHaveURL(home);
  await expect(previous(page)).toContainText('2024-02-01');
  await page.goForward();
  await expect(page).toHaveURL(analyze);
  await expect(page.getByText('钟离[1]')).toBeVisible();
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto(analyze);
  await expect(reopened.getByText('钟离[1]')).toBeVisible();
  await reopened.getByRole('button', { name: '更新数据' }).click();
  await expect(reopened).toHaveURL(home);
  await reopened.getByRole('button', { name: '继续上次分析' }).click();
  await expect(reopened).toHaveURL(analyze);
  await expect(reopened.getByText('钟离[1]')).toBeVisible();
});

test('失败、预览和单独导出保留旧记录，继续分析才用去重结果替换', async ({ page }) => {
  await start(page);
  const saved = await snapshot(page);
  expect(saved).toMatchObject({ version: 1, updatedAt: expect.any(Number), data: { character: [{ name: '钟离' }] } });
  expect(saved).not.toHaveProperty('data.all');
  await page.getByRole('button', { name: '更新数据' }).click();
  const input = page.locator('input[type=file]');
  await input.setInputFiles({ ...replacement, buffer: Buffer.from('{') });
  await expect(page.getByText(/JSON 格式错误/)).toBeVisible();
  expect(await snapshot(page)).toEqual(saved);
  await input.setInputFiles([replacement, wishes('more.json', '闲云', '嘉明')]);
  const result = page.getByRole('region', { name: '合并结果' });
  await expect(result).toContainText('已去除 1 条重复记录');
  expect(await snapshot(page)).toEqual(saved);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 Excel' }).click();
  await download;
  expect(await snapshot(page)).toEqual(saved);
  await result.getByRole('button', { name: '继续分析' }).click();
  await expect(page.getByText('闲云[1]')).toBeVisible();
  await expect(page.getByText('钟离[1]')).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('闲云[1]')).toBeVisible();
  await page.getByRole('button', { name: '更新数据' }).click();
  await expect(previous(page)).toContainText(/2024-02-01.*2024-02-02.*共\s*2\s*抽/s);
});

test('首页清除需要确认，取消保留记录，确认后刷新无法恢复', async ({ page }) => {
  await start(page);
  await page.goto('./');
  const clear = previous(page).getByRole('button', { name: '清除本地数据' });
  await clear.click();
  await page.getByRole('button', { name: /取\s*消/ }).click();
  await page.reload();
  await clear.click();
  await page.getByRole('button', { name: '确认清除' }).click();
  await expect(previous(page)).toHaveCount(0);
  expect(await snapshot(page)).toBeUndefined();
  await page.goto('./analyze/');
  await expect(page).toHaveURL('./');
  await expect(previous(page)).toHaveCount(0);
});

for (const fault of ['版本不兼容', '记录损坏'] as const) {
  test(`缓存${fault}时返回首页并提示重新导入`, async ({ page }) => {
    await start(page);
    await snapshot(page, fault);
    await page.reload();
    await expect(page).toHaveURL('./');
    await expect(page.getByText(/重新导入/).first()).toBeVisible();
    await expect(page.getByRole('button', { name: '继续上次分析' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /点击选择抽卡记录/ })).toBeEnabled();
  });
}

test('IndexedDB 不可用时仍能在内存中分析', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get() { throw new DOMException('存储不可用', 'SecurityError'); },
    });
  });
  await start(page);
  await expect(page).toHaveURL('./analyze/');
  await expect(page.getByText(/无法保存/).first()).toBeVisible();
  await page.getByText('原数据', { exact: true }).click();
  await expect(page.getByText('钟离', { exact: true })).toBeVisible();
});

test('写入失败时可分析新记录，刷新后仍能恢复上次成功保存的数据', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: '更新数据' }).click();
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => { throw new DOMException('存储空间不足', 'QuotaExceededError'); };
  });
  await page.locator('input[type=file]').setInputFiles(replacement);
  await expect(page.getByText(/无法保存/).first()).toBeVisible();
  await expect(page.getByText('闲云[1]')).toBeVisible();
  await page.reload();
  await expect(page.getByText('钟离[1]')).toBeVisible();
});

test('清除失败时保留分析页和已保存的数据', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    IDBObjectStore.prototype.delete = () => { throw new DOMException('禁止删除', 'SecurityError'); };
  });
  await page.getByRole('button', { name: '清除本地数据' }).click();
  await page.getByRole('button', { name: '确认清除' }).click();
  await expect(page.getByText(/清除失败/).first()).toBeVisible();
  await expect(page).toHaveURL('./analyze/');
  await expect(page.getByText('钟离[1]')).toBeVisible();
  await page.reload();
  await expect(page.getByText('钟离[1]')).toBeVisible();
});
