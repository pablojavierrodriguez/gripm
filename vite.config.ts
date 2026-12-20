import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findAvailablePort } from './scripts/portUtils.js';
import { gripmApi } from './server/plugin.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const pkgJson = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')) as { version?: string };
const APP_VERSION = pkgJson.version || '0.0.0-dev';

export default defineConfig(async () => {
  const host = process.env.GRIPM_HOST || '127.0.0.1';
  if (host === '0.0.0.0' && !process.env.GRIPM_TOKEN) {
    const crypto = await import('node:crypto');
    process.env.GRIPM_TOKEN = crypto.randomBytes(16).toString('hex');
    console.log(`🔑 Ephemeral auth token (LAN): ${process.env.GRIPM_TOKEN}`);
  }
  const defaultPort = parseInt(process.env.GRIPM_PORT || '4100', 10);
  const resolvedPort = await findAvailablePort(defaultPort, host);
  const displayHost = host === '127.0.0.1' ? 'localhost' : host;
  const isAutoOpenDisabled = process.env.GRIPM_OPEN === 'false' || process.env.CI === 'true';

  return {
    define: {
      __GRIPM_APP_VERSION__: JSON.stringify(APP_VERSION)
    },
    plugins: [react(), gripmApi()],
    resolve: {
      preserveSymlinks: true,
      dedupe: ['react', 'react-dom']
    },
    optimizeDeps: {
      include: [
        'react',
        'react/jsx-runtime',
        'react-dom',
        'react-dom/client',
        'lucide-react'
      ]
    },
    css: {
      postcss: {
        plugins: [
          tailwindcss({
            config: path.resolve(__dirname, 'tailwind.config.js')
          }),
          autoprefixer()
        ]
      }
    },
    build: {
      chunkSizeWarningLimit: 500,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules/lucide-react')) {
              return 'vendor-lucide';
            }
            if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
              return 'vendor-react';
            }
          }
        }
      }
    },
    server: {
      headers: {
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; object-src 'none'; base-uri 'self';"
      },
      port: resolvedPort,
      strictPort: false,
      host,
      open: isAutoOpenDisabled ? false : `http://${displayHost}:${resolvedPort}/`,
      fs: {
        allow: [
          __dirname,
          path.resolve(__dirname, '..')
        ]
      },
      watch: {
        ignored: ['**/backlog/**', '**/.gripm/**', '**/data/**']
      }
    }
  };
});
