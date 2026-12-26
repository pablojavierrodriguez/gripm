---
id: DEV-402
title: "Agregar acciones de Aprobar (a ready) y Pedir cambios (a doing) con feedback estructurado en Cockpit y MCP App"
status: done
releasedAt: "v1.13.0"
created_date: '2026-12-13'
updated_date: '2026-12-20'
labels: ["phase-2", "review", "cockpit", "mcp-app"]
dependencies: ["DEV-401"]
priority: high
type: feature
claimed_by: 'antigravity:8ba49bfa-a64b-41a1-a082-cd9519d90e43'
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Como segundo slice vertical de la Fase 2 (Cockpit de Evidencia Verificable), el Tech Lead o PO debe poder revisar una tarjeta en `review` y decidir explícitamente **Aprobar (a `ready`)** o **Pedir cambios (a `doing`)** con feedback estructurado, tanto desde el Cockpit web como desde la MCP App embebida (`src/mcp-app/App.tsx`).

**Decisiones aprobadas por PO (Gate R1):**
- El feedback estructurado de revisión (decisión `approved` / `changes_requested`, timestamp, comentario, autor opcional y lista de ACs señalados) se persiste en una sección dedicada `## Review Feedback` en el archivo `.md` de la tarea (append cronológico) para que el agente lo lea directamente en `gripm_get_task` al retomar trabajo.
- Al **Pedir cambios (`review -> doing`)**, el motivo/feedback es obligatorio; al **Aprobar (`review -> ready`)**, el comentario es opcional y se respeta la máquina de estados (`ready != done`).
- En `src/mcp-app/`, la nueva UI de revisión se extrae en subcomponentes dedicados para mantener `App.tsx` dentro de límites modulares (< 600 LOC).

**Alcance negativo (out of scope):**
- Transición automática a `done` (sigue siendo exclusiva de Release Management tras despliegue real).
- Criterios de Aceptación ejecutables en Markdown (`DEV-403`).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] El parser y escritor de tareas Markdown soporta la sección `## Review Feedback` (con append cronológico seguro, sin romper tareas existentes ni duplicar marcadores) y `gripm_get_task` / API devuelven el historial `reviewFeedback`.
- [x] El backend expone `POST /api/tasks/:id/review` y el servidor MCP / MCP App exponen `gripm_review_task` y `gripm_app_review_task` soportando `decision: 'approve' | 'request_changes'`, `comment`, `reviewer` y `failedAcIndices`, aplicando las transiciones `review -> ready` y `review -> doing` (rechazando `request_changes` sin comentario).
- [x] El Cockpit web (`ReviewEvidencePanel` / `ReviewActionBar`) permite Aprobar (a `ready`) o Pedir cambios (a `doing`) con formulario de feedback estructurado (comentario + selección opcional de ACs observados) y muestra el historial de `Review Feedback` en la tarjeta.
- [x] La MCP App embebida (`src/mcp-app/`) muestra la evidencia resumida y expone las acciones de Aprobar / Pedir cambios con feedback estructurado sobre tarjetas en `review`, con subcomponentes modulares y targets táctiles >= 44px.
- [x] Pruebas automatizadas cubren el parser/writer de `## Review Feedback`, el endpoint `POST /api/tasks/:id/review`, las herramientas MCP/MCP App y validaciones de transición, pasando junto a `npx tsc --noEmit`, `npm test` y `npm run build`.
<!-- AC:END -->
