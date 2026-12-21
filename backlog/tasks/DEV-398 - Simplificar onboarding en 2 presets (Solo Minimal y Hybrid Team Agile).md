---
id: DEV-398
title: "Simplificar onboarding en 2 presets (Solo Minimal y Hybrid Team Agile)"
status: done
releasedAt: "v1.13.0"
created_date: '2026-12-13'
updated_date: '2026-12-20'
labels: ["phase-1", "onboarding", "cli", "ux"]
dependencies: []
priority: high
type: enhancement
claimed_by: 'antigravity:c216b9de-df8d-42af-99df-2a6618c55001'
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Simplificar el onboarding de `gripm --init` para eliminar el impuesto cognitivo inicial, sustituyendo la bifurcación Quick vs Component-by-Component y la terminología heredada por 2 presets claros desde el segundo 1, manteniendo todos los módulos activables o desactivables en Settings del Cockpit.

**Decisiones aprobadas por PO:**
- Dos presets directos en el wizard interactivo (`gripm --init`):
  1. `Solo / Minimal` (`solo`, alias `--minimal`): Kanban + MCP + gates mecánicos (sin Sprints, sin Releases, sin Timeline/Metrics/Calendar, sin `AGENTS.md` por defecto).
  2. `Hybrid Team / Agile` (`hybrid`, alias `--full`): Kanban + MCP + Sprints/Cycles, Releases, Changelog, Timeline, Metrics, Estimation y `AGENTS.md`.
- Eliminar el paso granular "Component-by-Component" en el wizard CLI (todos los módulos siguen configurables desde **Settings > Modules & Add-ons**).
- Soportar flags `--solo`, `--hybrid`, `--preset <solo|hybrid>` conservando `--minimal` y `--full` como aliases 100% retrocompatibles.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] `scripts/init/catalog.js` define los 2 presets canónicos (`solo` y `hybrid`) con aliases retrocompatibles (`minimal` -> `solo`, `full` -> `hybrid`), con `release: false` en `solo` y todos los módulos habilitados en `hybrid`.
- [x] `scripts/init/prompts.js` y `scripts/initScaffold.js` van directamente a la selección de preset en el wizard interactivo (sin el paso extra Quick vs Component-by-Component), mostrando el manifiesto de capacidades y recordando que todo módulo se ajusta en Settings.
- [x] `scripts/gripm-runner.js` soporta `--solo`, `--hybrid` y `--preset <solo|hybrid>` además de `--minimal` y `--full`, con ayuda CLI actualizada.
- [x] `scripts/test-init-suite.js` valida ambos presets nuevos y los aliases retrocompatibles `--minimal` y `--full` con 0 fallos.
<!-- AC:END -->
