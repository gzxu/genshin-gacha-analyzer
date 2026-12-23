const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { files, generateData, readSnapshots } = require('./generateData');

// 只比较提交中的数据与候选文件，避免将接口返回的当期清单误当成完整历史。
function verifyUpdate(previous, next, output) {
  const ids = new Set(next.pools.map(pool => pool.id));
  const names = new Set(next.items.map(item => item.name));
  for (const { id } of previous.pools) {
    if (!ids.has(id)) throw new Error(`历史卡池被删除，${id}`);
  }
  for (const { name } of previous.items) {
    if (!names.has(name)) throw new Error(`归档物品被删除，${name}`);
  }

  if (output !== generateData(next)) throw new Error('前端数据与快照不一致');
  // 物品库还包括历史卡池之外的角色和武器。只读 JSON，不执行生成的 JS。
  const info = source => {
    const match = source.match(/^window\.DATA_INFO\s*=\s*(\{[\s\S]*\});\s*$/m);
    if (!match) throw new Error('未找到完整的前端物品库');
    return JSON.parse(match[1]);
  };
  const current = info(output);
  for (const [key, { type, rarity }] of Object.entries(info(previous.output))) {
    if (current[key]?.type !== type || current[key]?.rarity !== rarity) {
      throw new Error(`角色或武器缺失、类别或星级变化，${key}`);
    }
  }
}

module.exports = { verifyUpdate };

if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const readHead = file => execFileSync('git', ['show', 'HEAD:' + path.relative(root, file)], {
    cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
  });
  verifyUpdate({
    pools: JSON.parse(readHead(files.pools)),
    items: JSON.parse(readHead(files.items)),
    output: readHead(files.output),
  }, readSnapshots(), fs.readFileSync(files.output, 'utf8'));
}
