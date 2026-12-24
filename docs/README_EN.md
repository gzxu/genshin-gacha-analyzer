# Genshin Wish Analyzer

[中文](../README.md) | English

Import your Genshin Impact wish history to see your wish count, five-star pulls, and current pity for each banner. You can filter individual wishes, explore the timeline, and save charts, word clouds, and achievements as images.

## Getting started

Need a wish history file? Follow the [English guide to exporting wish history to Excel](https://gzxu.github.io/genshin-gacha-analyzer/export-en.html) in Chrome on a computer. This export method currently supports mainland China servers only.

1. Select or drop a single `.xlsx` or `.json` file onto the home page to open the analysis view.
2. To merge records from the same account, select or drop several files at once. You can mix Excel and JSON. The page shows the date range, wish count, and number of duplicates removed. Adding or removing files updates the result automatically. Remove any files that failed to parse before choosing **导出 Excel** (export to Excel) or **继续分析** (continue to analysis). Some mobile browsers may not support Excel downloads.
3. Open **成就表** (achievements) and select **生成图片** (save image). On desktop, use **编辑成就** (edit achievements) to hide entries before saving.

A Primogem between the time and portrait marks each copy of a character pulled during their first featured Character Event Wish on the recorded mainland China schedule. Look for it under **原数据** (Character Event Wishes or All), in the daily details under **时间轴**, and in the five-star history under **分析图** and its exported image. Reruns and the 14 four-star characters available at launch are excluded. Five-star characters on the standard banner also qualify during their first featured event, including Keqing.

### Saving and resuming an analysis

The app processes and saves wish records locally in your browser. Your files are never uploaded. Starting a new analysis replaces the last saved records. **Keep a copy of your original files.**

- Refresh or reopen the [analysis page](https://gzxu.github.io/genshin-gacha-analyzer/analyze/) in the same browser to restore your records. Choose **更新数据** to return home, where you can review the summary, resume with **继续上次分析**, or import new files.
- IndexedDB stores the latest set of parsed wishes by banner. The app keeps no original files and never merges saved records into new imports automatically. Failed imports, merge previews, and Excel exports alone leave the saved analysis intact.
- To delete the saved records, select **清除本地数据** on the home page or above the charts and confirm. If browser storage is unavailable or a write fails, you can still analyze the new records until you reload or close the page.

## Supported file formats

- **Excel (`.xlsx`)** — Wish history workbooks with a separate sheet for each banner type, including files from the guide above.
- **JSON (`.json`)** — [UIGF files](https://github.com/DGP-Studio/Snap.Genshin/wiki/StandardFormat) with wish records in a top-level `list` array. See the [JSON parser](../src/parser/source/uigf-json.ts).

The analyzer supports Chronicled Wish (500). For items missing from the catalog, it keeps the original name, uses the type and rarity from the file, and omits the icon.

Only merge files from the same account. The analyzer matches wishes by ID within each banner type and exports IDs as text in Excel. For records without IDs, it keeps the highest count of each item at each timestamp across files. This can only approximate how many identical items you pulled in the same second.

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

Run `yarn test:gacha` for offline sync and recovery tests. When both character and weapon banners are active, `yarn test:gacha:live` removes them from a temporary copy, restores them through the weekly command, and checks that a second sync leaves the data unchanged.

For the full suite, stop the preview server, install Chromium once with `yarn playwright install chromium --only-shell`, and run `yarn test` after building. This runs the offline tests, icon downloader tests, and browser checks.

## Updating banners and items

The [weekly workflow](../.github/workflows/update-gacha.yml) runs on Wednesdays at 12:00 UTC+8. To retry, select `main` under **Actions → Update gacha data → Run workflow**. It reads the [public mainland China banner list](https://operation-webstatic.mihoyo.com/gacha_info/hk4e/cn_gf01/gacha/list.json) without a game account or wish history URL.

When data changes, the workflow checks banner history, items and rarities against the current commit. It builds the site and runs the tests with real icons. After all checks pass, the bot pushes only the banner and item snapshots, character portrait list and `public/pools-v2.js` directly to `main`, then triggers the Pages workflow. Unchanged data skips both the push and deployment.

Repository rules must allow GitHub Actions to push directly to `main`. Only the push job requests `contents: write`. If `main` advances during the sync, start a new run on the latest `main`. The workflow never force-pushes.

Pushes made with `GITHUB_TOKEN` do not trigger downstream `push` workflows. The separate `publish` job requests `actions: write` to dispatch `main.yml`. If dispatch fails after a successful push, retry just `publish`. For build or deployment failures, retry the failed jobs in **Build and deploy to GitHub Pages**.

| Command | Purpose |
| --- | --- |
| `yarn updateGacha --dry-run` | Fetch live data and preview changes and warnings without updating the data files. |
| `yarn updateGacha` | Refresh banner and item snapshots, update character portraits, and regenerate the catalog. |
| `yarn generateData` | Rebuild [public/pools-v2.js](../public/pools-v2.js) offline from local snapshots, historical banners, and `genshin-db`. |
| `yarn updateCharacterIcons` or `yarn updateCharacterIcons:os` | Refresh portraits from the mainland China or international site, respectively, and regenerate the catalog. |

The sync writes its summary to `GITHUB_STEP_SUMMARY` when available. Set `GACHA_REPORT_PATH` to save a Markdown copy. For local updates, review and commit the changed [snapshots](../scripts/data/), [portrait list](../scripts/character-icons.json), and generated catalog together.

The API lists current banners only. Fill in missed past periods manually. The generator groups concurrent character banners (301 and 400) and appends character and weapon (302) periods to the history in [public/pools.js](../public/pools.js). New periods start at 06:00, or 18:00 for same-day transitions, and end at 17:59:59 in mainland China time. The sync archives item lists for Standard (200) and Chronicled (500) Wishes when available and excludes them from featured character calculations.

Banner details supply new item types and rarities. Missing translations fall back to Simplified Chinese. The sync uses the last selected portrait source and keeps the previous list if the refresh fails. After upgrading `genshin-db`, run `yarn generateData` to refresh the base catalog. It excludes Aether, Lumine, Manekin, and Manekina in all languages.

## GitHub Pages

Set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The [workflow](../.github/workflows/main.yml) tests pull requests targeting `main` with a local PNG so the checks can run without the image hosts.

Pushes and manual runs on `main` build the site and cache PNGs by URL in `.cache/icons/`. The downloader prefers `icon` without a background, using official character portraits and [Enka Network](https://enka.network/) weapon icons. If the primary URL is missing or the image fails to download or validate, it tries `gachaIcon`, an official image available for some featured items that may include a background. Items without either URL have no image. If all available URLs fail, the current site stays online.

The downloader uses up to 24 concurrent requests, a 20-second timeout per request, and up to three retries. Pages serves the selected images locally. In development and regular builds, canvas exports skip remote gacha images because the image host restricts cross-origin access. The site icon uses gzxu’s GitHub avatar.

## Roadmap

- Support more wish history file formats.
- Add more wish achievements.
- Expand language support.
