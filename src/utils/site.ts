// 两个入口用 <base href="./"> 固定 Vite 资源的相对路径，避免 pushState 后重复加载样式。
const fromAnalyze = document.documentElement.dataset.page === 'analyze';
export const siteRoot = new URL(fromAnalyze ? '../' : './', document.baseURI);
const analyzePath = new URL('analyze/', siteRoot).pathname;

export type Page = 'load' | 'show';

export function currentPage(): Page {
  return location.pathname.replace(/index\.html$/, '') === analyzePath ? 'show' : 'load';
}

export function navigate(page: Page, replace = false) {
  const path = page === 'show' ? analyzePath : siteRoot.pathname;
  const url = path + location.search;
  if (replace) history.replaceState(null, '', url);
  else if (currentPage() !== page) history.pushState(null, '', url);
}
