---
id: DEV-412
title: "Optimize GitHub Actions CI pipeline speed and remove redundant matrix jobs"
status: done
releasedAt: "v1.14.0"
claimed_by: "antigravity:0edb4890-3232-4bd3-ab9e-1c64c2bddd5e"
created_date: '2026-12-24'
updated_date: '2026-12-24'
labels:
  - "ci"
  - "dx"
  - "infra"
dependencies: []
priority: medium
type: chore
milestone: "1.14.0"
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
The GitHub Actions workflow `.github/workflows/ci.yml` triggered duplicate runs on `dev` pushes with an open PR to `main` (14 jobs total), ran OS-independent static checks (Python/PyYAML, `verify-changes`, `audit:deps`, double `tsc`, `backlog:check`, `audit:ux`, `publish:check`) across all 6 matrix jobs, and blocked PRs and the `publish` job on `macos-latest` runner queue timeouts (15m+ cancelled with 0 steps executed).

### Bounded Scope & Decisions
- **In-Scope:**
  - Trigger `push` only on `main` and `pull_request` on `[main, dev]` plus `workflow_dispatch` with optional `include_macos` input.
  - Split `verify` into 3 parallel jobs on Node `22.x`: `verify` (`ubuntu-latest`, full Verification Pyramid + static gates without duplicate `tsc`), `verify-windows` (`windows-latest`, build + test only), and `ui-smoke` (`ubuntu-latest`, Playwright Chromium with `actions/cache@v4` for `~/.cache/ms-playwright`).
  - Move `verify-macos` to manual `workflow_dispatch` (`include_macos: true`) so macOS runner queue congestion never blocks PRs or `publish` on `main`.
- **Out-of-Scope:**
  - Changing the test suite or removing Windows / Playwright coverage.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `.github/workflows/ci.yml` eliminates duplicate `push` + `pull_request` runs on `dev` by scoping `push` to `main` and `pull_request` to `[main, dev]`.
- [x] #2 OS-independent static checks (`verify-changes`, `audit:deps`, `backlog:check`, `changelog:check`, `audit:ux`, `publish:check`) run once in `verify` (`ubuntu-latest`, Node `22.x`), without duplicate `tsc --noEmit` before `npm run build`.
- [x] #3 Cross-platform coverage stays enforced via parallel `verify-windows` (`windows-latest`, Node `22.x`) and `ui-smoke` (with Playwright browser cache), while `verify-macos` is opt-in via `workflow_dispatch` so `publish` is not blocked by macOS runner queue timeouts.
- [x] #4 `node scripts/verify-changes.js --all` passes with 0 errors including PyYAML validation of `.github/workflows/ci.yml`.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Refactor `.github/workflows/ci.yml` triggers, jobs (`verify`, `verify-windows`, `verify-macos`, `ui-smoke`), Playwright cache, and `publish.needs`.
2. Validate workflow YAML and repository integrity via `node scripts/verify-changes.js --all`.
3. Sync backlog (`npm run backlog:sync && npm run backlog:check`).
<!-- SECTION:PLAN:END -->
