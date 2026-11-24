import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  root: path.resolve(__dirname, 'src/mcp-app'),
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
