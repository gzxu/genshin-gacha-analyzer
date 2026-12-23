const assert = require('node:assert/strict');
const { test } = require('node:test');
const { fetchGacha } = require('./gachaApi');

const base = 'https://operation-webstatic.mihoyo.com/gacha_info/hk4e/';
const icon = base + '_pic_source_/safe_1-2.png';
const from = '2026-12-16 07:00:00';
const to = '2027-01-05 17:59:00';
const entry = gacha_type => ({ gacha_id: `pool${gacha_type}`, gacha_type, begin_time: from, end_time: to });
const row = (item_id, item_name, rank, item_type = '角色', is_up = 0) =>
  ({ item_id, item_name, rank, item_type, is_up });
const character = {
  gacha_type: 301, title: '「<color=#35AACCFF>极夜</color>初晓时」活动祈愿',
  r5_prob_list: [row(-1, '安娜丝塔夏', 5, '角色', 1), row(-2, '琴', 5)],
  r4_prob_list: [row(-3, '砂糖', 4, '角色', 1)],
  r5_up_items: [{ item_name: '安娜丝塔夏', item_img: icon }],
  r4_up_items: [{ item_name: '砂糖' }],
};

function fixture(details, { knownItems, list, get } = {}) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    assert.equal(options.redirect, 'error');
    assert.ok(url.startsWith(base + 'cn_gf01/'));
    const path = url.slice((base + 'cn_gf01/').length);
    calls.push(path);
    const override = get?.(path, calls.length);
    if (override) return override;
    if (path === 'gacha/list.json') {
      return Response.json({ retcode: 0, data: { list: list ?? details.map(d => entry(d.gacha_type)) } });
    }
    const detail = details.find(d => path === `pool${d.gacha_type}/zh-cn.json`);
    return detail ? Response.json(detail) : new Response(null, { status: 404 });
  };
  return { calls, run: () => fetchGacha({ fetchImpl, knownItems }) };
}

test('保留双角色池及活动时间，按 UP 图片次序整理武器，常驻和集录保留完整清单', async () => {
  const other = {
    ...character, gacha_type: 400, title: '「奉星执仪」活动祈愿',
    r5_prob_list: [row(-1, '达妮卡', 5, '角色', 1)], r5_up_items: null,
  };
  const weapon = {
    title: '「神铸赋形」活动祈愿', gacha_type: 302,
    r5_prob_list: [row(-1, '春潮', 5, '武器', 1), row(-2, '银昼', 5, '武器', 1)],
    r4_prob_list: [row(-3, '雨裁', 4, '武器', 1)],
    r5_up_items: [{ item_name: '银昼', item_img: icon }, { item_name: '春潮' }],
  };
  const permanent = {
    title: '「奔行世间」常驻祈愿', gacha_type: 200, r5_up_items: null, r4_up_items: null,
    r5_prob_list: [row(-1, '琴', 5)], r4_prob_list: [row(-2, '砂糖', 4)],
    r3_prob_list: [row(-3, '弹弓', 3, '武器')],
  };
  const chronicled = {
    ...permanent, title: '「晨风」集录祈愿', gacha_type: 500,
    r5_2_prob_list: [row(-1, '琴', 5)], r5_4_prob_list: [row(-4, '银昼', 5, '武器')],
  };
  const names = ['安娜丝塔夏', '达妮卡', '琴', '砂糖', '春潮', '银昼', '雨裁', '弹弓'];
  const { calls, run } = fixture([character, other, weapon, permanent, chronicled], {
    knownItems: new Map(names.map(name => [name, {}])),
  });
  const { pools, items, warnings } = await run();
  assert.equal(calls.length, 6);
  assert.deepEqual(warnings, []);
  assert.deepEqual(pools[0], {
    id: 'pool301', type: 301, name: '极夜初晓时', from, to, five: ['安娜丝塔夏'], four: ['砂糖'], inventory: [],
  });
  assert.deepEqual(pools[1].five, ['达妮卡']);
  assert.deepEqual(pools[2].five, ['银昼', '春潮']);
  assert.deepEqual(pools[3].inventory, ['琴', '砂糖', '弹弓']);
  assert.deepEqual(pools[3].five, []);
  assert.deepEqual(pools[4].inventory, ['琴', '银昼', '砂糖', '弹弓']);
  assert.equal(items.length, names.length);
  assert.deepEqual(items.find(i => i.name === '银昼'), { name: '银昼', type: 'weapon', rarity: 5, gachaIcon: icon });
});

test('仅为新物品请求其余 12 种语言，按同池 ID 匹配乱序列表，翻译缺失时警告', async () => {
  const { calls, run } = fixture([character], {
    knownItems: new Map([['琴', {}], ['砂糖', {}]]),
    get(path) {
      if (/\/zh-cn\.json$/.test(path) || path === 'gacha/list.json' || path.endsWith('/ru-ru.json')) return;
      return Response.json({
        ...character, r5_prob_list: [row(-2, 'Jean', 5), row(-1, 'Anastasya', 5)],
      });
    },
  });
  const { items, warnings } = await run();
  assert.equal(new Set(calls).size, 14);
  assert.equal(items[0].locales.ChineseSimplified, '安娜丝塔夏');
  assert.equal(items[0].locales.English, 'Anastasya');
  assert.equal(items[0].locales.Russian, undefined);
  assert.equal(items[1].locales, undefined);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /ru-ru/);
});

test('临时请求失败会重试，国服详情缺失时终止', async () => {
  const { calls, run } = fixture([], {
    list: [entry(301)], get: (_, n) => n === 1 ? new Response(null, { status: 503 }) : null,
  });
  await assert.rejects(run, /404/);
  assert.deepEqual(calls, ['gacha/list.json', 'gacha/list.json', 'pool301/zh-cn.json']);
});

test('拒绝空列表、无效 ID 或日期、错误星级与非官方图片', async () => {
  await assert.rejects(fixture([]).run, /列表异常/);
  for (const change of [{ gacha_id: '../test' }, { end_time: '2026-02-31 00:00:00' }]) {
    await assert.rejects(fixture([character], { list: [{ ...entry(301), ...change }] }).run, /ID 或时间/);
  }
  await assert.rejects(fixture([{ ...character, r4_prob_list: [row(-3, '砂糖', 5)] }]).run, /物品数据/);
  for (const item_img of [icon.replace('.com/', '.com.example/'), base + '_pic_source_/../x.png', icon + '?foo']) {
    const r5_up_items = [{ item_name: '安娜丝塔夏', item_img }];
    await assert.rejects(fixture([{ ...character, r5_up_items }]).run, /非官方/);
  }
});
