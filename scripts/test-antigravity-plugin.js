import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  ALLOWED_MANIFEST_FIELDS,
  REPO_ROOT,
  buildPluginBundle,
  validatePluginBundle,
} from './build-antigravity-plugin.js';

console.log('🧪 Iniciando pruebas del plugin nativo de Antigravity (DEV-380 / DEV-385)...');

// 1. Validate bundle in repo root
const errors = validatePluginBundle(REPO_ROOT);
assert.deepEqual(errors, [], `Plugin bundle validation failed: ${errors.join('; ')}`);

const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'plugin.json'), 'utf8'));

for (const key of Object.keys(manifest)) {
  assert.ok(ALLOWED_MANIFEST_FIELDS.has(key), `Unexpected manifest key: ${key}`);
}
assert.equal(manifest.name, 'gripm');
assert.equal(manifest.displayName, 'Gripm');
assert.equal(manifest.version, pkg.version);
assert.equal(manifest.logo, 'assets/logo.svg');
assert.equal(manifest.suggestedPrompts.length, 3);
assert.ok(manifest.author && manifest.homepage && manifest.repository);

// 2. Validate logo.svg dimensions
const svg = fs.readFileSync(path.join(REPO_ROOT, 'assets/logo.svg'), 'utf8');
const vbMatch = svg.match(/viewBox="0\s+0\s+(\d+)\s+(\d+)"/);
assert.ok(vbMatch, 'assets/logo.svg must define a square viewBox');
assert.equal(vbMatch[1], vbMatch[2], 'assets/logo.svg viewBox must be square');
assert.ok(Number(vbMatch[1]) >= 128, 'assets/logo.svg viewBox must be >= 128x128');

// 3. Validate absence of rules/AGENTS.md (DEV-385 progressive disclosure via skills/gripm/SKILL.md)
assert.ok(
  !fs.existsSync(path.join(REPO_ROOT, 'rules/AGENTS.md')),
  'rules/AGENTS.md must NOT exist in the plugin bundle (DEV-385)'
);

// 4. Validate skills/gripm/SKILL.md parity
const canonicalSkill = fs.readFileSync(path.join(REPO_ROOT, '.agents/skills/gripm/SKILL.md'), 'utf8');
const bundledSkill = fs.readFileSync(path.join(REPO_ROOT, 'skills/gripm/SKILL.md'), 'utf8');
assert.equal(bundledSkill, canonicalSkill, 'skills/gripm/SKILL.md must match .agents/skills/gripm/SKILL.md');

// 4b. Vercel excludes .agents/, so the builder must fall back to the tracked plugin skill (DEV-408)
const fallbackRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-plugin-fallback-'));
try {
  fs.mkdirSync(path.join(fallbackRoot, 'skills/gripm'), { recursive: true });
  fs.copyFileSync(path.join(REPO_ROOT, 'package.json'), path.join(fallbackRoot, 'package.json'));
  fs.copyFileSync(path.join(REPO_ROOT, 'skills/gripm/SKILL.md'), path.join(fallbackRoot, 'skills/gripm/SKILL.md'));
  const fallbackResult = buildPluginBundle(fallbackRoot);
  assert.equal(fallbackResult.version, pkg.version);
  assert.equal(
    fs.readFileSync(path.join(fallbackRoot, 'skills/gripm/SKILL.md'), 'utf8'),
    bundledSkill,
    'Fallback build must preserve the tracked plugin skill'
  );

  fs.rmSync(path.join(fallbackRoot, 'skills'), { recursive: true, force: true });
  assert.throws(
    () => buildPluginBundle(fallbackRoot),
    /Missing canonical skill/,
    'Builder must still fail when neither skill source exists'
  );
} finally {
  fs.rmSync(fallbackRoot, { recursive: true, force: true });
}

// 5. Clean-room ${PLUGIN_ROOT} resolution + stdio MCP spawn test
const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-plugin-test-'));
const pluginRoot = path.join(tmpBase, 'plugin');
const targetRepo = path.join(tmpBase, 'workspace');
const isolatedHome = path.join(tmpBase, 'gripm-home');

function cleanup() {
  if (fs.existsSync(tmpBase)) {
    try {
      fs.rmSync(tmpBase, { recursive: true, force: true });
    } catch {}
  }
}
process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(1); });
process.on('SIGTERM', () => { cleanup(); process.exit(1); });

fs.mkdirSync(path.join(pluginRoot, 'bin'), { recursive: true });
fs.mkdirSync(path.join(pluginRoot, 'assets'), { recursive: true });
fs.mkdirSync(path.join(pluginRoot, 'skills/gripm'), { recursive: true });
fs.mkdirSync(path.join(pluginRoot, '.agents/skills/gripm'), { recursive: true });
fs.mkdirSync(path.join(targetRepo, 'backlog/tasks'), { recursive: true });
fs.mkdirSync(isolatedHome, { recursive: true });

fs.copyFileSync(path.join(REPO_ROOT, 'package.json'), path.join(pluginRoot, 'package.json'));
fs.copyFileSync(path.join(REPO_ROOT, 'plugin.json'), path.join(pluginRoot, 'plugin.json'));
fs.copyFileSync(path.join(REPO_ROOT, 'mcp_config.json'), path.join(pluginRoot, 'mcp_config.json'));
fs.copyFileSync(path.join(REPO_ROOT, 'assets/logo.svg'), path.join(pluginRoot, 'assets/logo.svg'));
fs.copyFileSync(path.join(REPO_ROOT, 'skills/gripm/SKILL.md'), path.join(pluginRoot, 'skills/gripm/SKILL.md'));
fs.copyFileSync(path.join(REPO_ROOT, '.agents/skills/gripm/SKILL.md'), path.join(pluginRoot, '.agents/skills/gripm/SKILL.md'));
fs.copyFileSync(path.join(REPO_ROOT, 'bin/gripm-mcp.js'), path.join(pluginRoot, 'bin/gripm-mcp.js'));

