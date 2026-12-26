import fs from 'node:fs';

/**
 * Assertion suite for scripts/verify-mcp-binary.js (DEV-154 / DEV-160 / DEV-161 / DEV-224 / DEV-244 / SEC-01..09).
 */
export function assertMcpBinaryResponses(responses, testSecTaskPath) {
  console.log(`📡 Recibidas ${responses.length} respuestas JSON-RPC`);

  const initRes = responses.find(r => r.id === 1);
  if (!initRes || !initRes.result?.serverInfo) {
    throw new Error('Respuesta de initialize no válida');
  }
  console.log(`✅ [1/5] initialize OK: Servidor ${initRes.result.serverInfo.name} v${initRes.result.serverInfo.version}`);

  const toolsRes = responses.find(r => r.id === 2);
  const toolNames = (toolsRes?.result?.tools || []).map(t => t.name);

  const expectedTools = [
    'gripm_list_projects',
    'gripm_list_tasks',
    'gripm_get_task',
    'gripm_create_task',
    'gripm_update_task',
    'gripm_bulk_update_tasks',
    'gripm_get_stats',
    'gripm_export_backlog',
    'gripm_list_releases',
    'gripm_sync_backlog',
    'gripm_create_retro',
    'gripm_list_retros',
    'gripm_get_repo_health'
  ];

  for (const expected of expectedTools) {
    if (!toolNames.includes(expected)) {
      throw new Error(`Herramienta canónica requerida "${expected}" no encontrada en tools/list: ${toolNames.join(', ')}`);
    }
  }

  // DEV-160: Assert first-class status 'ideas' in gripm_update_task schema
  const updateTool = (toolsRes?.result?.tools || []).find(t => t.name === 'gripm_update_task');
  const allowedStatuses = updateTool?.inputSchema?.properties?.status?.enum || [];
  if (!allowedStatuses.includes('ideas')) {
    throw new Error(`Estado de primera clase 'ideas' ausente en enum de gripm_update_task: ${allowedStatuses.join(', ')}`);
  }

  console.log(`✅ [2/5] tools/list OK: ${expectedTools.length}/${expectedTools.length} herramientas canónicas gripm_* presentes con soporte de status 'ideas' (${toolNames.length} total)`);

  const releasesRes = responses.find(r => r.id === 3);
  if (!releasesRes || releasesRes.error) {
    throw new Error(`Llamada a gripm_list_releases falló: ${JSON.stringify(releasesRes)}`);
  }
  const releasesData = JSON.parse(releasesRes.result.content[0].text);
  console.log(`✅ [3/5] gripm_list_releases OK: Total releases: ${releasesData.totalReleases || 0}`);

  const statsRes = responses.find(r => r.id === 4);
  if (!statsRes || statsRes.error) {
    throw new Error(`Llamada a gripm_get_stats falló: ${JSON.stringify(statsRes)}`);
  }
  const statsData = JSON.parse(statsRes.result.content[0].text);
  const statsSummary = statsData.summary || statsData;
  console.log(`✅ [4/5] gripm_get_stats OK: Total tareas: ${statsSummary.total}, Open: ${statsSummary.open}, Completion: ${statsSummary.completionRate}`);

  const syncRes = responses.find(r => r.id === 5);
  if (!syncRes || syncRes.error) {
    throw new Error(`Llamada a gripm_sync_backlog falló: ${JSON.stringify(syncRes)}`);
  }
  const syncData = JSON.parse(syncRes.result.content[0].text);
  console.log(`✅ [5/5] gripm_sync_backlog OK: Tareas auditadas: ${syncData.taskCount}`);

  // DEV-224: Assert Gatekeeper enforcement
  const gatekeeperRes = responses.find(r => r.id === 6);
  if (!gatekeeperRes?.result?.isError || (!gatekeeperRes.result.content[0].text.includes('[MCP Gatekeeper] Transición rechazada') && !gatekeeperRes.result.content[0].text.includes('[MCP Gatekeeper] Transition rejected'))) {
    throw new Error(`DEV-224: Se esperaba rechazo de Gatekeeper por ACs incompletos, recibido: ${JSON.stringify(gatekeeperRes)}`);
  }
  console.log('✅ [6/8] DEV-224 Gatekeeper: Rechazó correctamente transición a ready con ACs pendientes');

  const verifyCmdFailRes = responses.find(r => r.id === 7);
  if (!verifyCmdFailRes?.result?.isError || (!verifyCmdFailRes.result.content[0].text.includes('falló al intentar mover') && !verifyCmdFailRes.result.content[0].text.includes('failed when attempting to move') && !verifyCmdFailRes.result.content[0].text.includes('[MCP Gatekeeper Security]'))) {
    throw new Error(`DEV-224: Se esperaba fallo por verifyCommand fallido, recibido: ${JSON.stringify(verifyCmdFailRes)}`);
  }
  console.log('✅ [7/17] DEV-224 Gatekeeper: Rechazó correctamente por verifyCommand no autorizado/fallido');

  const successRes = responses.find(r => r.id === 8);
  if (successRes?.result?.isError) {
    throw new Error(`DEV-224: Se esperaba éxito con ACs completos y verifyCommand exitoso, recibido error: ${JSON.stringify(successRes)}`);
  }
  console.log('✅ [8/17] DEV-224 Gatekeeper: Aprobó transición a ready con todos los ACs y verifyCommand de package.json');

  // SEC-02: Assert default autoFix is false
  if (syncData.autoFix !== false) {
    throw new Error(`SEC-02: Se esperaba autoFix: false por defecto en gripm_sync_backlog, recibido: ${syncData.autoFix}`);
  }
  console.log('✅ [9/17] SEC-02 gripm_sync_backlog: Opera con autoFix: false por defecto sin mutar el backlog');

  // SEC-01: Assert frontmatter verifyCommand is NOT executed
  const secRes = responses.find(r => r.id === 9);
  if (secRes?.result?.isError) {
    throw new Error(`SEC-01: Transición falló debido a ejecución de verifyCommand de frontmatter: ${JSON.stringify(secRes)}`);
  }
  const updatedSecContent = fs.readFileSync(testSecTaskPath, 'utf8');
  if (updatedSecContent.includes('verifyCommand:')) {
    throw new Error(`SEC-01: verifyCommand sigue persistido en el frontmatter de la tarea: ${updatedSecContent}`);
  }
  console.log('✅ [10/17] SEC-01 Frontmatter RCE Erradicado: El Gatekeeper ignora comandos de frontmatter y no los persiste');

  // SEC-05: Assert invalid limit parameter rejected
  const limitRes = responses.find(r => r.id === 10);
  if (!limitRes?.result?.isError || (!limitRes.result.content[0].text.includes("Parámetro 'limit' inválido") && !limitRes.result.content[0].text.includes("Invalid parameter 'limit'"))) {
    throw new Error(`SEC-05: Se esperaba rechazo de limit no numérico, recibido: ${JSON.stringify(limitRes)}`);
  }
  console.log('✅ [11/17] SEC-05 Validación de schema: Rechazó limit inválido');

  // SEC-05: Assert negative and out-of-bounds toggleAcIndex rejected
  const negativeAcRes = responses.find(r => r.id === 11);
  if (!negativeAcRes?.result?.isError || (!negativeAcRes.result.content[0].text.includes("Parámetro 'toggleAcIndex' inválido") && !negativeAcRes.result.content[0].text.includes("Invalid parameter 'toggleAcIndex'"))) {
    throw new Error(`SEC-05: Se esperaba rechazo de toggleAcIndex negativo, recibido: ${JSON.stringify(negativeAcRes)}`);
  }
  const notFoundAcRes = responses.find(r => r.id === 12);
  if (!notFoundAcRes?.result?.isError || (!notFoundAcRes.result.content[0].text.includes("no encontrado") && !notFoundAcRes.result.content[0].text.includes("not found"))) {
    throw new Error(`SEC-05: Se esperaba rechazo de toggleAcIndex inexistente, recibido: ${JSON.stringify(notFoundAcRes)}`);
  }
  console.log('✅ [12/17] SEC-05 Validación de schema: Rechazó toggleAcIndex negativo y fuera de rango');

  // SEC-09: Assert force: true emits audit warning and metadata
  const forceRes = responses.find(r => r.id === 13);
  if (forceRes?.result?.isError) {
    throw new Error(`SEC-09: Llamada con force: true falló: ${JSON.stringify(forceRes)}`);
  }
  const forceData = JSON.parse(forceRes.result.content[0].text);
  if (!forceData.warning?.includes('[MCP Gatekeeper Audit]') || !forceData.audit?.bypassedGatekeeper) {
    throw new Error(`SEC-09: Se esperaba warning y traza de auditoría en force: true, recibido: ${JSON.stringify(forceData)}`);
  }
  console.log('✅ [13/17] SEC-09 Auditoría de bypass: force: true emite advertencia explícita y traza de auditoría');

  // DEV-244: Assert subshell chaining metacharacter rejected before execution
  const chainRes = responses.find(r => r.id === 14);
  if (!chainRes?.result?.isError || !chainRes.result.content[0].text.includes('[MCP Gatekeeper Security]') || !chainRes.result.content[0].text.includes("metacaracteres")) {
    throw new Error(`DEV-244: Se esperaba rechazo por metacaracteres shell en verifyCommand, recibido: ${JSON.stringify(chainRes)}`);
  }
  console.log('✅ [14/17] DEV-244 Gatekeeper: Rechazó metacaracteres de subshell/encadenamiento (| & ; ` $() < >)');

  // DEV-244: Assert pipeline / unauthorized runner rejected
  const pipeRes = responses.find(r => r.id === 15);
  if (!pipeRes?.result?.isError || !pipeRes.result.content[0].text.includes('[MCP Gatekeeper Security]')) {
    throw new Error(`DEV-244: Se esperaba rechazo por pipeline/runner no autorizado, recibido: ${JSON.stringify(pipeRes)}`);
  }
  console.log('✅ [15/17] DEV-244 Gatekeeper: Rechazó pipeline y ejecutable no autorizado');

  // DEV-244: Assert nonexistent script in package.json rejected
  const nonExistScriptRes = responses.find(r => r.id === 16);
  if (!nonExistScriptRes?.result?.isError || !nonExistScriptRes.result.content[0].text.includes('no está definido en los scripts de package.json')) {
    throw new Error(`DEV-244: Se esperaba rechazo por script no definido en package.json, recibido: ${JSON.stringify(nonExistScriptRes)}`);
  }
  console.log('✅ [16/17] DEV-244 Gatekeeper: Rechazó script no existente en package.json');

  // DEV-244: Assert unauthorized npx tool rejected
  const unauthNpxRes = responses.find(r => r.id === 17);
  if (!unauthNpxRes?.result?.isError || !unauthNpxRes.result.content[0].text.includes('no está permitida para ejecución con npx')) {
    throw new Error(`DEV-244: Se esperaba rechazo por herramienta npx no permitida, recibido: ${JSON.stringify(unauthNpxRes)}`);
  }
  console.log('✅ [17/17] DEV-244 Gatekeeper: Rechazó herramienta npx fuera de la allowlist');
}
