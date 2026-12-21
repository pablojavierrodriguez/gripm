---
id: DEV-399
title: "Actualizar narrativa y posicionamiento de @gripm/board hacia Tech Lead y AI Builder"
status: done
releasedAt: "v1.13.0"
created_date: '2026-12-13'
updated_date: '2026-12-20'
labels: ["phase-1", "docs", "positioning", "wedge"]
dependencies: ["DEV-397", "DEV-398", "DEV-400"]
priority: high
type: enhancement
claimed_by: 'antigravity:c216b9de-df8d-42af-99df-2a6618c55001'
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Actualizar el titular, narrativa principal y documentación de entrada de `@gripm/board` (`README.md`, `README.es.md`, `llms.txt`, `package.json`, `plugin.json`, `index.html`, `docs/ANTIGRAVITY_MARKETPLACE.md`) para reflejar el nuevo posicionamiento estratégico: **"The Verified Delivery Cockpit for Tech Leads & AI Builders"** (*"Agents ship to `ready`; humans ship to `done`"*), destacando el wedge de 60 segundos, los 2 presets (`Solo / Minimal` y `Hybrid Team / Agile`), `gripm export` bajo demanda, y ubicando los add-ons corporativos/híbridos (Sprints, Releases, Multi-Project Hub, Jira/Linear Importer) en un segundo nivel claro.

Cumplimiento estricto de la regla anti-em-dash (solo guion estándar ` - `).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] `README.md` y `README.es.md` presentan el posicionamiento principal orientado a Tech Leads / AI Builders, documentan el wedge de 60 segundos (`gripm audit` / `@gripm/playbook audit`), los 2 presets (`Solo / Minimal` y `Hybrid Team / Agile`), `gripm export` bajo demanda y una sección diferenciada de Hybrid Team & Corporate Add-ons.
- [x] `llms.txt`, `package.json` (`description`), `plugin.json` / `scripts/build-antigravity-plugin.js`, `index.html` y `docs/ANTIGRAVITY_MARKETPLACE.md` reflejan la nueva narrativa y la ausencia de hooks pasivos / `BACKLOG.md` obligatorio.
- [x] Cero caracteres em-dash (`—`) o en-dash (`–`) en los archivos modificados y coherencia validada por `npm run backlog:check` y `npm run publish:check`.
<!-- AC:END -->
