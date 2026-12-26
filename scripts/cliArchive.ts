/**
 * scripts/cliArchive.ts
 *
 * Subcommand `gripm archive [--release vX.Y.Z] [--dismissed] [--dry-run] [--json] [--repo <path>]` (DEV-422).
 * Moves closed `done` (released) tasks from `backlog/tasks/` to `backlog/archive/<version>/`
 * and optionally `dismissed` tasks to `backlog/archive/dismissed/`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { resolveProjectIdentity } from './registryConfig.js';
import { archiveTasks, type ArchiveTasksResult } from '../server/services/archiveService.ts';
import type { ProjectMeta } from '../server/types.ts';

export function printArchiveHelp() {
  console.log(`
  gripm archive - Archive closed tasks into backlog/archive/<version>/

  Usage:
    gripm archive [options]

  Options:
    --release, -v <version>  Only archive done tasks for a specific release (e.g. v1.15.0)
    --dismissed              Also archive dismissed/cancelled tasks to backlog/archive/dismissed/
    --dry-run                Preview moves without modifying files on disk
    --repo, -r <path>        Target repository root (default: current directory)
    --json                   Emit machine-readable JSON output
    --help, -h               Show this help
`);
}

function getFlagValue(args: string[], flags: string[]): string | undefined {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    for (const flag of flags) {
      if (arg === flag && args[i + 1] && !args[i + 1].startsWith('-')) {
        return args[i + 1];
      }
      if (arg.startsWith(`${flag}=`)) {
        return arg.slice(flag.length + 1);
      }
    }
  }
  return undefined;
}

export function runArchiveCommand(args: string[] = []): ArchiveTasksResult | null {
  if (args.includes('--help') || args.includes('-h')) {
    printArchiveHelp();
    return null;
  }

  const repoArg = getFlagValue(args, ['--repo', '-r']);
  const releaseArg = getFlagValue(args, ['--release', '--version', '-v']);
  const includeDismissed = args.includes('--dismissed') || args.includes('--include-dismissed');
  const dryRun = args.includes('--dry-run');
  const asJson = args.includes('--json');

  const repoPath = path.resolve(repoArg || process.cwd());
  if (!fs.existsSync(path.join(repoPath, 'backlog', 'tasks'))) {
    const msg = `No backlog/tasks/ directory found in ${repoPath}`;
    if (asJson) {
      console.log(JSON.stringify({ ok: false, error: msg }, null, 2));
    } else {
      console.error(`  ✖ ${msg}`);
    }
    process.exitCode = 1;
    return null;
  }

  const identity = resolveProjectIdentity(repoPath);
  const project: ProjectMeta = {
    id: identity.id,
    name: identity.name,
    codePrefix: identity.codePrefix,
    repoPath,
    storageType: 'markdown',
    backlogDir: 'backlog',
    createdAt: new Date().toISOString(),
  };

  const result = archiveTasks(project, {
    release: releaseArg,
    includeDismissed,
    dryRun,
  });

  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
    return result;
  }

  const totalMoved = result.archivedCount + result.dismissedCount;
  const prefix = dryRun ? '[dry-run] ' : '';

  if (totalMoved === 0) {
    console.log(`  ℹ ${prefix}No eligible closed tasks found to archive.`);
  } else {
    console.log(
      `  ✔ ${prefix}Archived ${result.archivedCount} released task(s)` +
      (result.dismissedCount > 0 ? ` and ${result.dismissedCount} dismissed task(s)` : '') +
      '.'
    );
    for (const entry of result.moved) {
      console.log(`    ${entry.id} (${entry.status}): ${entry.from} -> ${entry.to}`);
    }
  }

  if (result.skippedCount > 0) {
    console.log(`  ▲ Skipped ${result.skippedCount} task(s) (destination already exists).`);
  }

  return result;
}
