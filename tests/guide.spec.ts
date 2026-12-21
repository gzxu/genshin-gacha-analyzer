import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const site = 'https://gzxu.github.io/genshin-gacha-analyzer/';
const script = 'assets/excel-from-gacha.js';

for (const english of [false, true]) {
  const file = english ? 'export-en.html' : 'export.html';
  const other = english ? 'export.html' : 'export-en.html';

  test(`${file} 与 README 对应，支持切换语言、查看源码和复制`, async ({ page, context }) => {
    const readme = await readFile(english ? 'docs/README_EN.md' : 'README.md', 'utf8');
    expect(readme).toContain(site + file);
    expect(readme).not.toMatch(/paimon[.-]moe|genshin-(?:gacha|wish)-export|bilibili/i);
    const source = await readFile(script, 'utf8');
    expect(await readFile('build/' + script, 'utf8')).toBe(source);

    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('./' + file);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', english ? 'en' : 'zh-CN');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      english ? 'How to Export Your Wish History to Excel' : '如何获取祈愿历史记录（Excel）',
    );
    await expect(
      page.getByText(
        english ? /International servers are currently unsupported/ : /暂不支持国际服/,
      ),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /云原神/ })).toHaveAttribute(
      'href',
      'https://ys.mihoyo.com/cloud/',
    );
    await expect(page.getByText('view-source:', { exact: true })).toBeVisible();

    const code = page.locator('pre code');
    await expect(code).toHaveCount(1);
    const loader = await code.innerText();
    expect(loader).toContain(site + script);
    await page.getByRole('button', { name: english ? 'Copy code' : '复制代码' }).click();
    await expect(page.getByRole('status')).toHaveText(english ? 'Copied' : '已复制');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(loader);

    await page.getByRole('button', { name: english ? 'View full script' : '查看完整脚本' }).click();
    await expect(code.nth(1)).toBeVisible();
    expect(await code.nth(1).textContent()).toBe(source);
    await page.getByRole('button', { name: english ? 'Copy full script' : '复制完整脚本' }).click();
    await expect(page.getByRole('status').last()).toHaveText(english ? 'Copied' : '已复制');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(source);
    await page.getByRole('button', { name: english ? 'Hide full script' : '收起完整脚本' }).click();
    await expect(code.nth(1)).toBeHidden();
    await expect(page.locator('script[src*="excel-from-gacha"]')).toHaveCount(0);

    await page.getByRole('link', { name: english ? '中文' : 'English' }).click();
    await expect(page).toHaveURL('./' + other);
    await page
      .getByRole('link', { name: english ? '返回首页导入文件' : /Return to the analyzer/ })
      .click();
    await expect(page).toHaveURL('./');
    await expect(page.locator('input[type=file]')).toHaveCount(1);
  });
}

test('拒绝剪贴板访问时选中代码并提示手动复制', async ({ page }) => {
  await page.goto('./export.html');
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw new DOMException('Not allowed');
    };
  });
  await page.getByRole('button', { name: '复制代码' }).click();
  await expect(page.getByRole('status')).toContainText('手动');
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(
    await page.locator('pre code').innerText(),
  );
});
