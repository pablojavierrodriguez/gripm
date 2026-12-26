import fs from 'node:fs';
import os from 'node:os';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertMcpLifecycleResponses } from './testHelpers/mcpLifecycleAssertions.js';

console.log('🧪 Iniciando prueba de bin/gripm-mcp.js: repo health, guardrails LOC y lifecycle gates (DEV-357 / DEV-362)...');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const binaryPath = path.resolve(__dirname, '../bin/gripm-mcp.js');

const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-mcp-lifecycle-test-'));
const tmpTasksDir = path.join(tmpRepo, 'backlog/tasks');
fs.mkdirSync(tmpTasksDir, { recursive: true });

fs.writeFileSync(path.join(tmpRepo, 'BACKLOG.md'), '# Backlog\n', 'utf8');
fs.writeFileSync(
  path.join(tmpRepo, 'package.json'),
  JSON.stringify(
    {
      name: 'test-mcp-lifecycle-repo',
      version: '1.0.0',
      scripts: {
        'verify:changes': 'node -e "process.exit(0)"',
      },
    },
    null,
    2
  ),
  'utf8'
);

const testTaskPath = path.join(tmpTasksDir, 'DEV-998 - Gatekeeper Test Task.md');
fs.writeFileSync(
  testTaskPath,
  '---\nid: DEV-998\ntitle: "Gatekeeper Test Task"\nstatus: doing\n---\n\n## Acceptance Criteria\n\n<!-- AC:BEGIN -->\n- [x] #1 AC uno\n- [x] #2 AC dos\n<!-- AC:END -->\n',
  'utf8'
);

function cleanup() {
  if (fs.existsSync(tmpRepo)) {
    try {
      fs.rmSync(tmpRepo, { recursive: true, force: true });
    } catch {}
  }
}

process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(1); });
process.on('SIGTERM', () => { cleanup(); process.exit(1); });

const child = spawn(process.execPath, [binaryPath, '--repo', tmpRepo], {
  stdio: ['pipe', 'pipe', 'inherit']
});

let stdoutData = '';

child.stdout.on('data', (chunk) => {
  stdoutData += chunk.toString();
  checkReady();
});

function send(req) {
  child.stdin.write(JSON.stringify(req) + '\n');
}

// 18. DEV-357: Call gripm_get_repo_health with default arguments
send({
  jsonrpc: '2.0',
  id: 18,
  method: 'tools/call',
  params: {
    name: 'gripm_get_repo_health',
    arguments: {}
  }
});

// 19. DEV-357: Call gripm_get_repo_health with category: 'loc', limit: 2
send({
  jsonrpc: '2.0',
  id: 19,
  method: 'tools/call',
  params: {
    name: 'gripm_get_repo_health',
    arguments: {
      category: 'loc',
      limit: 2
    }
  }
});

// 20. DEV-357: Call gripm_get_repo_health with category: 'quality'
send({
  jsonrpc: '2.0',
  id: 20,
  method: 'tools/call',
  params: {
    name: 'gripm_get_repo_health',
    arguments: {
      category: 'quality'
    }
  }
});

// 21. DEV-357: Call gripm_get_repo_health with category: 'tests'
send({
  jsonrpc: '2.0',
  id: 21,
  method: 'tools/call',
  params: {
    name: 'gripm_get_repo_health',
    arguments: {
      category: 'tests'
    }
  }
});

// 22. DEV-357: Call gripm_get_repo_health with category: 'todos', limit: 1
send({
  jsonrpc: '2.0',
  id: 22,
  method: 'tools/call',
  params: {
    name: 'gripm_get_repo_health',
    arguments: {
      category: 'todos',
      limit: 1
    }
  }
});

// 23. DEV-357: Call gripm_get_repo_health with invalid limit (Must fail with validation error)
send({
  jsonrpc: '2.0',
  id: 23,
  method: 'tools/call',
  params: {
    name: 'gripm_get_repo_health',
    arguments: {
      limit: -5
    }
  }
});

