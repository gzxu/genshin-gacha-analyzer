const assert = require('node:assert/strict');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { mergeItems, mergePools, sync } = require('./updateGacha');
const { catalog, files, generateData, manual, periods, readSnapshots } = require('./generateData');
const { verifyUpdate } = require('./verifyGachaUpdate');

const pool = (type, name, five, four) => ({
  type, name, id: 'test-' + type, five, four, inventory: [],
  from: '2090-01-01 07:00:00', to: '2090-01-21 17:59:00',
});
const pools = [
  pool(301, '角色一', ['测试甲'], ['砂糖']),
  pool(400, '角色二', ['达妮卡'], ['砂糖']),
  pool(302, '武器', ['测试乙'], ['祭礼残章']),
];

test('直推前对比已提交的历史、归档和前端物品，拒绝缺失或不匹配的数据', () => {
  const next = readSnapshots();
  const output = generateData(next);
  const previous = { ...next, output };
  verifyUpdate(previous, next, output);
  assert.throws(() => verifyUpdate(previous, { ...next, pools: [] }, output), /历史卡池被删除/);
  assert.throws(() => verifyUpdate(previous, { ...next, items: [] }, output), /归档物品被删除/);
  assert.throws(() => verifyUpdate(previous, next, output + 'extra'), /前端数据与快照不一致/);
  for (const type of ['character', 'weapon']) {
    const older = 'window.DATA_INFO = ' + JSON.stringify({ missing: { type, rarity: 4 } }) + ';';
    assert.throws(() => verifyUpdate({ ...previous, output: older }, next, output), /角色或武器缺失/);
  }
});

test('国服时间按日期标准化，双角色池按期合并，同日接档 18 点开始', () => {
  const rows = mergePools([], pools.toReversed(), []);
  const first = periods(rows, 'character', []);
  assert.deepEqual(first, [{
    name: '角色一|角色二', from: '2090-01-01 06:00:00', to: '2090-01-21 17:59:59',
    five: ['测试甲', '达妮卡'], four: ['砂糖'],
  }]);
  assert.equal(periods(rows, 'weapon', []).length, 1);
  const next = { ...pools[0], id: 'next', from: '2090-01-21 07:00:00', to: '2090-02-15 14:59:00' };
  const all = mergePools(rows, [next], []);
  assert.equal(periods(all, 'character', [])[1].from, '2090-01-21 18:00:00');
  const evening = { ...next, from: '2090-01-21 18:00:00' };
  assert.equal(mergePools([], [evening], [])[0].from, evening.from);
  assert.deepEqual(periods(rows, 'character', [evening]), [...first, evening]);
  assert.deepEqual(mergePools(all, [next], []), all);
  assert.deepEqual(periods(rows, 'character', first), first);
  assert.throws(() => periods(rows, 'character', [{ ...first[0], five: ['其他人'] }]), /档期冲突/);
  assert.throws(() => periods(rows.filter(p => p.type === 400), 'character', []), /缺少同期/);
  assert.throws(() => periods([...rows, { ...next, from: '2090-01-15 06:00:00' }], 'character', []), /重叠/);
});

test('保留下线卡池和物品，拒绝重复键、类型或星级变更、同池物品缺失', () => {
  const item = { name: '测试甲', type: 'character', rarity: 5 };
  const merge = (archive, incoming) => mergeItems(archive, incoming, new Map(), []);
  const [current, previous] = mergePools([], pools.slice(0, 2), []);
  assert.throws(() => mergePools([current, current], [], []), /卡池 ID.*重复/);
  assert.throws(() => mergePools([], [current, current], []), /卡池 ID.*重复/);
  assert.throws(() => merge([item, item], []), /物品名.*重复/);
  assert.throws(() => merge([], [item, item]), /物品名.*重复/);
  for (const change of [{ rarity: 4 }, { type: 'weapon' }]) {
    assert.throws(() => merge([item], [{ ...item, ...change }]), /类型或星级/);
  }
  const added = { name: '测试丙', type: 'weapon', rarity: 4 };
  assert.deepEqual(new Set(merge([item], [added])), new Set([item, added]));
  const more = { ...current, four: ['香菱', ...current.four] };
  assert.deepEqual(mergePools([current, previous], [more], []), [more, previous]);
  assert.throws(() => mergePools([more], [current], []), /缺少已收录物品.*香菱/);
  assert.throws(() => mergePools([current], [{ ...current, five: ['其他角色'] }], []), /缺少已收录物品.*测试甲/);
  const permanent = { ...pool(200, '常驻', [], []), inventory: ['琴', '迪卢克'] };
  assert.throws(() => mergePools([permanent], [{ ...permanent, inventory: ['琴'] }], []), /缺少已收录物品.*迪卢克/);
});

