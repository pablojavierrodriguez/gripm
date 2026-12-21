---
id: DEV-409
title: "Inject APP_VERSION from package.json at build time and enforce parity"
status: done
releasedAt: "v1.13.1"
priority: high
type: fix
labels:
  - "craftsmanship"
  - "build"
  - "ui"
created_date: '2026-12-20'
updated_date: '2026-12-20'
dependencies: []
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
`src/version.ts` previously hardcoded `export const APP_VERSION = '1.10.0'`, causing the Keyboard Shortcuts modal (and any fallback UI version display) to report `v1.10.0` even when `@gripm/board` was already at `v1.13.0`.

Inject the version directly from `package.json` via Vite `define.__GRIPM_APP_VERSION__` (both in `vite.config.ts` and `vite.mcp-app.config.ts`) without bundling `package.json` into the client, and add a mechanical parity check so UI version can never drift again.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `src/version.ts` contains no hardcoded semver literal and reads `__GRIPM_APP_VERSION__` injected at build time.
- [x] #2 `vite.config.ts` and `vite.mcp-app.config.ts` read `version` from `package.json` and define `__GRIPM_APP_VERSION__`.
- [x] #3 Automated tests verify `src/version.ts` has no hardcoded semver and `dist/` embeds `package.json`'s exact version.
- [x] #4 `npx tsc --noEmit`, `npm test`, and `npm run build` pass with exit code 0.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Inject `__GRIPM_APP_VERSION__` from `package.json` in `vite.config.ts` and `vite.mcp-app.config.ts`.
2. Update `src/version.ts` to read `__GRIPM_APP_VERSION__` with safe fallback `'0.0.0-dev'`.
3. Add version parity assertions in `scripts/test-ui-logic.js` and `scripts/verify-dist.js`.
4. Run full Verification Pyramid and clean-context QA.
<!-- SECTION:PLAN:END -->
