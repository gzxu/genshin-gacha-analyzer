// 在原神祈愿记录页面的 Chrome 控制台中运行。请勿分享带鉴权参数的页面链接。
(async function () {
  'use strict';

  const config = {
    api: 'https://public-operation-hk4e.mihoyo.com/gacha_info/api/',
    excelUrl: 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js',
    integrity: 'sha384-Pqp51FUN2/qzfxZxBCtF0stpc9ONI6MYZpVqmo8m20SoaQCzf+arZvACkLkirlPz',
    pageSize: 20,
    interval: 500,
    timeout: 15000,
    retryDelays: [1000, 2000, 4000],
  };

  // 只在控制台显示脚本自己生成的错误，避免泄露请求地址或鉴权参数。
  class ExportError extends Error {}
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function loadExcelJS() {
    const selector = `script[src="${config.excelUrl}"][integrity="${config.integrity}"]`;
    if (document.querySelector(selector) && window.ExcelJS?.Workbook) return window.ExcelJS;

    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(fail, config.timeout);
      function fail() {
        clearTimeout(timer);
        script.remove();
        reject(new ExportError('ExcelJS 加载失败，请检查网络或页面的脚本加载限制。'));
      }
      script.src = config.excelUrl;
      script.integrity = config.integrity;
      script.crossOrigin = 'anonymous';
      script.referrerPolicy = 'no-referrer';
      script.onerror = fail;
      script.onload = () => {
        if (!window.ExcelJS?.Workbook) return fail();
        clearTimeout(timer);
        resolve(window.ExcelJS);
      };
      document.head.append(script);
    });
  }

  function getParams() {
    let search = window.location.search;
    try {
      search = window.parent.location.search || search;
    } catch {
      // 跨域 iframe 无法读取父页面，使用当前页面的参数。
    }
    const params = new URLSearchParams(search);
    for (const key of [...params.keys()]) {
      if (['lang', 'gacha_type', 'page', 'size', 'end_id'].includes(key.toLowerCase())) {
        params.delete(key);
      }
    }
    params.set('lang', 'zh-cn');
    return params;
  }

  async function request(path, params, label) {
    const url = new URL(path, config.api);
    url.search = params.toString();
    for (let attempt = 0; ; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.timeout);
      let reason;
      try {
        const response = await fetch(url, { signal: controller.signal, referrerPolicy: 'no-referrer' });
        const body = response.ok ? await response.json() : null;
        const code = body?.retcode;
        if (code === 0) return body.data;

        if ([401, 403].includes(response.status) || [-100, -101].includes(code) || /authkey/i.test(body?.message)) {
          throw new ExportError(`${label}鉴权失败，请从游戏重新打开祈愿记录页面。`);
        }
        if (response.status === 429 || code === -110 || /too frequent|too many requests|频繁/i.test(body?.message)) {
          reason = '请求过于频繁';
        } else if (response.status === 408 || response.status >= 500) {
          reason = `HTTP ${response.status}`;
        } else if (!response.ok) {
          throw new ExportError(`${label}请求失败（HTTP ${response.status}）。`);
        } else if (Number.isInteger(code)) {
          throw new ExportError(`${label}接口报错（返回码 ${code}）。`);
        } else {
          throw new ExportError(`${label}响应格式异常。`);
        }
      } catch (error) {
        if (error instanceof ExportError) throw error;
        if (error instanceof SyntaxError) throw new ExportError(`${label}未返回有效的 JSON 数据。`);
        reason = controller.signal.aborted ? '请求超时' : '网络异常';
      } finally {
        clearTimeout(timer);
      }

      const delay = config.retryDelays[attempt];
      if (!delay) throw new ExportError(`${label}${reason}，重试后仍失败，请稍后再试。`);
      console.warn(`${label}${reason}，${delay / 1000} 秒后进行第 ${attempt + 1} 次重试。`);
      await sleep(delay);
    }
  }

  async function getGachaLogs(baseParams, key, label) {
    const params = new URLSearchParams(baseParams);
    params.set('gacha_type', key);
    params.set('size', config.pageSize);
    const seen = new Set();
    const records = [];
    let endId = '0';

    for (let page = 1; ; page++) {
      const pageLabel = `${label} 第 ${page} 页`;
      params.set('page', page);
      params.set('end_id', endId);
      await sleep(config.interval);
      const data = await request('getGachaLog', params, pageLabel);
      const list = data?.list;
      if (!Array.isArray(list)) throw new ExportError(`${pageLabel}缺少记录列表。`);
      if (!list.length) return records;

      // 长 ID 保留为字符串。同秒同名的记录仍可能是不同的抽卡。
      const nextId = String(list.at(-1)?.id);
      if (nextId === '0' || seen.has(nextId)) {
        throw new ExportError(`${pageLabel}分页游标重复，无法确认剩余记录。`);
      }
      for (const item of list) {
        const id = item?.id;
        if (!(typeof id === 'string' && id.trim()) && !Number.isSafeInteger(id)) {
          throw new ExportError(`${pageLabel}缺少有效的记录 ID。`);
        }
        if (seen.has(String(id))) continue;
        if (![item.time, item.name, item.item_type].every((value) => typeof value === 'string' && value)
          || ![3, 4, 5].includes(Number(item.rank_type))) {
          throw new ExportError(`${pageLabel}的记录字段异常。`);
        }
        seen.add(String(id));
        records.push(item);
      }
      endId = nextId;
      console.log(`${pageLabel}，已获取 ${records.length} 抽`);
    }
  }

  const columns = [
    { header: '时间', key: 'time', width: 24 },
    { header: '名称', key: 'name', width: 14 },
    { header: '类别', key: 'type', width: 8 },
    { header: '星级', key: 'rank', width: 8 },
    { header: '总次数', key: 'idx', width: 8 },
    { header: '保底内', key: 'pdx', width: 8 },
    { header: 'ID', key: 'id', width: 24 },
  ];
  const edge = { style: 'thin', color: { argb: 'ffc4c2bf' } };
  const border = { top: edge, left: edge, bottom: edge, right: edge };
  function makeStyle(color, bold, background = 'ffebebeb') {
    return {
      border,
      fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: background } },
      font: { name: '微软雅黑', color: { argb: color }, bold },
    };
  }
  const styles = {
    header: makeStyle('ff757575', true, 'ffdbd7d3'),
    3: makeStyle('ff8e8e8e', false),
    4: makeStyle('ffa256e1', true),
    5: makeStyle('ffbd6932', true),
  };

  function addSheet(workbook, name, records) {
    const sheet = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    sheet.columns = columns;
    sheet.getRow(1).eachCell((cell) => { cell.style = styles.header; });

    // 沿用旧版的倒序翻转，保留同一秒内的抽卡顺序。每张表独立计数。
    let pity = 0;
    records.reverse().forEach((item, index) => {
      const rank = Number(item.rank_type);
      pity++;
      const row = sheet.addRow([item.time, item.name, item.item_type, rank, index + 1, pity, String(item.id)]);
      row.eachCell((cell) => { cell.style = styles[rank]; });
      if (rank === 5) pity = 0;
    });
  }

  function download(buffer) {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(pad).join('');
    const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map(pad).join('');
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    try {
      link.href = url;
      link.download = `原神抽卡记录导出_${date}_${time}.xlsx`;
      link.click();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
  }

  const running = Symbol.for('genshin-gacha-analyzer.exporting');
  if (window[running]) {
    console.warn('正在导出祈愿记录，请勿重复运行。');
    return;
  }
  window[running] = true;
  const start = Date.now();
  try {
    console.log('正在加载 ExcelJS…');
    const ExcelJS = await loadExcelJS();
    const params = getParams();
    const data = await request('getConfigList', params, '获取卡池列表');
    const types = data?.gacha_type_list;
    if (!Array.isArray(types) || !types.length || types.some((type) => !type?.key || !type.name)) {
      throw new ExportError('卡池列表为空或格式异常，请重新打开祈愿记录页面。');
    }

    // 官方记录页用 500 一起查询集录与溯光。配置可能漏掉它，表名沿用分析器识别的「集录祈愿」。
    const pools = new Map(types.map(({ key, name }) => [String(key), name]));
    if (!pools.has('500')) {
      console.warn('卡池列表未包含集录祈愿（500），将直接查询该卡池。');
    }
    pools.set('500', '集录祈愿');

    const workbook = new ExcelJS.Workbook();
    let total = 0;
    let index = 0;
    for (const [key, name] of pools) {
      const label = `[${++index}/${pools.size}] ${name}${key === '500' ? '（500，含溯光祈愿）' : ''}`;
      const records = await getGachaLogs(params, key, label);
      addSheet(workbook, name, records);
      total += records.length;
      console.log(`${label} 完成，共 ${records.length} 抽`);
    }

    console.log(`共获取 ${total} 抽，正在生成 Excel…`);
    download(await workbook.xlsx.writeBuffer());
    console.log(`已触发下载，耗时 ${((Date.now() - start) / 1000).toFixed(1)} 秒。`);
  } catch (error) {
    const message = error instanceof ExportError ? error.message : '生成或下载 Excel 时出现异常。';
    console.error(`导出失败：${message}`);
  } finally {
    delete window[running];
  }
})();
