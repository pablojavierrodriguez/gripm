import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert';
import { execSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { BacklogService, findTaskFile } from '../server/services/backlogService.ts';
import * as storage from '../server/services/storage.ts';
import { serializeBacklogMd } from './backlogMdParser.ts';
import { atomicWriteFileSync } from '../server/services/atomicWrite.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

console.log('🧪 Iniciando verificación de BacklogService y paridad arquitectónica (DEV-299)...');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-test-backlog-service-'));
const tasksDir = path.join(tmpDir, 'backlog/tasks');
const backlogDir = path.join(tmpDir, 'backlog');
fs.mkdirSync(tasksDir, { recursive: true });

function cleanup() {
  if (fs.existsSync(tmpDir)) {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(1); });
process.on('SIGTERM', () => { cleanup(); process.exit(1); });

const project = {
  id: 'test-project',
  name: 'Test Project',
  path: tmpDir,
  repoPath: tmpDir,
  storageType: 'markdown',
  codePrefix: 'DEV'
};

const cliPath = path.resolve(ROOT, 'scripts/gripm-cli.ts');

try {
  // =========================================================================
  // TEST 1: Creación de tareas y generación correlativa (AC 1)
  // =========================================================================
  console.log('\n--- Test 1: Creación de tareas con BacklogService.createTask ---');
  const task1Res = BacklogService.createTask(project, {
    title: 'Primera tarea de prueba',
    status: 'doing',
    priority: 'high',
    acceptanceCriteria: [
      { index: 1, text: 'Criterio inicial incompleto', checked: false }
    ]
  });

  assert.strictEqual(task1Res.ok, true, 'createTask debe retornar ok: true');
  assert.strictEqual(task1Res.task.code, 'DEV-001', 'Primera tarea debe ser DEV-001');
  assert.strictEqual(task1Res.task.status, 'doing', 'Estado debe ser doing');
  assert.ok(fs.existsSync(task1Res.savedFile), 'Archivo de tarea debe existir en disco');

  const task2Res = BacklogService.createTask(project, {
    title: 'Segunda tarea de prueba',
    status: 'draft',
    priority: 'medium',
    acceptanceCriteria: [
      { index: 1, text: 'AC de DEV-002', checked: false }
    ]
  });
  assert.strictEqual(task2Res.task.code, 'DEV-002', 'Segunda tarea debe ser correlativa DEV-002');
  console.log('✅ Test 1 aprobado: Creación y numeración correlativa funcional.');

  // =========================================================================
  // TEST 2: Paridad 1:1 entre BacklogService y delegación en storage.ts (AC 2)
  // =========================================================================
  console.log('\n--- Test 2: Paridad 1:1 con server/services/storage.ts ---');
  const serviceTask = BacklogService.getTask(project, 'DEV-001');
  const storageTask = storage.getTask(project, 'DEV-001');
  assert.deepStrictEqual(storageTask, serviceTask, 'storage.getTask debe ser idéntico a BacklogService.getTask');

  const serviceList = BacklogService.listTasks(project);
  const storageList = storage.listTasks(project);
  assert.strictEqual(storageList.length, serviceList.length, 'storage.listTasks debe devolver misma cantidad');
  assert.strictEqual(storageList[0].code, serviceList[0].code, 'storage.listTasks debe delegar a BacklogService');

  const serviceStats = BacklogService.getStats(project);
  const storageStats = storage.getStats(project);
  assert.deepStrictEqual(storageStats, serviceStats, 'storage.getStats debe ser idéntico a BacklogService.getStats');
  console.log('✅ Test 2 aprobado: Delegación y paridad total en storage.ts.');

  // =========================================================================
  // TEST 3: Gatekeeper de certificación en updateTask (AC 3 / SEC-01 / SEC-09)
  // =========================================================================
  console.log('\n--- Test 3: Gatekeeper en BacklogService.updateTask ---');
  
  // 3.1: Intento de mover a ready con ACs pendientes sin force -> debe fallar
  let gatekeeperBlocked = false;
  try {
    BacklogService.updateTask(project, 'DEV-001', { status: 'ready' });
  } catch (err) {
    gatekeeperBlocked = true;
    assert.ok(err.message.includes('Gatekeeper'), 'El error debe ser emitido por el Gatekeeper');
    assert.ok(
      err.message.includes('uncompleted') || err.message.includes('criteria') || err.message.includes('sin cumplir'),
      'Debe mencionar ACs sin cumplir'
    );
  }
  assert.strictEqual(gatekeeperBlocked, true, 'updateTask a ready sin ACs completos debe ser bloqueado por Gatekeeper');

  // Verificar que el estado en disco NO cambió
  const unmutatedTask = BacklogService.getTask(project, 'DEV-001');
  assert.strictEqual(unmutatedTask.task.status, 'doing', 'El estado en disco debe permanecer en doing');

  // 3.2: Intento con force: true -> debe permitirlo y emitir auditoría SEC-09
  const forceRes = BacklogService.updateTask(project, 'DEV-001', { status: 'ready' }, { force: true });
  assert.strictEqual(forceRes.ok, true, 'Con force: true debe actualizarse');
  assert.strictEqual(forceRes.updatedTask.status, 'ready', 'El nuevo estado debe ser ready');
  assert.ok(forceRes.warning && forceRes.warning.includes('Gatekeeper Audit'), 'Debe emitir advertencia de auditoría');
  assert.strictEqual(forceRes.audit?.bypassedGatekeeper, true, 'Debe registrar flag de bypass');

  // Devolver a doing y probar transición limpia con ACs completos
  BacklogService.updateTask(project, 'DEV-001', { status: 'doing', checkAllAcs: true }, { force: true });
  const cleanReadyRes = BacklogService.updateTask(project, 'DEV-001', { status: 'ready' });
  assert.strictEqual(cleanReadyRes.ok, true, 'Con ACs completos debe pasar a ready sin force');
  assert.strictEqual(cleanReadyRes.updatedTask.status, 'ready');

  // 3.3: DEV-339: Verificación de excepciones y validaciones técnicas en inglés
  assert.throws(
    () => BacklogService.getTask(project, ''),
    /\[Validation\] Parameter 'taskId' is required and must be a non-empty string\./,
    'getTask con taskId vacío debe arrojar validación en inglés'
  );
  assert.throws(
    () => BacklogService.getTask(project, 'NON_EXISTENT_XYZ'),
    /Task NON_EXISTENT_XYZ not found\./,
    'getTask con ID inexistente debe arrojar error en inglés'
  );
  assert.throws(
    () => BacklogService.updateTask(project, 'DEV-001', { toggleAcIndex: -5 }),
    /\[Validation\] Invalid parameter 'toggleAcIndex': must be a positive integer \(1-indexed\), received '-5'\./,
    'toggleAcIndex inválido debe arrojar error de validación en inglés'
  );
  assert.throws(
    () => BacklogService.updateTask(project, 'DEV-001', { toggleAcIndex: 999 }),
    /\[Validation\] Acceptance criterion #999 not found in task 'DEV-001'\./,
    'toggleAcIndex fuera de rango debe arrojar error en inglés'
  );
  console.log('✅ Test 3 aprobado: Gatekeeper de certificación estricto y excepciones en inglés en updateTask.');

  // =========================================================================
  // TEST 4: Gatekeeper en bulkUpdateTasks (AC 3)
  // =========================================================================
  console.log('\n--- Test 4: Gatekeeper en BacklogService.bulkUpdateTasks ---');
  // DEV-002 tiene ACs incompletos y está en draft
  let bulkBlocked = false;
  try {
    BacklogService.bulkUpdateTasks(project, { taskIds: ['DEV-002'] }, { status: 'ready' });
  } catch (err) {
    bulkBlocked = true;
    assert.ok(err.message.includes('Gatekeeper'), 'bulkUpdateTasks debe aplicar validación de Gatekeeper');
  }
  assert.strictEqual(bulkBlocked, true, 'bulkUpdateTasks debe abortar transición inválida');

  // Con force: true debe permitirlo
  const bulkForceRes = BacklogService.bulkUpdateTasks(
    project,
    { taskIds: ['DEV-002'] },
    { status: 'ready' },
    { force: true }
  );
  assert.strictEqual(bulkForceRes.ok, true, 'bulkUpdateTasks con force debe completar');
  assert.strictEqual(bulkForceRes.updatedCount, 1, 'Debe haber actualizado 1 tarea');
  assert.strictEqual(bulkForceRes.audit?.bypassedGatekeeper, true, 'Debe reportar auditoría');
  console.log('✅ Test 4 aprobado: Gatekeeper aplicado exhaustivamente en bulkUpdateTasks.');

  // =========================================================================
  // TEST 5: Gatekeeper en CLI --update-status (AC 3)
  // =========================================================================
  console.log('\n--- Test 5: Gatekeeper en CLI gripm-cli.ts --update-status ---');
  // Crear DEV-003 con ACs incompletos
  BacklogService.createTask(project, {
    title: 'Tarea para prueba de CLI',
    status: 'doing',
    acceptanceCriteria: [{ index: 1, text: 'Pendiente', checked: false }]
  });

  const tsFlags = process.features?.typescript
    ? ['--experimental-strip-types']
    : process.execArgv.filter((flag, idx, arr) => flag === '--loader' || arr[idx - 1] === '--loader');

  // Ejecutar CLI sin --force esperando fallo
  const cliResFail = spawnSync(
    process.execPath,
    [...tsFlags, cliPath, '--update-status', 'ready', '--id', 'DEV-003'],
    { cwd: tmpDir, encoding: 'utf8' }
  );
  assert.notStrictEqual(cliResFail.status, 0, 'CLI --update-status sin --force debe fallar ante ACs incompletos');
  const failCombined = (cliResFail.stdout || '') + (cliResFail.stderr || '');
  assert.ok(failCombined.includes('Gatekeeper') || failCombined.includes('criterios de aceptación'), 'CLI debe mostrar error de Gatekeeper');

  // Ejecutar CLI con --force esperando éxito
  const cliResSuccess = spawnSync(
    process.execPath,
    [...tsFlags, cliPath, '--update-status', 'ready', '--id', 'DEV-003', '--force'],
    { cwd: tmpDir, encoding: 'utf8' }
  );
  assert.strictEqual(cliResSuccess.status, 0, 'CLI con --force debe salir con código 0');
  const successCombined = (cliResSuccess.stdout || '') + (cliResSuccess.stderr || '');
  assert.ok(successCombined.includes('Bulk update complete'), 'CLI con --force debe completar exitosamente');
  assert.ok(successCombined.includes('Gatekeeper Audit'), 'CLI debe mostrar advertencia de auditoría');
  console.log('✅ Test 5 aprobado: Gatekeeper activo y auditado en CLI.');

  // =========================================================================
  // TEST 6: Erradicación de persistencia de verifyCommand (SEC-01)
  // =========================================================================
  console.log('\n--- Test 6: Verificación de no-persistencia de verifyCommand (SEC-01) ---');
  // Intentar actualizar tarea con verifyCommand
  BacklogService.updateTask(project, 'DEV-003', { title: 'Título actualizado', verifyCommand: 'npm test' }, { force: true });
  
  // Inspeccionar archivo crudo en disco
  const task3File = findTaskFile(project, 'DEV-003');
  assert.ok(task3File, 'Archivo DEV-003 debe existir');
  const rawDiskContent = fs.readFileSync(task3File.filePath, 'utf8');
  assert.ok(!rawDiskContent.includes('verifyCommand'), 'verifyCommand NUNCA debe persistirse en el archivo Markdown');
  assert.ok(!rawDiskContent.includes('verify_command'), 'verify_command no debe aparecer en disco');
  console.log('✅ Test 6 aprobado: verifyCommand erradicado de persistencia en disco.');

  // =========================================================================
  // TEST 7: Filtrado de tareas soft-deleted (isDeleted: true) (AC 6)
  // =========================================================================
  console.log('\n--- Test 7: Filtrado estricto de isDeleted (AC 6) ---');
  // Marcar DEV-003 como borrada
  const delRes = BacklogService.deleteTask(project, 'DEV-003');
  assert.strictEqual(delRes.ok, true, 'deleteTask debe retornar ok: true');

  // 7.1 listTasks normal la excluye
  const listActive = BacklogService.listTasks(project);
  assert.ok(!listActive.some(t => t.code === 'DEV-003'), 'listTasks por defecto NO debe incluir tareas borradas');

  // 7.2 listTasks({ includeDeleted: true }) la incluye
  const listAll = BacklogService.listTasks(project, { includeDeleted: true });
  assert.ok(listAll.some(t => t.code === 'DEV-003'), 'listTasks con includeDeleted: true debe incluir la tarea borrada');

  // 7.3 getStats la excluye
  const stats = BacklogService.getStats(project);
  assert.strictEqual(stats.total, 2, 'getStats solo debe contar tareas activas (DEV-001 y DEV-002)');

  // 7.4 exportBacklogMd la excluye
  const exportedRes = BacklogService.exportBacklogMd(project);
  assert.ok(!exportedRes.content.includes('DEV-003'), 'exportBacklogMd NO debe contener tareas borradas');

  // 7.5 CLI list la excluye
  const cliListOutput = spawnSync(process.execPath, [...tsFlags, cliPath, 'list'], {
    cwd: tmpDir,
    encoding: 'utf8'
  }).stdout || '';
  assert.ok(!cliListOutput.includes('[DEV-003]'), 'CLI list no debe mostrar tareas borradas');

  // 7.6 restoreTask la restaura
  const restoreRes = BacklogService.restoreTask(project, 'DEV-003');
  assert.strictEqual(restoreRes, true, 'restoreTask debe retornar true');
  const restoredList = BacklogService.listTasks(project);
  assert.ok(restoredList.some(t => t.code === 'DEV-003'), 'Tras restoreTask la tarea vuelve a estar activa');
  console.log('✅ Test 7 aprobado: Aislamiento completo de tareas soft-deleted.');

  // =========================================================================
  // TEST 8: Lectura pura en readProjectBacklog (cero mutaciones en disco) (AC 5)
  // =========================================================================
  console.log('\n--- Test 8: Lectura pura en readProjectBacklog (AC 5) ---');
  const sprintsPath = path.join(backlogDir, 'sprints.json');
  const releasesPath = path.join(backlogDir, 'releases.json');

  const initialSprints = [
    {
      id: 'sprint-old',
      name: 'Sprint 0 (Vencido)',
      status: 'active',
      startDate: '2020-01-01',
      endDate: '2020-01-14'
    }
  ];
  atomicWriteFileSync(sprintsPath, JSON.stringify(initialSprints, null, 2), 'utf8');
  atomicWriteFileSync(releasesPath, JSON.stringify([], null, 2), 'utf8');

  const sprintsStatBefore = fs.statSync(sprintsPath);
  const releasesStatBefore = fs.statSync(releasesPath);

  // Ejecutar lectura
  const readData = BacklogService.readProjectBacklog(project);
  assert.ok(Array.isArray(readData.items), 'Debe devolver items');
  assert.ok(Array.isArray(readData.sprints), 'Debe devolver sprints');

  const sprintsStatAfter = fs.statSync(sprintsPath);
  const releasesStatAfter = fs.statSync(releasesPath);

  assert.strictEqual(sprintsStatAfter.mtimeMs, sprintsStatBefore.mtimeMs, 'sprints.json no debe ser modificado al leer');
  assert.strictEqual(releasesStatAfter.mtimeMs, releasesStatBefore.mtimeMs, 'releases.json no debe ser modificado al leer');

  const sprintsContentOnDisk = JSON.parse(fs.readFileSync(sprintsPath, 'utf8'));
  assert.strictEqual(sprintsContentOnDisk[0].status, 'active', 'El sprint vencido NO debe ser auto-cerrado por lectura');
  console.log('✅ Test 8 aprobado: readProjectBacklog es 100% libre de mutaciones en disco.');

  // =========================================================================
  // TEST 9: syncBacklog NO auto-promueve tareas a ready (AC 4)
  // =========================================================================
  console.log('\n--- Test 9: Invariantes de calidad en syncBacklog (AC 4) ---');
  // Crear DEV-004 en doing con todos los ACs completos
  BacklogService.createTask(project, {
    title: 'Tarea con ACs listos pero en doing',
    status: 'doing',
    acceptanceCriteria: [{ index: 1, text: 'AC terminado', checked: true }]
  });

  const syncReport = BacklogService.syncBacklog(project, { autoFix: false });
  const task4AfterSync = BacklogService.getTask(project, 'DEV-004');
  assert.strictEqual(task4AfterSync.task.status, 'doing', 'syncBacklog NO debe auto-promocionar a ready');

  // Incluso con autoFix: true NO debe auto-promocionar a ready
  BacklogService.syncBacklog(project, { autoFix: true });
  const task4AfterFix = BacklogService.getTask(project, 'DEV-004');
  assert.strictEqual(task4AfterFix.task.status, 'doing', 'syncBacklog con autoFix: true NO debe cambiar status a ready');
  console.log('✅ Test 9 aprobado: syncBacklog respeta la soberanía de transición de estados.');

  // =========================================================================
  // TEST 10: Auditoría estática de escrituras no atómicas (AC 7)
  // =========================================================================
  console.log('\n--- Test 10: Auditoría estática de escrituras residuales (AC 7) ---');
  const targetFiles = [
    path.join(ROOT, 'server/services/registry.ts'),
    path.join(ROOT, 'server/routes/api.ts'),
    path.join(ROOT, 'scripts/gripm-cli.ts'),
    path.join(ROOT, 'scripts/updateChecker.js')
  ];

  for (const f of targetFiles) {
    const content = fs.readFileSync(f, 'utf8');
    const writeSyncMatches = content.match(/fs\.writeFileSync/g) || [];
    assert.strictEqual(
      writeSyncMatches.length,
      0,
      `El archivo ${path.relative(ROOT, f)} contiene ${writeSyncMatches.length} llamada(s) a fs.writeFileSync. Debe usar atomicWriteFileSync.`
    );
  }
  console.log('✅ Test 10 aprobado: 0 llamadas directas a fs.writeFileSync en archivos objetivos.');

  // =========================================================================
  // TEST 11: DEV-362 Compuertas nativas del ciclo de vida (T0, T1, T2, T_unblock, manual-override)
  // =========================================================================
  console.log('\n--- Test 11: DEV-362 Compuertas nativas T0, T1, T2, T_unblock y manual-override ---');

  // 11.1 T0: draft -> doing sin ACs debe ser rechazado por Gate R1
  const noAcTask = BacklogService.createTask(project, {
    title: 'Tarea sin ACs',
    status: 'draft',
    acceptanceCriteria: []
  });
  assert.throws(
    () => BacklogService.updateTask(project, noAcTask.task.code, { status: 'doing' }, { actorId: 'antigravity:dev-1' }),
    /Transition rejected \(T0 \/ Gate R1\).*no Acceptance Criteria/i,
    'T0 debe rechazar tareas sin ACs'
  );

  // 11.2 T0: draft -> doing con dependencia no resuelta debe ser rechazado
  const depTask = BacklogService.createTask(project, {
    title: 'Dependencia bloqueante',
    status: 'draft',
    acceptanceCriteria: [{ index: 1, text: 'Dep AC', checked: true }]
  });
  const gatedTask = BacklogService.createTask(project, {
    title: 'Tarea con dependencia y ACs',
    status: 'draft',
    dependencies: [depTask.task.code],
    acceptanceCriteria: [
      { index: 1, text: 'Primer criterio', checked: false },
      { index: 2, text: 'Segundo criterio', checked: false }
    ]
  });
  assert.throws(
    () => BacklogService.updateTask(project, gatedTask.task.code, { status: 'doing' }, { actorId: 'antigravity:dev-1' }),
    /Transition rejected \(T0 \/ Gate R1\).*dependency/i,
    'T0 debe rechazar dependencias no resueltas'
  );

  // Resolver dependencia -> ready y probar T0 exitoso con estampa de claimed_by
  BacklogService.updateTask(project, depTask.task.code, { status: 'ready' });
  const t0Res = BacklogService.updateTask(project, gatedTask.task.code, { status: 'doing' }, { actorId: 'antigravity:dev-1' });
  assert.strictEqual(t0Res.ok, true, 'T0 debe aprobar con ACs y dependencia resuelta');
  assert.strictEqual(t0Res.transition, 'T0');
  assert.strictEqual(t0Res.updatedTask.status, 'doing');
  assert.strictEqual(t0Res.updatedTask.claimedBy, 'antigravity:dev-1', 'T0 debe estampar claimed_by');

  // 11.3 T1: doing -> review con ACs sin tildar debe fallar listando los pendientes
  assert.throws(
    () => BacklogService.updateTask(project, gatedTask.task.code, { status: 'review' }),
    /Transition rejected \(T1\)[\s\S]*#1 Primer criterio[\s\S]*#2 Segundo criterio/i,
    'T1 debe rechazar y listar ACs pendientes exactos'
  );

  // Tildar ACs y pasar a review -> debe aprobar
  const t1Res = BacklogService.updateTask(project, gatedTask.task.code, { status: 'review', checkAllAcs: true });
  assert.strictEqual(t1Res.ok, true, 'T1 debe aprobar con 100% ACs tildados');
  assert.strictEqual(t1Res.transition, 'T1');
  assert.strictEqual(t1Res.updatedTask.status, 'review');

  // 11.4 T2: review -> ready anti-self-certification
  assert.throws(
    () => BacklogService.updateTask(project, gatedTask.task.code, { status: 'ready' }, { actorId: 'antigravity:dev-1' }),
    /Transition rejected \(T2 \/ Anti-Self-Certification\)/i,
    'T2 debe rechazar auto-certificacion del mismo actorId'
  );
  assert.throws(
    () => BacklogService.updateTask(project, gatedTask.task.code, { status: 'ready' }),
    /Transition rejected \(T2 \/ Anti-Self-Certification\)/i,
    'T2 debe exigir actorId distinto cuando existe claimed_by'
  );

  // T2 exitoso con actorId distinto -> sella ready y auto-sincroniza BACKLOG.md
  const t2Res = BacklogService.updateTask(project, gatedTask.task.code, { status: 'ready' }, { actorId: 'antigravity:qa-2' });
  assert.strictEqual(t2Res.ok, true, 'T2 debe aprobar con actorId QA distinto');
  assert.strictEqual(t2Res.transition, 'T2');
  assert.strictEqual(t2Res.updatedTask.status, 'ready');
  assert.strictEqual(t2Res.backlogSynced, true, 'T2 debe auto-sincronizar BACKLOG.md');
  assert.ok(fs.existsSync(path.join(tmpDir, 'BACKLOG.md')), 'BACKLOG.md debe existir tras auto-sync');
  assert.ok(fs.readFileSync(path.join(tmpDir, 'BACKLOG.md'), 'utf8').includes(gatedTask.task.code), 'BACKLOG.md debe contener la tarea certificada');

  // 11.5 T_unblock: blocked -> draft|doing valida dependencias y limpia blocked_reason
  const unresolvedDep = BacklogService.createTask(project, {
    title: 'Dep pendiente para unblock',
    status: 'doing',
    acceptanceCriteria: [{ index: 1, text: 'Pendiente', checked: false }]
  });
  const blockedTask = BacklogService.createTask(project, {
    title: 'Tarea bloqueada',
    status: 'blocked',
    blockedReason: 'Esperando dependencia',
    dependencies: [unresolvedDep.task.code],
    acceptanceCriteria: [{ index: 1, text: 'AC desbloqueable', checked: false }]
  });
  assert.throws(
    () => BacklogService.updateTask(project, blockedTask.task.code, { status: 'doing' }),
    /Transition rejected \(T_unblock\).*dependency/i,
    'T_unblock debe rechazar si dependencia sigue sin resolver'
  );

  BacklogService.updateTask(project, unresolvedDep.task.code, { status: 'ready', checkAllAcs: true });
  const unblockRes = BacklogService.updateTask(project, blockedTask.task.code, { status: 'doing' }, { actorId: 'antigravity:dev-3' });
  assert.strictEqual(unblockRes.ok, true, 'T_unblock debe aprobar una vez resuelta la dependencia');
  assert.strictEqual(unblockRes.transition, 'T_unblock');
  assert.strictEqual(unblockRes.updatedTask.status, 'doing');
  assert.strictEqual(unblockRes.updatedTask.blockedReason, undefined, 'T_unblock debe limpiar blocked_reason');

  // 11.6 automation: "manual-override" en .gripm/config.json permite excepcion con trazabilidad
  fs.mkdirSync(path.join(tmpDir, '.gripm'), { recursive: true });
  fs.writeFileSync(path.join(tmpDir, '.gripm', 'config.json'), JSON.stringify({ automation: 'manual-override' }, null, 2), 'utf8');
  const overrideRes = BacklogService.updateTask(project, noAcTask.task.code, { status: 'doing' });
  assert.strictEqual(overrideRes.ok, true, 'manual-override debe permitir transicion');
  assert.strictEqual(overrideRes.audit?.bypassedGatekeeper, true);
  assert.strictEqual(overrideRes.audit?.reason, 'manual-override');
  assert.ok(overrideRes.warning && overrideRes.warning.includes('manual-override'), 'Debe emitir trazabilidad explicita de manual-override');
  fs.rmSync(path.join(tmpDir, '.gripm'), { recursive: true, force: true });
  console.log('✅ Test 11 aprobado: DEV-362 compuertas T0, T1, T2, T_unblock y manual-override verificadas.');

  console.log('\n🎉 ¡TODOS LOS 11 TESTS DE INTEGRACIÓN DE BACKLOGSERVICE PASARON EXITOSAMENTE!\n');
} finally {
  cleanup();
}
