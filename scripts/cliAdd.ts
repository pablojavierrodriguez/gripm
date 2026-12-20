#!/usr/bin/env node
/**
 * gripm add - Captura rápida de tareas desde CLI sin abrir el board (DEV-329)
 * 
 * Permite registrar tareas directamente en el storage del proyecto activo
 * (Markdown en backlog/tasks/ o JSON en .gripm/backlog.json), sincronizando
 * BACKLOG.md y respetando todos los invariantes de dominio.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BacklogService } from '../server/services/backlogService.ts';
import { normalizePriority, normalizeType } from './backlogMdParser.ts';
import { loadRegistryFile, resolveProjectIdentity } from './registryConfig.js';
import type { ProjectMeta } from '../server/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const isColorSupported = !process.env.NO_COLOR && (Boolean(process.stdout.isTTY) || Boolean(process.env.FORCE_COLOR));
const c = {
  bold: (s: string) => (isColorSupported ? `\x1b[1m${s}\x1b[0m` : s),
  dim: (s: string) => (isColorSupported ? `\x1b[2m${s}\x1b[0m` : s),
  green: (s: string) => (isColorSupported ? `\x1b[32m${s}\x1b[0m` : s),
  cyan: (s: string) => (isColorSupported ? `\x1b[36m${s}\x1b[0m` : s),
  yellow: (s: string) => (isColorSupported ? `\x1b[33m${s}\x1b[0m` : s),
  red: (s: string) => (isColorSupported ? `\x1b[31m${s}\x1b[0m` : s),
};

export interface AddCliOptions {
  title?: string;
  priority?: string;
  type?: string;
  due?: string;
  description?: string;
  estimate?: string | number;
  labels?: string[];
  sprint?: string;
  repo?: string;
  json?: boolean;
  help?: boolean;
}

export function printAddHelp(): void {
  console.log(`
  gripm add - Quick task capture from the terminal without opening the browser

  Usage:
    gripm add "<title>" [options]
    gripm add --title "<title>" [options]

  Description:
    Creates a new task locally using the configured storage engine (Markdown or JSON).

  Options:
    --title, -t <text>             Task title (or positional argument)
    --priority, -p <priority>      Priority: low, medium, high, urgent, p0, p1, p2, p3 (default: medium)
    --type <type>                  Type: feature, bug, spike, chore, task (default: feature)
    --due, --due-date <YYYY-MM-DD> Due date
    --description, -d <text>       Task description or notes
    --estimate, -e <value>         Estimate (story points or free value)
    --labels, -l <labels>          Comma-separated labels (e.g., "cli,ux")
    --sprint, -s <sprint>          Target sprint name (e.g., "Sprint 1")
    --repo, -r <path>              Target project directory (default: current directory)
    --json                         Emit structured JSON output
    --help, -h                     Show this help
`);
}

export function parseAddArgs(rawArgs: string[]): AddCliOptions {
  const args = [...rawArgs];
  if (args[0] === 'add') {
    args.shift();
  }

  const opts: AddCliOptions = {};
  const positionalWords: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '--help' || arg === '-h' || arg === '-help') {
      opts.help = true;
      continue;
    }
    if (arg === '--json') {
      opts.json = true;
      continue;
    }
    if (arg === '--title' || arg === '-t') {
      opts.title = args[++i];
      continue;
    }
    if (arg === '--priority' || arg === '-p') {
      opts.priority = args[++i];
      continue;
    }
    if (arg === '--type') {
      opts.type = args[++i];
      continue;
    }
    if (arg === '--due' || arg === '--due-date') {
      opts.due = args[++i];
      continue;
    }
    if (arg === '--description' || arg === '-d' || arg === '--desc') {
      opts.description = args[++i];
      continue;
    }
    if (arg === '--estimate' || arg === '-e') {
      opts.estimate = args[++i];
      continue;
    }
    if (arg === '--labels' || arg === '--label' || arg === '-l') {
      const val = args[++i] || '';
      const split = val.split(',').map(s => s.trim()).filter(Boolean);
      opts.labels = [...(opts.labels || []), ...split];
      continue;
    }
    if (arg === '--sprint' || arg === '-s') {
      opts.sprint = args[++i];
      continue;
    }
    if (arg === '--repo' || arg === '-r') {
      opts.repo = args[++i];
      continue;
    }

    if (!arg.startsWith('-')) {
      positionalWords.push(arg);
    }
  }

  if (!opts.title && positionalWords.length > 0) {
    opts.title = positionalWords.join(' ');
  }

  return opts;
}

export function resolveProjectForCli(targetRepo: string): ProjectMeta | null {
  const hasTasks = fs.existsSync(path.join(targetRepo, 'backlog', 'tasks'));
  const hasJson = fs.existsSync(path.join(targetRepo, '.gripm', 'backlog.json'));
  const hasConfig = fs.existsSync(path.join(targetRepo, '.gripm', 'config.json'));
  const hasBacklogMd = fs.existsSync(path.join(targetRepo, 'BACKLOG.md'));

  const registry = loadRegistryFile(ROOT_DIR);
  const matched = (registry?.projects || []).find(
    (p: any) => p.repoPath && path.resolve(p.repoPath) === targetRepo
  );

  if (!hasTasks && !hasJson && !hasConfig && !hasBacklogMd && !matched) {
    return null;
  }

  const identity = resolveProjectIdentity(targetRepo);
  let storageType: 'markdown' | 'json' = (hasTasks || hasBacklogMd) ? 'markdown' : (hasJson ? 'json' : 'markdown');
  if (matched?.storageType) {
    storageType = matched.storageType;
  }

  return {
    id: identity.id || matched?.id || path.basename(targetRepo),
    name: identity.name || matched?.name || path.basename(targetRepo),
    codePrefix: identity.codePrefix || matched?.codePrefix || 'DEV',
    repoPath: targetRepo,
    storageType,
    backlogDir: 'backlog',
    createdAt: matched?.createdAt || new Date().toISOString()
  };
}

export async function runAddCommand(rawArgs: string[]): Promise<void> {
  const opts = parseAddArgs(rawArgs);

  if (opts.help) {
    printAddHelp();
    return;
  }

  if (!opts.title || !opts.title.trim()) {
    console.error(`\n  ${c.red('✖')} Error: Task title is required.`);
    console.error(`    Usage: gripm add "<title>" [--priority high] [--type bug] [--due YYYY-MM-DD]`);
    console.error(`    Run "gripm add --help" to see all available options.\n`);
    process.exitCode = 1;
    return;
  }

  if (opts.due) {
    const isFormatValid = /^\d{4}-\d{2}-\d{2}$/.test(opts.due);
    const parsedTime = Date.parse(opts.due);
    if (!isFormatValid || isNaN(parsedTime)) {
      console.error(`\n  ${c.red('✖')} Error: Invalid date format for --due: "${opts.due}".`);
      console.error(`    Expected format: YYYY-MM-DD (e.g., 2026-12-31).\n`);
      process.exitCode = 1;
      return;
    }
  }

  const targetRepo = opts.repo ? path.resolve(opts.repo) : process.cwd();
  if (!fs.existsSync(targetRepo)) {
    console.error(`\n  ${c.red('✖')} Error: Specified directory does not exist: "${targetRepo}".\n`);
    process.exitCode = 1;
    return;
  }

  const project = resolveProjectForCli(targetRepo);
  if (!project) {
    console.error(`\n  ${c.red('✖')} Error: No initialized gripm project found in "${targetRepo}".`);
    console.error(`    Run 'gripm --init' in this directory to initialize it.\n`);
    process.exitCode = 1;
    return;
  }

  const taskPayload: any = {
    title: opts.title.trim(),
    priority: opts.priority ? normalizePriority(opts.priority) : 'medium',
    type: opts.type ? normalizeType(opts.type) : 'feature',
    status: 'draft',
    description: opts.description || '',
    estimate: opts.estimate,
    sprint: opts.sprint,
    labels: opts.labels || [],
    dueDate: opts.due
  };

  const result = BacklogService.createTask(project, taskPayload);
  if (!result.ok || !result.task) {
    console.error(`\n  ${c.red('✖')} Error: Failed to create task in storage.`);
    process.exitCode = 1;
    return;
  }

  // DEV-397: BACKLOG.md se genera estrictamente bajo demanda con `gripm export` (sin auto-mutación).

  if (opts.json) {
    console.log(JSON.stringify({
      ok: true,
      task: result.task,
      savedFile: result.savedFile
    }, null, 2));
    return;
  }

  const created = result.task;
  const code = created.code || created.id;
  const relFile = result.savedFile ? path.relative(targetRepo, result.savedFile) : '';

  console.log(`\n  ${c.green('✔')} Task created: ${c.bold(`[${code}]`)} ${c.dim(`(${created.priority} / ${created.type})`)}`);
  console.log(`    ${c.bold('Title:')}       ${created.title}`);
  if (created.dueDate) {
    console.log(`    ${c.bold('Due:')}         ${created.dueDate}`);
  }
  if (created.estimate !== undefined && created.estimate !== null && created.estimate !== '') {
    console.log(`    ${c.bold('Estimate:')}    ${created.estimate}`);
  }
  if (created.labels && created.labels.length > 0) {
    console.log(`    ${c.bold('Labels:')}      ${created.labels.join(', ')}`);
  }
  if (created.sprint) {
    console.log(`    ${c.bold('Sprint:')}      ${created.sprint}`);
  }
  if (relFile) {
    console.log(`    ${c.bold('File:')}        ${relFile}`);
  }
  console.log('');
}
