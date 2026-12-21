---
id: DEV-401
title: "Incorporar evidencia verificable por tarjeta en review (diff, gates, claimed_by y worktree)"
status: done
releasedAt: "v1.13.0"
created_date: '2026-12-13'
updated_date: '2026-12-20'
labels: ["phase-2", "evidence", "cockpit", "mcp"]
dependencies: []
priority: high
type: feature
claimed_by: 'antigravity:8ba49bfa-a64b-41a1-a082-cd9519d90e43'
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Como primer slice vertical de la Fase 2 (Cockpit de Evidencia Verificable) de `@gripm/board`, cada tarjeta en `review` (y consultable en `doing`/`ready`) debe exponer evidencia verificable en un vistazo sin tener que leer diffs ni logs a ciegas en terminal.

**Decisiones aprobadas por PO (Gate R1):**
- La última ejecución de evidencia por tarjeta se persiste en cache local `.gripm/evidence/<TASK-ID>.json` (agregado a `.gitignore`) para conservar logs y salidas estructuradas sin ensuciar los commits ni los archivos `.md` de tareas.
- Contrato de evidencia tolerante a versión: los runners de gates (`verifyCommand`, `gate-qa`, `audit-ux`, `check-loc`) consumen JSON estructurado cuando está disponible (`audit-ux --json`, `check-loc --json`) y degradan limpiamente a `exitCode` + salida cruda (`stdout`/`stderr`) cuando el script aún no soporta `--json` (ej. `gate-qa` en `@gripm/playbook@3.0.0`).
- Todos los módulos nuevos se mantienen estrictamente modulares (< 500 LOC) evitando inflar `ItemModal.tsx` o `ItemCard.tsx`.

**Alcance negativo (out of scope):**
- Acciones de Aprobar / Pedir cambios con feedback estructurado (se implementa en `DEV-402`).
- Criterios de Aceptación ejecutables en Markdown (se implementa en `DEV-403`).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] Existe un servicio modular `server/services/evidenceService.ts` que recopila evidencia por tarea: resumen de `git diff` (archivos modificados, inserciones/eliminaciones, diff acotado), `claimed_by`, rama y `worktree` activo, y última ejecución de gates (`verifyCommand`, `gate-qa`, `audit-ux`, `check-loc`) persistida en `.gripm/evidence/<TASK-ID>.json`.
- [x] `.gripm/evidence/` está declarado en `.gitignore` y el servicio maneja con degradación serena repositorios sin git, sin cambios locales o sin ejecuciones previas de gates.
- [x] El servidor expone los endpoints `GET /api/tasks/:id/evidence` y `POST /api/tasks/:id/evidence/run` (validando `verifyCommand` con `validateVerifyCommand` de `SEC-01` y respetando límites de timeout y salida), y el servidor MCP expone `gripm_get_task_evidence`.
- [x] El Cockpit web renderiza un panel dedicado (`ReviewEvidencePanel.tsx`) dentro de `ItemModal` que muestra `claimed_by`, rama/worktree, resumen y vista expandible del `git diff`, estado y salida de gates con botón para ejecutar verificaciones bajo demanda, y estados vacíos neutrales (sin falsas alarmas ni overflow horizontal en mobile).
- [x] Existen pruebas automatizadas dedicadas cubriendo `evidenceService`, endpoints REST de evidencia, seguridad `SEC-01` en `verifyCommand`, persistencia en `.gripm/evidence/` y estado vacío, integradas en `npm test` y pasando junto a `npx tsc --noEmit` y `npm run build`.
<!-- AC:END -->
