---
id: DEV-405
title: "Implementar puente liviano con GitHub (importar Issue y publicar evidencia en PRs)"
status: done
releasedAt: "v1.13.0"
created_date: '2026-12-14'
updated_date: '2026-12-20'
labels: ["phase-3", "github", "evidence", "mcp", "local-first"]
dependencies: ["DEV-401"]
priority: high
type: feature
claimed_by: 'antigravity:a8d54622-4176-4852-9f11-84699b1c4764'
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Como segundo slice vertical de la Fase 3 en `@gripm/board`, implementar un puente estrictamente liviano y 100% local-first con GitHub que permita importar un Issue de GitHub como tarea local en `draft` y generar/publicar un resumen verificable de evidencia de gates y ACs en un Pull Request.

**Decisiones aprobadas por PO (Gate R1):**
- Transporte híbrido: detectar `gh` CLI primero (sin pedir token ni guardar credenciales) con fallback automático a GitHub REST API usando `GITHUB_TOKEN` de entorno.
- Botón "Copiar resumen Markdown" siempre disponible offline sin requerir `gh` ni `GITHUB_TOKEN`.
- Cero sincronización bidireccional de estado: importar crea una tarea local independiente con referencia al Issue original; publicar adjunta un comentario de evidencia al PR bajo demanda.
- Validación estricta de referencias de repo/Issue/PR (`owner/repo`, enteros positivos) y cero persistencia de tokens en disco.

**Alcance negativo (out of scope):**
- Webhooks, sync bidireccional de estados o cierre automático de Issues/PRs.
- Almacenamiento de credenciales de GitHub en `.gripm/` o `config.json`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] Existe `server/services/githubBridgeService.ts` que detecta transporte disponible (`gh` CLI -> `GITHUB_TOKEN` -> `offline`), parsea referencias de Issue/PR, construye un resumen Markdown verificable (`buildPrEvidenceMarkdown`) con ACs, gates, `claimed_by` y diff, importa un Issue a tarea local `draft` y publica el resumen como comentario en un PR.
- [x] El servidor expone `GET /api/github/status`, `POST /api/github/import-issue`, `GET /api/tasks/:id/pr-summary` y `POST /api/tasks/:id/pr-comment` en `server/routes/githubBridge.ts`, y el servidor MCP expone `gripm_import_github_issue`, `gripm_format_pr_evidence` y `gripm_publish_pr_evidence` en `scripts/mcpGithubHandlers.ts`.
- [x] El Cockpit web ofrece importación de Issue de GitHub (`ImportGithubIssueModal.tsx`, accesible desde Header / Command Palette) y panel de resumen de PR dentro de `ReviewEvidencePanel` con copia offline en un clic y publicación directa a PR cuando hay transporte disponible.
- [x] Existen pruebas automatizadas dedicadas (`scripts/test-github-bridge.js`) integradas en `npm test` cubriendo parsing/validación de inputs, construcción de Markdown de evidencia, detección de transporte, importación y publicación con dobles de prueba (sin red real).
<!-- AC:END -->
