/**
 * scripts/cliImport.js
 *
 * Offline universal backlog importer subcommand (`gripm import --file <path>`).
 */

import fs from 'node:fs';
import path from 'node:path';
import { parseUniversalExport, formatTaskMarkdown } from '../src/utils/universalImporter.ts';
import { resolveProjectIdentity } from './registryConfig.js';

export function runImportCommand(args, c) {
  const fileIdx = args.findIndex(a => a === '--file' || a === '-f');
  const filePath = fileIdx !== -1 ? args[fileIdx + 1] : undefined;
  if (!filePath) {
    console.error('Error: Specify the file to import with --file <path> or -f <path>.');
    console.error('Run "gripm import --help" to see available options.');
    process.exitCode = 1;
    return;
  }

  const absoluteFilePath = path.resolve(filePath);
  if (!fs.existsSync(absoluteFilePath)) {
    console.error(`Error: File "${filePath}" does not exist.`);
    process.exitCode = 1;
    return;
  }

  const repoIdx = args.findIndex(a => a === '--repo' || a === '-r');
  const targetRepo = repoIdx !== -1 && args[repoIdx + 1] ? path.resolve(args[repoIdx + 1]) : process.cwd();
  const dryRun = args.includes('--dry-run');
  const prefixIdx = args.findIndex(a => a === '--prefix');
  const customPrefix = prefixIdx !== -1 ? args[prefixIdx + 1]?.toUpperCase() : undefined;

  const fileContent = fs.readFileSync(absoluteFilePath, 'utf8');
  const result = parseUniversalExport(fileContent);

  if (result.items.length === 0) {
    console.log(`\n  ${c.yellow('▲')}  No tasks detected to import in ${path.basename(filePath)} (${result.label}).`);
    return;
  }

  console.log(`\n  ${c.cyan('ℹ')}  ${c.bold(result.label)}`);

  const tasksDir = path.join(targetRepo, 'backlog/tasks');
  if (!dryRun && !fs.existsSync(tasksDir)) {
    fs.mkdirSync(tasksDir, { recursive: true });
  }

  let prefix = customPrefix;
  let maxNum = 0;

  if (fs.existsSync(tasksDir)) {
    const taskFiles = fs.readdirSync(tasksDir).filter(f => f.endsWith('.md'));
    const prefixCounts = {};
    for (const f of taskFiles) {
      const m = f.match(/^([A-Za-z0-9_-]+)-(\d+)/);
      if (m) {
        const p = m[1].toUpperCase();
        const n = parseInt(m[2], 10);
        prefixCounts[p] = (prefixCounts[p] || 0) + 1;
        if (n > maxNum) maxNum = n;
      }
    }
    if (!prefix) {
      let bestPrefix = '';
      let maxCount = 0;
      for (const [p, count] of Object.entries(prefixCounts)) {
        if (count > maxCount) {
          maxCount = count;
          bestPrefix = p;
        }
      }
      if (bestPrefix) prefix = bestPrefix;
    }
  }

  if (!prefix) {
    const identity = resolveProjectIdentity(targetRepo);
    prefix = identity.codePrefix || 'TASK';
  }

  console.log(`  ${c.dim('Task prefix:')} ${c.bold(prefix)} (next ID: ${prefix}-${String(maxNum + 1).padStart(3, '0')})`);
  if (dryRun) {
    console.log(`  ${c.yellow('Dry-run mode (--dry-run):')} No files will be modified.\n`);
  }

  let importedCount = 0;
  for (const item of result.items) {
    maxNum++;
    const taskId = `${prefix}-${String(maxNum).padStart(3, '0')}`;
    const cleanTitle = (item.title || 'Untitled').replace(/[/\\?%*:|"<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
    const filename = `${taskId} - ${cleanTitle}.md`;
    const taskContent = formatTaskMarkdown(item, taskId);

    if (dryRun) {
      console.log(`  [DRY-RUN] ${taskId} · ${item.title} (${item.status}, ${item.priority})`);
    } else {
      fs.writeFileSync(path.join(tasksDir, filename), taskContent, 'utf8');
    }
    importedCount++;
  }

  if (dryRun) {
    console.log(`\n  ${c.green('✔')}  Dry-run complete: ${importedCount} tasks ready to import.`);
  } else {
    console.log(`\n  ${c.green('✔')}  Imported ${importedCount} tasks into backlog/tasks/`);
    console.log(`  ${c.dim('Run "gripm export" if you need to generate a consolidated BACKLOG.md.')}`);
  }
}
