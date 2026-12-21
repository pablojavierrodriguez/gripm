---
id: DEV-381
title: "Hooks livianos cross-platform (hooks.json) y preparacion de Antigravity Marketplace para Gripm"
status: done
releasedAt: "v1.13.0"
created_date: '2026-11-24'
updated_date: '2026-12-20'
labels:
  - "antigravity"
  - "hooks"
  - "marketplace"
  - "wave-2"
  - "epic-antigravity-plugin"
dependencies:
  - "DEV-380"
priority: low
type: feature
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
Once the core `gripm` Antigravity plugin (`DEV-380`) is validated in real usage, lightweight lifecycle hooks (`hooks.json`) can add mechanical protection against state lies (e.g., preventing an agent from moving a task to `done` via `gripm_update_task` outside a release) and offer a 1-line backlog orientation at `SessionStart`. However, hooks run synchronously and block the agent loop (`cmd /c` on Windows), while persistent `sidecars/sidecar.json` introduce port and RAM management overhead across workspaces.

### Exploratory Scope & Architecture Sketch (Wave 2 - Deferred)
- Add **opt-in** root `hooks.json` (`enabled: false` by default) with fast (< 50 ms), portable Node `.mjs` handlers:
  1. `SessionStart`: silent no-op if the active workspace has no `backlog/tasks/` or `.gripm/backlog.json`; otherwise injects 1 concise summary line (active sprint / open count).
  2. `PreToolUse` on `gripm_update_task` / `gripm_bulk_update_tasks`: optional guardrail returning `force_ask` or `deny` when an agent attempts to transition a task directly to `done` without release context.
- Explicitly **out of scope / deferred**: `sidecars/sidecar.json` background web server daemons or scheduled audit sidecars (wait until multi-workspace port multiplexing and token-cost governance are designed).
- Complete official Antigravity Marketplace submission package (public repo audit, `agy plugin validate --strict`, documentation screenshots, and sibling cross-linking with `gripm-playbook`).
- **Note:** Kept in `ideas` pending real-world validation of `DEV-379` and `DEV-380` and Gate R1 refinement.

### Technical Blast Radius
- Plugin root `hooks.json`
- `scripts/hooks/*.mjs`
- `scripts/build-antigravity-plugin.js`
- `scripts/test-antigravity-plugin.js`
- Marketplace submission docs
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 Root `hooks.json` ships with `enabled: false` by default and uses portable Node `.mjs` scripts working identically on Windows (`cmd /c`) and POSIX (`sh -c`) in < 100 ms.
- [x] #2 `SessionStart` hook produces zero injected noise in repositories without a Gripm backlog.
- [x] #3 `PreToolUse` guardrail catches unauthorized `status: "done"` transitions cleanly without breaking normal `draft -> doing -> review -> ready` flows.
- [x] #4 Plugin passes `agy plugin validate --strict` and meets all Antigravity Marketplace submission requirements.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Collect Wave 1 field feedback from `DEV-380` and run Gate R1 to lock the exact hook triggers and opt-in defaults.
2. Implement portable Node `.mjs` hook scripts for `SessionStart` and `PreToolUse` with strict stdin/stdout camelCase JSON contract tests.
3. Wire `hooks.json` into the plugin root build (`scripts/build-antigravity-plugin.js`) and verify cross-platform execution (including `npm run test:linux`).
4. Prepare Marketplace metadata and submit after `agy plugin validate --strict` passes with zero warnings.
<!-- SECTION:PLAN:END -->
