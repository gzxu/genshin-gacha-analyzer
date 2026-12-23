const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

// 只在显式执行 yarn test:gacha:live 时联网。所有生成和删除操作限于临时项目。
test('从国服 API 恢复已删除的当期角色、武器和祈愿图，再同步无变化', async t => {
  http.setGlobalProxyFromEnv?.();
  const res = await fetch('https://operation-webstatic.mihoyo.com/gacha_info/hk4e/cn_gf01/gacha/list.json',
    { signal: AbortSignal.timeout(20000) });
  assert.equal(res.status, 200);
  const active = (await res.json()).data.list.filter(p => [301, 400, 302].includes(+p.gacha_type));
  assert.ok(active.some(p => +p.gacha_type === 301) && active.some(p => +p.gacha_type === 302),
    '当前没有同时开放的角色池及武器池，无法做完整的恢复测试');

  const root = path.resolve(__dirname, '..');
  const cwd = fs.mkdtempSync(path.join(tmpdir(), 'gacha-recovery-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const file = rel => path.join(cwd, rel);
  const read = rel => fs.readFileSync(file(rel), 'utf8');
  const write = (rel, data) => fs.writeFileSync(file(rel), JSON.stringify(data, null, 2) + '\n');
  const run = command => execFileSync('yarn', [command], {
    cwd, stdio: 'inherit', env: { ...process.env, GITHUB_STEP_SUMMARY: '', GACHA_REPORT_PATH: '' },
  });
  const poolFile = 'scripts/data/gacha-pools.json';
  const itemFile = 'scripts/data/gacha-items.json';
  const output = 'public/pools-v2.js';
  const inputs = [poolFile, itemFile, 'scripts/character-icons.json'];
  const snapshots = () => [...inputs, output].map(read);
  const generated = () => {
    const window = {};
    vm.runInNewContext(read(output), { window }, { timeout: 2000 });
    return structuredClone(window);
  };
  for (const rel of [...inputs, 'public/pools.js', 'package.json', 'scripts/generateData.js',
    'scripts/updateGacha.js', 'scripts/gachaApi.js', 'scripts/updateCharacterIcons.js']) {
    fs.mkdirSync(path.dirname(file(rel)), { recursive: true });
    fs.copyFileSync(path.join(root, rel), file(rel));
  }
  fs.symlinkSync(path.join(root, 'node_modules'), file('node_modules'), 'junction');
  const ids = new Set(active.map(p => p.gacha_id));
  // 新一期尚未归档时，先在副本内建立基准。已归档的档期直接和仓库比对。
  if (active.some(p => !JSON.parse(read(poolFile)).some(saved => saved.id === p.gacha_id))) run('updateGacha');
  else run('generateData');
  const before = generated();
  const archive = JSON.parse(read(poolFile));
  const removed = archive.filter(p => ids.has(p.id));
  assert.equal(removed.length, ids.size);
  const up = new Set(removed.flatMap(p => [...p.five, ...p.four]));
  write(poolFile, archive.filter(p => !ids.has(p.id)));
  const legacy = require(file('public/pools.js'));
  const groups = ['CHARACTER_POOLS', 'WEAPON_POOLS'];
  const dates = groups.map((_, i) => new Set(removed.filter(p => (p.type === 302) === !!i).map(p => p.from)));
  for (const [i, key] of groups.entries()) legacy[key] = legacy[key].filter(p => !dates[i].has(p.from));
  // 复刻角色可能尚未收入 genshin-db，较早的档期仍需要它的名称与星级。
  const earlier = [...archive.filter(p => !ids.has(p.id)), ...Object.values(legacy).flat()];
  const needed = new Set(earlier.flatMap(p => [...p.five, ...p.four]));
  write(itemFile, JSON.parse(read(itemFile)).filter(item => !up.has(item.name) || needed.has(item.name))
    .map(item => {
      if (up.has(item.name)) delete item.gachaIcon;
      return item;
    }));
  fs.writeFileSync(file('public/pools.js'), 'module.exports = ' + JSON.stringify(legacy));
  run('generateData');
  const missing = generated();
  for (const [i, key] of groups.entries()) {
    assert.deepEqual(missing[key], before[key].filter(p => !dates[i].has(p.from)));
    assert.equal(missing[key].length, before[key].length - dates[i].size);
  }
  fs.unlinkSync(file(output));
  run('updateGacha');
  const after = generated();
  const normalize = rows => rows.map(p => ({ ...p, five: p.five.toSorted(), four: p.four.toSorted() }));
  for (const [i, key] of groups.entries()) {
    assert.deepEqual(normalize(after[key]), normalize(before[key]));
    assert.deepEqual(after[key].filter(p => !dates[i].has(p.from)), missing[key]);
    t.diagnostic(`${key} ${before[key].length} → ${missing[key].length} → ${after[key].length}`);
  }
  assert.deepEqual(JSON.parse(read(poolFile)).filter(p => ids.has(p.id)), removed);
  for (const [key, name] of Object.entries(before.LOCALES_DATA.ChineseSimplified)) {
    if (up.has(name)) assert.deepEqual(after.DATA_INFO[key], before.DATA_INFO[key]);
  }
  const restored = snapshots();
  run('updateGacha');
  assert.deepEqual(snapshots(), restored);
});
