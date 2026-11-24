import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseFileUri, validateWorkspacePath } from './mcpWorkspaceResolver.ts';

console.log('🧪 Iniciando suite de pruebas mcpWorkspaceResolver y multi-workspace MCP (DEV-379)...');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const binaryPath = path.resolve(__dirname, '../bin/gripm-mcp.js');

// --- 1. Unit tests: cross-platform file:// URI parsing ---
assert.equal(
  parseFileUri('file:///C:/Users/Pablo/Proyectos/gripm', 'win32'),
  'C:\\Users\\Pablo\\Proyectos\\gripm',
  'Should parse Windows drive-letter file:// URI'
);
assert.equal(
  parseFileUri('file:///c%3A/Users/Pablo/my%20repo', 'win32'),
  'c:\\Users\\Pablo\\my repo',
  'Should decode percent-encoded Windows file:// URI'
);
assert.equal(
  parseFileUri('file:///home/alice/projects/gripm', 'linux'),
  '/home/alice/projects/gripm',
  'Should parse POSIX file:// URI'
);
assert.equal(
  parseFileUri('file://localhost/home/alice/projects/gripm', 'linux'),
  '/home/alice/projects/gripm',
  'Should parse file://localhost/ POSIX URI'
);
assert.equal(parseFileUri('https://example.com/repo'), null, 'Should reject https:// URI');
assert.equal(parseFileUri('file://evil-remote-host/share/repo'), null, 'Should reject remote host file:// URI');
assert.equal(parseFileUri('not-a-uri'), null, 'Should reject malformed URI');

// --- 2. Unit tests: SEC-03 validation ---
const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-mw-test-'));
const repoA = path.join(tmpBase, 'repo-a');
const repoB = path.join(tmpBase, 'repo-b');
const isolatedHome = path.join(tmpBase, 'gripm-home');
const dummyFile = path.join(tmpBase, 'not-a-dir.txt');

function cleanup() {
  if (fs.existsSync(tmpBase)) {
    try { fs.rmSync(tmpBase, { recursive: true, force: true }); } catch {}
  }
}
process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(1); });
process.on('SIGTERM', () => { cleanup(); process.exit(1); });

fs.mkdirSync(path.join(repoA, 'backlog/tasks'), { recursive: true });
fs.mkdirSync(path.join(repoB, 'backlog/tasks'), { recursive: true });
fs.mkdirSync(isolatedHome, { recursive: true });
fs.writeFileSync(dummyFile, 'hello', 'utf8');

fs.writeFileSync(
  path.join(repoA, 'backlog/tasks', 'AAA-001 - Task A.md'),
  '---\nid: AAA-001\ntitle: "Task in Repo A"\nstatus: draft\npriority: medium\n---\n',
  'utf8'
);
fs.writeFileSync(
  path.join(repoB, 'backlog/tasks', 'BBB-001 - Task B.md'),
  '---\nid: BBB-001\ntitle: "Task in Repo B"\nstatus: doing\npriority: high\n---\n',
  'utf8'
);

assert.equal(validateWorkspacePath(repoA), path.resolve(repoA), 'Should accept valid temp workspace');
assert.throws(
  () => validateWorkspacePath(path.join(tmpBase, 'missing-dir')),
  /\[MCP Security\]/,
  'Should reject non-existent directory'
);
assert.throws(
  () => validateWorkspacePath(dummyFile),
  /\[MCP Security\]/,
  'Should reject file path instead of directory'
);
assert.throws(
  () => validateWorkspacePath(path.parse(tmpBase).root),
  /\[MCP Security\]/,
  'Should reject filesystem root'
);
const protectedDir = process.platform === 'win32' ? 'C:\\Windows' : '/etc';
if (fs.existsSync(protectedDir)) {
  assert.throws(
    () => validateWorkspacePath(protectedDir),
    /\[MCP Security\]/,
    'Should reject protected system directory'
  );
}

console.log('  ✔ Pruebas unitarias de parseFileUri y SEC-03 superadas.');

