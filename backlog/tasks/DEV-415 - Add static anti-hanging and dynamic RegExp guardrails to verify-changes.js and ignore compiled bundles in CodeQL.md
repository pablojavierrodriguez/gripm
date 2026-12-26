---
id: DEV-415
title: "Add static anti-hanging and dynamic RegExp guardrails to verify-changes.js and ignore compiled bundles in CodeQL"
status: done
releasedAt: "v1.15.0"
claimed_by: "antigravity:0edb4890-3232-4bd3-ab9e-1c64c2bddd5e"
created_date: '2026-12-24'
updated_date: '2026-12-26'
labels:
  - "security"
  - "ci"
  - "dx"
dependencies: []
priority: high
type: enhancement
milestone: "1.15.0"
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Two recurring defect classes escaped local verification in `v1.14.0`: bare `npx <pkg>` without `-y` (silent interactive hangs) and interpolated template literals inside `new RegExp(...)` (CodeQL High regex injection), while CodeQL multiplied 4 source findings into 15 alerts by scanning generated bundles in `bin/**`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `scripts/verify-changes.js` checks `.github/workflows/` and `scripts/` for bare `npx <pkg>` without `-y`/`--yes`.
- [x] #2 `scripts/verify-changes.js` checks `scripts/` and `server/` for interpolated template literals inside `new RegExp(...)`.
- [x] #3 `.github/codeql/codeql-config.yml` excludes compiled bundles (`bin/**`, `dist/**`) while keeping all source directories scanned.
- [x] #4 `node scripts/verify-changes.js --all` passes with 0 defects across the repository.
<!-- AC:END -->
