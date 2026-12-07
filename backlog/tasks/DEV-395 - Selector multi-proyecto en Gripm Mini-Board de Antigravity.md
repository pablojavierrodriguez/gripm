---
id: DEV-395
title: "Selector multi-proyecto en Gripm Mini-Board de Antigravity"
status: draft
created_date: '2026-12-07'
updated_date: '2026-12-07'
labels: []
dependencies: []
priority: medium
type: feature
estimate: 3
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Actualmente el Gripm Mini-Board embebido en Antigravity (Side Pane / Sidebar, DEV-382) muestra un unico proyecto resuelto automaticamente por precedencia en `scripts/mcpWorkspaceResolver.ts` (primer MCP root con backlog o `activeProjectId`) y no ofrece forma visual de cambiar de proyecto cuando el usuario tiene multiples workspaces abiertos o varios proyectos registrados en Gripm.

Objetivo: incorporar un selector de proyecto (project switcher) en el header del Mini-Board, alineado con el comportamiento de la app web (un proyecto activo a la vez, nunca mezclando tareas de distintos proyectos), manteniendo el payload compacto (< 900 KB) y respetando SEC-03.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 buildBoardListPayload en scripts/mcpAppHandlers.ts incluye la lista projects (id, name, codePrefix, repoPath) con los proyectos disponibles del registry/MCP roots, deduplicados por repoPath (case-insensitive en Windows).
- [ ] #2 src/mcp-app/types.ts define MiniProjectOption y extiende MiniBoardPayload con projects: MiniProjectOption[].
- [ ] #3 El header de src/mcp-app/App.tsx renderiza un selector accesible (<select> con aria-label, target >= 44px y focus visible) cuando hay mas de 1 proyecto disponible; cuando hay 1 solo proyecto mantiene el titulo estatico sin ruido visual.
- [ ] #4 Al cambiar de proyecto en el selector, el Mini-Board llama a gripm_app_list_tasks pasando repoPath y projectId del proyecto elegido, limpia selectedTask y searchQuery, y mantiene el statusFilter vigente.
- [ ] #5 Refrescar, abrir detalle (gripm_app_get_task) y mutar tareas (gripm_app_update_task) usan siempre el repoPath y projectId del proyecto actualmente seleccionado.
- [ ] #6 El switcher funciona tanto cuando Antigravity abre multiples workspaces via MCP roots como cuando existen multiples proyectos registrados en el registry global, sin mezclar tareas entre proyectos.
- [ ] #7 Los tests en scripts/test-mcp-app.js cubren el payload multi-proyecto (projects array), la deduplicacion y el cambio de proyecto via gripm_app_list_tasks; npm run build:mcp-app y npx tsc --noEmit pasan sin errores.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. **Contrato de payload en el servidor MCP (`scripts/mcpAppHandlers.ts`):**
   - Pasar `registry.projects` a `buildBoardListPayload(targetProject, args, registry)`.
   - Mapear los proyectos disponibles a objetos compactos `{ id, name, codePrefix, repoPath }` deduplicando por `repoPath` normalizado (case-insensitive en Windows para evitar duplicados como `c:\...` vs `C:\...`) y excluyendo entradas sin backlog valido si corresponde.
   - Incluir `projects` dentro de `structuredContent` de `gripm_open_board` y `gripm_app_list_tasks` manteniendo `fitBoardPayloadWithinBudget`.

2. **Tipos del Mini-Board (`src/mcp-app/types.ts`):**
   - Agregar `MiniProjectOption` (`id`, `name`, `codePrefix`, `repoPath`).
   - Agregar `projects?: MiniProjectOption[]` a `MiniBoardPayload` (opcional para compatibilidad retroactiva).

3. **UI y estado del Project Switcher (`src/mcp-app/App.tsx` y `src/mcp-app/styles.css`):**
   - En el header, cuando `(board?.projects?.length ?? 0) > 1`, renderizar un `<select aria-label="Select project">` con las opciones disponibles (mostrando `name` y, si hay nombres repetidos, el sufijo del directorio o `codePrefix` para desambiguar) usando `repoPath` (o `id` como fallback) como valor unico.
   - Cuando hay 0 o 1 proyecto, conservar el `<h1>` estatico actual.
   - Extender `refreshBoard(nextStatusFilter?, nextProject?: { projectId?: string; repoPath?: string })` para consultar `gripm_app_list_tasks` con el proyecto elegido, limpiar `selectedTask`, limpiar `banner` y actualizar `board`.
   - Al cambiar de proyecto desde la vista de detalle, volver automaticamente a la lista del nuevo proyecto.

4. **Verificacion y tests (`scripts/test-mcp-app.js`):**
   - Agregar aserciones verificando que `gripm_open_board` devuelve `structuredContent.projects` deduplicado.
   - Verificar que `gripm_app_list_tasks` con otro `repoPath`/`projectId` devuelve las tareas, stats y `projectId` del segundo proyecto.
   - Ejecutar `npm run build:mcp-app`, `npx tsc --noEmit` y `npm test`.
<!-- SECTION:PLAN:END -->
