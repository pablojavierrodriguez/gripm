---
id: DEV-385
title: "Eliminar rules/AGENTS.md en plugin Antigravity, blindar prepack restore y alinear Playbook v3"
status: done
releasedAt: "v1.13.0"
created_date: '2026-11-26'
updated_date: '2026-12-20'
labels:
  - "antigravity"
  - "plugin"
  - "packaging"
  - "playbook"
  - "bug"
dependencies:
  - "DEV-380"
priority: high
type: bug
milestone: "1.13.0"
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
1. **Global `rules/AGENTS.md` Collision in Antigravity:** Shipping `rules/AGENTS.md` inside the `@gripm/board` Antigravity plugin injects global workspace rules into every session regardless of repository context, consuming global rule token budget and colliding with `@gripm/playbook` or repository-level `AGENTS.md` files. Because `skills/gripm/SKILL.md` already provides full progressive disclosure when a backlog is present, `rules/AGENTS.md` is redundant and harmful.
2. **Prepack `package.json` Corruption & `npm pack` Cache `EPERM` Failures:** `scripts/test-package-smoke.js` and `scripts/test-clean-room.js` invoke `npm pack` (which runs `prepack-strip-scripts.js` to mutate `package.json`). If `npm pack` fails mid-execution (for instance due to Windows/sandbox `EPERM` lock contention on the global npm cache), `postpack` never fires and `package.json` is left stripped on disk. Similarly, `scripts/verify-publish-surface.js` shares the global npm cache during `npm pack`.
3. **Outdated Playbook Delegation Fallback:** `scripts/init/playbookDelegate.js` still falls back to `npx -y @gripm/playbook@^2.9.1` instead of `@gripm/playbook@^3.0.0`.

### Bounded Scope & Decisions (Gate R1)
- **In-Scope:**
  - Remove `rules/AGENTS.md` (and `rules/`) from the repository and Antigravity plugin bundle (`scripts/build-antigravity-plugin.js`), actively cleaning stray `rules/AGENTS.md` during build and rejecting `rules/AGENTS.md` in `validatePluginBundle()`.
  - Update `scripts/test-antigravity-plugin.js`, `scripts/verify-changes.js`, `scripts/verify-publish-surface.js`, `docs/ANTIGRAVITY_MARKETPLACE.md`, `README.md`, `README.es.md`, `llms.txt`, and `public/llms.txt` to reflect the rule-free plugin layout and document **Global Antigravity Plugin vs. Per-Repo `gripm --init`** coexistence in English and Spanish.
  - Add unconditional `restoreScripts()` inside `finally` blocks of `scripts/test-package-smoke.js` and `scripts/test-clean-room.js`, and pass an isolated temporary `npm_config_cache` directory to `npm pack` in `test-package-smoke.js`, `test-clean-room.js`, and `verify-publish-surface.js` (while preserving normal `process.env` cache for `npm install --prefer-offline` in `test-clean-room.js`).
  - Update `scripts/init/playbookDelegate.js` fallback from `@gripm/playbook@^2.9.1` to `@gripm/playbook@^3.0.0`.
- **Out-of-Scope:**
  - Modifying `@gripm/playbook` itself (handled independently in the `gripm-playbook` repository).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `rules/AGENTS.md` is removed from the `@gripm/board` Antigravity plugin bundle, `validatePluginBundle()` rejects stray `rules/AGENTS.md`, and Plugin vs. `gripm --init` coexistence is documented in `README.md`, `README.es.md`, `llms.txt`, `public/llms.txt`, and `docs/ANTIGRAVITY_MARKETPLACE.md`.
- [x] #2 `scripts/test-package-smoke.js`, `scripts/test-clean-room.js`, and `scripts/verify-dist.js` execute unconditional `restoreScripts()` in `finally`, and `npm pack` calls in `test-package-smoke.js`, `test-clean-room.js`, `verify-dist.js`, and `verify-publish-surface.js` use an isolated temporary `npm_config_cache` preventing `EPERM` failures and `package.json` corruption.
- [x] #3 `scripts/init/playbookDelegate.js` updates its `npx` fallback from `@gripm/playbook@^2.9.1` to `@gripm/playbook@^3.0.0` with aligned init test coverage.
- [x] #4 Full Verification Pyramid passes (`npx tsc --noEmit`, `npm test`, `npm run audit:ux:strict`, `npm run publish:check`, `npm run build`, `npm run validate`, `npm run backlog:check`).
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Delete `rules/AGENTS.md` and update `scripts/build-antigravity-plugin.js` (`buildPluginBundle` removes `rules/AGENTS.md` and empty `rules/`; `validatePluginBundle` errors if `rules/AGENTS.md` exists).
2. Update `scripts/test-antigravity-plugin.js`, `scripts/verify-changes.js`, `scripts/verify-publish-surface.js`, and docs (`docs/ANTIGRAVITY_MARKETPLACE.md`, `README.md`, `README.es.md`, `llms.txt`, `public/llms.txt`).
3. Harden `scripts/test-package-smoke.js`, `scripts/test-clean-room.js`, and `scripts/verify-publish-surface.js` with `restoreScripts()` in `finally` and isolated `npm_config_cache` on `npm pack`.
4. Update `scripts/init/playbookDelegate.js` to `@gripm/playbook@^3.0.0` and add a regression assertion in `scripts/test-init-suite.js`.
<!-- SECTION:PLAN:END -->
