import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO_ROOT } from './build-antigravity-plugin.js';

console.log('🧪 Iniciando pruebas de hooks Antigravity (DEV-381)...');

const hooksJsonPath = path.join(REPO_ROOT, 'hooks.json');
const nestedHooksPath = path.join(REPO_ROOT, 'hooks/hooks.json');
const sessionScript = path.join(REPO_ROOT, 'scripts/hooks/session-start.mjs');
const preToolScript = path.join(REPO_ROOT, 'scripts/hooks/pre-tool-use.mjs');

// 1. Root hooks.json structure & opt-in defaults
assert.ok(fs.existsSync(hooksJsonPath), 'Root hooks.json must exist');
assert.ok(!fs.existsSync(nestedHooksPath), 'Nested hooks/hooks.json must NOT exist');

const hooksCfg = JSON.parse(fs.readFileSync(hooksJsonPath, 'utf8'));
assert.equal(hooksCfg['gripm-board-session']?.enabled, false, 'gripm-board-session must default to enabled: false');
assert.equal(hooksCfg['gripm-board-status-guard']?.enabled, false, 'gripm-board-status-guard must default to enabled: false');
assert.ok(Array.isArray(hooksCfg['gripm-board-session']?.SessionStart), 'SessionStart must be a flat array');
assert.ok(Array.isArray(hooksCfg['gripm-board-status-guard']?.PreToolUse), 'PreToolUse must be a grouped array');

// 2. Script size (< 120 LOC) and zero external dependencies
for (const scriptPath of [sessionScript, preToolScript]) {
  assert.ok(fs.existsSync(scriptPath), `Missing hook script: ${scriptPath}`);
  const content = fs.readFileSync(scriptPath, 'utf8');
  const loc = content.split(/\r?\n/).length;
  assert.ok(loc < 120, `${path.basename(scriptPath)} must be < 120 LOC (got ${loc})`);
  const imports = [...content.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
  for (const spec of imports) {
    assert.ok(spec.startsWith('node:'), `${path.basename(scriptPath)} must have zero external deps (found "${spec}")`);
  }
}

function runHook(scriptPath, payload, extraEnv = {}, spawnCwd = REPO_ROOT) {
  const start = performance.now();
  const res = spawnSync(process.execPath, [scriptPath], {
    input: typeof payload === 'string' ? payload : JSON.stringify(payload),
    encoding: 'utf8',
    cwd: spawnCwd,
    env: { ...process.env, ...extraEnv },
  });
  const ms = performance.now() - start;
  assert.equal(res.status, 0, `${path.basename(scriptPath)} exited with ${res.status}: ${res.stderr}`);
  // Allow OS process spawn overhead on Windows/CI while ensuring fast (< 1s) total roundtrip
  assert.ok(ms < 1000, `${path.basename(scriptPath)} took ${ms.toFixed(1)}ms (>= 1000ms)`);
  const parsed = JSON.parse(res.stdout.trim());
  return { parsed, ms };
}

const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-hooks-test-'));
try {
  // 3. SessionStart: silent no-op outside Gripm repo
  const nonGripmDir = path.join(tmpBase, 'plain-repo');
  fs.mkdirSync(nonGripmDir, { recursive: true });
  const nonGripm = runHook(sessionScript, { cwd: nonGripmDir, workspacePaths: [nonGripmDir] });
  assert.deepEqual(nonGripm.parsed, {}, 'Non-Gripm repo must return {}');

  // 4. SessionStart: injects 1 concise summary line when backlog/tasks/ exists
  const gripmDir = path.join(tmpBase, 'gripm-repo');
  const tasksDir = path.join(gripmDir, 'backlog/tasks');
  fs.mkdirSync(tasksDir, { recursive: true });
  fs.writeFileSync(path.join(tasksDir, 'T-1.md'), '---\nid: T-1\nstatus: doing\n---\n', 'utf8');
  fs.writeFileSync(path.join(tasksDir, 'T-2.md'), '---\nid: T-2\nstatus: review\n---\n', 'utf8');
  fs.writeFileSync(path.join(tasksDir, 'T-3.md'), '---\nid: T-3\nstatus: ready\n---\n', 'utf8');
  fs.writeFileSync(path.join(tasksDir, 'T-4.md'), '---\nid: T-4\nstatus: done\n---\n', 'utf8');

  const withTasks = runHook(sessionScript, { cwd: gripmDir });
  const msg = withTasks.parsed?.injectSteps?.[0]?.systemMessage?.systemMessage;
  assert.ok(typeof msg === 'string' && msg.includes('3 open (1 doing, 1 review, 1 ready)'), `Unexpected summary: ${msg}`);

  // 5. SessionStart: supports .gripm/backlog.json fallback
  const jsonRepo = path.join(tmpBase, 'json-repo');
  fs.mkdirSync(path.join(jsonRepo, '.gripm'), { recursive: true });
  fs.writeFileSync(
    path.join(jsonRepo, '.gripm/backlog.json'),
    JSON.stringify({ tasks: [{ status: 'doing' }, { status: 'done' }] }),
    'utf8'
  );
  const withJson = runHook(sessionScript, { workspacePath: jsonRepo });
  const jsonMsg = withJson.parsed?.injectSteps?.[0]?.systemMessage?.systemMessage;
  assert.ok(jsonMsg?.includes('1 open (1 doing, 0 review, 0 ready)'), `Unexpected JSON summary: ${jsonMsg}`);

  // 6. SessionStart: invalid stdin degrades gracefully
  const badStdin = runHook(sessionScript, 'not-json', {}, nonGripmDir);
  assert.deepEqual(badStdin.parsed, {});

  // 7. PreToolUse: catches unauthorized status: "done"
  const blockSingle = runHook(preToolScript, {
    toolCall: { id: '1', name: 'gripm_update_task', args: { taskId: 'DEV-1', status: 'done' } },
  });
  assert.equal(blockSingle.parsed.decision, 'force_ask');
  assert.ok(typeof blockSingle.parsed.reason === 'string' && blockSingle.parsed.reason.length > 10);

  const blockBulk = runHook(preToolScript, {
    toolCall: { id: '2', name: 'gripm_bulk_update_tasks', args: { taskIds: ['DEV-1'], updates: { status: 'done' } } },
  });
  assert.equal(blockBulk.parsed.decision, 'force_ask');

  // 8. PreToolUse: allows normal draft -> doing -> review -> ready transitions
  for (const status of ['ideas', 'draft', 'doing', 'review', 'ready']) {
    const ok = runHook(preToolScript, {
      toolCall: { id: `ok-${status}`, name: 'gripm_update_task', args: { taskId: 'DEV-1', status } },
    });
    assert.deepEqual(ok.parsed, {}, `Status "${status}" must pass through cleanly`);
  }

  // 9. PreToolUse: allows non-status updates and authorized release context
  const toggleOnly = runHook(preToolScript, {
    toolCall: { id: '3', name: 'gripm_update_task', args: { taskId: 'DEV-1', toggleAcIndex: 1 } },
  });
  assert.deepEqual(toggleOnly.parsed, {});

  const releaseOk = runHook(
    preToolScript,
    { toolCall: { id: '4', name: 'gripm_update_task', args: { taskId: 'DEV-1', status: 'done' } } },
    { GRIPM_RELEASE_CONTEXT: '1' }
  );
  assert.deepEqual(releaseOk.parsed, {});
} finally {
  fs.rmSync(tmpBase, { recursive: true, force: true });
}

console.log('✅ Pruebas de hooks Antigravity (DEV-381) superadas.');