// 24. DEV-357: Call gripm_get_repo_health with invalid category (Must fail with validation error)
send({
  jsonrpc: '2.0',
  id: 24,
  method: 'tools/call',
  params: {
    name: 'gripm_get_repo_health',
    arguments: {
      category: 'invalid_cat_xyz'
    }
  }
});

let guardrailSent = false;
let guardrailDisabledSent = false;
let dev362Step = 0;
let finished = false;

function checkReady() {
  if (finished) return;
  const lines = stdoutData.trim().split('\n').filter(Boolean);
  const count = lines.filter(l => {
    try { return JSON.parse(l); } catch { return false; }
  }).length;

  if (count >= 7 && !guardrailSent) {
    guardrailSent = true;
    const gripmDir = path.join(tmpRepo, '.gripm');
    fs.mkdirSync(gripmDir, { recursive: true });
    fs.writeFileSync(
      path.join(gripmDir, 'config.json'),
      JSON.stringify({ guardrails: { enforceLocCeiling: true } }, null, 2),
      'utf8'
    );
    const srcDir = path.join(tmpRepo, 'src');
    fs.mkdirSync(srcDir, { recursive: true });
    fs.writeFileSync(
      path.join(srcDir, 'giantModule.ts'),
      '// Large module\n' + 'export const a = 1;\n'.repeat(1050),
      'utf8'
    );

    // 25. DEV-357: Attempt transition to ready with enforceLocCeiling: true and >1000 LOC file (Must fail)
    send({
      jsonrpc: '2.0',
      id: 25,
      method: 'tools/call',
      params: {
        name: 'gripm_update_task',
        arguments: {
          taskId: 'DEV-998',
          status: 'ready'
        }
      }
    });

    // 26. DEV-357: Bypass guardrail using force: true (Must succeed with audit trace)
    send({
      jsonrpc: '2.0',
      id: 26,
      method: 'tools/call',
      params: {
        name: 'gripm_update_task',
        arguments: {
          taskId: 'DEV-998',
          status: 'ready',
          force: true
        }
      }
    });
    return;
  }

  if (count >= 9 && !guardrailDisabledSent) {
    guardrailDisabledSent = true;
    const configPath = path.join(tmpRepo, '.gripm', 'config.json');
    fs.writeFileSync(
      configPath,
      JSON.stringify({ guardrails: { enforceLocCeiling: false } }, null, 2),
      'utf8'
    );

    // 27. DEV-357: Transition to ready without strict guardrail (Must succeed non-blocking)
    send({
      jsonrpc: '2.0',
      id: 27,
      method: 'tools/call',
      params: {
        name: 'gripm_update_task',
        arguments: {
          taskId: 'DEV-998',
          status: 'ready'
        }
      }
    });
    return;
  }

  if (count >= 10 && dev362Step === 0) {
    dev362Step = 1;
    // DEV-362 Fixtures: draft task without ACs, draft task with ACs, blocked task with unresolved dep
    fs.writeFileSync(
      path.join(tmpTasksDir, 'DEV-960 - No AC Draft.md'),
      '---\nid: DEV-960\ntitle: "No AC Draft"\nstatus: draft\n---\n',
      'utf8'
    );
    fs.writeFileSync(
      path.join(tmpTasksDir, 'DEV-961 - Lifecycle Task.md'),
      '---\nid: DEV-961\ntitle: "Lifecycle Task"\nstatus: draft\n---\n\n## Acceptance Criteria\n\n<!-- AC:BEGIN -->\n- [ ] #1 Implement feature\n<!-- AC:END -->\n',
      'utf8'
    );
    fs.writeFileSync(
      path.join(tmpTasksDir, 'DEV-962 - Blocked Task.md'),
      '---\nid: DEV-962\ntitle: "Blocked Task"\nstatus: blocked\nblocked_reason: "Waiting on DEV-961"\ndependencies:\n  - "DEV-961"\n---\n\n## Acceptance Criteria\n\n<!-- AC:BEGIN -->\n- [ ] #1 Finish blocked work\n<!-- AC:END -->\n',
      'utf8'
    );

    // 28. T0 reject: draft -> doing without ACs
    send({
      jsonrpc: '2.0',
      id: 28,
      method: 'tools/call',
      params: { name: 'gripm_update_task', arguments: { taskId: 'DEV-960', status: 'doing', actorId: 'antigravity:dev-a' } }
    });
    // 29. T0 pass: draft -> doing with ACs (stamps claimed_by)
    send({
      jsonrpc: '2.0',
      id: 29,
      method: 'tools/call',
      params: { name: 'gripm_update_task', arguments: { taskId: 'DEV-961', status: 'doing', actorId: 'antigravity:dev-a' } }
    });
    return;
  }

  if (count >= 12 && dev362Step === 1) {
    dev362Step = 2;
    // 30. T1 reject: doing -> review with unchecked AC
    send({
      jsonrpc: '2.0',
      id: 30,
      method: 'tools/call',
      params: { name: 'gripm_update_task', arguments: { taskId: 'DEV-961', status: 'review' } }
    });
    // 31. T1 pass: doing -> review with checkAllAcs: true
    send({
      jsonrpc: '2.0',
      id: 31,
      method: 'tools/call',
      params: { name: 'gripm_update_task', arguments: { taskId: 'DEV-961', status: 'review', checkAllAcs: true } }
    });
    // 32. T_unblock reject: blocked -> doing while DEV-961 is not ready/done
    send({
      jsonrpc: '2.0',
      id: 32,
      method: 'tools/call',
      params: { name: 'gripm_update_task', arguments: { taskId: 'DEV-962', status: 'doing', actorId: 'antigravity:dev-b' } }
    });
    return;
  }

  if (count >= 15 && dev362Step === 2) {
    dev362Step = 3;
    // 33. T2 reject: review -> ready with same actorId (anti-self-certification)
    send({
      jsonrpc: '2.0',
      id: 33,
      method: 'tools/call',
      params: { name: 'gripm_update_task', arguments: { taskId: 'DEV-961', status: 'ready', actorId: 'antigravity:dev-a' } }
    });
    // 34. T2 pass: review -> ready with distinct QA actorId (auto-syncs BACKLOG.md)
    send({
      jsonrpc: '2.0',
      id: 34,
      method: 'tools/call',
      params: { name: 'gripm_update_task', arguments: { taskId: 'DEV-961', status: 'ready', actorId: 'antigravity:qa-b' } }
    });
    return;
  }

  if (count >= 17 && dev362Step === 3) {
    dev362Step = 4;
    // 35. T_unblock pass: blocked -> doing now that DEV-961 is ready (clears blocked_reason)
    send({
      jsonrpc: '2.0',
      id: 35,
      method: 'tools/call',
      params: { name: 'gripm_update_task', arguments: { taskId: 'DEV-962', status: 'doing', actorId: 'antigravity:dev-b' } }
    });
    // 36. manual-override config allows DEV-960 (no ACs) -> doing with audit trail
    fs.writeFileSync(
      path.join(tmpRepo, '.gripm', 'config.json'),
      JSON.stringify({ automation: 'manual-override' }, null, 2),
      'utf8'
    );
    send({
      jsonrpc: '2.0',
      id: 36,
      method: 'tools/call',
      params: { name: 'gripm_update_task', arguments: { taskId: 'DEV-960', status: 'doing' } }
    });
    return;
  }

  if (count >= 19) {
    finished = true;
    clearTimeout(timeoutHandle);
    setImmediate(runAssertions);
  }
}

const timeoutHandle = setTimeout(() => {
  if (finished) return;
  finished = true;
  runAssertions();
}, 15000);

function runAssertions() {
  try {
    child.kill();

    const lines = stdoutData.trim().split('\n').filter(Boolean);
    const responses = lines.map(l => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);

    assertMcpLifecycleResponses(responses);

    console.log('🎉 MCP Server repo health, LOC guardrails y lifecycle gates validados!');
    process.exit(0);
  } finally {
    cleanup();
  }
}
