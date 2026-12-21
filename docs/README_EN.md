# Genshin Wish Analyzer

[中文](../README.md) | English

Import your Genshin Impact wish history to see your wish count, five-star pulls, and current pity for each banner. You can filter individual wishes, explore the timeline, and save charts, word clouds, and achievements as images.

## Getting started

Need a wish history file? Follow the [English guide to exporting wish history to Excel](https://gzxu.github.io/genshin-gacha-analyzer/export-en.html) in Chrome on a computer. This export method currently supports mainland China servers only.

1. Select or drop a single `.xlsx` or `.json` file onto the home page to open the analysis view.
2. To merge records from the same account, select or drop several files at once. You can mix Excel and JSON. The page shows the date range, wish count, and number of duplicates removed. Adding or removing files updates the result automatically. Remove any files that failed to parse before choosing **导出 Excel** (export to Excel) or **继续分析** (continue to analysis). Some mobile browsers may not support Excel downloads.
3. Open **成就表** (achievements) and select **生成图片** (save image). On desktop, use **编辑成就** (edit achievements) to hide entries before saving.

**Keep a copy of your files.** The app parses them in browser memory without uploading them. Reloading the page clears the records.

## Supported file formats

- **Excel (`.xlsx`)** — Wish history workbooks with a separate sheet for each banner type, including files from the guide above.
- **JSON (`.json`)** — [UIGF files](https://github.com/DGP-Studio/Snap.Genshin/wiki/StandardFormat) with wish records in a top-level `list` array. See the [JSON parser](../src/parser/source/uigf-json.ts).

The analyzer supports Chronicled Wish (500). For items missing from the catalog, it keeps the original name, uses the type and rarity from the file, and omits the icon.

Only merge files from the same account. The analyzer matches wishes by ID within each banner type and exports IDs as text in Excel. For records without IDs, it keeps the highest count of each item at each timestamp across files. This can only approximate how many identical items you pulled in the same second.

GitHub Pages serves the banner data and item icons from this site. Character portraits come from the selected official Genshin Impact website and weapon icons come from [Enka Network](https://enka.network/). Items without an icon URL have no image. The site icon uses gzxu’s GitHub avatar.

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

Open [localhost:3000](http://localhost:3000). Run `yarn build` to type-check the app and produce a static site in `build/`. Both commands use the original icon URLs. To simulate a Pages release, run `yarn downloadIcons` after `yarn build`, then `yarn preview`. The downloader writes to `build/icons/` and rewrites only the built catalog.

After updating `genshin-db`, run `yarn generateData` to refresh [public/pools-v2.js](../public/pools-v2.js) offline. The generator uses the local [character portrait list](../scripts/character-icons.json) and builds Enka URLs from the weapon icon filenames in `genshin-db`. It excludes Aether, Lumine, Manekin, and Manekina from the wish catalog in all languages.

To run the downloader and browser tests, stop the preview server, install Chromium once with `yarn playwright install chromium --only-shell`, and run `yarn test` after building.

## GitHub Pages

Set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The [workflow](../.github/workflows/main.yml) tests pull requests targeting `main` with a local PNG so the checks can run without the image hosts.

Pushes and manual runs on `main` build the site and restore PNGs from `.cache/icons/` by URL hash. The downloader fetches missing or invalid files with up to 24 concurrent requests, a 20-second timeout per request, and up to three retries. Once all PNGs pass validation, it rewrites the icon URLs to `./icons/` paths. Only a successful download and browser test run can replace the current Pages deployment.

## Roadmap

- Support more wish history file formats.
- Add more wish achievements.
- Expand language support.
