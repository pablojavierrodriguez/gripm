import fs from 'node:fs';
import os from 'node:os';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

    console.log(`📡 Recibidas ${responses.length} respuestas JSON-RPC`);

    // DEV-357: gripm_get_repo_health tool assertions
    const healthRes = responses.find(r => r.id === 18);
    if (!healthRes || healthRes.error || healthRes.result?.isError) {
      throw new Error(`DEV-357: Llamada a gripm_get_repo_health falló: ${JSON.stringify(healthRes)}`);
    }
    const healthData = JSON.parse(healthRes.result.content[0].text);
    if (typeof healthData.score !== 'number' || !healthData.summary || !healthData.loc || !healthData.quality || !healthData.tests || !healthData.todos) {
      throw new Error(`DEV-357: Estructura de gripm_get_repo_health no conforme: ${JSON.stringify(healthData)}`);
    }
    console.log(`✅ [18/36] DEV-357 gripm_get_repo_health: Diagnóstico general recibido (score: ${healthData.score}/100)`);

    const locHealthRes = responses.find(r => r.id === 19);
    if (!locHealthRes || locHealthRes.result?.isError) {
      throw new Error(`DEV-357: gripm_get_repo_health (loc) falló: ${JSON.stringify(locHealthRes)}`);
    }
    const locHealthData = JSON.parse(locHealthRes.result.content[0].text);
    if (!locHealthData.loc || !Array.isArray(locHealthData.loc.violations) || locHealthData.loc.violations.length > 2) {
      throw new Error(`DEV-357: gripm_get_repo_health (loc) estructura o límite inválido: ${JSON.stringify(locHealthData)}`);
    }
    console.log(`✅ [19/36] DEV-357 gripm_get_repo_health (loc): Retorna violaciones LOC respetando limit`);

    const qualityRes = responses.find(r => r.id === 20);
    if (!qualityRes || qualityRes.result?.isError) {
      throw new Error(`DEV-357: gripm_get_repo_health (quality) falló: ${JSON.stringify(qualityRes)}`);
    }
    const qualityData = JSON.parse(qualityRes.result.content[0].text);
    if (!qualityData.quality || !Array.isArray(qualityData.quality.suppressions)) {
      throw new Error(`DEV-357: gripm_get_repo_health (quality) estructura inválida: ${JSON.stringify(qualityData)}`);
    }
    console.log(`✅ [20/36] DEV-357 gripm_get_repo_health (quality): Retorna supresiones de calidad`);

    const testsRes = responses.find(r => r.id === 21);
    if (!testsRes || testsRes.result?.isError) {
      throw new Error(`DEV-357: gripm_get_repo_health (tests) falló: ${JSON.stringify(testsRes)}`);
    }
    const testsData = JSON.parse(testsRes.result.content[0].text);
    if (!testsData.tests || typeof testsData.tests.hasTests !== 'boolean') {
      throw new Error(`DEV-357: gripm_get_repo_health (tests) estructura inválida: ${JSON.stringify(testsData)}`);
    }
    console.log(`✅ [21/36] DEV-357 gripm_get_repo_health (tests): Retorna framework y comandos de test`);

    const todosRes = responses.find(r => r.id === 22);
    if (!todosRes || todosRes.result?.isError) {
      throw new Error(`DEV-357: gripm_get_repo_health (todos) falló: ${JSON.stringify(todosRes)}`);
    }
    const todosData = JSON.parse(todosRes.result.content[0].text);
    if (!Array.isArray(todosData.todos) || todosData.todos.length > 1) {
      throw new Error(`DEV-357: gripm_get_repo_health (todos) estructura o límite inválido: ${JSON.stringify(todosData)}`);
    }
    console.log(`✅ [22/36] DEV-357 gripm_get_repo_health (todos): Retorna lista de TODOs respetando limit`);

    const badLimitRes = responses.find(r => r.id === 23);
    if (!badLimitRes?.result?.isError || !badLimitRes.result.content[0].text.includes("Invalid parameter 'limit'")) {
      throw new Error(`DEV-357: Se esperaba fallo por limit inválido en gripm_get_repo_health: ${JSON.stringify(badLimitRes)}`);
    }
    console.log(`✅ [23/36] DEV-357 gripm_get_repo_health: Rechazó limit inválido`);

    const badCatRes = responses.find(r => r.id === 24);
    if (!badCatRes?.result?.isError || !badCatRes.result.content[0].text.includes("Invalid parameter 'category'")) {
      throw new Error(`DEV-357: Se esperaba fallo por category inválida en gripm_get_repo_health: ${JSON.stringify(badCatRes)}`);
    }
    console.log(`✅ [24/36] DEV-357 gripm_get_repo_health: Rechazó category inválida`);

    // DEV-357: Guardrail enforcement and bypass assertions
    const guardrailRejectRes = responses.find(r => r.id === 25);
    if (!guardrailRejectRes?.result?.isError || !guardrailRejectRes.result.content[0].text.includes('[MCP Gatekeeper]') || !guardrailRejectRes.result.content[0].text.includes('1000 LOC ceiling')) {
      throw new Error(`DEV-357: Se esperaba rechazo de Gatekeeper por techo de 1000 LOC, recibido: ${JSON.stringify(guardrailRejectRes)}`);
    }
    console.log(`✅ [25/36] DEV-357 Gatekeeper Guardrail: Rechazó transición a ready por superar 1000 LOC en archivo modificado`);

    const guardrailForceRes = responses.find(r => r.id === 26);
    if (guardrailForceRes?.result?.isError) {
      throw new Error(`DEV-357: Transición con force: true falló: ${JSON.stringify(guardrailForceRes)}`);
    }
    const forcePayload = JSON.parse(guardrailForceRes.result.content[0].text);
    if (!forcePayload.warning?.includes('[MCP Gatekeeper Audit]') || !forcePayload.audit?.bypassedGatekeeper) {
      throw new Error(`DEV-357: Se esperaba warning y traza de auditoría en bypass de LOC ceiling: ${JSON.stringify(forcePayload)}`);
    }
    console.log(`✅ [26/36] DEV-357 Gatekeeper Guardrail: force: true sorteó el bloqueo preservando advertencia y traza de auditoría`);

    const normalRes = responses.find(r => r.id === 27);
    if (normalRes?.result?.isError) {
      throw new Error(`DEV-357: Transición en configuración estándar/sin guardrails falló: ${JSON.stringify(normalRes)}`);
    }
    console.log(`✅ [27/36] DEV-357 Gatekeeper Guardrail: Configuración estándar/sin guardrail permite transición sin bloqueos`);

    // DEV-362: Native lifecycle gates assertions (28-36)
    const r28 = responses.find(r => r.id === 28);
    if (!r28?.result?.isError || !r28.result.content[0].text.includes('T0 / Gate R1')) {
      throw new Error(`DEV-362 [28]: Se esperaba rechazo T0 sin ACs: ${JSON.stringify(r28)}`);
    }
    console.log(`✅ [28/36] DEV-362 T0 Gate R1: Rechazó draft -> doing sin ACs`);

    const r29 = responses.find(r => r.id === 29);
    if (r29?.result?.isError) throw new Error(`DEV-362 [29]: T0 válido falló: ${JSON.stringify(r29)}`);
    const d29 = JSON.parse(r29.result.content[0].text);
    if (d29.transition !== 'T0' || d29.updatedTask?.claimedBy !== 'antigravity:dev-a') {
      throw new Error(`DEV-362 [29]: T0 no estampó claimed_by: ${JSON.stringify(d29)}`);
    }
    console.log(`✅ [29/36] DEV-362 T0: Aprobó draft -> doing y estampó claimed_by`);

    const r30 = responses.find(r => r.id === 30);
    if (!r30?.result?.isError || !r30.result.content[0].text.includes('T1') || !r30.result.content[0].text.includes('#1 Implement feature')) {
      throw new Error(`DEV-362 [30]: Se esperaba rechazo T1 listando AC pendiente: ${JSON.stringify(r30)}`);
    }
    console.log(`✅ [30/36] DEV-362 T1: Rechazó doing -> review listando ACs sin tildar`);

    const r31 = responses.find(r => r.id === 31);
    if (r31?.result?.isError) throw new Error(`DEV-362 [31]: T1 válido falló: ${JSON.stringify(r31)}`);
    const d31 = JSON.parse(r31.result.content[0].text);
    if (d31.transition !== 'T1' || d31.updatedTask?.status !== 'review') {
      throw new Error(`DEV-362 [31]: T1 no transicionó a review: ${JSON.stringify(d31)}`);
    }
    console.log(`✅ [31/36] DEV-362 T1: Aprobó doing -> review con 100% ACs completados`);

    const r32 = responses.find(r => r.id === 32);
    if (!r32?.result?.isError || !r32.result.content[0].text.includes('T_unblock')) {
      throw new Error(`DEV-362 [32]: Se esperaba rechazo T_unblock por dependencia pendiente: ${JSON.stringify(r32)}`);
    }
    console.log(`✅ [32/36] DEV-362 T_unblock: Rechazó desbloqueo con dependencia pendiente`);

    const r33 = responses.find(r => r.id === 33);
    if (!r33?.result?.isError || !r33.result.content[0].text.includes('Anti-Self-Certification')) {
      throw new Error(`DEV-362 [33]: Se esperaba rechazo T2 por auto-certificación: ${JSON.stringify(r33)}`);
    }
    console.log(`✅ [33/36] DEV-362 T2: Rechazó auto-certificación del mismo actorId`);

    const r34 = responses.find(r => r.id === 34);
    if (r34?.result?.isError) throw new Error(`DEV-362 [34]: T2 con QA actorId falló: ${JSON.stringify(r34)}`);
    const d34 = JSON.parse(r34.result.content[0].text);
    if (d34.transition !== 'T2' || d34.updatedTask?.status !== 'ready' || !d34.backlogSynced) {
      throw new Error(`DEV-362 [34]: T2 no selló ready o no auto-sincronizó BACKLOG.md: ${JSON.stringify(d34)}`);
    }
    console.log(`✅ [34/36] DEV-362 T2: Certificó review -> ready con actorId distinto y auto-sincronizó BACKLOG.md`);

    const r35 = responses.find(r => r.id === 35);
    if (r35?.result?.isError) throw new Error(`DEV-362 [35]: T_unblock válido falló: ${JSON.stringify(r35)}`);
    const d35 = JSON.parse(r35.result.content[0].text);
    if (d35.transition !== 'T_unblock' || d35.updatedTask?.status !== 'doing' || d35.updatedTask?.blockedReason) {
      throw new Error(`DEV-362 [35]: T_unblock no limpió blocked_reason: ${JSON.stringify(d35)}`);
    }
    console.log(`✅ [35/36] DEV-362 T_unblock: Desbloqueó tarea resuelta y limpió blocked_reason`);

    const r36 = responses.find(r => r.id === 36);
    if (r36?.result?.isError) throw new Error(`DEV-362 [36]: manual-override falló: ${JSON.stringify(r36)}`);
    const d36 = JSON.parse(r36.result.content[0].text);
    if (!d36.audit?.bypassedGatekeeper || d36.audit?.reason !== 'manual-override') {
      throw new Error(`DEV-362 [36]: manual-override no dejó trazabilidad de auditoría: ${JSON.stringify(d36)}`);
    }
    console.log(`✅ [36/36] DEV-362 manual-override: Permitió excepción dejando trazabilidad explícita`);

    console.log('🎉 MCP Server repo health, LOC guardrails y lifecycle gates validados!');
    process.exit(0);
  } finally {
    cleanup();
  }
}
