import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const exportFile = 'assets/excel-from-gacha.js';
const exportScript = readFileSync(new URL(exportFile, import.meta.url));
const integrity = 'sha384-' + createHash('sha384').update(exportScript).digest('base64');

export default defineConfig({
  base: './',
  define: { __EXPORT_INTEGRITY__: JSON.stringify(integrity) },
  plugins: [
    react({ jsxImportSource: '@emotion/react' }),
    {
      name: 'publish-export-script',
      apply: 'build',
      buildStart() {
        // Keep the console script byte-for-byte identical to the source shown in the guide.
        this.emitFile({ type: 'asset', fileName: exportFile, source: exportScript });
      },
    },
  ],
  resolve: { tsconfigPaths: true },
  server: { port: 3000 },
  build: {
    outDir: 'build',
    rolldownOptions: { input: ['index.html', 'analyze/index.html', 'export.html', 'export-en.html'] },
  },
});
