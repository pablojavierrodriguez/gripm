import fs from 'node:fs';
import path from 'node:path';
import { execSync, execFileSync, spawnSync } from 'node:child_process';
import { parseBacklogMd, generateMonolithicBacklogMd } from './backlogMdParser.ts';
import { BacklogService } from '../server/services/backlogService.ts';
import { atomicWriteFileSync } from '../server/services/atomicWrite.ts';
import { resolveProjectForCli } from './cliAdd.ts';

const isColorSupported =
  !('NO_COLOR' in process.env) &&
  (process.env.FORCE_COLOR === '1' || (process.stdout?.isTTY && process.env.TERM !== 'dumb'));

const c = {
  bold: (s: string) => (isColorSupported ? `\x1b[1m${s}\x1b[22m` : s),
  dim: (s: string) => (isColorSupported ? `\x1b[2m${s}\x1b[22m` : s),
  green: (s: string) => (isColorSupported ? `\x1b[32m${s}\x1b[39m` : s),
  yellow: (s: string) => (isColorSupported ? `\x1b[33m${s}\x1b[39m` : s),
  red: (s: string) => (isColorSupported ? `\x1b[31m${s}\x1b[39m` : s),
};

export interface ExportCommandOptions {
  repo?: string;
  out?: string;
  check: boolean;
  staged: boolean;
  help: boolean;
}

export function printExportHelp(): void {
  console.log(`
  gripm export - Genera el reporte consolidado BACKLOG.md bajo demanda

  Uso:
    gripm export [opciones]

  Descripción:
    Exporta las tareas del backlog (Markdown o JSON) a un único archivo Markdown
    consolidado (por defecto BACKLOG.md en la raíz del repositorio).

  Opciones:
    --repo, -r <ruta>              Repositorio de destino (por defecto: directorio actual)
    --out, -o <ruta>               Archivo de salida (por defecto: <repo>/BACKLOG.md)
    --check                        Verifica si el archivo de salida coincide con las tareas sin escribir
    --staged                       Lee las tareas desde el índice staged de Git
    --help, -h                     Muestra esta ayuda
`);
}

export function parseExportArgs(rawArgs: string[]): ExportCommandOptions {
  const args = rawArgs[0] === 'export' ? rawArgs.slice(1) : [...rawArgs];
  const opts: ExportCommandOptions = {
    check: false,
    staged: false,
    help: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--check') {
      opts.check = true;
    } else if (arg === '--staged') {
      opts.staged = true;
    } else if (arg === '--repo' || arg === '-r') {
      opts.repo = args[++i];
    } else if (arg === '--out' || arg === '-o') {
      opts.out = args[++i];
    }
  }

  return opts;
}

function loadStagedMarkdownTasks(repoPath: string): any[] {
  const out = execSync('git ls-files -s -z backlog/tasks/', {
    cwd: repoPath,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const entries: { sha: string; file: string }[] = [];
  for (const chunk of out.split('\0')) {
    if (!chunk.endsWith('.md')) continue;
    const tabIdx = chunk.indexOf('\t');
    if (tabIdx === -1) continue;
    const meta = chunk.slice(0, tabIdx).trim().split(/\s+/);
    const relPath = chunk.slice(tabIdx + 1);
    entries.push({ sha: meta[1], file: path.basename(relPath) });
  }
  entries.sort((a, b) => a.file.localeCompare(b.file, undefined, { numeric: true }));

  if (entries.length === 0) return [];

  const res = spawnSync('git', ['cat-file', '--batch'], {
    cwd: repoPath,
    input: entries.map(e => e.sha).join('\n') + '\n',
    maxBuffer: 50 * 1024 * 1024,
  });

  const buf = res.stdout;
  let offset = 0;
  const items: any[] = [];

  for (let i = 0; i < entries.length; i++) {
    const nlIdx = buf.indexOf(0x0a, offset);
    if (nlIdx === -1) break;
    const header = buf.slice(offset, nlIdx).toString('utf8');
    const size = parseInt(header.split(' ')[2], 10);
    const contentStart = nlIdx + 1;
    const contentEnd = contentStart + size;
    const raw = buf.slice(contentStart, contentEnd).toString('utf8');
    offset = contentEnd + 1;

    const entry = entries[i];
    const fallbackId = entry.file.split(' - ')[0] || entry.file.replace(/\.md$/, '');
    const task = parseBacklogMd(raw, fallbackId);
    items.push({
      ...task,
      id: task.id || fallbackId,
      code: task.id || fallbackId,
    });
  }

  return items;
}

export async function runExportCommand(rawArgs: string[]): Promise<void> {
  const opts = parseExportArgs(rawArgs);

  if (opts.help) {
    printExportHelp();
    return;
  }

  const targetRepo = opts.repo ? path.resolve(opts.repo) : process.cwd();
  if (!fs.existsSync(targetRepo)) {
    console.error(`\n  ${c.red('✖')} Error: El directorio especificado no existe: "${targetRepo}".\n`);
    process.exitCode = 1;
    return;
  }

  const project = resolveProjectForCli(targetRepo);
  if (!project) {
    console.error(`\n  ${c.red('✖')} Error: No se encontró un proyecto de gripm inicializado en "${targetRepo}".`);
    console.error(`    Ejecuta 'gripm --init' en este directorio para inicializarlo.\n`);
    process.exitCode = 1;
    return;
  }

  const tasks = opts.staged && project.storageType === 'markdown'
    ? loadStagedMarkdownTasks(targetRepo)
    : BacklogService.listTasks(project, { includeDeleted: false });

  const md = generateMonolithicBacklogMd(
    project.name,
    tasks.map((t: any) => ({
      id: t.code || t.id,
      title: t.title,
      status: t.status,
      type: t.type,
      priority: t.priority,
      milestone: t.milestone || t.targetSprint,
      description: t.description || '',
      acceptanceCriteria: t.acceptanceCriteria || [],
    }))
  );

  const exportPath = opts.out ? path.resolve(targetRepo, opts.out) : path.join(targetRepo, 'BACKLOG.md');

  if (opts.check) {
    let existing = '';
    if (opts.staged) {
      try {
        existing = execFileSync('git', ['show', ':BACKLOG.md'], {
          cwd: targetRepo,
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch {
        console.error(`  ${c.red('✖')} BACKLOG.md no está presente en el índice de Git (stage).`);
        process.exitCode = 1;
        return;
      }
    } else {
      existing = fs.existsSync(exportPath) ? fs.readFileSync(exportPath, 'utf8') : '';
    }

    const normalizeLf = (s: string) => s.replace(/\r\n/g, '\n').trim();
    const stripDateHeader = (s: string) =>
      s.replace(/^> Consolidado generado el \d{4}-\d{2}-\d{2} por gripm( ⚡)?\n?/m, '');

    if (stripDateHeader(normalizeLf(existing)) !== stripDateHeader(normalizeLf(md))) {
      console.error(`  ${c.red('✖')} ${path.basename(exportPath)} no coincide con el estado actual de las tareas.`);
      console.error(`    ${c.yellow('▲')} Ejecuta "gripm export" para regenerarlo.\n`);
      process.exitCode = 1;
      return;
    }

    console.log(`  ${c.green('✔')} ${path.basename(exportPath)} sincronizado (modo solo lectura).`);
    return;
  }

  atomicWriteFileSync(exportPath, md, 'utf8');
  console.log(`  ${c.green('✔')} Backlog consolidado exportado a: ${exportPath} (${tasks.length} tareas)`);
}
