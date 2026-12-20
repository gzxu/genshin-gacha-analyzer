import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react({ jsxImportSource: '@emotion/react' })],
  resolve: { tsconfigPaths: true },
  server: { port: 3000 },
  build: { outDir: 'build' },
});
