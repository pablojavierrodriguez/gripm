#!/usr/bin/env node
/**
 * scripts/test-archive-service.js
 *
 * Headless unit & integration tests for DEV-422:
 * - Deterministic archiving of released done tasks to backlog/archive/vX.Y.Z/
 * - Optional archiving of dismissed tasks to backlog/archive/dismissed/
 * - Dry-run mode, release filtering, path traversal rejection
 * - BacklogService.listTasks default active-only vs includeArchived: true
 * - BacklogService.getTask transparent fallback to backlog/archive/**
 * - BacklogService.computeNextTaskId never reuses archived IDs
 * - verify-backlog-sync.js cross-zone ID uniqueness between tasks/ and archive/
 * - CLI runArchiveCommand
 */

import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  archiveTasks,
  listArchivedTaskFiles,
  normalizeReleaseFolderName
} from '../server/services/archiveService.ts';
import { BacklogService } from '../server/services/backlogService.ts';
import { runArchiveCommand } from './cliArchive.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

console.log('Running DEV-422 archive service tests...');

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-archive-test-'));

function writeTask(repoDir, relPath, frontmatter, title = 'Sample task') {
  const fullPath = path.join(repoDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  const content = `---
${frontmatter}
title: ${JSON.stringify(title)}
created_date: '2026-12-20'
updated_date: '2026-12-25'
---

## Description
<!-- SECTION:DESCRIPTION:BEGIN -->
Test task body.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Verified
<!-- AC:END -->
`;
  fs.writeFileSync(fullPath, content, 'utf8');
  return fullPath;
}

try {
  // 1. Version folder normalization & path traversal guard
  assert.strictEqual(normalizeReleaseFolderName('1.15.0'), 'v1.15.0');
  assert.strictEqual(normalizeReleaseFolderName('v1.15.0'), 'v1.15.0');
  assert.strictEqual(normalizeReleaseFolderName('../etc'), null);
  assert.strictEqual(normalizeReleaseFolderName('v1.0.0/../../x'), null);

  // 2. Setup sample repository with tasks and releases.json
  const repoDir = path.join(tempRoot, 'sample-repo');
  fs.mkdirSync(path.join(repoDir, 'backlog', 'tasks'), { recursive: true });
  fs.writeFileSync(
    path.join(repoDir, 'backlog', 'releases.json'),
    JSON.stringify([
      {
        id: 'rel-1-15-0',
        version: '1.15.0',
        date: '2026-12-25',
        status: 'released',
        itemCodes: ['ARC-002']
      }
    ], null, 2),
    'utf8'
  );

  // ARC-001: done with explicit releasedAt: v1.15.0
  writeTask(repoDir, 'backlog/tasks/ARC-001 - Done direct.md', `id: ARC-001\nstatus: done\nreleasedAt: 'v1.15.0'\npriority: high`, 'Done direct');
  // ARC-002: done reconciled via releases.json (1.15.0)
  writeTask(repoDir, 'backlog/tasks/ARC-002 - Done via releases.md', `id: ARC-002\nstatus: done\npriority: medium`, 'Done via releases');
  // ARC-003: done for another release v1.14.0
  writeTask(repoDir, 'backlog/tasks/ARC-003 - Done older.md', `id: ARC-003\nstatus: done\nreleasedAt: 'v1.14.0'\npriority: low`, 'Done older');
  // ARC-004: active doing task (must NEVER be archived)
  writeTask(repoDir, 'backlog/tasks/ARC-004 - Active task.md', `id: ARC-004\nstatus: doing\npriority: high`, 'Active task');
  // ARC-005: dismissed task
  writeTask(repoDir, 'backlog/tasks/ARC-005 - Dismissed task.md', `id: ARC-005\nstatus: dismissed\npriority: low`, 'Dismissed task');
  // ARC-010: done with v1.15.0 to test next-ID non-reuse
  writeTask(repoDir, 'backlog/tasks/ARC-010 - High id done.md', `id: ARC-010\nstatus: done\nreleasedAt: 'v1.15.0'\npriority: medium`, 'High id done');

  const project = {
    id: 'sample-repo',
    name: 'Sample Repo',
    codePrefix: 'ARC',
    repoPath: repoDir,
    storageType: 'markdown',
    backlogDir: 'backlog',
    createdAt: new Date().toISOString()
  };

  // 3. Path traversal rejection on archiveTasks
  assert.throws(
    () => archiveTasks(project, { release: '../escape' }),
    /Invalid release version/,
    'Traversal release version must throw'
  );

  // 4. Dry-run with release filter v1.15.0 does not move files on disk
  const dryRes = archiveTasks(project, { release: '1.15.0', dryRun: true });
  assert.strictEqual(dryRes.ok, true);
  assert.strictEqual(dryRes.dryRun, true);
  assert.strictEqual(dryRes.archivedCount, 3, 'Should match ARC-001, ARC-002, ARC-010 for v1.15.0');
  assert.strictEqual(dryRes.dismissedCount, 0);
  assert.strictEqual(fs.existsSync(path.join(repoDir, 'backlog/tasks/ARC-001 - Done direct.md')), true);
  assert.strictEqual(fs.existsSync(path.join(repoDir, 'backlog/archive')), false);

  // 5. Real archive for v1.15.0
  const relRes = archiveTasks(project, { release: 'v1.15.0' });
  assert.strictEqual(relRes.archivedCount, 3);
  assert.strictEqual(fs.existsSync(path.join(repoDir, 'backlog/tasks/ARC-001 - Done direct.md')), false);
  assert.strictEqual(fs.existsSync(path.join(repoDir, 'backlog/archive/v1.15.0/ARC-001 - Done direct.md')), true);
  assert.strictEqual(fs.existsSync(path.join(repoDir, 'backlog/archive/v1.15.0/ARC-002 - Done via releases.md')), true);
  assert.strictEqual(fs.existsSync(path.join(repoDir, 'backlog/archive/v1.15.0/ARC-010 - High id done.md')), true);
  // ARC-003 (v1.14.0), ARC-004 (doing), ARC-005 (dismissed) remain in backlog/tasks/
  assert.strictEqual(fs.existsSync(path.join(repoDir, 'backlog/tasks/ARC-003 - Done older.md')), true);
  assert.strictEqual(fs.existsSync(path.join(repoDir, 'backlog/tasks/ARC-004 - Active task.md')), true);
  assert.strictEqual(fs.existsSync(path.join(repoDir, 'backlog/tasks/ARC-005 - Dismissed task.md')), true);

  // 6. Archive remaining released + dismissed via CLI handler
  const cliRes = runArchiveCommand(['--repo', repoDir, '--dismissed', '--json']);
  assert.ok(cliRes);
  assert.strictEqual(cliRes.archivedCount, 1, 'ARC-003 (v1.14.0) should be archived');
  assert.strictEqual(cliRes.dismissedCount, 1, 'ARC-005 (dismissed) should be archived');
  assert.strictEqual(fs.existsSync(path.join(repoDir, 'backlog/archive/v1.14.0/ARC-003 - Done older.md')), true);
  assert.strictEqual(fs.existsSync(path.join(repoDir, 'backlog/archive/dismissed/ARC-005 - Dismissed task.md')), true);
  assert.strictEqual(fs.existsSync(path.join(repoDir, 'backlog/tasks/ARC-004 - Active task.md')), true);

  // 7. BacklogService.listTasks: default reads ONLY active backlog/tasks/
  BacklogService.clearTaskCache();
  const activeOnly = BacklogService.listTasks(project);
  assert.strictEqual(activeOnly.length, 1, 'Default listTasks must return only active backlog/tasks/');
  assert.strictEqual(activeOnly[0].id, 'ARC-004');
  assert.strictEqual(activeOnly[0].archived, undefined);

  // 8. BacklogService.listTasks({ includeArchived: true }) returns active + archived
  const withArchived = BacklogService.listTasks(project, { includeArchived: true });
  assert.strictEqual(withArchived.length, 6, 'includeArchived: true must return all 6 tasks');
  const arc001 = withArchived.find(t => t.id === 'ARC-001');
  assert.ok(arc001);
  assert.strictEqual(arc001.archived, true);
  assert.strictEqual(arc001.archivePath, 'archive/v1.15.0/ARC-001 - Done direct.md');

  // 9. BacklogService.getTask transparently falls back to backlog/archive/**
  const fetchedArchived = BacklogService.getTask(project, 'ARC-002');
  assert.strictEqual(fetchedArchived.found, true);
  assert.strictEqual(fetchedArchived.task.id, 'ARC-002');
  assert.strictEqual(fetchedArchived.task.archived, true);

  // 10. BacklogService.computeNextTaskId scans archive so ARC-010 is never reused
  const nextId = BacklogService.computeNextTaskId(project);
  assert.strictEqual(nextId, 'ARC-011', 'Next ID must advance past archived ARC-010');

  // 11. listArchivedTaskFiles returns all 5 archived files
  const archivedRefs = listArchivedTaskFiles(project);
  assert.strictEqual(archivedRefs.length, 5);

  // 12. verify-backlog-sync.js passes cleanly with archive/ present
  const verifyScript = path.join(ROOT_DIR, 'scripts', 'verify-backlog-sync.js');
  execFileSync(process.execPath, [verifyScript], { cwd: repoDir, stdio: 'pipe' });

  // 13. verify-backlog-sync.js fails mechanically if an active task duplicates an archived ID
  writeTask(repoDir, 'backlog/tasks/ARC-001 - Duplicate active.md', `id: ARC-001\nstatus: draft\npriority: medium`, 'Duplicate active');
  let dupFailed = false;
  try {
    execFileSync(process.execPath, [verifyScript], { cwd: repoDir, stdio: 'pipe' });
  } catch (err) {
    dupFailed = true;
    const output = `${err.stdout || ''}${err.stderr || ''}`;
    assert.ok(output.includes('ARC-001'), 'Error output should name duplicate ID ARC-001');
  }
  assert.strictEqual(dupFailed, true, 'verify-backlog-sync.js must fail when active task duplicates archived ID');

  console.log('ALL DEV-422 archive service tests passed!');
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
