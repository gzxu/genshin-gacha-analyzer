import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173/genshin-gacha-analyzer/';

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: 'yarn preview --host 127.0.0.1 --port 4173 --strictPort --base /genshin-gacha-analyzer/',
    url: baseURL,
  },
});
