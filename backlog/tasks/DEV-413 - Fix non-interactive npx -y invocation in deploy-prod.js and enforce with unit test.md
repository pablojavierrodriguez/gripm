---
id: DEV-413
title: "Fix non-interactive npx -y invocation in deploy-prod.js and enforce with unit test"
status: done
releasedAt: "v1.15.0"
claimed_by: "antigravity:0edb4890-3232-4bd3-ab9e-1c64c2bddd5e"
created_date: '2026-12-24'
updated_date: '2026-12-26'
labels:
  - "ci"
  - "dx"
  - "deploy"
dependencies: []
priority: high
type: bug
milestone: "1.15.0"
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
`scripts/deploy-prod.js` invoked `npx vercel --prod --yes` without the `-y` flag on `npx`, causing silent interactive hangs (`Ok to proceed? (y)`) when `vercel` was not pre-installed globally.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `scripts/deploy-prod.js` executes `npx -y vercel --prod --yes` (non-interactive).
- [x] #2 `scripts/test-deploy-prod.js` asserts `runDeploy` invokes `npx -y vercel --prod --yes`.
<!-- AC:END -->
