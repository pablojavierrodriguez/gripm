---
id: DEV-419
title: "Sync incremental por SSE (task_patched) en lugar de full refetch del backlog"
status: ideas
created_date: '2026-12-24'
updated_date: '2026-12-24'
labels:
  - "sse"
  - "performance"
  - "backend"
dependencies: []
priority: low
type: enhancement
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
Actualmente `server/sse/sseManager.ts` emite un evento generico `backlog_changed` ante cualquier escritura en disco, forzando al frontend a recargar el backlog completo. Aunque en backlogs chicos o medianos en localhost el costo es bajo, con multiples agentes tildando ACs en paralelo o backlogs grandes puede introducir trabajo redundante y micro-parpadeos visuales.

### Exploratory Scope & Architecture Sketch
- **Inspiracion:** Patron `STATE_SNAPSHOT` + `STATE_DELTA` de `ag-ui-protocol/ag-ui`, aplicado de forma nativa sin sumar dependencias externas.
- **Enfoque:**
  - Mantener `backlog_changed` como fallback para cambios estructurales (borrados masivos, `config.json`, ciclos o releases).
  - Cuando `fs.watch` detecte la modificacion puntual de un archivo `backlog/tasks/<ID>.md`, parsear solo esa tarea en el backend y emitir un evento granular `task_patched`.
  - En el frontend, aplicar el parche en memoria sobre la tarjeta afectada sin reiniciar scroll ni foco activo.
- **Nota:** Registrado en `ideas` como mejora tecnica no urgente (evitar optimizacion prematura hasta observar friccion real o mayor trafico SSE).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 Modificar un archivo individual en `backlog/tasks/*.md` emite un evento SSE `task_patched` con el payload actualizado de esa tarea.
- [ ] #2 El frontend aplica `task_patched` de forma incremental preservando scroll, filtros y modales abiertos, manteniendo `backlog_changed` como fallback seguro.
- [ ] #3 Tests de integracion SSE verifican la emision incremental y el fallback ante cambios estructurales.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Extender `server/sse/sseManager.ts` para distinguir cambios puntuales de archivos de tarea frente a eventos globales.
2. Actualizar el consumidor SSE del frontend para parchear la tarea puntual en el estado React.
3. Agregar tests de integracion SSE y verificar con la Piramide de Verificacion.
<!-- SECTION:PLAN:END -->
