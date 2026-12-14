#!/usr/bin/env node

/**
 * scripts/test-evidence.js
 *
 * Headless test suite for Verifiable Task Evidence (DEV-401):
 * - evidenceService git summary & graceful degradation in non-git dirs
 * - Path traversal / taskId sanitization
 * - SEC-01 validation on verifyCommand & .gripm/evidence/<TASK-ID>.json persistence
 * - Playbook gate execution & unavailable degradation
 * - REST routes GET /api/tasks/:id/evidence and POST /api/tasks/:id/evidence/run
 * - claimed_by parsing & canonical mapping
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Readable } from 'node:stream';
import {
  getTaskEvidence,
  runEvidenceGate,
  readCachedEvidence,
  EvidenceValidationError
} from '../server/services/evidenceService.ts';
import { handleEvidenceRoutes } from '../server/routes/evidence.ts';
import { parseBacklogMd } from './backlogMdParser.ts';
import { mapMarkdownTaskToCanonical } from '../server/services/backlog/backlogStorageEngine.ts';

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

function runGit(cwd, args) {
  execFileSync('git', args, {
    cwd,
    stdio: 'pipe',
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0',
      GIT_AUTHOR_NAME: 'Gripm Test',
      GIT_AUTHOR_EMAIL: 'test@gripm.local',
      GIT_COMMITTER_NAME: 'Gripm Test',
      GIT_COMMITTER_EMAIL: 'test@gripm.local'
    }
  });
}

async function runTests() {
  console.log('🧪 Iniciando verificación de evidencia verificable (DEV-401)...\n');

  // Test 1: Non-git directory graceful degradation
  const nonGitDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-ev-nogit-'));
  try {
    const ev = getTaskEvidence(nonGitDir, 'DEV-901');
    assert(ev.taskId === 'DEV-901', 'taskId debe coincidir');
    assert(ev.git.available === false, 'git.available debe ser false fuera de un repo git');
    assert(ev.git.totalFiles === 0, 'totalFiles debe ser 0');
    assert(ev.git.diffSnippet === '', 'diffSnippet debe estar vacío');
    assert(Object.keys(ev.gates).length === 0, 'gates debe iniciar vacío');
    console.log('✅ Test 1 aprobado: Degradación serena en directorio sin git.');
  } finally {
    fs.rmSync(nonGitDir, { recursive: true, force: true });
  }

  // Test 2: Path traversal & invalid taskId rejection
  const secDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-ev-sec-'));
  try {
    let rejectedTraversal = false;
    try {
      getTaskEvidence(secDir, '../evil');
    } catch (err) {
      rejectedTraversal = err instanceof EvidenceValidationError;
    }
    assert(rejectedTraversal, 'Debe rechazar taskId con path traversal ../evil');

    let rejectedSlash = false;
    try {
      getTaskEvidence(secDir, 'DEV/123');
    } catch (err) {
      rejectedSlash = err instanceof EvidenceValidationError;
    }
    assert(rejectedSlash, 'Debe rechazar taskId con separadores de ruta');
    console.log('✅ Test 2 aprobado: Sanitización estricta de taskId y contención de rutas.');
  } finally {
    fs.rmSync(secDir, { recursive: true, force: true });
  }

  // Test 3: Real git repo diff summary, truncation, SEC-01 verifyCommand, and .gripm/evidence persistence
  const gitDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-ev-git-'));
  try {
    runGit(gitDir, ['init']);
    runGit(gitDir, ['config', 'user.email', 'test@gripm.local']);
    runGit(gitDir, ['config', 'user.name', 'Gripm Test']);

    fs.writeFileSync(
      path.join(gitDir, 'package.json'),
      JSON.stringify({
        name: 'evidence-fixture',
        version: '1.0.0',
        scripts: {
          'check-ok': 'node -e "console.log(\'ok-evidence\')"',
          'check-fail': 'node -e "console.error(\'boom\'); process.exit(1)"'
        }
      }, null, 2),
      'utf8'
    );
    fs.writeFileSync(path.join(gitDir, 'app.js'), 'export const v = 1;\n', 'utf8');
    runGit(gitDir, ['add', '.']);
    runGit(gitDir, ['commit', '-m', 'chore: initial fixture']);

    // Create local modifications + untracked file
    fs.writeFileSync(path.join(gitDir, 'app.js'), 'export const v = 2;\nexport const w = 3;\n', 'utf8');
    fs.writeFileSync(path.join(gitDir, 'notes.txt'), 'untracked note\n', 'utf8');

    const ev = getTaskEvidence(gitDir, 'DEV-401', 'antigravity:test-agent');
    assert(ev.git.available === true, 'git.available debe ser true');
    assert(Boolean(ev.git.branch), 'git.branch debe estar presente');
    assert(Boolean(ev.git.worktreePath), 'git.worktreePath debe estar presente');
    assert(ev.claimedBy === 'antigravity:test-agent', 'claimedBy debe preservarse');
    assert(ev.git.totalFiles >= 2, `Debe detectar al menos 2 archivos modificados/untracked, detectó ${ev.git.totalFiles}`);
    assert(ev.git.insertions >= 2, `Debe contar inserciones >= 2, obtuvo ${ev.git.insertions}`);
    assert(ev.git.deletions >= 1, `Debe contar eliminaciones >= 1, obtuvo ${ev.git.deletions}`);
    assert(ev.git.diffSnippet.includes('export const v = 2;'), 'diffSnippet debe incluir el cambio');

    // SEC-01: Reject shell injection and unauthorized executables
    for (const badCmd of ['npm test && echo pwned', 'rm -rf /', 'node -e "console.log(1)"', 'npm run nonexistent']) {
      let rejected = false;
      try {
        await runEvidenceGate(gitDir, 'DEV-401', { gate: 'verifyCommand', verifyCommand: badCmd });
      } catch (err) {
        rejected = err instanceof EvidenceValidationError && err.message.includes('SEC-01');
      }
      assert(rejected, `SEC-01 debe rechazar verifyCommand peligroso: ${badCmd}`);
    }

    // Allowed verifyCommand: pass + persistence
    const passRes = await runEvidenceGate(gitDir, 'DEV-401', {
      gate: 'verifyCommand',
      verifyCommand: 'npm run check-ok',
      claimedBy: 'antigravity:test-agent'
    });
    assert(passRes.run.status === 'pass', `verifyCommand válido debe pasar, obtuvo: ${passRes.run.status}`);
    assert(passRes.run.exitCode === 0, 'exitCode debe ser 0');
    assert(passRes.run.rawOutput.includes('ok-evidence'), 'rawOutput debe contener stdout');

    const cacheFile = path.join(gitDir, '.gripm', 'evidence', 'DEV-401.json');
    assert(fs.existsSync(cacheFile), 'Debe persistir .gripm/evidence/DEV-401.json');
    const reloaded = readCachedEvidence(gitDir, 'DEV-401');
    assert(reloaded?.gates?.verifyCommand?.status === 'pass', 'Cache recargado debe conservar verifyCommand pass');

    // Playbook unavailable degradation (when disablePkgFallback is true)
    const unavailRes = await runEvidenceGate(gitDir, 'DEV-401', {
      gate: 'audit-ux',
      disablePkgFallback: true
    });
    assert(unavailRes.run.status === 'unavailable', 'Sin playbook instalado debe degradar a unavailable');

    // Test 4: REST routes GET /api/tasks/:id/evidence and POST /api/tasks/:id/evidence/run
    const tasksDir = path.join(gitDir, 'backlog', 'tasks');
    fs.mkdirSync(tasksDir, { recursive: true });
    fs.writeFileSync(
      path.join(tasksDir, 'DEV-401 - evidence-test.md'),
      [
        '---',
        'id: DEV-401',
        'title: "Evidence test"',
        'status: review',
        "claimed_by: 'antigravity:route-agent'",
        '---',
        '',
        '## Description',
        'Test task'
      ].join('\n'),
      'utf8'
    );

    const project = {
      id: 'fixture-proj',
      name: 'Fixture',
      codePrefix: 'DEV',
      repoPath: gitDir,
      storageType: 'markdown',
      backlogDir: 'backlog',
      createdAt: new Date().toISOString()
    };
    const registry = { activeProjectId: project.id, projects: [project] };

    const getReq = createMockReq('GET', '/api/tasks/DEV-401/evidence');
    const getRes = createMockRes();
    const handledGet = await handleEvidenceRoutes(getReq, getRes, '/api/tasks/DEV-401/evidence', project, registry);
    assert(handledGet === true, 'GET /api/tasks/:id/evidence debe ser manejado');
    assert(getRes.getStatus() === 200, `GET debe devolver 200, devolvió ${getRes.getStatus()}`);
    const getBody = getRes.getJson();
    assert(getBody.ok === true, 'GET response ok debe ser true');
    assert(getBody.evidence.claimedBy === 'antigravity:route-agent', `GET debe leer claimed_by del .md, obtuvo: ${getBody.evidence.claimedBy}`);
    assert(getBody.evidence.gates.verifyCommand.status === 'pass', 'GET debe incluir gates cacheados');

    // POST with SEC-01 violation -> 400
    const badPostReq = createMockReq('POST', '/api/tasks/DEV-401/evidence/run', {
      gate: 'verifyCommand',
      verifyCommand: 'npm run check-ok; whoami'
    });
    const badPostRes = createMockRes();
    await handleEvidenceRoutes(badPostReq, badPostRes, '/api/tasks/DEV-401/evidence/run', project, registry);
    assert(badPostRes.getStatus() === 400, `POST SEC-01 inválido debe devolver 400, devolvió ${badPostRes.getStatus()}`);

    // POST valid failing verifyCommand -> 200 with run.status === 'fail'
    const failPostReq = createMockReq('POST', '/api/tasks/DEV-401/evidence/run', {
      gate: 'verifyCommand',
      verifyCommand: 'npm run check-fail'
    });
    const failPostRes = createMockRes();
    await handleEvidenceRoutes(failPostReq, failPostRes, '/api/tasks/DEV-401/evidence/run', project, registry);
    assert(failPostRes.getStatus() === 200, `POST válido debe devolver 200, devolvió ${failPostRes.getStatus()}`);
    const failBody = failPostRes.getJson();
    assert(failBody.run.status === 'fail' && failBody.run.exitCode === 1, 'POST debe capturar fallo con exitCode 1');

    // Test 5: claimed_by parser & canonical mapping
    const parsed = parseBacklogMd(
      '---\nid: DEV-401\ntitle: "Demo"\nstatus: review\nclaimed_by: "cursor:sess-9"\n---\n',
      'DEV-401'
    );
    assert(parsed.claimedBy === 'cursor:sess-9', 'parseBacklogMd debe mapear claimed_by -> claimedBy');
    const canonical = mapMarkdownTaskToCanonical(parsed, project, 'DEV-401 - demo.md');
    assert(canonical.claimedBy === 'cursor:sess-9', 'mapMarkdownTaskToCanonical debe exponer claimedBy');

    console.log('✅ Tests 3, 4 y 5 aprobados: Git diff, SEC-01, persistencia, rutas REST y claimed_by.');
  } finally {
    fs.rmSync(gitDir, { recursive: true, force: true });
  }

  console.log('\n🎉 Suite test-evidence (DEV-401) finalizada con éxito.');
}

runTests().catch((err) => {
  console.error('❌ Error inesperado en test-evidence:', err);
  process.exit(1);
});
