---
id: DEV-400
title: "Podar hooks pasivos con enabled false (hooks.json) en @gripm/board"
status: done
releasedAt: "v1.13.0"
created_date: '2026-12-13'
updated_date: '2026-12-20'
labels: ["phase-1", "friction-pruning", "plugin", "cleanup"]
dependencies: []
priority: medium
type: chore
claimed_by: 'antigravity:c216b9de-df8d-42af-99df-2a6618c55001'
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Retirar los hooks pasivos distribuidos con `"enabled": false` (`hooks.json`, `scripts/hooks/session-start.mjs`, `scripts/hooks/pre-tool-use.mjs`) del repositorio y del bundle del plugin nativo de Antigravity, consolidando los guardrails deterministas directamente en el servidor MCP (`gripm-mcp`) y los gates CLI.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] `hooks.json` y `scripts/hooks/` (y `scripts/test-antigravity-hooks.js`) son eliminados del repositorio.
- [x] `scripts/build-antigravity-plugin.js` deja de generar `hooks.json` y valida que no existan `hooks.json` ni `hooks/hooks.json` pasivos en el bundle del plugin.
- [x] `scripts/run-tests.js`, `scripts/test-antigravity-plugin.js`, `scripts/verify-changes.js` y `scripts/verify-publish-surface.js` quedan alineados y en verde sin referencias rotas a `hooks.json`.
<!-- AC:END -->
