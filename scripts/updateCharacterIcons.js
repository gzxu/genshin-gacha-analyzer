const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

// 两个官网的角色页都按地区展示数据，详情频道汇总了所有地区的角色。
const sources = {
  cn: {
    endpoint: 'https://act-api-takumi-static.mihoyo.com/content_v2_user/app/16471662a82d418a/getContentList',
    params: { iAppId: '43', iChanId: '732', sLangKey: 'zh-cn' },
    domain: '.mihoyo.com',
    locale: 'ChineseSimplified',
  },
  os: {
    endpoint: 'https://sg-public-api-static.hoyoverse.com/content_v2_user/app/a1b1f9d3315447cc/getContentList',
    params: { iAppId: '32', iChanId: '407', sLangKey: 'en-us' },
    domain: '.hoyoverse.com',
    locale: 'English',
  },
};
const output = path.join(__dirname, 'character-icons.json');

async function fetchIcons({ endpoint, params, domain }) {
  const icons = new Map();
  let total;
  for (let page = 1; ; page++) {
    const url = new URL(endpoint);
    url.search = new URLSearchParams({
      ...params, iPageSize: '50', iPage: String(page), iOrder: '6',
    });
    const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`第 ${page} 页请求失败，HTTP ${response.status}`);
    const { retcode, data, message } = await response.json();
    if (retcode !== 0 || !Array.isArray(data?.list) || !data.list.length) {
      throw new Error(`第 ${page} 页未返回角色数据，${message || '请检查官网接口'}`);
    }
    total ??= data.iTotal;
    if (!Number.isSafeInteger(total) || total !== data.iTotal || icons.size + data.list.length > total) {
      throw new Error('官网返回的角色总数异常，请重新抓取');
    }

    for (const { sTitle, sExt } of data.list) {
      const name = sTitle.trim();
      // 第 0 个扩展字段是角色选择栏的头像，第 1 个是立绘。
      const icon = JSON.parse(sExt)[`${params.iChanId}_0`]?.[0]?.url;
      if (!name || icons.has(name) || !icon?.startsWith('https://') || !new URL(icon).hostname.endsWith(domain)) {
        throw new Error(`角色重复或头像地址异常，${name} ${icon}`);
      }
      icons.set(name, icon);
    }
    if (icons.size === total) return icons;
  }
}

async function main() {
  const server = process.argv[2] ?? 'cn';
  if (!Object.hasOwn(sources, server)) throw new Error('请选择 cn 或 os');
  http.setGlobalProxyFromEnv?.();
  const source = sources[server];
  const icons = await fetchIcons(source);
  if (fs.existsSync(output)) {
    const previous = JSON.parse(fs.readFileSync(output, 'utf8'));
    if (previous.locale === source.locale) {
      const missing = Object.keys(previous.icons).filter((name) => !icons.has(name));
      if (missing.length) throw new Error(`官网列表缺少已有角色，保留原文件。缺少 ${missing.join('、')}`);
    }
  }
  const snapshot = { locale: source.locale, icons: Object.fromEntries(icons) };
  fs.writeFileSync(output, JSON.stringify(snapshot, null, 2) + '\n');
  console.log(`已从原神官网（${server}）获取 ${icons.size} 个角色头像地址`);
}

main().catch((error) => {
  console.error('更新角色头像失败', error);
  process.exitCode = 1;
});
