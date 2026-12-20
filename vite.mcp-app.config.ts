import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const pkgJson = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')) as { version?: string };
const APP_VERSION = pkgJson.version || '0.0.0-dev';

export default defineConfig({
  root: path.resolve(__dirname, 'src/mcp-app'),
  define: {
    __GRIPM_APP_VERSION__: JSON.stringify(APP_VERSION)
  },
  plugins: [react(), viteSingleFile()],
  resolve: {
    preserveSymlinks: true,
    dedupe: ['react', 'react-dom']
  },
  build: {
    outDir: path.resolve(__dirname, 'dist/mcp-app'),
    emptyOutDir: true,
    assetsInlineLimit: 100 * 1024 * 1024,
    rollupOptions: {
      input: path.resolve(__dirname, 'src/mcp-app/board.html')
    }
  }
});
