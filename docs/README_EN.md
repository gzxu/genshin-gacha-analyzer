# Genshin Wish Analyzer

[中文](../README.md) | English

Import your Genshin Impact wish history to see your wish count, five-star pulls, and current pity for each banner. You can filter individual wishes, explore the timeline, and save charts, word clouds, and achievements as images.

## Getting started

1. Select or drop a single `.xlsx` or `.json` file onto the home page to open the analysis view.
2. To combine several files, choose **合并多个抽卡记录文件** (merge wish files), import the files, and select **合并生成新文件** (merge). You can analyze the result directly or export it to Excel.
3. Open **成就表** (achievements) and select **生成图片** (save image). On desktop, use **编辑成就** (edit achievements) to hide entries before saving.

**Keep a copy of your files.** The app parses them in browser memory without uploading them. Reloading the page clears the records.

## Supported file formats

- **Excel (`.xlsx`)** — Common Chinese wish history spreadsheets and [Paimon.moe](https://paimon.moe/) exports. See the [Paimon.moe parser](../src/parser/source/paimon-moe.ts).
- **JSON (`.json`)** — [UIGF files](https://github.com/DGP-Studio/Snap.Genshin/wiki/StandardFormat) with wish records in a top-level `list` array. See the [JSON parser](../src/parser/source/uigf-json.ts).

The analyzer supports Chronicled Wish (500). For items missing from the catalog, it keeps the original name, uses the type and rarity from the file, and omits the icon.

Only merge files from the same account. The analyzer matches wishes by ID within each banner type and exports IDs as text in Excel. For records without IDs, it keeps the highest count of each item at each timestamp across files. This can only approximate how many identical items you pulled in the same second.

The banner data loads from this site. Item icons load from miHoYo, and the site icon uses gzxu’s avatar from GitHub.

To export your wish history on PC, see [genshin-gacha-export](https://github.com/sunfkny/genshin-gacha-export) or [genshin-wish-export](https://github.com/biuuu/genshin-wish-export).

## Screenshots

![Wish counts, rarity distribution, and five-star pulls by banner](./charts_en.png)

![Character and weapon word clouds](./wordcloud_en.png)

![Wish achievements](./achievements_en.png)

![Daily wish counts over time](./timeline_en.png)

## Development

Use Node.js 24 and Yarn 1.22.22. Run these commands from the repository root.

```bash
corepack enable
yarn install --frozen-lockfile
yarn start
```

Open [localhost:3000](http://localhost:3000). Run `yarn build` to type-check the app and produce a static site in `build/`. Use `yarn preview` to serve that directory. To run the browser tests, stop the preview server, install Chromium once with `yarn playwright install chromium --only-shell`, and run `yarn test`.

## GitHub Pages

Set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The [workflow](../.github/workflows/main.yml) builds and tests pull requests targeting `main`. Pushes and manual runs on `main` also publish the tested site directly to Pages.

## Roadmap

- Support more wish history file formats.
- Add more wish achievements.
- Expand language support.
