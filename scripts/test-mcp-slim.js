#!/usr/bin/env node

/**
 * scripts/test-mcp-slim.js
 *
 * Black-box verification for DEV-426:
 * - Default `gripm-mcp` exposes exactly 6 slim tools in `tools/list`
 * - `--tools full` and `GRIPM_MCP_TOOLS=full` expose all 27 classic tools in `tools/list`
 * - All 6 slim tools dispatch their actions end-to-end
 * - In default slim mode, classic tool names (`gripm_list_tasks`, `gripm_get_task`, `gripm_app_list_tasks`) still succeed via `tools/call`
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BINARY = path.join(ROOT, 'bin', 'gripm-mcp.js');

const EXPECTED_SLIM = [
  'gripm_open_board',
  'gripm_task',
  'gripm_review',
  'gripm_context',
  'gripm_release',
  'gripm_retro'
];

function runMcpSession(cliArgs, requests, envOverrides = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [BINARY, ...cliArgs], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, ...envOverrides }
    });
    const responses = new Map();
    let stdoutBuf = '';
    let stderrBuf = '';

    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`Timeout waiting for ${requests.length} MCP responses (got ${responses.size}). stderr: ${stderrBuf}`));
    }, 15000);

    child.stderr.on('data', (d) => { stderrBuf += d.toString(); });
    child.stdout.on('data', (chunk) => {
      stdoutBuf += chunk.toString();
      const lines = stdoutBuf.split('\n');
      stdoutBuf = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const parsed = JSON.parse(line);
          if (parsed.id !== undefined) responses.set(parsed.id, parsed);
        } catch {}
      }
      if (responses.size >= requests.length) {
        clearTimeout(timer);
        child.kill();
        resolve(responses);
      }
    });

    for (const req of requests) {
      child.stdin.write(JSON.stringify(req) + '\n');
    }
  });
}

function parseToolText(res) {
  assert.ok(!res?.result?.isError, `Expected non-error MCP response, got: ${JSON.stringify(res)}`);
  return JSON.parse(res.result.content[0].text);
}

const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-mcp-slim-test-'));
try {
  const tasksDir = path.join(tmpRepo, 'backlog', 'tasks');
  fs.mkdirSync(tasksDir, { recursive: true });
  fs.writeFileSync(path.join(tmpRepo, 'BACKLOG.md'), '# Backlog\n', 'utf8');
  fs.writeFileSync(
    path.join(tmpRepo, 'package.json'),
    JSON.stringify({ name: 'slim-mcp-repo', version: '1.0.0', scripts: { ok: 'node -e "process.exit(0)"' } }, null, 2),
    'utf8'
  );
  fs.writeFileSync(
    path.join(tasksDir, 'SLM-001 - Reviewable Task.md'),
    '---\nid: SLM-001\ntitle: "Reviewable Task"\nstatus: review\npriority: urgent\ntype: feature\n---\n\n## Acceptance Criteria\n\n<!-- AC:BEGIN -->\n- [x] #1 Passes [check: script:ok]\n<!-- AC:END -->\n',
    'utf8'
  );

  // 1. Default slim mode: 6 tools, action dispatch, AND legacy classic fallback
  const slimReqs = [
    { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'gripm_open_board', arguments: {} } },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'gripm_task', arguments: { action: 'next', limit: 3 } } },
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'gripm_task', arguments: { action: 'get', taskId: 'SLM-001' } } },
    { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'gripm_task', arguments: { action: 'create', title: 'Created via slim' } } },
    { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'gripm_review', arguments: { action: 'evidence', taskId: 'SLM-001' } } },
    { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'gripm_review', arguments: { action: 'check_ac', taskId: 'SLM-001', acIndex: 1 } } },
    { jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'gripm_review', arguments: { action: 'approve', taskId: 'SLM-001', reviewer: 'QA' } } },
    { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'gripm_context', arguments: { action: 'stats' } } },
    { jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name: 'gripm_context', arguments: { action: 'projects' } } },
    { jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 'gripm_release', arguments: { action: 'list' } } },
    { jsonrpc: '2.0', id: 12, method: 'tools/call', params: { name: 'gripm_retro', arguments: { action: 'create', sprintId: 'sprint-1', whatWentWell: 'Fast' } } },
    { jsonrpc: '2.0', id: 13, method: 'tools/call', params: { name: 'gripm_retro', arguments: { action: 'list' } } },
    // Backwards-compatible classic tool calls in slim mode:
    { jsonrpc: '2.0', id: 14, method: 'tools/call', params: { name: 'gripm_list_tasks', arguments: {} } },
    { jsonrpc: '2.0', id: 15, method: 'tools/call', params: { name: 'gripm_get_task', arguments: { taskId: 'SLM-001' } } },
    { jsonrpc: '2.0', id: 16, method: 'tools/call', params: { name: 'gripm_app_list_tasks', arguments: {} } }
  ];

  const slimRes = await runMcpSession(['--repo', tmpRepo], slimReqs);
  const slimAllTools = slimRes.get(1)?.result?.tools || [];
  const slimModelTools = slimAllTools
    .filter((t) => !(Array.isArray(t?._meta?.ui?.visibility) && t._meta.ui.visibility.includes('app')))
    .map((t) => t.name);
  const slimAppTools = slimAllTools
    .filter((t) => Array.isArray(t?._meta?.ui?.visibility) && t._meta.ui.visibility.includes('app'))
    .map((t) => t.name);
  assert.deepEqual(slimModelTools, EXPECTED_SLIM, `Default slim model-visible tools/list mismatch: ${slimModelTools.join(', ')}`);
  assert.deepEqual(
    slimAppTools,
    ['gripm_app_list_tasks', 'gripm_app_get_task', 'gripm_app_update_task', 'gripm_app_get_evidence', 'gripm_app_review_task'],
    `Default slim app-only tools/list mismatch: ${slimAppTools.join(', ')}`
  );

  assert.ok(!slimRes.get(2)?.result?.isError, 'gripm_open_board failed');
  assert.equal(parseToolText(slimRes.get(3)).items[0].id, 'SLM-001');
  assert.equal(parseToolText(slimRes.get(4)).task.id, 'SLM-001');
  assert.equal(parseToolText(slimRes.get(5)).ok, true);
  assert.equal(parseToolText(slimRes.get(6)).taskId, 'SLM-001');
  assert.equal(parseToolText(slimRes.get(7)).ok, true);
  assert.equal(parseToolText(slimRes.get(8)).ok, true);
  assert.ok(parseToolText(slimRes.get(9)).summary.total >= 2);
  assert.ok(Array.isArray(parseToolText(slimRes.get(10)).projects));
  assert.equal(typeof parseToolText(slimRes.get(11)).totalReleases, 'number');
  assert.equal(parseToolText(slimRes.get(12)).ok, true);
  assert.equal(parseToolText(slimRes.get(13)).total, 1);

  // Classic fallback assertions in slim mode
  assert.ok(parseToolText(slimRes.get(14)).tasks.some((t) => t.id === 'SLM-001'));
  assert.equal(parseToolText(slimRes.get(15)).task.id, 'SLM-001');
  assert.ok(!slimRes.get(16)?.result?.isError, 'gripm_app_list_tasks fallback failed in slim mode');

  // 2. --tools full CLI flag exposes 27 classic tools (including visibility: ['app'] on app tools)
  const fullFlagRes = await runMcpSession(['--tools', 'full', '--repo', tmpRepo], [
    { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }
  ]);
  const fullFlagTools = fullFlagRes.get(1)?.result?.tools || [];
  assert.equal(fullFlagTools.length, 27, `Expected 27 tools with --tools full, got ${fullFlagTools.length}`);
  const appListTool = fullFlagTools.find((t) => t.name === 'gripm_app_list_tasks');
  assert.deepEqual(appListTool?._meta?.ui?.visibility, ['app']);

  // 3. GRIPM_MCP_TOOLS=full env var exposes 27 classic tools
  const fullEnvRes = await runMcpSession(['--repo', tmpRepo], [
    { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }
  ], { GRIPM_MCP_TOOLS: 'full' });
  const fullEnvTools = fullEnvRes.get(1)?.result?.tools || [];
  assert.equal(fullEnvTools.length, 27, `Expected 27 tools with GRIPM_MCP_TOOLS=full, got ${fullEnvTools.length}`);

  console.log('✅ MCP slim mode (6 tools), --tools full (27 tools), GRIPM_MCP_TOOLS=full, and legacy fallback verified.');
} finally {
  fs.rmSync(tmpRepo, { recursive: true, force: true });
}
