/**
 * scripts/init/playbookSync.js
 *
 * Selective Playbook synchronization adapter for `gripm playbook sync` (DEV-373).
 * Preserves local project git rules when syncing individual skills or slash commands.
 */

import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { resolvePlaybookCommand } from './playbookDelegate.js';

function getFlagValue(args, flags) {
  for (let i = 0; i < args.length; i++) {
    if (flags.includes(args[i]) && args[i + 1] && !args[i + 1].startsWith('-')) {
      return args[i + 1];
    }
  }
  return undefined;
}

function getAllFlagValues(args, flags) {
  const values = [];
  for (let i = 0; i < args.length; i++) {
    if (flags.includes(args[i]) && args[i + 1] && !args[i + 1].startsWith('-')) {
      values.push(args[i + 1]);
    }
  }
  return values;
}

/**
 * Builds canonical @gripm/playbook sync CLI arguments while enforcing local git-rule preservation
 * during selective skill or slash-command synchronization.
 */
export function buildPlaybookSyncArgs(targetRepo, rawArgs = []) {
  const args = Array.isArray(rawArgs) ? rawArgs : [];
  const syncArgs = ['sync', '--repo', path.resolve(targetRepo)];

  const branch = getFlagValue(args, ['--branch', '-b']);
  const remote = getFlagValue(args, ['--remote']);
  const source = getFlagValue(args, ['--source', '--from']);
  const skills = getFlagValue(args, ['--skills', '--skill']);
  const rules = getFlagValue(args, ['--rules']);
  const scripts = getFlagValue(args, ['--scripts']);
  const docs = getFlagValue(args, ['--docs']);
  const tier = getFlagValue(args, ['--tier']);
  const harnesses = getAllFlagValues(args, ['--harness']);

  const commandsOnly = args.includes('--commands') || args.includes('--slash-commands');
  const preserveGitRules = args.includes('--preserve-git-rules') || args.includes('--no-rules');
  const dryRun = args.includes('--dry-run');
  const force = args.includes('--force');

  if (branch) syncArgs.push('--branch', branch);
  if (remote) syncArgs.push('--remote', remote);
  if (source) syncArgs.push('--source', source);
  if (tier) syncArgs.push('--tier', tier);
  for (const h of harnesses) {
    syncArgs.push('--harness', h);
  }

  if (skills) {
    syncArgs.push('--skills', skills);
  } else if (commandsOnly) {
    // Sync slash commands without pulling unrelated skills or overwriting local git rules
    syncArgs.push('--no-skills');
  }

  if (rules) {
    syncArgs.push('--rules', rules);
  } else if (preserveGitRules || skills || commandsOnly) {
    // DEV-373 AC #2: Selective skill or slash-command sync must never overwrite local git rules
    syncArgs.push('--no-rules');
  }

  if (scripts) {
    syncArgs.push('--scripts', scripts);
  } else if (args.includes('--no-scripts') || commandsOnly) {
    syncArgs.push('--no-scripts');
  }

  if (docs) {
    syncArgs.push('--docs', docs);
  } else if (args.includes('--no-docs') || commandsOnly) {
    syncArgs.push('--no-docs');
  }

  if (dryRun) syncArgs.push('--dry-run');
  if (force) syncArgs.push('--force');

  return syncArgs;
}

/**
 * Runs `gripm playbook sync` delegating to the resolved @gripm/playbook CLI.
 */
export function runGripmPlaybookSync(targetRepo, rawArgs = []) {
  const { command, baseArgs, shell } = resolvePlaybookCommand(targetRepo);
  const syncArgs = buildPlaybookSyncArgs(targetRepo, rawArgs);
  const allArgs = [...baseArgs, ...syncArgs];

  const result = spawnSync(command, allArgs, {
    cwd: targetRepo,
    stdio: 'inherit',
    shell
  });

  if (result.error) {
    throw new Error(`Failed to execute Playbook sync: ${result.error.message}`);
  }
  return result.status ?? 0;
}
