const { readFileSync } = require('node:fs');
const { downloadIcons } = require('../scripts/downloadIcons');

// Pull Request 使用本地图片走完整重写流程，测试缓存和发布缓存隔离。
const png = readFileSync('src/resource/rarity_5_background.png');
downloadIcons({
  cacheDir: 'test-results/icon-cache',
  fetchIcon: async () => new Response(png),
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
