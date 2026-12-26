/**
 * scripts/verify-changes.js - gate on staged files, runs in the pre-commit hook.
 *
 * Design constraints:
 * - Runs on **staged** content only, so it never blocks unrelated work.
 * - Cheap: no test run, no build. It must stay under a second.
 * - No new dependencies. YAML validation shells out to python3+PyYAML and
 *     degrades to a warning when unavailable.
 * - A check that cannot run is reported as SKIPPED, never as PASSED.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePluginBundle } from './build-antigravity-plugin.js';
import {
  getPythonYamlCmd,
  checkYaml,
  checkYamlNoTabs,
  checkEsmPaths,
  checkCorruption,
  checkAntiEmDash,
  checkTaskSlug,
  checkScriptRefs,
  checkBareNpx,
  checkDynamicRegExp,
} from './verifyChangesRules.js';

let esbuild;
let disableBundledPlaybookCliEntryPlugin;
try {
  esbuild = (await import('esbuild')).default;
  ({ disableBundledPlaybookCliEntryPlugin } = await import('./build-binaries.js'));
} catch {}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const problems = [];
const skipped = [];

const fail = (file, message, hint) => problems.push({ file, message, hint });
const ctx = { fail, skipped };

function stagedFiles() {
  try {
    const out = execFileSync('git', ['diff', '--cached', '--name-only', '-z'], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return out.split('\0').filter(Boolean);
  } catch {
    return [];
  }
}

function stagedContent(file) {
  try {
    return execFileSync('git', ['show', `:${file}`], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch {
    return null;
  }
}

const ext = (f) => path.extname(f).toLowerCase();
const CODE = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx']);

async function checkMcpBinarySync(filesList, isAllMode) {
  const mcpSourcePatterns = [
    'scripts/mcp-server.ts',
    'scripts/mcpToolSchemas.ts',
    'scripts/mcpSchemasTask.ts',
    'scripts/mcpSchemasAppAndBridge.ts',
    'bin/gripm-mcp.js',
    'scripts/backlogMdParser.ts',
    'scripts/backlogMdSections.ts',
    'scripts/backlogMdTypes.ts',
    'scripts/registryConfig.js',
    'scripts/updateChecker.js',
    'server/services/atomicWrite.ts',
  ];

  const hasMcpChanges = isAllMode || filesList.some((f) =>
    mcpSourcePatterns.some((pattern) => f === pattern || f.endsWith(pattern))
  );

  if (!hasMcpChanges) return;

  if (!esbuild) {
    skipped.push('bin/gripm-mcp.js: sincronización de binario MCP sin validar (esbuild no disponible)');
    return;
  }

  const binaryPath = path.join(ROOT, 'bin/gripm-mcp.js');
  let currentBinaryContent;

  if (isAllMode) {
    if (!fs.existsSync(binaryPath)) {
      fail('bin/gripm-mcp.js', 'El binario compilado bin/gripm-mcp.js no existe', 'Ejecutá `npm run build:bin`.');
      return;
    }
    currentBinaryContent = fs.readFileSync(binaryPath, 'utf8');
  } else {
    currentBinaryContent = stagedContent('bin/gripm-mcp.js');
    if (currentBinaryContent === null) {
      fail(
        'bin/gripm-mcp.js',
        'El archivo bin/gripm-mcp.js no está stageado junto a los cambios del servidor MCP',
        'Ejecutá `npm run build:bin` y stageá bin/gripm-mcp.js con `git add bin/gripm-mcp.js`.'
      );
      return;
    }
  }

  try {
    const mcpServerContent = isAllMode
      ? fs.readFileSync(path.join(ROOT, 'scripts/mcp-server.ts'), 'utf8')
      : (stagedContent('scripts/mcp-server.ts') ?? (fs.existsSync(path.join(ROOT, 'scripts/mcp-server.ts')) ? fs.readFileSync(path.join(ROOT, 'scripts/mcp-server.ts'), 'utf8') : null));

    if (!mcpServerContent) {
      fail('scripts/mcp-server.ts', 'No se pudo leer el contenido de scripts/mcp-server.ts para la verificación.');
      return;
    }

    const gitIndexPlugin = {
      name: 'git-index-loader',
      setup(build) {
        build.onLoad({ filter: /.*/ }, (args) => {
          const relPath = path.relative(ROOT, args.path).replace(/\\/g, '/');
          if (relPath.startsWith('..') || relPath.includes('node_modules/')) {
            return null;
          }
          const content = stagedContent(relPath);
          if (content !== null) {
            const fileExt = path.extname(args.path).toLowerCase();
            const loader = fileExt === '.ts' ? 'ts' : fileExt === '.tsx' ? 'tsx' : fileExt === '.json' ? 'json' : 'js';
            return { contents: content, loader };
          }
          return null;
        });
      }
    };

    const res = await esbuild.build({
      stdin: {
        contents: mcpServerContent,
        resolveDir: path.join(ROOT, 'scripts'),
        sourcefile: 'mcp-server.ts',
        loader: 'ts'
      },
      bundle: true,
      platform: 'node',
      target: 'node18',
      format: 'esm',
      write: false,
      external: ['fsevents'],
      plugins: (isAllMode
        ? [disableBundledPlaybookCliEntryPlugin]
        : [gitIndexPlugin, disableBundledPlaybookCliEntryPlugin]
      ).filter(Boolean)
    });

    const compiledText = res.outputFiles[0].text;
    const normalize = (s) => s.replace(/\r\n/g, '\n').trim();

    if (normalize(currentBinaryContent) !== normalize(compiledText)) {
      fail(
        'bin/gripm-mcp.js',
        'El binario compilado bin/gripm-mcp.js está desactualizado respecto al código fuente de scripts/mcp-server.ts',
        'Ejecutá `npm run build:bin` para regenerar el binario compilado.'
      );
    }
  } catch (err) {
    fail('scripts/mcp-server.ts', `Error al compilar servidor MCP para verificación: ${err.message}`);
  }
}

