# 原神祈愿分析

中文 | [English](./docs/README_EN.md)

导入原神祈愿记录，按卡池查看抽数、五星出货记录和当前保底进度。你还可以筛选原始记录，查看时间轴，把分析图、词云和成就表保存为图片。

## 使用方法

还没有祈愿记录文件？请用电脑上的 Chrome 打开[国服云原神祈愿历史导出教程](https://gzxu.github.io/genshin-gacha-analyzer/export.html)，按步骤下载 `.xlsx` 文件。

1. 在首页选择或拖入抽卡记录文件。只导入一个 `.xlsx` 或 `.json` 文件时，解析成功后会自动打开分析图。
2. 要合并同一账号的记录，请一次选择或拖入多个文件，可以混用两种格式。页面会自动合并去重，显示时间范围、抽数和去重数量。追加或删除文件后结果会自动更新。若有文件解析失败，请先删除失败项，再点击「导出 Excel」或「继续分析」。部分手机浏览器可能不支持导出。
3. 在「成就表」中点击「生成图片」即可保存成就。电脑端还可以先点击「编辑成就」，隐藏不想展示的条目。

「原数据」的角色活动祈愿和全部页签，以及「时间轴」的每日明细中，时间与头像之间的原石表示你在该角色首次 UP 期间抽到了该角色。「分析图」下方的「五星角色抽取记录」和导出图也会显示这个标记。判断依据是已收录的国服角色活动祈愿档期。同一期抽到多次会逐次标记，复刻和开服已有的 14 名四星角色不标记。常驻五星也按首次 UP 判断，例如刻晴在首次 UP 期间抽到就会标记。

### 本地保存与继续分析

抽卡记录仅在本地浏览器中解析和保存，文件不会上传。导入新数据后将覆盖上次分析记录，你可以随时清除本地数据。**请妥善保留原始文件。**

- 在同一浏览器中刷新或重新打开[分析页](https://gzxu.github.io/genshin-gacha-analyzer/analyze/)即可恢复记录。点击「更新数据」返回首页，可查看记录摘要、继续上次分析或导入新文件。
- 浏览器的 IndexedDB 只保存最近一次进入分析的各卡池记录，不保存原始文件，也不会自动合并历史缓存。解析失败、预览合并结果或仅导出 Excel 都会保留原记录。
- 在首页和分析图上方点击「清除本地数据」并确认即可删除记录。浏览器禁用存储或写入失败时，仍可分析本次导入的数据，刷新后需要重新导入本次文件。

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
| `yarn test:gacha` | 离线测试卡池同步、历史档期恢复和数据生成 |
| `yarn test:gacha:live` | 角色池和武器池同时开放时，在临时副本中删除当期数据，联网验证恢复和重复同步 |
| `yarn test` | 运行图标下载和卡池离线测试，再用 Chromium 测试已构建的网站 |

运行 `yarn test` 前先执行 `yarn build`。首次运行还需执行 `yarn playwright install chromium --only-shell`。测试会启动自己的预览服务器，请先关闭占用 4173 端口的进程。

## 更新角色与卡池

[每周同步](.github/workflows/update-gacha.yml)定于北京时间周三 12:00 运行，也可在 **Actions → Update gacha data → Run workflow** 选择 `main` 补跑。任务读取[国服公开卡池](https://operation-webstatic.mihoyo.com/gacha_info/hk4e/cn_gf01/gacha/list.json)，无需登录或提供祈愿记录链接。

有变化时，任务对照当前提交检查历史卡池、物品和星级，再用真实图标构建并运行测试。全部通过后，机器人只将卡池快照、物品快照、角色头像列表和 `public/pools-v2.js` 直接推送到 `main`，随后触发 Pages 发布。没有变化时跳过提交和发布。

仓库规则须允许 GitHub Actions 向 `main` 直接推送。只有推送任务请求 `contents: write`。若同步期间 `main` 已更新，任务会中止，请从最新的 `main` 重新运行同步。工作流不会强制推送。

通过 `GITHUB_TOKEN` 推送不会触发另一个工作流的 `push` 事件，因此 `publish` 任务单独请求 `actions: write` 并触发 `main.yml`。若推送已成功而触发失败，可单独重试 `publish`。若构建或部署失败，请在 **Build and deploy to GitHub Pages** 中重试失败的任务。

| 命令 | 用途 |
| --- | --- |
| `yarn updateGacha --dry-run` | 联网预览本次变更和警告，保留现有数据文件 |
| `yarn updateGacha` | 更新卡池和物品快照，刷新官网头像，生成前端数据 |
| `yarn generateData` | 用本地快照、历史档期和 `genshin-db` 离线生成 [public/pools-v2.js](public/pools-v2.js) |
| `yarn updateCharacterIcons` | 从[国服官网](https://ys.mihoyo.com/main/character)刷新头像列表并生成卡池数据（默认） |
| `yarn updateCharacterIcons:os` | 从[国际服官网](https://genshin.hoyoverse.com/en/character/liyue?char=0)刷新头像列表并生成卡池数据 |

工作流把同步摘要写入 `GITHUB_STEP_SUMMARY`。本地可设置 `GACHA_REPORT_PATH` 保存 Markdown 报告。更新后检查并一起提交变动的[快照](scripts/data/)、[头像列表](scripts/character-icons.json)和生成文件。

接口只列出当前档期，漏掉的往期记录需手动补录。生成脚本保留 [public/pools.js](public/pools.js) 中的历史，追加角色和武器（302）档期，并将同期的两个角色池（301、400）合为一期。新增档期按国服时间 06:00 开始，同日换池时从 18:00 开始，结束时间统一为 17:59:59。常驻（200）和集录（500）在接口列出时归档物品清单，不参与角色 UP 判断。

新物品的类型和星级来自卡池详情，缺少译名时使用简体中文。同步沿用上次选择的头像来源，刷新失败时保留原列表。更新 `genshin-db` 后运行 `yarn generateData` 即可刷新基础物品库，所有语言均排除空、荧、奇偶·男性和奇偶·女性。

## 发布到 GitHub Pages

1. 在仓库的 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
2. 将代码推送到 `main`，或在 **Actions → Build and deploy to GitHub Pages → Run workflow** 选择 `main` 手动运行。
3. 在工作流的 `deploy` 任务中查看发布地址。此仓库的默认地址为 `https://gzxu.github.io/genshin-gacha-analyzer/`。

[发布工作流](.github/workflows/main.yml) 优先使用无背景的 `icon`（官网角色头像或 [Enka Network](https://enka.network/) 武器图标）。缺少地址、下载失败或 PNG 校验失败时，尝试官方祈愿图 `gachaIcon`（可能带背景，仅部分 UP 物品提供）。两种地址都缺失时不显示图片。有地址但均不可用时停止发布，保留线上版本。

下载器按原始 URL 在 `.cache/icons/` 缓存 PNG，最多并发 24 个请求，每次限时 20 秒，失败后最多重试 3 次。选中的图片写入 `build/icons/`，只改写 `build/pools-v2.js`。开发和普通构建直接使用远程地址，画布导出会跳过不支持跨域读取的远程祈愿图。网站图标仍使用 gzxu 的 GitHub 头像。

发往 `main` 的 Pull Request 使用本地 PNG 测试同一套下载和改写流程。只有 `main` 分支的推送或手动运行才会发布构建产物。详见 [GitHub Pages 自定义工作流文档](https://docs.github.com/zh/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。

## 后续计划

- 支持更多祈愿记录文件格式。
- 增加更多祈愿成就。
- 完善多语言支持。
