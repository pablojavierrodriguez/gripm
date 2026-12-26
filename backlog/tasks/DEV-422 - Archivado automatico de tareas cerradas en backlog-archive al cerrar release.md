---
id: DEV-422
title: "Archivado automatico de tareas cerradas (done/dismissed) en backlog/archive/vX.Y.Z al cerrar release con carga bajo demanda History"
status: done
releasedAt: "v1.15.0"
claimed_by: "antigravity:35bf2ca6-601a-4b85-9298-23f9fac351c5"
created_date: '2026-12-24'
updated_date: '2026-12-26'
labels:
  - "backlog"
  - "archiving"
  - "performance"
  - "release"
dependencies: []
priority: high
type: feature
milestone: "1.15.0"
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
En proyectos maduros (ej. >500 tareas `done`, ~3.3 MB en disco), todas las tareas historicas conviven en `backlog/tasks/` junto a las pocas tareas activas (`draft`, `doing`, `review`, `ready`). Esto genera ruido en busquedas de codigo, degrada la ventana de contexto de agentes y ralentiza validadores y watchers.

### Bounded Scope (Draft)
- **Archivado por release (`backlog/archive/vX.Y.Z/`):** Al reconciliar/cerrar un release (y mediante comando explicito `gripm archive` / tool MCP), mover automaticamente las tareas `done` (y opcionalmente `dismissed`) del release cerrado a `backlog/archive/vX.Y.Z/`, dejando `backlog/tasks/` exclusivamente con trabajo vivo.
- **Carga bajo demanda (`History`):** `BacklogService`, la API REST y `gripm-mcp` leen por defecto solo `backlog/tasks/` (rapido y limpio), y cargan `backlog/archive/**` unicamente cuando el usuario activa la vista/filtro "History" en el Cockpit o pasa `includeArchived: true` en consultas MCP/API.
- **Retrocompatibilidad:** Repositorios sin carpeta `backlog/archive/` siguen funcionando sin cambios; `backlog:check` y `backlog:sync` validan unicidad de IDs entre `tasks/` y `archive/`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 Existe un mecanismo deterministico (CLI `gripm archive` + soporte en reconciliacion de release) que mueve tareas `done` de un release cerrado desde `backlog/tasks/` hacia `backlog/archive/vX.Y.Z/` manteniendo trazabilidad en Git.
- [x] #2 `BacklogService`, la API y `gripm-mcp` cargan solo trabajo activo por defecto (`backlog/tasks/`) y soportan carga bajo demanda del archivo historico (`includeArchived: true` / toggle "History" en el Cockpit).
- [x] #3 `npm run backlog:sync` y `npm run backlog:check` preservan unicidad de IDs y coherencia entre `backlog/tasks/` y `backlog/archive/`.
- [x] #4 Suite completa de tests headless y Piramide de Verificacion pasan con codigo 0.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Disenar soporte de directorio `backlog/archive/` en `BacklogService`, `taskCache.ts` y `scripts/verify-backlog-sync.js`.
2. Exponer `includeArchived` en API REST, `gripm-mcp` y toggle "History" en el Cockpit Web.
3. Agregar comando `gripm archive` y documentar integracion con `release-management`.
4. Cubrir con tests unitarios y de integracion headless.
<!-- SECTION:PLAN:END -->