const isAll = process.argv.includes('--all');
const files = isAll
  ? execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean)
  : stagedFiles();
const pyyaml = getPythonYamlCmd();

for (const file of files) {
  const content = isAll
    ? (fs.existsSync(path.join(ROOT, file)) ? fs.readFileSync(path.join(ROOT, file), 'utf8') : null)
    : stagedContent(file);
  if (content === null) continue;

  const e = ext(file);
  if (e === '.yml' || e === '.yaml') {
    checkYamlNoTabs(file, content, ctx);
    checkYaml(file, content, pyyaml, ctx);
    checkBareNpx(file, content, ctx);
  }
  if (CODE.has(e)) {
    checkEsmPaths(file, content, ctx);
    checkBareNpx(file, content, ctx);
    checkDynamicRegExp(file, content, ctx);
  }
  if (CODE.has(e) || e === '.md' || e === '.json' || e === '.sh' || e === '.yml' || e === '.yaml' || e === '.html' || e === '.css') {
    checkCorruption(file, content, ctx);
    checkAntiEmDash(file, content, ctx);
  }
  if (file.includes('backlog/tasks/') && e === '.md') {
    checkTaskSlug(file, content, ctx);
  }
}

checkScriptRefs(ROOT, ctx);
await checkMcpBinarySync(files, isAll);

const PLUGIN_WATCH_FILES = new Set([
  'package.json',
  'plugin.json',
  'mcp_config.json',
  'hooks.json',
  'skills/gripm/SKILL.md',
  '.agents/skills/gripm/SKILL.md',
  'assets/logo.svg',
]);
if (
  isAll ||
  files.some((f) => {
    const norm = f.replace(/\\/g, '/');
    return PLUGIN_WATCH_FILES.has(norm) || norm.startsWith('rules/');
  })
) {
  for (const err of validatePluginBundle(ROOT)) {
    fail('plugin.json', err, 'Ejecutá `npm run build:plugin` para sincronizar el bundle.');
  }
}

if (isAll || files.some((f) => ['llms.txt', 'public/llms.txt'].includes(f.replace(/\\/g, '/')))) {
  const rootLlms = path.join(ROOT, 'llms.txt');
  const pubLlms = path.join(ROOT, 'public/llms.txt');
  if (!fs.existsSync(rootLlms) || !fs.existsSync(pubLlms)) {
    fail('llms.txt', 'Falta `llms.txt` o `public/llms.txt` (DEV-375).');
  } else {
    const a = fs.readFileSync(rootLlms, 'utf8');
    const b = fs.readFileSync(pubLlms, 'utf8');
    if (a !== b) fail('public/llms.txt', '`public/llms.txt` está desincronizado respecto a `llms.txt`.');
    if (/[\u2013\u2014]/.test(a)) fail('llms.txt', 'Contiene em-dash o en-dash prohibido.');
  }
}

for (const s of skipped) console.log(`   ℹ️  ${s}`);

if (problems.length) {
  console.error('');
  for (const p of problems) {
    console.error(`❌ ${p.file}: ${p.message}`);
    if (p.hint) console.error(`   → ${p.hint}`);
  }
  console.error(`\n${problems.length} problema(s) en archivos stageados.\n`);
  process.exit(1);
}

console.log(`   ${files.length} archivo(s)${isAll ? '' : ' stageado(s)'} verificado(s).`);
process.exit(0);
