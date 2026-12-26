---
id: DEV-416
title: "Sync local dependencies with npm ci post-Dependabot and verify full test suite on dev"
status: done
releasedAt: "v1.15.0"
claimed_by: "antigravity:0edb4890-3232-4bd3-ab9e-1c64c2bddd5e"
created_date: '2026-12-24'
updated_date: '2026-12-26'
labels:
  - "deps"
  - "dx"
dependencies: []
priority: medium
type: chore
milestone: "1.15.0"
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
After merging Dependabot PRs #21 and #22 into `dev` (`db7aabc`), align local `node_modules` with `package-lock.json` via `npm ci` and verify the full Verification Pyramid passes cleanly before starting Wave 3.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `npm ci` completes cleanly on `dev` aligned with `package-lock.json`.
- [x] #2 Full Verification Pyramid (`tsc --noEmit`, `npm run build`, `npm test`, `npm run backlog:check`, `npm run publish:check`, `npm run audit:ux`, `node scripts/verify-changes.js --all`) passes with exit `0`.
<!-- AC:END -->