test('去掉数据库中的角色和武器，祈愿数据补齐新物品，数据库追上后只保留一个键', () => {
  const { portraits } = readSnapshots();
  const samples = ['砂糖', '祭礼残章'].map((name, i) => ({
    name, type: i ? 'weapon' : 'character', rarity: 4, gachaIcon: 'https://example.com/test.png',
    locales: { English: i ? 'Sacrificial Fragments' : 'Sucrose' },
  }));
  const partial = catalog(samples, portraits, []);
  const full = catalog(samples, portraits);
  for (const sample of samples) {
    const key = partial.byName.get(sample.name);
    assert.match(key, /^mh_\w+$/);
    assert.equal(partial.dataInfo[key].gachaIcon, sample.gachaIcon);
    assert.equal(partial.localesData.English[key], sample.locales.English);
    assert.equal(partial.localesData.Japanese[key], sample.name);
    assert.equal(full.dataInfo[key], undefined);
    assert.equal(full.dataInfo[full.byName.get(sample.name)].gachaIcon, sample.gachaIcon);
  }
  assert.throws(() => catalog([{ ...samples[0], rarity: 5 }], portraits), /星级冲突/);
  assert.throws(() => catalog([{ ...samples[1], name: '「一心传」名刀' }], portraits), /同名/);
});

function fixture(t) {
  const root = fs.mkdtempSync(path.join(tmpdir(), 'gacha-fixture-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const paths = Object.fromEntries(Object.keys(files).map(key => [key, path.join(root, key)]));
  for (const key of ['items', 'pools']) fs.writeFileSync(paths[key], '[]\n');
  fs.copyFileSync(files.portraits, paths.portraits);
  const list = pools.map(p => ({
    gacha_type: p.type, gacha_id: p.id, begin_time: p.from, end_time: p.to,
  }));
  const fetchImpl = async url => {
    if (url instanceof URL) return Response.json({ retcode: -1 }); // 官网头像不可用
    if (url.endsWith('/list.json')) return Response.json({ retcode: 0, data: { list } });
    const p = pools.find(p => url.includes('/' + p.id + '/'));
    const detail = { title: p.name, gacha_type: p.type };
    for (const rank of [4, 5]) {
      const name = (rank === 4 ? p.four : p.five)[0];
      const item_name = url.endsWith('/zh-cn.json') ? name : 'localized-' + name;
      detail[`r${rank}_prob_list`] = [{
        item_id: -rank, item_name, item_type: p.type === 302 ? '武器' : '角色', is_up: 1, rank,
      }];
      detail[`r${rank}_up_items`] = [{
        item_name, item_img: `https://operation-webstatic.mihoyo.com/gacha_info/hk4e/_pic_source_/test${rank}.png`,
      }];
    }
    return Response.json(detail);
  };
  return { paths, fetchImpl };
}

test('角色和武器 UP 的类别或星级不符时终止，保留原快照', async t => {
  const { paths, fetchImpl } = fixture(t);
  for (const [type, field, change] of [
    [301, 'r5_prob_list', { item_type: '武器' }],
    [400, 'r5_prob_list', { item_type: '武器' }],
    [302, 'r4_prob_list', { item_type: '角色' }],
    [301, 'r4_up_items', { rank: 5 }],
    [302, 'r5_up_items', { item_type_cn: '角色' }],
  ]) {
    const malformed = async url => {
      const response = await fetchImpl(url);
      if (!url.toString().endsWith(`/test-${type}/zh-cn.json`)) return response;
      const detail = await response.json();
      Object.assign(detail[field][0], change);
      return Response.json(detail);
    };
    await assert.rejects(sync({ paths, fetchImpl: malformed }), /UP 物品/);
  }
  for (const file of [paths.pools, paths.items]) assert.equal(fs.readFileSync(file, 'utf8'), '[]\n');
  assert.equal(fs.existsSync(paths.output), false);
});

test('离线恢复角色、武器、头像及星级，预览和失败均不改写文件', async t => {
  const options = fixture(t);
  const { paths } = options;
  const snapshot = () => Object.values(paths).map(file => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null);
  const empty = snapshot();
  const preview = await sync({ ...options, dryRun: true });
  assert.deepEqual(snapshot(), empty);
  assert.deepEqual(preview.changes, ['pools', 'items', 'output']);
  assert.ok(preview.report.some(line => line.includes('保留上次官网头像')));
  await sync(options);
  const before = snapshot();
  const { pools: saved, items, portraits } = readSnapshots(paths);
  const { byName, dataInfo, localesData } = catalog(items, portraits);
  for (const [name, type] of [['测试甲', 'character'], ['测试乙', 'weapon']]) {
    const key = byName.get(name);
    assert.equal(dataInfo[key].rarity, 5);
    assert.equal(dataInfo[key].type, type);
    assert.ok(dataInfo[key].gachaIcon);
    assert.equal(localesData.English[key], 'localized-' + name);
    assert.equal(periods(saved, type).length, manual[type].length + 1);
    assert.ok(before.at(-1).includes(`'${key}'`));
  }
  fs.writeFileSync(paths.pools, '[]\n');
  fs.writeFileSync(paths.items, '[]\n');
  assert.ok(!generateData(readSnapshots(paths)).includes('测试甲'));
  fs.unlinkSync(paths.output);
  await sync(options);
  assert.deepEqual(snapshot(), before);
  assert.deepEqual((await sync(options)).changes, []);
  await assert.rejects(sync({ paths, fetchImpl: async () => Response.json({ retcode: -1 }) }), /卡池列表异常/);
  assert.deepEqual(snapshot(), before);
});
