#!/usr/bin/env node

/**
 * scripts/test-cli-dispatch.js
 *
 * Black-box CLI dispatch tests for scripts/gripm-runner.js:
 * - `gripm init --yes --no-playbook` works as a first-class subcommand
 * - `gripm archive --dry-run` works as a first-class subcommand
 * - `gripm --help` exposes clean unified commands without legacy flag clutter
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RUNNER = path.join(ROOT, 'bin', 'gripm.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-cli-dispatch-'));
try {
  fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ name: 'cli-dispatch-app', version: '1.0.0' }), 'utf8');

  // 1. `gripm init --yes --no-playbook` must work as a first-class subcommand
  const initRes = spawnSync(process.execPath, [RUNNER, 'init', '--yes', '--no-playbook', '--repo', tmp], { encoding: 'utf8' });
  assert.equal(initRes.status, 0, `gripm init failed: ${initRes.stderr || initRes.stdout}`);
  const cfgPath = path.join(tmp, '.gripm', 'config.json');
  assert.ok(fs.existsSync(cfgPath), 'gripm init must create .gripm/config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  assert.equal(cfg.methodology, 'kanban');
  assert.equal(cfg.language, undefined, 'canonical config must not duplicate language');
  assert.equal(cfg.enabledTabs, undefined, 'canonical config must not duplicate enabledTabs');

  // 2. `gripm archive --dry-run` must work as a first-class subcommand
  const archiveRes = spawnSync(process.execPath, [RUNNER, 'archive', '--dry-run', '--repo', tmp], { encoding: 'utf8' });
  assert.equal(archiveRes.status, 0, `gripm archive failed: ${archiveRes.stderr || archiveRes.stdout}`);
  assert.ok(!/Unknown command/i.test(archiveRes.stderr + archiveRes.stdout), 'gripm archive must not be rejected as unknown command');

  // 3. `gripm --help` must expose clean commands without redundant legacy init flags
  const helpRes = spawnSync(process.execPath, [RUNNER, '--help'], { encoding: 'utf8' });
  assert.equal(helpRes.status, 0, helpRes.stderr || helpRes.stdout);
  assert.match(helpRes.stdout, /gripm init \[options\]/);
  assert.match(helpRes.stdout, /gripm archive \[options\]/);
  assert.ok(!/--solo/.test(helpRes.stdout), '--help must omit legacy --solo alias');
  assert.ok(!/--hybrid/.test(helpRes.stdout), '--help must omit legacy --hybrid alias');
  assert.ok(!/--playbook-skills/.test(helpRes.stdout), '--help must omit verbose --playbook-skills');
  assert.ok(!/[\u2014\u2013]/.test(helpRes.stdout), '--help must not contain em-dash or en-dash');

  console.log('✅ CLI dispatch black-box tests passed (gripm init, gripm archive, clean --help).');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
