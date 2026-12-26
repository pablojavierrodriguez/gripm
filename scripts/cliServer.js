/**
 * scripts/cliServer.js
 *
 * Dev (Vite HMR) and production (native HTTP static + API middleware) server runners
 * and cross-platform browser launcher for the Gripm CLI.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8'
};

export function openBrowser(url) {
  if (process.platform === 'darwin') {
    execFile('open', [url], (err) => {
      if (err) console.log(`Open your browser at: ${url}`);
    });
  } else if (process.platform === 'win32') {
    execFile('cmd', ['/c', 'start', '""', url], (err) => {
      if (err) console.log(`Open your browser at: ${url}`);
    });
  } else {
    execFile('xdg-open', [url], (err) => {
      if (err) console.log(`Open your browser at: ${url}`);
    });
  }
}

export async function startDevServer({ pkgRoot, resolvedPort, host }) {
  const { createServer } = await import('vite');
  const server = await createServer({
    root: pkgRoot,
    configFile: path.resolve(pkgRoot, 'vite.config.ts'),
    server: {
      port: resolvedPort,
      host,
      strictPort: false,
      open: false
    }
  });

  await server.listen();
  const address = server.httpServer?.address();
  const actualPort = typeof address === 'object' && address?.port ? address.port : resolvedPort;
  const displayHost = host === '127.0.0.1' ? 'localhost' : host;
  const url = `http://${displayHost}:${actualPort}`;
  return { server, actualPort, displayHost, url };
}

function serveStaticFile(filePath, req, res) {
  try {
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      const indexInDir = path.join(filePath, 'index.html');
      if (fs.existsSync(indexInDir) && fs.statSync(indexInDir).isFile()) {
        return serveStaticFile(indexInDir, req, res);
      }
      return false;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', stat.size);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; object-src 'none'; base-uri 'self';"
    );

    if (req.method === 'HEAD') {
      res.statusCode = 200;
      res.end();
      return true;
    }

    res.statusCode = 200;
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end('Internal Server Error');
      }
    });
    stream.pipe(res);
    return true;
  } catch {
    return false;
  }
}

export async function startProdServer({ pkgRoot, resolvedPort, host }) {
  const http = await import('node:http');

  let apiMiddleware = null;
  let closeWatchers = null;
  try {
    const serverBundle = path.join(pkgRoot, 'bin', 'server.js');
    let gripmApi;
    if (fs.existsSync(serverBundle)) {
      const { pathToFileURL } = await import('node:url');
      const mod = await import(pathToFileURL(serverBundle).href);
      gripmApi = mod.gripmApi;
    } else {
      const mod = await import('../server/plugin.ts');
      gripmApi = mod.gripmApi;
    }
    const plugin = gripmApi();
    closeWatchers = plugin.closeWatchers;
    plugin.configureServer({
      middlewares: {
        use: (fn) => { apiMiddleware = fn; }
      }
    });
  } catch {
    // In environments without TS loader / runtime support, static files are served directly
  }

  const distDir = path.resolve(pkgRoot, 'dist');
  const publicDir = path.resolve(pkgRoot, 'public');

  function handleStatic(req, res) {
    const rawUrl = req.url || '/';
    let pathname = rawUrl.split('?')[0];
    try {
      pathname = decodeURIComponent(pathname);
    } catch {
      res.statusCode = 400;
      res.end('Bad Request');
      return;
    }

    const safePath = path.normalize(path.join(distDir, pathname));
    if (!safePath.startsWith(distDir)) {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }

    if (fs.existsSync(safePath) && safePath !== distDir) {
      if (serveStaticFile(safePath, req, res)) return;
    }

    const safePublicPath = path.normalize(path.join(publicDir, pathname));
    if (safePublicPath.startsWith(publicDir) && fs.existsSync(safePublicPath) && safePublicPath !== publicDir) {
      if (serveStaticFile(safePublicPath, req, res)) return;
    }

    const indexPath = path.join(distDir, 'index.html');
    if (pathname === '/' || pathname === '') {
      if (fs.existsSync(indexPath)) {
        if (serveStaticFile(indexPath, req, res)) return;
      }
      res.statusCode = 503;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<h1>dist/index.html not found</h1><p>Run <code>npm run build</code> before starting gripm in production mode.</p>');
      return;
    }

    const hasExtension = path.extname(pathname).length > 0;
    if (!hasExtension && fs.existsSync(indexPath)) {
      if (serveStaticFile(indexPath, req, res)) return;
    }

    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Not Found');
  }

  const server = http.createServer((req, res) => {
    if (apiMiddleware) {
      apiMiddleware(req, res, () => handleStatic(req, res));
    } else {
      handleStatic(req, res);
    }
  });

  if (closeWatchers) {
    server.on('close', () => {
      try { closeWatchers(); } catch {}
    });
  }

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(resolvedPort, host, () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  const address = server.address();
  const actualPort = typeof address === 'object' && address?.port ? address.port : resolvedPort;
  const displayHost = host === '127.0.0.1' ? 'localhost' : host;
  const url = `http://${displayHost}:${actualPort}`;
  return { server, actualPort, displayHost, url };
}
