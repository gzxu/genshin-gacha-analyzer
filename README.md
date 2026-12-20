# 原神祈愿分析

中文 | [English](./docs/README_EN.md)

导入原神祈愿记录，按卡池查看抽数、五星出货记录和当前保底进度。你还可以筛选原始记录，查看时间轴，把分析图、词云和成就表保存为图片。

## 使用方法

1. 在首页选择或拖入一个 `.xlsx` 或 `.json` 文件。导入后会自动打开分析图。
2. 如果记录分散在多个文件中，点击「合并多个抽卡记录文件」，导入文件后点击「合并生成新文件」。合并结果可以直接分析，也可以导出为 Excel。
3. 在「成就表」中点击「生成图片」即可保存成就。电脑端还可以先点击「编辑成就」，隐藏不想展示的条目。

**请保留原始文件。** 祈愿记录只在浏览器内存中解析，文件不会上传。刷新页面后需要重新导入。

## 支持的文件格式

- **Excel（`.xlsx`）** 支持常见的中文祈愿记录表和 [Paimon.moe](https://paimon.moe/) 导出表。可参考 [Paimon.moe 解析代码](./src/parser/source/paimon-moe.ts)。
- **JSON（`.json`）** 支持在顶层 `list` 数组中保存祈愿记录的 [UIGF 文件](https://github.com/DGP-Studio/Snap.Genshin/wiki/StandardFormat)。详见 [JSON 解析代码](./src/parser/source/uigf-json.ts)。

支持集录祈愿（500）。未收录的角色和武器保留原名，按文件中的类别和星级统计，不显示图标。

合并时请使用同一账号的记录。各卡池优先按祈愿 ID 去重，导出的 Excel 会将 ID 保存为文本。缺少 ID 时，按时间和物品匹配，保留各文件中最多的重复次数。这种情况下无法精确区分同一秒内的同名记录。

还没有记录文件时，电脑端可参考 [genshin-gacha-export](https://github.com/sunfkny/genshin-gacha-export) 或 [genshin-wish-export](https://github.com/biuuu/genshin-wish-export)。安卓端可参考 [B 站导出教程](https://www.bilibili.com/video/BV1nf4y1x7y7/)，部分机型可能不支持。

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
| `yarn preview` | 在 [localhost:4173](http://localhost:4173) 预览已构建的网站 |
| `yarn test` | 用 Chromium 在仓库子路径下测试已构建的网站 |

运行测试前先执行 `yarn build`。首次运行还需执行 `yarn playwright install chromium --only-shell`。测试会启动自己的预览服务器，请先关闭占用 4173 端口的进程。

## 更新角色与卡池

编辑 [public/pools.js](public/pools.js) 更新卡池记录。新增角色时同步更新 `genshin-db`，它提供角色名称、星级和武器数据。

| 命令 | 用途 |
| --- | --- |
| `yarn generateData` | 使用本地[角色头像列表](scripts/character-icons.json)离线生成卡池数据 |
| `yarn updateCharacterIcons` | 从[国服官网](https://ys.mihoyo.com/main/character)刷新头像列表并生成卡池数据（默认） |
| `yarn updateCharacterIcons:os` | 从[国际服官网](https://genshin.hoyoverse.com/en/character/liyue?char=0)刷新头像列表并生成卡池数据 |

每次刷新只请求所选官网。脚本分页获取角色名和头像地址，覆盖本地列表。后续离线生成沿用上次选择的来源，官网未收录的角色不设置头像。检查并提交 [public/pools-v2.js](public/pools-v2.js) 和有变动的头像列表。

页面从本站加载卡池脚本，从所选官网的图片服务加载角色头像。武器图标仍使用 `genshin-db` 提供的地址，网站图标使用 gzxu 的 GitHub 头像。

## 发布到 GitHub Pages

1. 在仓库的 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
2. 将代码推送到 `main`，或在 **Actions → Build and deploy to GitHub Pages → Run workflow** 选择 `main` 手动运行。
3. 在工作流的 `deploy` 任务中查看发布地址。此仓库的默认地址为 `https://gzxu.github.io/genshin-gacha-analyzer/`。

[工作流](.github/workflows/main.yml) 会对发往 `main` 的 Pull Request 执行构建和浏览器测试。只有 `main` 分支的推送或手动运行才会发布构建产物，无需维护 `gh-pages` 分支。详见 [GitHub Pages 自定义工作流文档](https://docs.github.com/zh/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。

## 后续计划

- 支持更多祈愿记录文件格式。
- 增加更多祈愿成就。
- 完善多语言支持。
