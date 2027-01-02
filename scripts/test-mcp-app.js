#!/usr/bin/env node

/**
 * scripts/test-mcp-app.js
 * Headless verification for DEV-382: Gripm MCP App (ui://gripm/board.html,
 * resources capability, gripm_open_board entrypoint, app-only tools, and single-file CSP).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { extractSprintOptions, groupTasksByStage } from '../src/mcp-app/mcpAppHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const BINARY_PATH = path.join(ROOT, 'bin', 'gripm-mcp.js');
const BOARD_HTML_PATH = path.join(ROOT, 'dist', 'mcp-app', 'board.html');

const MAX_HTML_BYTES = 10 * 1024 * 1024;
const MAX_TOOL_PAYLOAD_BYTES = 1024 * 1024;

// 1. Static single-file HTML verification
assert.ok(fs.existsSync(BOARD_HTML_PATH), `Missing dist/mcp-app/board.html at ${BOARD_HTML_PATH}`);
const html = fs.readFileSync(BOARD_HTML_PATH, 'utf8');
const htmlBytes = Buffer.byteLength(html, 'utf8');
assert.ok(htmlBytes > 0 && htmlBytes < MAX_HTML_BYTES, `board.html size must be (0, 10 MiB), got ${htmlBytes}`);
assert.ok(!/<script[^>]+src\s*=/i.test(html), 'board.html must not contain external <script src=...>');
assert.ok(!/<link[^>]+rel\s*=\s*["']stylesheet["'][^>]+href\s*=/i.test(html), 'board.html must not contain external stylesheet <link href=...>');
assert.ok(!/http:\/\/localhost|127\.0\.0\.1/i.test(html), 'board.html must not reference localhost/127.0.0.1');

// 2. Isolated temp repo fixture
const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-mcp-app-test-'));
const tasksDir = path.join(tmpRepo, 'backlog', 'tasks');
fs.mkdirSync(tasksDir, { recursive: true });
fs.writeFileSync(path.join(tmpRepo, 'BACKLOG.md'), '# Backlog\n', 'utf8');
fs.writeFileSync(
  path.join(tasksDir, 'APP-001 - Sample MCP App Task.md'),
  [
    '---',
    'id: APP-001',
    'title: "Sample MCP App Task"',
    'status: draft',
    'priority: high',
    'type: feature',
    'sprint: "Sprint 1"',
    'milestone: "Sprint 1"',
    '---',
    '',
    '## Description',
    '',
    'Test task for MCP App.',
    '',
    '## Acceptance Criteria',
    '',
    '<!-- AC:BEGIN -->',
    '- [ ] #1 First criterion',
    '- [ ] #2 Second criterion',
    '<!-- AC:END -->',
    '',
    '## Implementation Plan',
    '',
    '<!-- SECTION:PLAN:BEGIN -->',
    '1. Update component view.',
    '2. Verify tests pass.',
    '<!-- SECTION:PLAN:END -->',
    ''
  ].join('\n'),
  'utf8'
);

function cleanup() {
  if (fs.existsSync(tmpRepo)) {
    try { fs.rmSync(tmpRepo, { recursive: true, force: true }); } catch {}
  }
}

const child = spawn(process.execPath, [BINARY_PATH, '--repo', tmpRepo], {
  stdio: ['pipe', 'pipe', 'pipe']
});

const responses = new Map();
let stdoutBuf = '';
let stderrBuf = '';

function send(msg) {
  child.stdin.write(JSON.stringify(msg) + '\n');
}

const completed = new Promise((resolve, reject) => {
  const timer = setTimeout(() => {
    child.kill('SIGKILL');
    reject(new Error(`Timeout waiting for MCP App JSON-RPC responses. Got ${responses.size}. stderr: ${stderrBuf}`));
  }, 15000);

  child.stderr.on('data', (chunk) => {
    stderrBuf += chunk.toString();
  });

  child.stdout.on('data', (chunk) => {
    stdoutBuf += chunk.toString();
    const lines = stdoutBuf.split('\n');
    stdoutBuf = lines.pop() || '';
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const parsed = JSON.parse(line);
        if (parsed.id !== undefined) {
          responses.set(parsed.id, parsed);
        }
      } catch {}
    }

    if (responses.size >= 9) {
      clearTimeout(timer);
      child.kill();
      resolve();
    }
  });
});

send({
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'mcp-app-test', version: '1.0' } }
});
send({ jsonrpc: '2.0', id: 2, method: 'resources/list', params: {} });
send({ jsonrpc: '2.0', id: 3, method: 'resources/read', params: { uri: 'ui://gripm/board.html' } });
send({ jsonrpc: '2.0', id: 4, method: 'resources/read', params: { uri: 'ui://gripm/missing.html' } });
send({ jsonrpc: '2.0', id: 5, method: 'tools/list', params: {} });
send({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'gripm_open_board', arguments: {} } });
send({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'gripm_app_get_task', arguments: { taskId: 'APP-001' } } });
send({
  jsonrpc: '2.0',
  id: 8,
  method: 'tools/call',
  params: { name: 'gripm_app_update_task', arguments: { taskId: 'APP-001', status: 'doing', toggleAcIndex: 1 } }
});
send({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'gripm_app_list_tasks', arguments: { openOnly: true } } });

try {
  await completed;

  // 3. Assert initialize capabilities
  const initRes = responses.get(1);
  assert.ok(initRes?.result?.capabilities?.resources, 'initialize must advertise capabilities.resources');
  assert.ok(initRes?.result?.capabilities?.tools, 'initialize must advertise capabilities.tools');

  // 4. Assert resources/list
  const listRes = responses.get(2);
  const resources = listRes?.result?.resources || [];
  const boardResMeta = resources.find((r) => r.uri === 'ui://gripm/board.html');
  assert.ok(boardResMeta, 'resources/list must include ui://gripm/board.html');
  assert.equal(boardResMeta.mimeType, 'text/html;profile=mcp-app');

  // 5. Assert resources/read
  const readRes = responses.get(3);
  const contents = readRes?.result?.contents || [];
  assert.equal(contents.length, 1);
  assert.equal(contents[0].uri, 'ui://gripm/board.html');
  assert.equal(contents[0].mimeType, 'text/html;profile=mcp-app');
  assert.ok(contents[0].text.includes('<div id="root"></div>'), 'resources/read must return built board.html');
  assert.ok(Buffer.byteLength(contents[0].text, 'utf8') < MAX_HTML_BYTES);

  // 6. Assert unknown resource returns error
  const badReadRes = responses.get(4);
  assert.ok(badReadRes?.error, 'resources/read for unknown URI must return JSON-RPC error');

  // 7. Assert tools/list metadata (DEV-426 slim default exposes 6 model-visible tools + 5 app-only UI tools)
  const tools = responses.get(5)?.result?.tools || [];
  const modelTools = tools.filter((t) => !(Array.isArray(t?._meta?.ui?.visibility) && t._meta.ui.visibility.includes('app')));
  const appTools = tools.filter((t) => Array.isArray(t?._meta?.ui?.visibility) && t._meta.ui.visibility.includes('app'));
  assert.equal(modelTools.length, 6, `Default slim tools/list must expose 6 model-visible tools, got ${modelTools.length}`);
  assert.equal(appTools.length, 5, `Default slim tools/list must expose 5 app-only UI tools, got ${appTools.length}`);
  assert.ok(appTools.some((t) => t.name === 'gripm_app_get_task'), 'tools/list must include app-only gripm_app_get_task in slim mode');
  const openBoardTool = tools.find((t) => t.name === 'gripm_open_board');
  assert.ok(openBoardTool, 'tools/list must include gripm_open_board');
  assert.equal(openBoardTool._meta?.ui?.resourceUri, 'ui://gripm/board.html');
  const entrypoints = openBoardTool._meta?.['com.google.antigravity/ui']?.entrypoints || [];
  assert.ok(entrypoints.some((e) => e.type === 'aux_pane'), 'gripm_open_board must declare aux_pane entrypoint');
  assert.ok(entrypoints.some((e) => e.type === 'global'), 'gripm_open_board must declare global entrypoint');

  // 8. Assert gripm_open_board({}) + < 1 MiB payload + projects list + sprint metadata
  const openRes = responses.get(6);
  assert.ok(!openRes?.result?.isError, `gripm_open_board({}) failed: ${JSON.stringify(openRes)}`);
  const openTask = openRes?.result?.structuredContent?.tasks?.find((t) => t.id === 'APP-001');
  assert.ok(openTask, 'gripm_open_board must return APP-001');
  assert.equal(openTask.sprint, 'Sprint 1', 'gripm_open_board task summary must expose sprint');
  assert.ok(
    Array.isArray(openRes?.result?.structuredContent?.projects) &&
      openRes.result.structuredContent.projects.some((p) => p.id === openRes.result.structuredContent.projectId),
    'gripm_open_board must expose selectable projects list including active project'
  );
  assert.ok(Buffer.byteLength(JSON.stringify(openRes.result), 'utf8') < MAX_TOOL_PAYLOAD_BYTES);

  // 9. Assert gripm_app_get_task
  const getRes = responses.get(7);
  assert.ok(!getRes?.result?.isError);
  assert.equal(getRes?.result?.structuredContent?.id, 'APP-001');
  assert.equal(getRes?.result?.structuredContent?.acceptanceCriteria?.length, 2);
  assert.ok(
    String(getRes?.result?.structuredContent?.implementationPlan || '').includes('Update component view'),
    'gripm_app_get_task must include implementationPlan'
  );
  assert.ok(Buffer.byteLength(JSON.stringify(getRes.result), 'utf8') < MAX_TOOL_PAYLOAD_BYTES);

  // 10. Assert gripm_app_update_task persists eagerly
  const updateRes = responses.get(8);
  assert.ok(!updateRes?.result?.isError, `gripm_app_update_task failed: ${JSON.stringify(updateRes)}`);
  assert.equal(updateRes?.result?.structuredContent?.status, 'doing');
  assert.equal(updateRes?.result?.structuredContent?.acDone, 1);

  const listAppRes = responses.get(9);
  assert.ok(!listAppRes?.result?.isError);
  const updatedSummary = listAppRes?.result?.structuredContent?.tasks?.find((t) => t.id === 'APP-001');
  assert.equal(updatedSummary?.status, 'doing');
  assert.equal(updatedSummary?.acDone, 1);

  // 11. Assert pure Mini-Board sprint sorting and stage grouping helpers
  const sampleTasks = [
    { id: 'T-1', title: 'Draft item', status: 'draft', priority: 'medium', sprint: 'Sprint 2', acDone: 0, acTotal: 1 },
    { id: 'T-2', title: 'Doing item', status: 'doing', priority: 'high', sprint: 'Sprint 36', acDone: 1, acTotal: 2 },
    { id: 'T-3', title: 'Review item', status: 'review', priority: 'high', sprint: 'Sprint 10', acDone: 2, acTotal: 2 },
    { id: 'T-4', title: 'Ready item', status: 'ready', priority: 'low', sprint: 'Sprint 36', acDone: 1, acTotal: 1 },
    { id: 'T-5', title: 'Done item', status: 'done', priority: 'low', acDone: 1, acTotal: 1 }
  ];
  const { sprints, hasUnassigned } = extractSprintOptions(sampleTasks);
  assert.deepEqual(sprints, ['Sprint 36', 'Sprint 10', 'Sprint 2'], 'Sprints must sort descending numerically');
  assert.equal(hasUnassigned, true, 'hasUnassigned must detect tasks without sprint/milestone');
  const grouped = groupTasksByStage(sampleTasks);
  assert.deepEqual(grouped.map((g) => [g.key, g.tasks.length]), [
    ['pending', 1],
    ['in_progress', 2],
    ['completed', 2]
  ]);

  console.log(`✅ MCP App tests passed (board.html: ${(htmlBytes / 1024).toFixed(1)} KiB, single-file CSP clean).`);
} finally {
  cleanup();
}
