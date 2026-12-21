# 原神祈愿分析

中文 | [English](./docs/README_EN.md)

导入原神祈愿记录，按卡池查看抽数、五星出货记录和当前保底进度。你还可以筛选原始记录，查看时间轴，把分析图、词云和成就表保存为图片。

## 使用方法

还没有祈愿记录文件？请用电脑上的 Chrome 打开[国服云原神祈愿历史导出教程](https://gzxu.github.io/genshin-gacha-analyzer/export.html)，按步骤下载 `.xlsx` 文件。

1. 在首页选择或拖入抽卡记录文件。只导入一个 `.xlsx` 或 `.json` 文件时，解析成功后会自动打开分析图。
2. 要合并同一账号的记录，请一次选择或拖入多个文件，可以混用两种格式。页面会自动合并去重，显示时间范围、抽数和去重数量。追加或删除文件后结果会自动更新。若有文件解析失败，请先删除失败项，再点击「导出 Excel」或「继续分析」。部分手机浏览器可能不支持导出。
3. 在「成就表」中点击「生成图片」即可保存成就。电脑端还可以先点击「编辑成就」，隐藏不想展示的条目。

**请保留原始文件。** 祈愿记录只在浏览器内存中解析，文件不会上传。刷新页面后需要重新导入。

## 支持的文件格式

- **Excel（`.xlsx`）** 支持按卡池分表的祈愿记录，包括本教程导出的文件。
- **JSON（`.json`）** 支持在顶层 `list` 数组中保存祈愿记录的 [UIGF 文件](https://github.com/DGP-Studio/Snap.Genshin/wiki/StandardFormat)。详见 [JSON 解析代码](./src/parser/source/uigf-json.ts)。

支持集录祈愿（500）。未收录的角色和武器保留原名，按文件中的类别和星级统计，不显示图标。

合并时请使用同一账号的记录。各卡池优先按祈愿 ID 去重，导出的 Excel 会将 ID 保存为文本。缺少 ID 时，按时间和物品匹配，保留各文件中最多的重复次数。这种情况下无法精确区分同一秒内的同名记录。

## 示例截图

![各卡池的抽数、星级分布与五星历史记录](./docs/charts.png)

![角色与武器词云](./docs/wordcloud.png)

![祈愿成就表](./docs/achievements.png)

![每日祈愿次数时间轴](./docs/timeline.png)

## 本地开发

使用 [Node.js 24](https://nodejs.org/) 和 Yarn 1.22.22。使用 nvm 时，在仓库根目录运行 `nvm use` 即可切换到 [.nvmrc](.nvmrc) 指定的版本。

```bash
corepack enable
yarn install --frozen-lockfile
yarn start
```

打开 [localhost:3000](http://localhost:3000)。开发和构建命令会自动生成 WOFF2 字体。

| 命令 | 用途 |
| --- | --- |
| `yarn typecheck` | 运行 TypeScript 类型检查 |
| `yarn build` | 通过类型检查后使用 Vite 生成静态文件到 `build/` |
| `yarn downloadIcons` | 在 `yarn build` 后预下载图标并改写构建产物，模拟 Pages 发布 |
| `yarn preview` | 在 [localhost:4173](http://localhost:4173) 预览已构建的网站 |
| `yarn test` | 测试图标下载脚本，再用 Chromium 在仓库子路径下测试已构建的网站 |

运行测试前先执行 `yarn build`。首次运行还需执行 `yarn playwright install chromium --only-shell`。测试会启动自己的预览服务器，请先关闭占用 4173 端口的进程。

## 更新角色与卡池

编辑 [public/pools.js](public/pools.js) 更新卡池记录。新增角色时同步更新 `genshin-db`，它提供角色名称、星级和武器数据。

| 命令 | 用途 |
| --- | --- |
| `yarn generateData` | 使用本地[角色头像列表](scripts/character-icons.json)和 `genshin-db` 的武器图标文件名离线生成卡池数据 |
| `yarn updateCharacterIcons` | 从[国服官网](https://ys.mihoyo.com/main/character)刷新头像列表并生成卡池数据（默认） |
| `yarn updateCharacterIcons:os` | 从[国际服官网](https://genshin.hoyoverse.com/en/character/liyue?char=0)刷新头像列表并生成卡池数据 |

每次刷新只请求所选官网。脚本分页获取角色名和头像地址，覆盖本地列表。后续离线生成沿用上次选择的来源，官网未收录的角色不设置头像。检查并提交 [public/pools-v2.js](public/pools-v2.js) 和有变动的头像列表。

生成脚本会从所有语言的祈愿物品库中排除空、荧、奇偶·男性和奇偶·女性。角色头像来自所选官网，武器图标来自 [Enka Network](https://enka.network/)。更新 `genshin-db` 后运行 `yarn generateData` 即可刷新武器图标地址。

开发服务器和普通构建直接使用原始地址。Pages 发布版从本站的 `./icons/` 加载角色和武器图标。未配置图标的物品仍不显示图片，网站图标仍使用 gzxu 的 GitHub 头像。

## 发布到 GitHub Pages

1. 在仓库的 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
2. 将代码推送到 `main`，或在 **Actions → Build and deploy to GitHub Pages → Run workflow** 选择 `main` 手动运行。
3. 在工作流的 `deploy` 任务中查看发布地址。此仓库的默认地址为 `https://gzxu.github.io/genshin-gacha-analyzer/`。

[工作流](.github/workflows/main.yml) 在构建后恢复 `.cache/icons/` 中按原始 URL 缓存的 PNG，以最多 24 个并发请求补齐缺少或损坏的图片。每次请求限时 20 秒，失败后最多重试 3 次。所有图标通过校验后才会改写 `build/pools-v2.js` 并运行浏览器测试。下载或测试失败时保留线上版本。

发往 `main` 的 Pull Request 使用本地 PNG 测试同一套下载和改写流程。只有 `main` 分支的推送或手动运行才会发布构建产物。详见 [GitHub Pages 自定义工作流文档](https://docs.github.com/zh/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。

## 后续计划

- 支持更多祈愿记录文件格式。
- 增加更多祈愿成就。
- 完善多语言支持。
