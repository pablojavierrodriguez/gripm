import fs from 'node:fs';

/**
 * AC #11, AC #12, and AC #13 checks for scripts/verify-sandbox.js (DEV-262 / DEV-406).
 */
export async function runSandboxContractChecks({ sandboxAdapter, httpAdapter, resetSandbox, demoFile, assert, ok }) {
  // -------------------------------------------------------------------------
  // AC #11: Paridad estricta del contrato GripmApi entre sandboxAdapter y httpAdapter
  // -------------------------------------------------------------------------
  const EXPECTED_API_METHODS = [
    // Tablero
    'fetchBoardData',
    // Ítems
    'createItem',
    'updateItem',
    'deleteItem',
    'restoreItem',
    'purgeItem',
    'bulkUpdateItems',
    // Proyectos
    'createProject',
    'updateProject',
    'deleteProject',
    'setActiveProjectApi',
    'restoreDemoProject',
    // Releases
    'createRelease',
    'syncLegacyReleases',
    'deleteReleaseApi',
    // Sprints
    'fetchSprints',
    'createSprint',
    'updateSprint',
    'deleteSprint',
    // Importación y exportación
    'triggerResync',
    'importLegacyBacklog',
    'convertProjectToMd',
    'convertProjectToJson',
    'exportProjectJson',
    'exportMonolithicMd',
    // Configuración
    'fetchSettings',
    'saveSettings',
    // Retrospectivas
    'fetchRetros',
    // Sistema de archivos
    'browseDirectory',
    'detectPathStorage',
    // Eventos
    'subscribeToBoardEvents',
  ];

  const httpMethods = Object.keys(httpAdapter).filter((k) => typeof httpAdapter[k] === 'function');
  const sandboxMethods = Object.keys(sandboxAdapter).filter((k) => typeof sandboxAdapter[k] === 'function');

  for (const method of EXPECTED_API_METHODS) {
    assert(httpMethods.includes(method), `AC #11: método "${method}" de GripmApi falta en httpAdapter`);
    assert(sandboxMethods.includes(method), `AC #11: método "${method}" de GripmApi falta en sandboxAdapter`);
  }

  const missingInSandbox = httpMethods.filter((m) => !sandboxMethods.includes(m));
  const missingInHttp = sandboxMethods.filter((m) => !httpMethods.includes(m));
  assert(missingInSandbox.length === 0, `AC #11: métodos presentes en httpAdapter pero ausentes en sandboxAdapter: ${missingInSandbox.join(', ')}`);
  assert(missingInHttp.length === 0, `AC #11: métodos presentes en sandboxAdapter pero ausentes en httpAdapter: ${missingInHttp.join(', ')}`);

  assert(
    EXPECTED_API_METHODS.length === 31,
    `AC #11: se esperaban 31 métodos en GripmApi, se auditaron ${EXPECTED_API_METHODS.length}`,
  );

  ok('AC #11: paridad 100% de los 31 métodos del contrato GripmApi entre httpAdapter y sandboxAdapter');

  // -------------------------------------------------------------------------
  // AC #12: Validación estructural y de tipos de src/data/demo-backlog.json
  // -------------------------------------------------------------------------
  const rawDemo = fs.readFileSync(demoFile, 'utf8');
  const demoData = JSON.parse(rawDemo);

  assert(demoData.project && typeof demoData.project === 'object', 'AC #12: demo-backlog.json debe contener objeto "project"');
  assert(demoData.project.id === 'demo', 'AC #12: project.id debe ser "demo"');
  assert(demoData.project.codePrefix === 'DEMO', 'AC #12: project.codePrefix debe ser "DEMO"');
  assert(demoData.project.isDemo === true, 'AC #12: project.isDemo debe ser true');
  assert(demoData.project.storageType === 'json', 'AC #12: project.storageType debe ser "json"');
  assert(typeof demoData.project.name === 'string' && demoData.project.name.length > 0, 'AC #12: project.name requerido');

  assert(Array.isArray(demoData.items) && demoData.items.length >= 5, 'AC #12: demoData.items debe contener al menos 5 ítems');
  const CANONICAL_STATUSES = ['draft', 'doing', 'review', 'ready', 'done'];
  const presentStatuses = new Set(demoData.items.map((it) => it.status));
  for (const st of CANONICAL_STATUSES) {
    assert(presentStatuses.has(st), `AC #12: el seed demo debe tener al menos un ítem con status "${st}"`);
  }

  let hasAcList = false;
  for (const it of demoData.items) {
    assert(typeof it.id === 'string' && it.id.length > 0, `AC #12: id requerido en ítem ${it.code}`);
    assert(/^DEMO-\d{3}$/.test(it.code), `AC #12: código ${it.code} no cumple formato DEMO-XXX`);
    assert(typeof it.title === 'string' && it.title.trim().length > 0, `AC #12: title requerido en ítem ${it.code}`);
    assert(it.projectId === 'demo', `AC #12: projectId debe ser demo en ${it.code}`);
    assert(typeof it.order === 'number', `AC #12: order debe ser número en ${it.code}`);
    assert(['p0', 'p1', 'p2', 'p3'].includes(it.priority), `AC #12: prioridad inválida en ${it.code}`);

    if (Array.isArray(it.acceptanceCriteriaList) && it.acceptanceCriteriaList.length > 0) {
      hasAcList = true;
      for (const ac of it.acceptanceCriteriaList) {
        assert(typeof ac.index === 'number', `AC #12: index numérico en AC de ${it.code}`);
        assert(typeof ac.text === 'string' && ac.text.length > 0, `AC #12: text string en AC de ${it.code}`);
        assert(typeof ac.checked === 'boolean', `AC #12: checked booleano en AC de ${it.code}`);
      }
    }
  }
  assert(hasAcList, 'AC #12: el seed demo debe incluir criterios de aceptación (acceptanceCriteriaList)');

  assert(Array.isArray(demoData.sprints) && demoData.sprints.length >= 2, 'AC #12: deben existir al menos 2 sprints en demo');
  const sprintStatuses = new Set(demoData.sprints.map((s) => s.status));
  assert(sprintStatuses.has('active'), 'AC #12: debe existir al menos 1 sprint "active"');
  assert(sprintStatuses.has('completed'), 'AC #12: debe existir al menos 1 sprint "completed"');

  assert(Array.isArray(demoData.releases) && demoData.releases.length >= 2, 'AC #12: deben existir al menos 2 releases en demo');
  const relStatuses = new Set(demoData.releases.map((r) => r.status));
  assert(relStatuses.has('released'), 'AC #12: debe existir un release "released"');
  assert(relStatuses.has('unreleased'), 'AC #12: debe existir un release "unreleased"');

  assert(!isNaN(Date.parse(demoData.lastUpdated)), 'AC #12: lastUpdated debe ser fecha ISO válida');

  ok('AC #12: src/data/demo-backlog.json cumple esquema, cubre las 5 columnas, sprints y ACs');

  // -------------------------------------------------------------------------
  // AC #13 (DEV-406): Flujo interactivo Agente -> Evidencia -> Aprobación -> Release + Contexto
  // -------------------------------------------------------------------------
  resetSandbox();
  const demo3Evidence = await sandboxAdapter.fetchTaskEvidence('DEMO-003');
  assert(demo3Evidence.claimedBy === 'antigravity:agent-csv-fixer', 'AC #13: DEMO-003 debe mostrar claimedBy de agente');
  assert(demo3Evidence.git.available === true && demo3Evidence.git.totalFiles >= 2, 'AC #13: DEMO-003 debe incluir diff simulado');
  assert(demo3Evidence.gates['gate-qa']?.status === 'pass', 'AC #13: gate-qa de DEMO-003 debe estar pass');
  assert(demo3Evidence.gates['audit-ux']?.status === 'fail', 'AC #13: audit-ux de DEMO-003 debe reportar hallazgo mobile');

  const rerunUx = await sandboxAdapter.runTaskEvidenceGate('DEMO-003', { gate: 'audit-ux' });
  assert(rerunUx.run.status === 'pass', 'AC #13: re-ejecutar audit-ux en sandbox debe actualizar estado a pass');

  const acRun = await sandboxAdapter.runAcCheck('DEMO-003', 4, { autoCheck: true });
  assert(acRun.data.run.status === 'pass' && acRun.data.acChecked === true, 'AC #13: runAcCheck interactivo en sandbox debe pasar y tildar AC');

  const ctx = await sandboxAdapter.fetchProductContext();
  assert(Boolean(ctx.domain) && ctx.invariants.length >= 1 && ctx.adrs.length >= 2, 'AC #13: sandbox debe exponer DOMAIN.md, invariantes y ADRs');

  const prSummary = await sandboxAdapter.fetchPrEvidenceSummary('DEMO-003');
  assert(prSummary.markdown.includes('Gripm Verification Evidence - DEMO-003'), 'AC #13: sandbox debe generar resumen Markdown para PR');

  const approved = await sandboxAdapter.reviewTask('DEMO-003', { decision: 'approve', comment: 'UX-004 fixed and verified' });
  assert(approved.task.status === 'ready', 'AC #13: aprobar DEMO-003 debe promoverla a ready');

  resetSandbox();
  const afterResetEvidence = await sandboxAdapter.fetchTaskEvidence('DEMO-003');
  assert(afterResetEvidence.gates['audit-ux']?.status === 'fail', 'AC #13: resetSandbox() debe restaurar el fixture original de evidencia');

  ok('AC #13: sandbox interactivo completo (Agente -> Evidencia -> Contexto -> PR Markdown -> Aprobación)');
}
