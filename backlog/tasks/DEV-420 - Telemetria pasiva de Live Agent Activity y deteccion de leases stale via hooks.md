---
id: DEV-420
title: "Telemetria pasiva de Live Agent Activity y deteccion de leases stale via hooks"
status: ideas
created_date: '2026-12-24'
updated_date: '2026-12-24'
labels:
  - "mcp"
  - "observability"
  - "multi-agent"
  - "hooks"
dependencies: []
priority: low
type: feature
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
Cuando uno o mas agentes trabajan en paralelo sobre tareas en `doing` (por ejemplo en worktrees), la tarjeta en el Cockpit muestra `claimed_by` pero no ofrece visibilidad de si el agente sigue activo o si dejo un lease huerfano tras cortarse la sesion.

### Exploratory Scope & Open Risks
- **Inspiracion:** `ACTIVITY_SNAPSHOT` / `STEP_STARTED` de `ag-ui-protocol/ag-ui`.
- **Riesgo clave de adopcion (leccion de diseno):** Depender de que el LLM invoque voluntariamente una tool MCP (`gripm_report_activity`) quema turnos/tokens y en la practica suele quedar vacio o generar falsos `stale`.
- **Hipotesis a validar antes de Gate R1:** Priorizar **telemetria pasiva** alimentada por hooks del harness (`PreToolUse` / `PostToolUse`) o señales reales del repositorio (actividad en worktree / llamadas MCP existentes) persistidas en un archivo efimero gitignored (`.gripm/live-activity.json`) y transmitidas via SSE.
- **Nota:** Registrado en `ideas`; requiere validacion tecnica de hooks cross-harness antes de pasar a `draft`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 La actividad en vivo y los heartbeats se persisten exclusivamente en almacenamiento local efimero gitignored (nunca ensuciando `backlog/tasks/*.md` ni `git diff`).
- [ ] #2 El mecanismo principal de actualizacion es pasivo (hooks de harness o intercepcion de llamadas MCP existentes) sin exigir pings manuales repetitivos al LLM.
- [ ] #3 Las tarjetas en `doing` muestran un indicador discreto de actividad reciente y marcan el lease como `stale` tras superar el umbral configurado.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Evaluar señales pasivas disponibles en hooks de Antigravity, Claude Code y llamadas MCP existentes.
2. Definir esquema efimero `.gripm/live-activity.json` y evento SSE `agent_activity`.
3. Disenar indicador minimalista de actividad y estado `stale` en tarjetas `doing`.
<!-- SECTION:PLAN:END -->