assert.deepEqual(validatePluginBundle(pluginRoot), [], 'Clean-room rule-free pluginRoot must pass validation');

// Verify stray rules/AGENTS.md is actively rejected by validatePluginBundle (DEV-385 AC #1)
fs.mkdirSync(path.join(pluginRoot, 'rules'), { recursive: true });
fs.writeFileSync(path.join(pluginRoot, 'rules/AGENTS.md'), '# Stray rule\n', 'utf8');
const strayErrors = validatePluginBundle(pluginRoot);
assert.ok(
  strayErrors.some((e) => e.includes('rules/AGENTS.md must not exist')),
  `Expected validatePluginBundle to reject stray rules/AGENTS.md, got: ${strayErrors.join('; ')}`
);
fs.rmSync(path.join(pluginRoot, 'rules'), { recursive: true, force: true });

// Verify stray passive hooks.json is actively rejected by validatePluginBundle (DEV-400)
fs.writeFileSync(path.join(pluginRoot, 'hooks.json'), '{}\n', 'utf8');
const strayHookErrors = validatePluginBundle(pluginRoot);
assert.ok(
  strayHookErrors.some((e) => e.includes('hooks.json must not exist')),
  `Expected validatePluginBundle to reject stray hooks.json, got: ${strayHookErrors.join('; ')}`
);
fs.rmSync(path.join(pluginRoot, 'hooks.json'), { force: true });

fs.writeFileSync(
  path.join(targetRepo, 'backlog/tasks/PLG-001 - Clean Room Plugin Task.md'),
  '---\nid: PLG-001\ntitle: "Clean Room Plugin Task"\nstatus: draft\npriority: medium\n---\n',
  'utf8'
);

const mcpConfig = JSON.parse(fs.readFileSync(path.join(pluginRoot, 'mcp_config.json'), 'utf8'));
const boardSrv = mcpConfig.mcpServers.board;
assert.equal(boardSrv.command, 'node');
const resolvedArgs = boardSrv.args.map((arg) => arg.replace(/\$\{PLUGIN_ROOT\}/g, pluginRoot));
assert.ok(fs.existsSync(resolvedArgs[0]), `Resolved binary must exist: ${resolvedArgs[0]}`);

await new Promise((resolve, reject) => {
  const child = spawn(process.execPath, resolvedArgs, {
    cwd: targetRepo,
    env: { ...process.env, GRIPM_HOME: isolatedHome },
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  let stdoutBuf = '';
  let stderrBuf = '';
  const responses = new Map();

  const timer = setTimeout(() => {
    child.kill('SIGKILL');
    reject(new Error(`Timeout waiting for MCP responses. stderr: ${stderrBuf}`));
  }, 15000);

  child.stderr.on('data', (d) => {
    stderrBuf += d.toString();
  });

  child.stdout.on('data', (chunk) => {
    stdoutBuf += chunk.toString();
    const lines = stdoutBuf.split('\n');
    stdoutBuf = lines.pop() || '';
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.id !== undefined) responses.set(msg.id, msg);
      } catch {}
    }

    if (responses.has(1) && responses.has(2) && responses.has(3)) {
      clearTimeout(timer);
      try {
        assert.ok(responses.get(1).result?.serverInfo?.name, 'initialize must return serverInfo');
        const tools = responses.get(2).result?.tools || [];
        const modelToolNames = tools
          .filter((t) => !(Array.isArray(t?._meta?.ui?.visibility) && t._meta.ui.visibility.includes('app')))
          .map((t) => t.name);
        const appToolNames = tools
          .filter((t) => Array.isArray(t?._meta?.ui?.visibility) && t._meta.ui.visibility.includes('app'))
          .map((t) => t.name);
        assert.deepEqual(
          modelToolNames,
          ['gripm_open_board', 'gripm_task', 'gripm_review', 'gripm_context', 'gripm_release', 'gripm_retro'],
          `Expected 6 model-visible slim gripm_* tools by default, got: ${modelToolNames.join(', ')}`
        );
        assert.deepEqual(
          appToolNames,
          ['gripm_app_list_tasks', 'gripm_app_get_task', 'gripm_app_update_task', 'gripm_app_get_evidence', 'gripm_app_review_task'],
          `Expected 5 app-only gripm_app_* tools by default, got: ${appToolNames.join(', ')}`
        );
        const tasksText = responses.get(3).result?.content?.[0]?.text || '';
        assert.ok(tasksText.includes('PLG-001'), `Expected PLG-001 in gripm_list_tasks output, got: ${tasksText}`);
        child.kill();
        resolve();
      } catch (err) {
        child.kill();
        reject(err);
      }
    }
  });

  const send = (obj) => child.stdin.write(JSON.stringify(obj) + '\n');
  send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'plugin-test', version: '1.0' } } });
  send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
  send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'gripm_list_tasks', arguments: {} } });
});

console.log('✅ Pruebas del plugin nativo de Antigravity (DEV-380) superadas.');
