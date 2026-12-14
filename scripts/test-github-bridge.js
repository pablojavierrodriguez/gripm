#!/usr/bin/env node
/**
 * scripts/test-github-bridge.js - DEV-405
 *
 * Headless unit & integration tests for the lightweight local-first GitHub bridge:
 * - Reference parsing & strict validation (URL, owner/repo#N, #N, invalid inputs)
 * - Hybrid transport detection (gh CLI -> GITHUB_TOKEN -> offline)
 * - Deterministic Markdown PR evidence builder (offline-first, no em-dashes)
 * - Import GitHub Issue -> local draft task (via mocked gh and mocked REST fetch)
 * - Publish PR evidence comment (via mocked gh and mocked REST fetch)
 * - MCP handler registration check
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildPrEvidenceMarkdown,
  detectGithubTransport,
  GithubBridgeError,
  importGithubIssueToTask,
  parseGithubRef,
  publishEvidenceToPr
} from '../server/services/githubBridgeService.ts';
import { isMcpGithubTool } from '../scripts/mcpGithubHandlers.ts';

const tempRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-github-bridge-'));

try {
  // Prepare minimal markdown backlog directory
  fs.mkdirSync(path.join(tempRepo, 'backlog', 'tasks'), { recursive: true });
  const project = {
    id: 'gh-test',
    name: 'GH Test',
    codePrefix: 'GHT',
    repoPath: tempRepo,
    storageType: 'markdown',
    backlogDir: 'backlog',
    createdAt: new Date().toISOString()
  };

  // 1. Parse & validate GitHub Issue / PR references
  const fromUrl = parseGithubRef('https://github.com/acme/widgets/issues/42', 'issue');
  assert.deepEqual(fromUrl, { owner: 'acme', repo: 'widgets', number: 42, repoSlug: 'acme/widgets' });

  const fromShort = parseGithubRef('acme/widgets#99', 'pr');
  assert.deepEqual(fromShort, { owner: 'acme', repo: 'widgets', number: 99, repoSlug: 'acme/widgets' });

  const fromNum = parseGithubRef('#7', 'issue', 'acme/widgets');
  assert.deepEqual(fromNum, { owner: 'acme', repo: 'widgets', number: 7, repoSlug: 'acme/widgets' });

  assert.throws(
    () => parseGithubRef('#7', 'issue', null),
    (err) => err instanceof GithubBridgeError && err.statusCode === 400
  );
  assert.throws(
    () => parseGithubRef('https://evil.example.com/acme/widgets/issues/1', 'issue'),
    (err) => err instanceof GithubBridgeError && err.statusCode === 400
  );
  assert.throws(
    () => parseGithubRef('acme/widgets#0', 'pr'),
    (err) => err instanceof GithubBridgeError && err.statusCode === 400
  );

  // 2. Hybrid transport detection (gh -> token -> offline)
  const ghStatus = detectGithubTransport(tempRepo, {
    execFile: (cmd, args) => {
      if (cmd === 'git') return 'git@github.com:acme/widgets.git\n';
      if (cmd === 'gh' && args[0] === '--version') return 'gh version 2.60.0\n';
      if (cmd === 'gh' && args[0] === 'auth') return 'Logged in to github.com\n';
      throw new Error('unexpected');
    },
    env: {}
  });
  assert.equal(ghStatus.transport, 'gh');
  assert.equal(ghStatus.detectedRepo, 'acme/widgets');
  assert.equal(ghStatus.canImport, true);
  assert.equal(ghStatus.canPublish, true);

  const tokenStatus = detectGithubTransport(tempRepo, {
    execFile: (cmd) => {
      if (cmd === 'git') return 'https://github.com/acme/widgets.git\n';
      throw new Error('gh not installed');
    },
    env: { GITHUB_TOKEN: 'ghp_test_token_never_persisted' }
  });
  assert.equal(tokenStatus.transport, 'token');
  assert.equal(tokenStatus.hasEnvToken, true);
  assert.equal(tokenStatus.canPublish, true);

  const offlineStatus = detectGithubTransport(tempRepo, {
    execFile: () => {
      throw new Error('no git or gh');
    },
    env: {}
  });
  assert.equal(offlineStatus.transport, 'offline');
  assert.equal(offlineStatus.canImport, false);
  assert.equal(offlineStatus.canPublish, false);

  // 3. Build deterministic PR evidence Markdown (works 100% offline, no em-dashes)
  const md = buildPrEvidenceMarkdown(
    {
      code: 'GHT-001',
      title: 'Fix CSV delimiter parsing',
      status: 'review',
      claimedBy: 'antigravity:session-1',
      acceptanceCriteriaList: [
        { index: 1, text: 'Detect semicolon headers', checked: true, check: { raw: 'test:scripts/test-csv.js' } },
        { index: 2, text: 'Keep mobile buttons >= 44px', checked: false }
      ]
    },
    {
      taskId: 'GHT-001',
      claimedBy: 'antigravity:session-1',
      git: {
        available: true,
        branch: 'feat/csv-fix',
        worktreePath: tempRepo,
        isLinkedWorktree: false,
        worktrees: [],
        files: [],
        totalFiles: 2,
        insertions: 30,
        deletions: 4,
        diffSnippet: '',
        truncated: false
      },
      gates: {
        'gate-qa': {
          gate: 'gate-qa',
          status: 'pass',
          exitCode: 0,
          ranAt: new Date().toISOString(),
          durationMs: 200,
          command: 'gate-qa',
          summary: 'All checks passed',
          structured: null,
          rawOutput: '',
          truncated: false
        }
      },
      cacheUpdatedAt: null,
      collectedAt: new Date().toISOString()
    }
  );
  assert.match(md, /## Gripm Verification Evidence - GHT-001/);
  assert.match(md, /- \[x\] Detect semicolon headers `\[check: test:scripts\/test-csv\.js\]`/);
  assert.match(md, /\| `gate-qa` \| \*\*PASS\*\* \| 0 \| All checks passed \|/);
  assert.equal(md.includes('\u2014'), false, 'PR Markdown must not contain em-dash');

  // 4. Import GitHub Issue via mocked gh CLI -> creates local draft task
  const imported = await importGithubIssueToTask(project, 'https://github.com/acme/widgets/issues/15', {
    deps: {
      execFile: (cmd, args) => {
        if (cmd === 'git') return 'https://github.com/acme/widgets.git';
        if (cmd === 'gh' && args[0] === '--version') return 'gh 2.60';
        if (cmd === 'gh' && args[0] === 'auth') return 'ok';
        if (cmd === 'gh' && args[0] === 'api') {
          return JSON.stringify({
            title: 'Support dark mode contrast on mobile',
            body: 'Buttons need higher contrast.',
            html_url: 'https://github.com/acme/widgets/issues/15',
            state: 'open',
            labels: [{ name: 'bug' }, { name: 'urgent' }],
            user: { login: 'octocat' }
          });
        }
        throw new Error(`Unexpected command: ${cmd} ${args.join(' ')}`);
      },
      env: {}
    }
  });
  assert.equal(imported.ok, true);
  assert.equal(imported.transport, 'gh');
  assert.equal(imported.task.status, 'draft');
  assert.equal(imported.task.title, 'Support dark mode contrast on mobile');
  assert.ok(imported.task.labels.includes('github-import'));

  // 5. Publish PR evidence via mocked REST API (GITHUB_TOKEN fallback)
  let capturedFetchUrl = '';
  let capturedBody = '';
  const published = await publishEvidenceToPr(project, imported.task.code || imported.task.id, '#22', {
    repoOverride: 'acme/widgets',
    deps: {
      execFile: () => {
        throw new Error('gh unavailable');
      },
      env: { GITHUB_TOKEN: 'ghp_mock_token' },
      fetchFn: async (url, init) => {
        capturedFetchUrl = String(url);
        capturedBody = String(init?.body || '');
        return {
          ok: true,
          status: 201,
          json: async () => ({ html_url: 'https://github.com/acme/widgets/pull/22#issuecomment-999' })
        };
      }
    }
  });
  assert.equal(published.ok, true);
  assert.equal(published.transport, 'token');
  assert.equal(published.prNumber, 22);
  assert.equal(published.commentUrl, 'https://github.com/acme/widgets/pull/22#issuecomment-999');
  assert.equal(capturedFetchUrl, 'https://api.github.com/repos/acme/widgets/issues/22/comments');
  assert.match(capturedBody, /Gripm Verification Evidence/);

  // 6. MCP tool registration check
  assert.equal(isMcpGithubTool('gripm_import_github_issue'), true);
  assert.equal(isMcpGithubTool('gripm_format_pr_evidence'), true);
  assert.equal(isMcpGithubTool('gripm_publish_pr_evidence'), true);

  console.log('✅ test-github-bridge.js passed (6/6 checks)');
} finally {
  fs.rmSync(tempRepo, { recursive: true, force: true });
}
