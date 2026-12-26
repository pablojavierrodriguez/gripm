#!/usr/bin/env node

/**
 * gripm CLI (Zero-Install Runner - DEV-015 / DEV-026 / DEV-144)
 * Usage: npx @gripm/board [--port 4100] [--repo <path>] [--no-open]
 *        npx -p @gripm/board gripm-mcp (starts the Model Context Protocol stdio server)
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { loadRegistryFile, saveRegistryFile, getRegistryPath, resolveProjectIdentity } from './registryConfig.js';
import { formatUpdateBanner, checkForUpdates, getCachedUpdateInfo, semverGreaterThan } from './updateChecker.js';
import { runInitWizard } from './initScaffold.js';
import { runUninstallCommand } from './uninstall.js';
import { findAvailablePort } from './portUtils.js';
import { parsePlaybookCliOptions } from './init/playbookOptions.js';
import { runGripmPlaybookSync } from './init/playbookSync.js';
import { runMcpMultiHarnessSetup } from './init/mcpSetup.js';
import { runAddCommand, printAddHelp } from './cliAdd.ts';
import { runExportCommand, printExportHelp } from './cliExport.ts';
import { runArchiveCommand, printArchiveHelp } from './cliArchive.ts';
import { printAuditHelp, printInitHelp, printMainHelp, printMcpHelp, printPlaybookHelp, printImportHelp } from './cliHelp.js';
import { runImportCommand } from './cliImport.js';
import { runInitSubcommand } from './cliInitDispatch.js';
import { runCli as runAuditCli } from '@gripm/playbook/audit-engine';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PKG_ROOT = path.resolve(__dirname, '..');
const pkgJson = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, 'package.json'), 'utf8'));
const currentVersion = pkgJson.version || '1.0.0';

const args = process.argv.slice(2);

const isColorSupported = !process.env.NO_COLOR && (Boolean(process.stdout.isTTY) || Boolean(process.env.FORCE_COLOR));
const c = {
  bold: (s) => (isColorSupported ? `\x1b[1m${s}\x1b[0m` : s),
  dim: (s) => (isColorSupported ? `\x1b[2m${s}\x1b[0m` : s),
  green: (s) => (isColorSupported ? `\x1b[32m${s}\x1b[0m` : s),
  cyan: (s) => (isColorSupported ? `\x1b[36m${s}\x1b[0m` : s),
  yellow: (s) => (isColorSupported ? `\x1b[33m${s}\x1b[0m` : s),
};

// Open browser helper
function openBrowser(url) {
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

function isHelpFlag(arg) {
  return arg === '--help' || arg === '-h' || arg === '--h' || arg === '-help';
}

function hasHelpFlag(argList) {
  return Array.isArray(argList) && argList.some(isHelpFlag);
}

async function main() {
  const VALUE_FLAGS = new Set([
    '--port', '-p',
    '--host',
    '--repo', '-r',
    '--language', '--lang',
    '--branch', '-b',
    '--remote',
    '--source', '--from',
    '--file', '-f',
    '--prefix',
    '--title', '-t',
    '--priority',
    '--type',
    '--due', '--due-date',
    '--description', '-d', '--desc',
    '--estimate', '-e',
    '--labels', '--label', '-l',
    '--sprint', '-s',
    '--name',
    '--id',
    '--mode',
    '--playbook-harness', '--playbook-skills', '--playbook-rules',
    '--playbook-scripts', '--playbook-docs', '--playbook-preset',
    '--playbook-automation', '--playbook-tier',
    '--skills', '--skill', '--rules', '--docs', '--tier', '--harness',
    '--mcp-harness', '--mcp-harnesses',
    '--format',
    '--out', '-o',
    '--preset',
    '--max', '--max-lines',
    '--warn', '--warn-lines',
    '--exclude'
  ]);

  const nonFlagArgs = [];
  for (let i = 0; i < args.length; i++) {
    if (VALUE_FLAGS.has(args[i])) {
      i++; // skip option value
      continue;
    }
    if (!args[i].startsWith('-')) {
      nonFlagArgs.push(args[i]);
    }
  }

  const command = nonFlagArgs[0];
  if (command && !['init', 'archive', 'mcp', 'playbook', 'help', 'import', 'add', 'audit', 'export'].includes(command)) {
    console.error(`Unknown command: "${command}". Run "gripm --help" to see available commands.`);
    process.exitCode = 1;
    return;
  }

  // Handle 'help' subcommand alias
  if (command === 'help') {
    const sub = nonFlagArgs[1];
    if (sub === 'init') {
      printInitHelp();
      process.exit(0);
    }
    if (sub === 'archive') {
      printArchiveHelp();
      process.exit(0);
    }
    if (sub === 'audit') {
      printAuditHelp();
      process.exit(0);
    }
    if (sub === 'add') {
      printAddHelp();
      process.exit(0);
    }
    if (sub === 'export') {
      printExportHelp();
      process.exit(0);
    }
    if (sub === 'mcp') {
      printMcpHelp();
      process.exit(0);
    }
    if (sub === 'playbook') {
      printPlaybookHelp();
      process.exit(0);
    }
    if (sub === 'import') {
      printImportHelp();
      process.exit(0);
    }
    printMainHelp();
    process.exit(0);
  }

  // DEV-354: Handle 'audit' subcommand
  if (command === 'audit') {
    if (hasHelpFlag(args)) {
      printAuditHelp();
      process.exit(0);
    }
    const auditArgs = args.filter(a => a !== 'audit');
    await runAuditCli(auditArgs);
    return;
  }

  // DEV-329: Handle 'add' subcommand
  if (command === 'add') {
    if (hasHelpFlag(args)) {
      printAddHelp();
      process.exit(0);
    }
    await runAddCommand(args);
    return;
  }

  // DEV-422: Handle 'archive' subcommand
  if (command === 'archive') {
    if (hasHelpFlag(args)) {
      printArchiveHelp();
      process.exit(0);
    }
    runArchiveCommand(args.slice(1));
    return;
  }

  // DEV-397: Handle 'export' subcommand (on-demand BACKLOG.md generation)
  if (command === 'export') {
    if (hasHelpFlag(args)) {
      printExportHelp();
      process.exit(0);
    }
    await runExportCommand(args);
    return;
  }

  // DEV-150 / DEV-295: Handle 'mcp' subcommand directly without starting Vite (positional or non-positional)
  if (command === 'mcp') {
    if (hasHelpFlag(args)) {
      printMcpHelp();
      process.exit(0);
    }
    if (args.includes('--version') || args.includes('-v')) {
      console.log(currentVersion);
      process.exit(0);
    }
    if (args.includes('--setup')) {
      const repoIdx = args.findIndex(a => a === '--repo' || a === '-r');
      const targetRepo = repoIdx !== -1 && args[repoIdx + 1] ? path.resolve(args[repoIdx + 1]) : process.cwd();
      const harnesses = [];
      for (let i = 0; i < args.length; i++) {
        if ((args[i] === '--harness' || args[i] === '--mcp-harness' || args[i] === '--mcp-harnesses') && args[i + 1]) {
          harnesses.push(...args[i + 1].split(',').map(s => s.trim()).filter(Boolean));
          i++;
        }
      }
      runMcpMultiHarnessSetup(targetRepo, {
        harnesses: harnesses.length > 0 ? harnesses : undefined,
        all: args.includes('--all'),
        dryRun: args.includes('--dry-run')
      });
      return;
    }
    const mcpBinary = path.join(PKG_ROOT, 'bin', 'gripm-mcp.js');
    const { pathToFileURL } = await import('node:url');
    await import(pathToFileURL(mcpBinary).href);
    return;
  }

  // Handle 'playbook' subcommand
  if (command === 'playbook') {
    if (hasHelpFlag(args)) {
      printPlaybookHelp();
      process.exit(0);
    }

    const playbookSub = nonFlagArgs[1] || (args[args.indexOf('playbook') + 1]);
    if (playbookSub !== 'sync') {
      console.error('Usage: gripm playbook sync [--repo <path>] [--dry-run] [--force]');
      console.error('Run "gripm playbook --help" to see available options.');
      console.error('This command synchronizes Playbook materials into a project; it does not install @gripm/playbook.');
      process.exitCode = 1;
      return;
    }

    let targetRepo = process.cwd();
    const repoIdx = args.findIndex(a => a === '--repo' || a === '-r');
    if (repoIdx !== -1 && args[repoIdx + 1]) {
      targetRepo = path.resolve(args[repoIdx + 1]);
    }

    const exitCode = runGripmPlaybookSync(targetRepo, args);
    if (exitCode !== 0) {
      process.exitCode = exitCode;
    }
    return;
  }

  // DEV-228: Handle 'import' subcommand
  if (command === 'import') {
    if (hasHelpFlag(args)) {
      printImportHelp();
      process.exit(0);
    }
    runImportCommand(args, c);
    return;
  }

  if (command === 'init' && hasHelpFlag(args)) {
    printInitHelp();
    process.exit(0);
  }

  if (args.includes('--version') || args.includes('-v')) {
    console.log(currentVersion);
    return;
  }

  if (hasHelpFlag(args)) {
    printMainHelp();
    process.exit(0);
  }

  // Parse options
  let port = 4100;
  const portIdx = args.findIndex(a => a === '--port' || a === '-p');
  if (portIdx !== -1 && args[portIdx + 1]) {
    port = parseInt(args[portIdx + 1], 10) || 4100;
  }

  let host = '127.0.0.1';
  const hostIdx = args.findIndex(a => a === '--host');
  if (hostIdx !== -1 && args[hostIdx + 1]) {
    host = args[hostIdx + 1];
  }

  if (host === '0.0.0.0') {
    const crypto = await import('node:crypto');
    const token = process.env.GRIPM_TOKEN || crypto.randomBytes(16).toString('hex');
    process.env.GRIPM_TOKEN = token;
    console.warn(`\n  ${c.yellow('▲')}  ${c.yellow('Security warning: Binding to 0.0.0.0 (local network).')}`);
    console.log(`  ${c.dim('➜')}  ${c.dim('Access token:')}     ${token}`);
    console.log(`  ${c.dim('➜')}  ${c.dim('Local access:')}     ${c.cyan('http://localhost:4100/')}`);
    console.log(`  ${c.dim('➜')}  ${c.dim('LAN access:')}       ${c.cyan(`http://<LAN-IP>:4100/?token=${token}`)}\n`);
  }

  let targetRepo = process.cwd();
  const repoIdx = args.findIndex(a => a === '--repo' || a === '-r');
  if (repoIdx !== -1 && args[repoIdx + 1]) {
    targetRepo = path.resolve(args[repoIdx + 1]);
  }

  const shouldOpen = !args.includes('--no-open');

  // Set Single-Project or Multi-Project mode (DEV-041 / DEV-161 / DEV-240)
  const isHub = args.includes('--hub') || args.includes('--multi');
  const isSingle = args.includes('--single');
  if (isHub) {
    process.env.GRIPM_MODE = 'multi';
  } else if (isSingle) {
    process.env.GRIPM_MODE = 'single';
  } else {
    delete process.env.GRIPM_MODE;
  }
  process.env.GRIPM_TARGET_REPO = targetRepo;
  process.env.GRIPM_HOST = host;

  // Handle `gripm init` subcommand and `--init` flag
  if (command === 'init' || args.includes('--init')) {
    const ok = await runInitSubcommand(targetRepo, args, runInitWizard, parsePlaybookCliOptions);
    if (!ok) return;
    process.exit(0);
  }

  // DEV-115: Handle --uninstall / --clean before any other side effect.
  if (args.includes('--uninstall') || args.includes('--clean')) {
    const result = await runUninstallCommand(targetRepo, {
      yes: args.includes('--yes') || args.includes('-y'),
      global: args.includes('--global') || args.includes('--all'),
      removeAgentArtifacts: args.includes('--remove-agents')
    });
    process.exit(result && result.integrityWarning ? 2 : 0);
  }

  // Detect project storage
  const tasksDir = path.join(targetRepo, 'backlog/tasks');
  const gripmJson = path.join(targetRepo, '.gripm/backlog.json');
  let storageType = 'markdown';

  if (fs.existsSync(tasksDir)) {
    storageType = 'markdown';
  } else if (fs.existsSync(gripmJson)) {
    storageType = 'json';
  } else {
    // DEV-216: No crear carpetas preventivamente al vuelo; inicialización ocurre con --init o al crear ítems
    storageType = 'markdown';
  }

  // Register project in registry dynamically (DEV-104)
  // DEV-216: No auto-registrar el directorio home del usuario salvo petición explícita (--repo o --init)
  const isHomeDirectory = path.resolve(targetRepo).toLowerCase() === path.resolve(os.homedir()).toLowerCase();
  const isExplicitProject = args.includes('--repo') || args.includes('-r') || args.includes('--init');

  if (!isHomeDirectory || isExplicitProject) {
    try {
      const registry = loadRegistryFile(PKG_ROOT);
      
      const identity = resolveProjectIdentity(targetRepo);
      const projectName = identity.name;
      const projectId = identity.id;
      const codePrefix = identity.codePrefix;
      
      const existingIdx = registry.projects.findIndex(p => p.id === projectId || (p.repoPath && path.resolve(p.repoPath) === targetRepo));
      const projectMeta = {
        id: projectId,
        name: projectName,
        codePrefix,
        repoPath: targetRepo,
        storageType,
        backlogDir: 'backlog',
        createdAt: new Date().toISOString()
      };

      if (existingIdx !== -1) {
        registry.projects[existingIdx] = { ...registry.projects[existingIdx], ...projectMeta };
      } else {
        registry.projects.unshift(projectMeta);
      }
      registry.activeProjectId = projectId;
      
      saveRegistryFile(registry, PKG_ROOT);
    } catch (err) {
      // Gracefully continue
    }
  }

  // DEV-290: Distinction between production static server (default) and development server (--dev)
  const isDev = args.includes('--dev');
  let server;
  let actualPort;
  let displayHost;
  let url;

  const resolvedPort = await findAvailablePort(port, host);
  if (resolvedPort !== port) {
    console.log(`\n  ${c.yellow('▲')}  Port ${port} is already in use. Using available port ${resolvedPort}...`);
  }

  if (isDev) {
    // Development mode: Start Vite HMR server
    const { createServer } = await import('vite');
    server = await createServer({
      root: PKG_ROOT,
      configFile: path.resolve(PKG_ROOT, 'vite.config.ts'),
      server: {
        port: resolvedPort,
        host,
        strictPort: false,
        open: false
      }
    });

    await server.listen();
    const address = server.httpServer?.address();
    actualPort = typeof address === 'object' && address?.port ? address.port : resolvedPort;
    displayHost = host === '127.0.0.1' ? 'localhost' : host;
    url = `http://${displayHost}:${actualPort}`;
  } else {
    // Production mode: Minimal native HTTP static server serving precompiled dist/ (DEV-290)
    const http = await import('node:http');

    let apiMiddleware = null;
    let closeWatchers = null;
    try {
      const serverBundle = path.join(PKG_ROOT, 'bin', 'server.js');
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

    const distDir = path.resolve(PKG_ROOT, 'dist');
    const publicDir = path.resolve(PKG_ROOT, 'public');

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

    function serveFile(filePath, req, res) {
      try {
        const stat = fs.statSync(filePath);
        if (stat.isDirectory()) {
          const indexInDir = path.join(filePath, 'index.html');
          if (fs.existsSync(indexInDir) && fs.statSync(indexInDir).isFile()) {
            return serveFile(indexInDir, req, res);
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
        if (serveFile(safePath, req, res)) return;
      }

      // Check public folder fallback
      const safePublicPath = path.normalize(path.join(publicDir, pathname));
      if (safePublicPath.startsWith(publicDir) && fs.existsSync(safePublicPath) && safePublicPath !== publicDir) {
        if (serveFile(safePublicPath, req, res)) return;
      }

      const indexPath = path.join(distDir, 'index.html');
      if (pathname === '/' || pathname === '') {
        if (fs.existsSync(indexPath)) {
          if (serveFile(indexPath, req, res)) return;
        }
        res.statusCode = 503;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end('<h1>dist/index.html not found</h1><p>Run <code>npm run build</code> before starting gripm in production mode.</p>');
        return;
      }

      // SPA fallback: non-asset routes fallback to index.html
      const hasExtension = path.extname(pathname).length > 0;
      if (!hasExtension && fs.existsSync(indexPath)) {
        if (serveFile(indexPath, req, res)) return;
      }

      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('Not Found');
    }

    server = http.createServer((req, res) => {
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
    actualPort = typeof address === 'object' && address?.port ? address.port : resolvedPort;
    displayHost = host === '127.0.0.1' ? 'localhost' : host;
    url = `http://${displayHost}:${actualPort}`;
  }

  console.log(`
  ${c.bold('gripm')} ${c.dim(`v${currentVersion}`)}  ${c.green('ready')}

  ${c.green('➜')}  ${c.bold('Board:')}       ${c.cyan(url)}
  ${c.dim('➜')}  ${c.dim('Project:')}     ${targetRepo}
  ${c.dim('➜')}  ${c.dim('Mode:')}        ${storageType.toUpperCase()} ${c.dim('(live)')}
`);

  const cachedUpdate = getCachedUpdateInfo(currentVersion);
  if (cachedUpdate && cachedUpdate.hasUpdate) {
    console.log(formatUpdateBanner(currentVersion, cachedUpdate.latestVersion) + '\n');
  }

  // Non-blocking background check for newer releases (cached for 4h)
  checkForUpdates(currentVersion).then((res) => {
    const isNewerThanCached = cachedUpdate?.latestVersion && semverGreaterThan(res.latestVersion, cachedUpdate.latestVersion);
    if (res.hasUpdate && (!cachedUpdate?.hasUpdate || isNewerThanCached)) {
      console.log('\n' + formatUpdateBanner(currentVersion, res.latestVersion) + '\n');
    }
  }).catch(() => {});

  if (shouldOpen) {
    try {
      if (typeof server.openBrowser === 'function') {
        server.openBrowser();
      } else {
        openBrowser(url);
      }
    } catch {
      openBrowser(url);
    }
  }
}

main().catch((err) => {
  console.error('Failed to start gripm:', err);
  process.exit(1);
});
