---
id: DEV-403
title: "Soportar Criterios de Aceptación ejecutables (v1) con referencias declarativas seguras (SEC-01)"
status: done
releasedAt: "v1.13.0"
created_date: '2026-12-13'
updated_date: '2026-12-20'
labels: ["phase-2", "living-specs", "security", "cockpit"]
dependencies: ["DEV-401", "DEV-402"]
priority: high
type: feature
claimed_by: 'antigravity:8ba49bfa-a64b-41a1-a082-cd9519d90e43'
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Como tercer slice vertical de la Fase 2 (Cockpit de Evidencia Verificable), cada Criterio de Aceptación en `backlog/tasks/*.md` puede vincularse opcionalmente a una verificación ejecutable declarativa para que el `- [x]` deje de ser únicamente una declaración manual del agente.

**Decisiones aprobadas por PO (Gate R1):**
- Cumplimiento estricto de `SEC-01`: las referencias declarativas en ACs **NUNCA se ejecutan automáticamente** al abrir, listar o sincronizar tareas; solo se ejecutan ante disparo explícito del usuario (clic en UI) o llamada explícita a herramienta/endpoint de ejecución.
- Sintaxis declarativa opcional y 100% retrocompatible en ACs (`[check: script:<pkg-script>]`, `[check: rule:<UX-NNN>]`, `[check: gate:<check-loc|qa>]`, `[check: test:<ruta-relativa>]`), validada estrictamente contra allowlist (`package.json` scripts, reglas estáticas conocidas, rutas relativas sin `..` ni metacaracteres shell).
- Cualquier referencia inválida o comando arbitrario fuera de allowlist es rechazado de forma segura sin ejecutar nada.

**Alcance negativo (out of scope):**
- Ejecución de comandos shell arbitrarios libres desde Markdown.
- Ejecución automática en background o en `gripm_sync_backlog`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] El parser de ACs (`scripts/backlogMdParser.ts` / tipos `AcceptanceCriterion`) extrae metadatos opcionales `check` (`kind: 'script' | 'rule' | 'gate' | 'test'`, `target`, `raw`) de la sintaxis `[check: <kind>:<target>]` preservando el texto legible y la retrocompatibilidad con ACs planos.
- [x] Existe un motor modular (`server/services/acCheckRunner.ts`) que valida estrictamente el check bajo `SEC-01` (allowlist de scripts en `package.json`, reglas `UX-NNN`, gates `check-loc`/`qa` y archivos de test relativos sin traversal ni metacaracteres) y ejecuta únicamente bajo invocación explícita (`POST /api/tasks/:id/ac/:index/run` y herramienta MCP `gripm_run_ac_check`), guardando el resultado en `.gripm/evidence/<TASK-ID>.json`.
- [x] La ejecución de un check de AC nunca muta automáticamente el checkbox a `- [x]` salvo que el invocador lo solicite explícitamente (`autoCheck: true`) y el check haya pasado (`exitCode === 0`).
- [x] `AcceptanceCriteriaPanel.tsx` muestra un badge de verificación (`pass` / `fail` / `pending`) en ACs que tengan `check`, botón explícito para ejecutarlo y detalle desplegable de la salida real, además de permitir vincular una referencia `check` al editar/crear un AC.
- [x] Pruebas automatizadas cubren parsing retrocompatible, validación de seguridad SEC-01 (rechazo de shell injection, traversal y scripts inexistentes), ejecución real de `script:`, `rule:`, `gate:` y `test:`, y persistencia de resultados, pasando en verde junto a `npx tsc --noEmit`, `npm test` y `npm run build`.
<!-- AC:END -->
