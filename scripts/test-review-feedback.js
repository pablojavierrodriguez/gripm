#!/usr/bin/env node

/**
 * scripts/test-review-feedback.js
 *
 * Headless test suite for Structured Review Actions & Feedback (DEV-402):
 * - Lossless parsing & serialization of ## Review Feedback (zero noise on untouched tasks)
 * - Chronological append across multiple review rounds, reviewer, and failedAcIndices
 * - REST endpoint POST /api/tasks/:id/review (approve -> ready, request_changes -> doing, validation, Gatekeeper)
 * - Invariant: review never transitions to done
 * - MCP App handlers: gripm_app_get_evidence, gripm_app_get_task (reviewFeedback), gripm_app_review_task
 * - saveTask preservation of reviewFeedback
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { parseBacklogMd, serializeBacklogMd } from './backlogMdParser.ts';
import { BacklogService } from '../server/services/backlogService.ts';
import { submitTaskReview, ReviewValidationError } from '../server/services/reviewService.ts';
import { handleEvidenceRoutes } from '../server/routes/evidence.ts';
import { handleMcpAppToolCall } from './mcpAppHandlers.ts';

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
  console.log('🧪 Iniciando pruebas de acciones de revisión y ## Review Feedback (DEV-402)...\n');

  // Test 1: Backwards compatibility - tasks without ## Review Feedback stay clean
  const plainMd = [
    '---',
    'id: DEV-901',
    'title: "Plain task"',
    'status: draft',
    'priority: medium',
    '---',
    '',
    '## Description',
    '',
    '<!-- SECTION:DESCRIPTION:BEGIN -->',
    'Simple description',
    '<!-- SECTION:DESCRIPTION:END -->',
    ''
  ].join('\n');

  const parsedPlain = parseBacklogMd(plainMd, 'DEV-901');
  assert(!parsedPlain.reviewFeedback || parsedPlain.reviewFeedback.length === 0, 'Tarea sin feedback debe tener reviewFeedback vacío/undefined');
  const serializedPlain = serializeBacklogMd(parsedPlain);
  assert(!serializedPlain.includes('## Review Feedback'), 'Serialización no debe inyectar ## Review Feedback vacía');
  assert(!serializedPlain.includes('SECTION:REVIEW_FEEDBACK:BEGIN'), 'No debe inyectar marcadores vacíos');
  console.log('✅ Test 1 aprobado: Compatibilidad 100% con tareas sin ## Review Feedback.');

  // Test 2: Lossless round-trip with multiple entries, reviewer, failedAcIndices, and marker escaping
  const taskWithFeedback = {
    ...parsedPlain,
    status: 'doing',
    reviewFeedback: [
      {
        timestamp: '2026-12-14T00:10:00.000Z',
        decision: 'request_changes',
        comment: 'Fix mobile overflow <!-- AC:BEGIN --> on small screens',
        reviewer: 'Tech Lead',
        failedAcIndices: [3, 2, 2]
      },
      {
        timestamp: '2026-12-14T01:20:00.000Z',
        decision: 'approve',
        comment: 'Looks solid'
      },
      {
        timestamp: '2026-12-14T01:30:00.000Z',
        decision: 'approve',
        comment: ''
      }
    ]
  };

  const serializedFb = serializeBacklogMd(taskWithFeedback);
  assert(serializedFb.includes('## Review Feedback'), 'Debe serializar encabezado ## Review Feedback');
  assert(serializedFb.includes('<!-- SECTION:REVIEW_FEEDBACK:BEGIN -->'), 'Debe incluir marcador BEGIN');
  assert(serializedFb.includes('<!-- SECTION:REVIEW_FEEDBACK:END -->'), 'Debe incluir marcador END');
  assert(!serializedFb.includes('overflow <!-- AC:BEGIN -->'), 'Debe escapar marcadores literales dentro del comentario');

  const reparsed = parseBacklogMd(serializedFb, 'DEV-901');
  assert(Array.isArray(reparsed.reviewFeedback) && reparsed.reviewFeedback.length === 3, `Debe reparsear 3 entradas, obtuvo ${reparsed.reviewFeedback?.length}`);
  assert(reparsed.reviewFeedback[0].decision === 'request_changes', 'Entrada 0 debe ser request_changes');
  assert(reparsed.reviewFeedback[0].reviewer === 'Tech Lead', 'Entrada 0 debe conservar reviewer');
  assert(JSON.stringify(reparsed.reviewFeedback[0].failedAcIndices) === '[2,3]', `failedAcIndices debe ordenarse y deduplicarse, obtuvo ${JSON.stringify(reparsed.reviewFeedback[0].failedAcIndices)}`);
  assert(reparsed.reviewFeedback[0].comment === 'Fix mobile overflow <!-- AC:BEGIN --> on small screens', 'Comentario debe desescaparse sin pérdida');
  assert(reparsed.reviewFeedback[1].decision === 'approve' && reparsed.reviewFeedback[1].comment === 'Looks solid', 'Entrada 1 debe conservar approve + comentario');
  assert(reparsed.reviewFeedback[2].decision === 'approve' && reparsed.reviewFeedback[2].comment === '', 'Entrada 2 debe soportar approve sin comentario');
  console.log('✅ Test 2 aprobado: Round-trip sin pérdida de ## Review Feedback.');

  // Test 3: REST endpoint POST /api/tasks/:id/review + Gatekeeper + state invariants + MCP App handlers
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-review-test-'));
  try {
    const tasksDir = path.join(tmpDir, 'backlog', 'tasks');
    fs.mkdirSync(tasksDir, { recursive: true });

    const taskFile = path.join(tasksDir, 'DEV-902 - Reviewable Task.md');
    fs.writeFileSync(
      taskFile,
      [
        '---',
        'id: DEV-902',
        'title: "Reviewable Task"',
        'status: review',
        'priority: high',
        'claimed_by: "antigravity:agent-1"',
        '---',
        '',
        '## Description',
        '',
        '<!-- SECTION:DESCRIPTION:BEGIN -->',
        'Implement review workflow',
        '<!-- SECTION:DESCRIPTION:END -->',
        '',
        '## Acceptance Criteria',
        '',
        '<!-- AC:BEGIN -->',
        '- [x] #1 First criterion',
        '- [ ] #2 Second criterion',
        '<!-- AC:END -->',
        ''
      ].join('\n'),
      'utf8'
    );

    const project = {
      id: 'rev-proj',
      name: 'Review Fixture',
      codePrefix: 'DEV',
      repoPath: tmpDir,
      storageType: 'markdown',
      backlogDir: 'backlog',
      createdAt: new Date().toISOString()
    };
    const registry = { activeProjectId: project.id, projects: [project] };

    // 3a. Reject request_changes with empty comment -> 400
    {
      const req = createMockReq('POST', '/api/tasks/DEV-902/review', {
        decision: 'request_changes',
        comment: '   '
      });
      const res = createMockRes();
      const handled = await handleEvidenceRoutes(req, res, '/api/tasks/DEV-902/review', project, registry);
      assert(handled === true, 'Ruta POST /api/tasks/:id/review debe ser manejada');
      assert(res.getStatus() === 400, `request_changes sin comentario debe devolver 400, devolvió ${res.getStatus()}`);
    }

    // 3b. Approve with unchecked AC -> 400 gatekeeperBlocked (without force)
    {
      const req = createMockReq('POST', '/api/tasks/DEV-902/review', {
        decision: 'approve',
        comment: 'Trying to approve early'
      });
      const res = createMockRes();
      await handleEvidenceRoutes(req, res, '/api/tasks/DEV-902/review', project, registry);
      assert(res.getStatus() === 400, `approve con AC sin tildar debe ser bloqueado (400), devolvió ${res.getStatus()}`);
      assert(res.getJson()?.gatekeeperBlocked === true, 'Respuesta debe marcar gatekeeperBlocked: true');
    }

    // 3c. Request changes with comment + failedAcIndices -> 200, transitions review -> doing
    {
      const req = createMockReq('POST', '/api/tasks/DEV-902/review', {
        decision: 'request_changes',
        comment: 'Complete AC #2 before approval',
        reviewer: 'PO',
        failedAcIndices: [2]
      });
      const res = createMockRes();
      await handleEvidenceRoutes(req, res, '/api/tasks/DEV-902/review', project, registry);
      assert(res.getStatus() === 200, `request_changes válido debe devolver 200, devolvió ${res.getStatus()}`);
      const json = res.getJson();
      assert(json.ok === true, 'Response ok debe ser true');
      assert(json.task.status === 'doing', `Status debe transicionar a doing, obtuvo ${json.task.status}`);
      assert(json.task.reviewFeedback.length === 1, 'Debe persistir 1 entrada en reviewFeedback');
      assert(json.task.reviewFeedback[0].failedAcIndices[0] === 2, 'Debe incluir failedAcIndices [2]');
    }

    // 3d. Reject reviewing task while in doing -> 400
    {
      let rejected = false;
      try {
        submitTaskReview(project, 'DEV-902', { decision: 'approve', comment: 'Should fail' });
      } catch (err) {
        rejected = err instanceof ReviewValidationError && err.statusCode === 400;
      }
      assert(rejected, 'Debe rechazar revisión sobre tarea que no está en review');
    }

    // 3e. Preserve reviewFeedback across saveTask unrelated edits
    {
      const lookup = BacklogService.getTask(project, 'DEV-902');
      BacklogService.saveTask(project, {
        ...lookup.task,
        title: 'Reviewable Task Updated'
      });
      const afterSave = BacklogService.getTask(project, 'DEV-902');
      assert(afterSave.task.reviewFeedback.length === 1, 'saveTask debe preservar reviewFeedback existente');
    }

    // 3f. Check AC #2, move back to review, then approve via MCP App handler -> transitions review -> ready (NEVER done)
    BacklogService.updateTask(project, 'DEV-902', { status: 'review', toggleAcIndex: 2 });

    const evRes = await handleMcpAppToolCall('gripm_app_get_evidence', { taskId: 'DEV-902' }, registry);
    assert(evRes.structuredContent.taskId === 'DEV-902', 'gripm_app_get_evidence debe retornar taskId');
    assert(evRes.structuredContent.claimedBy === 'antigravity:agent-1', 'gripm_app_get_evidence debe exponer claimedBy');

    const detailBefore = await handleMcpAppToolCall('gripm_app_get_task', { taskId: 'DEV-902' }, registry);
    assert(detailBefore.structuredContent.reviewFeedback.length === 1, 'gripm_app_get_task debe exponer reviewFeedback');

    const appApproveRes = await handleMcpAppToolCall(
      'gripm_app_review_task',
      {
        taskId: 'DEV-902',
        decision: 'approve',
        comment: 'All checks green',
        reviewer: 'Tech Lead'
      },
      registry
    );
    assert(appApproveRes.structuredContent.status === 'ready', `Approve debe mover a ready (nunca done), obtuvo ${appApproveRes.structuredContent.status}`);
    assert(appApproveRes.structuredContent.status !== 'done', 'Invariante: approve jamás puede marcar done');
    assert(appApproveRes.structuredContent.reviewFeedback.length === 2, 'Debe apendar cronológicamente la segunda ronda de feedback');
    assert(appApproveRes.structuredContent.reviewFeedback[0].decision === 'request_changes', 'Ronda 1 debe preservarse primero');
    assert(appApproveRes.structuredContent.reviewFeedback[1].decision === 'approve', 'Ronda 2 debe ser approve');

    // Verify markdown file on disk has single BEGIN/END marker pair
    const diskContent = fs.readFileSync(taskFile, 'utf8');
    const beginMatches = diskContent.match(/<!--\s*SECTION:REVIEW_FEEDBACK:BEGIN\s*-->/g) || [];
    assert(beginMatches.length === 1, `Debe haber exactamente 1 marcador SECTION:REVIEW_FEEDBACK:BEGIN, encontró ${beginMatches.length}`);

    console.log('✅ Test 3 aprobado: POST /api/tasks/:id/review, Gatekeeper, preservación en saveTask y MCP App handlers.');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('\n🎉 Suite test-review-feedback (DEV-402) finalizada con éxito.');
}

runTests().catch((err) => {
  console.error('❌ Error inesperado en test-review-feedback:', err);
  process.exit(1);
});
