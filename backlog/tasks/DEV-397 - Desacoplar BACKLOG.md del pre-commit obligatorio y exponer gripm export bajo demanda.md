---
id: DEV-397
title: "Desacoplar BACKLOG.md del pre-commit obligatorio y exponer gripm export bajo demanda"
status: done
releasedAt: "v1.13.0"
created_date: '2026-12-13'
updated_date: '2026-12-20'
labels: ["phase-1", "cli", "friction-pruning", "dx"]
dependencies: []
priority: high
type: enhancement
claimed_by: 'antigravity:c216b9de-df8d-42af-99df-2a6618c55001'
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Como parte de la Fase 1 (Poda de Fricción y Wedge de 60 Segundos) de `@gripm/board`, `BACKLOG.md` deja de ser un archivo monolítico obligatorio sincronizado en cada commit (~867 KB de ruido en diffs) y pasa a generarse estrictamente bajo demanda mediante `gripm export` (o la herramienta MCP `gripm_export_backlog`).

**Decisiones aprobadas por PO:**
- Solo generar `BACKLOG.md` bajo demanda (`gripm export` / `gripm_export_backlog` / `POST /api/export`), sin mutarlo automáticamente en `gripm add` ni en `POST /api/audit/import-todos`.
- Eliminar el `BACKLOG.md` actual del repositorio y agregar `BACKLOG.md` a `.gitignore`.
- Mantener todas las validaciones estructurales en `scripts/verify-backlog-sync.js` (marcadores duplicados, bloques AC malformados, coherencia de releases, `CHANGELOG.md`, sprints y unicidad de IDs), eliminando únicamente la obligatoriedad de mantener y stagear `BACKLOG.md`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] El CLI principal (`scripts/gripm-runner.js` / `bin/gripm.js`) expone el subcomando `gripm export` (`--repo`, `--out`, `--check`, `--staged`, `--help`) y genera `BACKLOG.md` consolidado bajo demanda.
- [x] `scripts/verify-backlog-sync.js` (en modo `--hook`, check por defecto y `--fix`) valida invariantes de tareas, releases, sprints, unicidad de IDs y `CHANGELOG.md` sin exigir que `BACKLOG.md` exista ni esté stageado.
- [x] `scripts/cliAdd.ts` y `server/routes/audit.ts` (`import-todos`) ya no crean ni reescriben `BACKLOG.md` automáticamente.
- [x] `BACKLOG.md` es eliminado del árbol de trabajo y agregado a `.gitignore` (actualizando también `.githooks/pre-commit` si menciona `BACKLOG.md` obligatorio).
- [x] Tests (`scripts/test-verify-backlog-sync.js`, `scripts/test-cli-add.js`, `scripts/test-api-security.js`, y verificación de `gripm export`) actualizados y en verde.
<!-- AC:END -->