// --- 3. Integration test: bin/gripm-mcp.js stdio roots/list + repoPath ---
async function runStdioIntegrationTest() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [binaryPath], {
      cwd: tmpBase, // No backlog in cwd, no --repo flag (simulates global plugin launch)
      env: {
        ...process.env,
        GRIPM_HOME: isolatedHome,
        GRIPM_REGISTRY_PATH: path.join(isolatedHome, 'registry.json')
      },
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let stderrBuf = '';
    child.stderr.on('data', (d) => { stderrBuf += d.toString(); });

    let stdoutBuf = '';
    const responses = new Map();
    const waitResolvers = new Map();
    let rootsRequestsSeen = 0;

    function send(msg) {
      child.stdin.write(JSON.stringify(msg) + '\n');
    }

    function waitForResponse(id, timeoutMs = 5000) {
      if (responses.has(id)) return Promise.resolve(responses.get(id));
      return new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error(`Timeout waiting for response id=${id}. stderr=${stderrBuf}`)), timeoutMs);
        waitResolvers.set(id, (msg) => {
          clearTimeout(t);
          res(msg);
        });
      });
    }

    let rootsPhase = 1;
    let onSecondRootsSent = null;

    child.stdout.on('data', (chunk) => {
      stdoutBuf += chunk.toString();
      const lines = stdoutBuf.split('\n');
      stdoutBuf = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim()) continue;
        const msg = JSON.parse(line);
        if (msg.method === 'roots/list' && msg.id !== undefined) {
          rootsRequestsSeen++;
          const badUri = process.platform === 'win32' ? 'file:///C:/Windows' : 'file:///etc';
          const rootTarget = rootsPhase === 1 ? repoA : repoB;
          send({
            jsonrpc: '2.0',
            id: msg.id,
            result: {
              roots: [
                { uri: badUri, name: 'Protected System Root' },
                { uri: pathToFileURL(rootTarget).href, name: `Repo ${rootsPhase}` }
              ]
            }
          });
          if (rootsPhase === 2 && onSecondRootsSent) {
            onSecondRootsSent();
          }
          continue;
        }
        if (msg.id !== undefined) {
          responses.set(msg.id, msg);
          const resolver = waitResolvers.get(msg.id);
          if (resolver) {
            waitResolvers.delete(msg.id);
            resolver(msg);
          }
        }
      }
    });

    (async () => {
      // 1. Initialize with roots capability
      send({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: { roots: { listChanged: true } },
          clientInfo: { name: 'test-global-plugin-client', version: '1.0.0' }
        }
      });
      const initRes = await waitForResponse(1);
      assert.ok(initRes.result?.capabilities?.tools, 'Initialize must return tools capability');

      // 2. Send notifications/initialized -> triggers roots/list
      send({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} });

      // 3. Call gripm_list_tasks with no args -> should resolve Repo A via MCP roots
      send({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: 'gripm_list_tasks', arguments: {} }
      });
      const listARes = await waitForResponse(2);
      assert.ok(!listARes.result.isError, `Expected Repo A list to succeed, got: ${JSON.stringify(listARes)}`);
      const payloadA = JSON.parse(listARes.result.content[0].text);
      assert.equal(payloadA.tasks.length, 1);
      assert.equal(payloadA.tasks[0].id, 'AAA-001', 'MCP roots should auto-discover Repo A');
      assert.ok(rootsRequestsSeen >= 1, 'Server should have queried roots/list');

      // 4. Call gripm_list_tasks with explicit repoPath=repoB -> overrides MCP roots
      send({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'gripm_list_tasks', arguments: { repoPath: repoB } }
      });
      const listBRes = await waitForResponse(3);
      assert.ok(!listBRes.result.isError, 'Explicit repoPath=repoB should succeed');
      const payloadB = JSON.parse(listBRes.result.content[0].text);
      assert.equal(payloadB.tasks.length, 1);
      assert.equal(payloadB.tasks[0].id, 'BBB-001', 'Explicit repoPath should switch workspace to Repo B');

      // 5. Call gripm_get_task with explicit repoPath=repoB
      send({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'gripm_get_task', arguments: { taskId: 'BBB-001', repoPath: repoB } }
      });
      const getBRes = await waitForResponse(4);
      assert.ok(!getBRes.result.isError, 'gripm_get_task with repoPath should succeed');
      const getBPayload = JSON.parse(getBRes.result.content[0].text);
      assert.equal(getBPayload.found, true);

      // 6. SEC-03: Call gripm_list_tasks with system root repoPath -> must fail cleanly
      send({
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: { name: 'gripm_list_tasks', arguments: { repoPath: path.parse(tmpBase).root } }
      });
      const secErrRes = await waitForResponse(5);
      assert.equal(secErrRes.result.isError, true, 'System root repoPath must return isError: true');
      assert.match(secErrRes.result.content[0].text, /\[MCP Security\]/);

      // 7. Notify roots/list_changed -> switch root to Repo B dynamically
      rootsPhase = 2;
      const secondRootsPromise = new Promise((res) => { onSecondRootsSent = res; });
      send({ jsonrpc: '2.0', method: 'notifications/roots/list_changed', params: {} });
      await secondRootsPromise;
      // Small tick to let server process the roots/list response
      await new Promise((r) => setTimeout(r, 50));

      send({
        jsonrpc: '2.0',
        id: 6,
        method: 'tools/call',
        params: { name: 'gripm_list_tasks', arguments: {} }
      });
      const listAfterChange = await waitForResponse(6);
      assert.ok(!listAfterChange.result.isError);
      const payloadAfterChange = JSON.parse(listAfterChange.result.content[0].text);
      assert.equal(payloadAfterChange.tasks[0].id, 'BBB-001', 'roots/list_changed should update active workspace to Repo B');

      child.stdin.end();
      child.on('exit', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`gripm-mcp exited with code ${code}. stderr=${stderrBuf}`));
      });
    })().catch((err) => {
      try { child.kill(); } catch {}
      reject(err);
    });
  });
}

await runStdioIntegrationTest();
console.log('  ✔ Pruebas de integracion stdio (MCP roots/list, repoPath, SEC-03, list_changed) superadas.');
