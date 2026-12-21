const fs = require('node:fs');
const subsetFont = require('subset-font');

// 保留页面文字、卡池名称和常用符号，避免把完整的中文字体打进静态站点。
async function compressFonts() {
  const chars = new Set();
  const inputs = ['src/**/*.{ts,tsx}', 'public/pools-v2.js', '*.html', 'assets/excel-from-gacha.js'];
  for (const file of fs.globSync(inputs)) {
    const source = fs.readFileSync(file, 'utf8').replace(/\\u([\da-f]{4})/gi, (_, code) =>
      String.fromCharCode(parseInt(code, 16)),
    );
    for (const char of source) chars.add(char);
  }
  const text = Array.from(chars).join('');
  fs.mkdirSync('src/font', { recursive: true });
  for (const family of ['HYWenHei-65W', 'HYWenHei-85W']) {
    const font = fs.readFileSync(`src/resource/${family}.ttf`);
    const woff = await subsetFont(font, text, { targetFormat: 'woff2' });
    fs.writeFileSync(`src/font/${family}.woff2`, woff);
  }
}

compressFonts().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
