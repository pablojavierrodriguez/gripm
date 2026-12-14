#!/usr/bin/env node

/**
 * scripts/test-ac-checks.js
 *
 * Headless test suite for Executable Acceptance Criteria v1 (DEV-403):
 * - Backwards-compatible parsing & lossless round-trip of plain and declarative [check: ...] ACs
 * - SEC-01 validation & rejection without spawning processes (shell injection, traversal, abs paths, unknown scripts/rules/gates)
 * - Real execution of script:, rule:, gate:, and test: checks in an isolated temp repo
 * - Persistence in .gripm/evidence/<TASK-ID>.json without clobbering gates
 * - autoCheck invariant (default false never mutates; true mutates ONLY on exitCode === 0)
 * - REST endpoint POST /api/tasks/:id/ac/:index/run
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { parseBacklogMd, serializeBacklogMd } from './backlogMdParser.ts';
import { validateAcCheck, runAcCheck, AcCheckValidationError } from '../server/services/acCheckRunner.ts';
import { readCachedEvidence } from '../server/services/evidenceService.ts';
import { handleEvidenceRoutes } from '../server/routes/evidence.ts';

function assert(condition, message) {
  if (!condition) {
    console.error(`❌ ASSERTION FAILED: ${message}`);
    process.exit(1);
  }
}

function createMockReq(method, url, bodyObj) {
  const payload = bodyObj !== undefined ? JSON.stringify(bodyObj) : '';
  const stream = Readable.from(payload ? [Buffer.from(payload, 'utf8')] : []);
  stream.method = method;
  stream.url = url;
  stream.headers = { 'content-type': 'application/json' };
  return stream;
}

function createMockRes() {
  let body = '';
  const headers = new Map();
  return {
    statusCode: 200,
    headersSent: false,
    setHeader(name, value) {
      headers.set(String(name).toLowerCase(), value);
    },
    writeHead(code) {
      this.statusCode = code;
      this.headersSent = true;
    },
    end(chunk) {
      if (chunk) body += chunk.toString();
    },
    getStatus() {
      return this.statusCode;
    },
    getJson() {
      return body ? JSON.parse(body) : null;
    }
  };
}

async function runTests() {
  console.log('🧪 Iniciando verificación de Criterios de Aceptación ejecutables (DEV-403)...\n');

  // Test 1: Backwards-compatible parsing & lossless round-trip
  const sampleMd = [
    '---',
    'id: DEV-950',
    'title: "Living Specs Round-Trip"',
    'status: doing',
    'priority: high',
    'type: feature',
    '---',
    '',
    '## Description',
    '<!-- SECTION:DESCRIPTION:BEGIN -->',
    'Test task',
    '<!-- SECTION:DESCRIPTION:END -->',
    '',
    '## Acceptance Criteria',
    '<!-- AC:BEGIN -->',
    '- [ ] Plain AC without any check',
    '- [ ] Lint passes cleanly [check: script:lint]',
    '- [x] Zero mobile overflow [check: rule:UX-014]',
    '- [ ] Modularity ceiling respected [check: gate:check-loc]',
    '- [ ] Evidence test passes [check: test:scripts/test-evidence.js]',
    '<!-- AC:END -->',
    ''
  ].join('\n');

  const parsed = parseBacklogMd(sampleMd, 'DEV-950');
  const acs = parsed.acceptanceCriteria || [];
  assert(acs.length === 5, `Esperaba 5 ACs, obtuvo ${acs.length}`);
  assert(acs[0].text === 'Plain AC without any check' && acs[0].check === undefined, 'AC plano debe mantener check: undefined');
  assert(
    acs[1].text === 'Lint passes cleanly' &&
      acs[1].check?.kind === 'script' &&
      acs[1].check?.target === 'lint' &&
      acs[1].check?.raw === '[check: script:lint]',
    'AC #2 debe parsear [check: script:lint]'
  );
  assert(
    acs[2].checked === true &&
      acs[2].text === 'Zero mobile overflow' &&
      acs[2].check?.kind === 'rule' &&
      acs[2].check?.target === 'UX-014',
    'AC #3 debe parsear [check: rule:UX-014]'
  );
  assert(
    acs[3].text === 'Modularity ceiling respected' &&
      acs[3].check?.kind === 'gate' &&
      acs[3].check?.target === 'check-loc',
    'AC #4 debe parsear [check: gate:check-loc]'
  );
  assert(
    acs[4].text === 'Evidence test passes' &&
      acs[4].check?.kind === 'test' &&
      acs[4].check?.target === 'scripts/test-evidence.js',
    'AC #5 debe parsear [check: test:scripts/test-evidence.js]'
  );

  // Round-trip serialization & re-parse
  const serialized = serializeBacklogMd(parsed);
  assert(serialized.includes('- [ ] #1 Plain AC without any check\n'), 'AC plano debe serializarse sin [check: ...]');
  assert(serialized.includes('- [ ] #2 Lint passes cleanly [check: script:lint]'), 'AC #2 debe preservar [check: script:lint]');
  assert(serialized.includes('- [x] #3 Zero mobile overflow [check: rule:UX-014]'), 'AC #3 debe preservar [check: rule:UX-014]');
  assert(serialized.includes('- [ ] #4 Modularity ceiling respected [check: gate:check-loc]'), 'AC #4 debe preservar [check: gate:check-loc]');
  assert(serialized.includes('- [ ] #5 Evidence test passes [check: test:scripts/test-evidence.js]'), 'AC #5 debe preservar [check: test:...]');

  const reparsed = parseBacklogMd(serialized, 'DEV-950');
  assert(
    JSON.stringify(reparsed.acceptanceCriteria) === JSON.stringify(parsed.acceptanceCriteria),
    'Round-trip parse -> serialize -> parse debe ser 100% lossless'
  );
  console.log('✅ Test 1 aprobado: Parsing retrocompatible y round-trip lossless.');

  // Setup isolated temp repo for SEC-01, execution, persistence, autoCheck & REST tests
  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-ac-checks-'));
  try {
    fs.mkdirSync(path.join(tmpRepo, 'backlog', 'tasks'), { recursive: true });
    fs.mkdirSync(path.join(tmpRepo, 'scripts'), { recursive: true });
    fs.mkdirSync(path.join(tmpRepo, 'node_modules', '@gripm', 'playbook', 'scripts'), { recursive: true });

    fs.writeFileSync(
      path.join(tmpRepo, 'package.json'),
      JSON.stringify({
        name: 'ac-check-fixture',
        version: '1.0.0',
        scripts: {
          'check-ok': 'node -e "console.log(\'script-ok-out\')"',
          'check-fail': 'node -e "console.error(\'script-fail-err\'); process.exit(1)"'
        }
      }, null, 2),
      'utf8'
    );

    fs.writeFileSync(
      path.join(tmpRepo, 'scripts', 'pass-test.js'),
      'console.log("test-pass-ok");\n',
      'utf8'
    );
    fs.writeFileSync(
      path.join(tmpRepo, 'scripts', 'fail-test.js'),
      'console.error("test-fail-err"); process.exit(1);\n',
      'utf8'
    );

    // Local playbook fixture scripts for deterministic rule: and gate: execution
    fs.writeFileSync(
      path.join(tmpRepo, 'node_modules', '@gripm', 'playbook', 'scripts', 'audit-ux-code.cjs'),
      [
        'console.log(JSON.stringify({',
        '  total: 1,',
        '  findings: [{ ruleId: "UX-001", file: "src/App.tsx", line: 10, message: "Mock finding" }]',
        '}));',
        'process.exit(1);'
      ].join('\n'),
      'utf8'
    );
    fs.writeFileSync(
      path.join(tmpRepo, 'node_modules', '@gripm', 'playbook', 'scripts', 'check-loc.mjs'),
      'console.log(JSON.stringify({ violations: [], warnings: [] }));\n',
      'utf8'
    );

    const sentinelFile = path.join(tmpRepo, 'pwned.txt');

    // Test 2: SEC-01 static validation rejections
    const invalidSpecs = [
      { kind: 'script', target: `check-ok; touch ${sentinelFile}`, raw: '[check: script:check-ok; touch pwned]' },
      { kind: 'script', target: 'check-ok && echo pwned', raw: '[check: script:check-ok && echo pwned]' },
      { kind: 'script', target: 'nonexistent-script', raw: '[check: script:nonexistent-script]' },
      { kind: 'test', target: '../secret.js', raw: '[check: test:../secret.js]' },
      { kind: 'test', target: '/etc/passwd', raw: '[check: test:/etc/passwd]' },
      { kind: 'test', target: 'scripts/missing.js', raw: '[check: test:scripts/missing.js]' },
      { kind: 'rule', target: 'UX-abc', raw: '[check: rule:UX-abc]' },
      { kind: 'rule', target: 'ux-014', raw: '[check: rule:ux-014]' },
      { kind: 'gate', target: 'unknown-gate', raw: '[check: gate:unknown-gate]' }
    ];

    for (const spec of invalidSpecs) {
      const val = validateAcCheck(spec, tmpRepo);
      assert(val.valid === false && Boolean(val.reason), `SEC-01 debe rechazar ${spec.kind}:${spec.target}`);
    }

    const taskMdPath = path.join(tmpRepo, 'backlog', 'tasks', 'DEV-951 - ac-checks-exec.md');
    fs.writeFileSync(
      taskMdPath,
      [
        '---',
        'id: DEV-951',
        'title: "AC Checks Exec Fixture"',
        'status: doing',
        'priority: high',
        'type: feature',
        '---',
        '',
        '## Description',
        '<!-- SECTION:DESCRIPTION:BEGIN -->',
        'Fixture',
        '<!-- SECTION:DESCRIPTION:END -->',
        '',
        '## Acceptance Criteria',
        '<!-- AC:BEGIN -->',
        '- [ ] #1 Script passes [check: script:check-ok]',
        '- [ ] #2 Script fails [check: script:check-fail]',
        '- [ ] #3 UX-014 clean [check: rule:UX-014]',
        '- [ ] #4 UX-001 detects finding [check: rule:UX-001]',
        '- [ ] #5 LOC gate passes [check: gate:check-loc]',
        '- [ ] #6 Relative test passes [check: test:scripts/pass-test.js]',
        '- [ ] #7 Shell injection rejected [check: script:check-ok; rm -rf /]',
        '- [ ] #8 Plain AC without check',
        '<!-- AC:END -->',
        ''
      ].join('\n'),
      'utf8'
    );

    const project = {
      id: 'fixture-ac',
      name: 'Fixture AC',
      codePrefix: 'DEV',
      repoPath: tmpRepo,
      storageType: 'markdown',
      backlogDir: 'backlog',
      createdAt: new Date().toISOString()
    };
    const registry = { activeProjectId: project.id, projects: [project] };

    // Verify SEC-01 rejection via runAcCheck throws structured error without spawning
    let rejectedErr = null;
    try {
      await runAcCheck(project, 'DEV-951', 7);
    } catch (err) {
      rejectedErr = err;
    }
    assert(
      rejectedErr instanceof AcCheckValidationError &&
        rejectedErr.rejected === true &&
        rejectedErr.valid === false &&
        rejectedErr.run?.status === 'error' &&
        rejectedErr.run?.rejected === true,
      'runAcCheck debe rechazar inyección shell con error estructurado SEC-01'
    );
    assert(!fs.existsSync(sentinelFile), 'Nunca debe ejecutar proceso en check rechazado');
    console.log('✅ Test 2 aprobado: Validación SEC-01 rechaza inyecciones, traversal, rutas absolutas y targets inválidos.');

    // Test 3: Real execution of script:, rule:, gate:, test: & persistence
    const scriptPass = await runAcCheck(project, 'DEV-951', 1);
    assert(scriptPass.run.status === 'pass' && scriptPass.run.exitCode === 0, 'script:check-ok debe pasar');
    assert(scriptPass.run.rawOutput.includes('script-ok-out'), 'script:check-ok debe capturar stdout');
    assert(scriptPass.acChecked === false, 'autoCheck default (false) nunca debe mutar checkbox');

    const rulePass = await runAcCheck(project, 'DEV-951', 3);
    assert(rulePass.run.status === 'pass' && rulePass.run.exitCode === 0, 'rule:UX-014 debe pasar con 0 findings');

    const ruleFail = await runAcCheck(project, 'DEV-951', 4);
    assert(ruleFail.run.status === 'fail' && ruleFail.run.exitCode === 1, 'rule:UX-001 debe fallar al detectar finding');

    const gatePass = await runAcCheck(project, 'DEV-951', 5);
    assert(gatePass.run.status === 'pass' && gatePass.run.exitCode === 0, 'gate:check-loc debe pasar');

    const testPass = await runAcCheck(project, 'DEV-951', 6);
    assert(testPass.run.status === 'pass' && testPass.run.exitCode === 0, 'test:scripts/pass-test.js debe pasar');
    assert(testPass.run.rawOutput.includes('test-pass-ok'), 'test: debe capturar stdout');

    const cached = readCachedEvidence(tmpRepo, 'DEV-951');
    assert(cached?.acChecks?.[1]?.status === 'pass', 'Cache debe persistir acChecks[1]');
    assert(cached?.acChecks?.[3]?.status === 'pass', 'Cache debe persistir acChecks[3]');
    assert(cached?.acChecks?.[4]?.status === 'fail', 'Cache debe persistir acChecks[4]');
    assert(cached?.acChecks?.[5]?.status === 'pass', 'Cache debe persistir acChecks[5]');
    assert(cached?.acChecks?.[6]?.status === 'pass', 'Cache debe persistir acChecks[6]');
    assert(cached?.gates?.['check-loc']?.status === 'pass', 'Cache debe conservar gates junto a acChecks');
    console.log('✅ Test 3 aprobado: Ejecución real de script:, rule:, gate: y test: + persistencia en .gripm/evidence/.');

    // Test 4: autoCheck invariant
    const rawBefore = fs.readFileSync(taskMdPath, 'utf8');
    assert(rawBefore.includes('- [ ] #1 Script passes'), 'AC #1 debe permanecer sin tildar tras autoCheck: false');

    // autoCheck: true on failing script MUST NOT check AC
    const failAuto = await runAcCheck(project, 'DEV-951', 2, { autoCheck: true });
    assert(failAuto.run.status === 'fail' && failAuto.acChecked === false, 'autoCheck: true en check fallido nunca debe tildar AC');
    const rawAfterFail = fs.readFileSync(taskMdPath, 'utf8');
    assert(rawAfterFail.includes('- [ ] #2 Script fails'), 'AC #2 en disco debe seguir en - [ ]');

    // autoCheck: true on passing script MUST check AC
    const passAuto = await runAcCheck(project, 'DEV-951', 1, { autoCheck: true });
    assert(passAuto.run.status === 'pass' && passAuto.acChecked === true, 'autoCheck: true en check exitoso debe tildar AC');
    const rawAfterPass = fs.readFileSync(taskMdPath, 'utf8');
    assert(rawAfterPass.includes('- [x] #1 Script passes [check: script:check-ok]'), 'AC #1 en disco debe pasar a - [x] preservando [check: ...]');
    console.log('✅ Test 4 aprobado: Invariante autoCheck verificado (false no muta, true muta solo con exitCode 0).');

    // Test 5: REST endpoint POST /api/tasks/:id/ac/:index/run
    const okReq = createMockReq('POST', '/api/tasks/DEV-951/ac/6/run', { autoCheck: false });
    const okRes = createMockRes();
    const handledOk = await handleEvidenceRoutes(okReq, okRes, '/api/tasks/DEV-951/ac/6/run', project, registry);
    assert(handledOk === true && okRes.getStatus() === 200, `POST válido debe devolver 200, obtuvo ${okRes.getStatus()}`);
    const okBody = okRes.getJson();
    assert(okBody.ok === true && okBody.data?.run?.status === 'pass', 'POST válido debe devolver { ok: true, data: { run, evidence, acChecked } }');
    assert(okBody.data?.acChecked === false, 'POST con autoCheck: false no debe mutar acChecked');

    const badSecReq = createMockReq('POST', '/api/tasks/DEV-951/ac/7/run', {});
    const badSecRes = createMockRes();
    await handleEvidenceRoutes(badSecReq, badSecRes, '/api/tasks/DEV-951/ac/7/run', project, registry);
    assert(badSecRes.getStatus() === 400, `POST SEC-01 inválido debe devolver 400, obtuvo ${badSecRes.getStatus()}`);
    const badSecBody = badSecRes.getJson();
    assert(badSecBody.ok === false && badSecBody.rejected === true, 'POST SEC-01 debe devolver rejected: true');

    const noCheckReq = createMockReq('POST', '/api/tasks/DEV-951/ac/8/run', {});
    const noCheckRes = createMockRes();
    await handleEvidenceRoutes(noCheckReq, noCheckRes, '/api/tasks/DEV-951/ac/8/run', project, registry);
    assert(noCheckRes.getStatus() === 400, `POST sobre AC sin check debe devolver 400, obtuvo ${noCheckRes.getStatus()}`);

    console.log('✅ Test 5 aprobado: Endpoint REST POST /api/tasks/:id/ac/:index/run.');
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }

  console.log('\n🎉 Suite test-ac-checks (DEV-403) finalizada con éxito.');
}

runTests().catch((err) => {
  console.error('❌ Error inesperado en test-ac-checks:', err);
  process.exit(1);
});
