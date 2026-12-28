---
id: DEV-430
title: "Enforce mechanical guard against direct agent transition to done in lifecycleGates"
status: draft
created_date: '2026-12-28'
updated_date: '2026-12-28'
labels:
  - "mcp"
  - "governance"
  - "lifecycle"
dependencies: []
priority: medium
type: improvement
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
Gripm's delivery contract states *"Agents ship to `ready`; humans ship to `done`"* (`STATE_MACHINE.md` §3 T4). Currently, `validateLifecycleTransition` in `server/services/backlog/lifecycleGates.ts` mechanically enforces `T0` (`draft|ideas -> doing`), `T1` (`doing -> review`), `T2` (`review -> ready`), and `T_unblock`, but does not intercept transitions to `done`. An agent calling `gripm_task({ action: "update", status: "done" })` with checked ACs can bypass `ready` and mark a task `done` without a verified release.

### Bounded Scope
- Add a mechanical lifecycle guard in `server/services/backlog/lifecycleGates.ts` for transitions into `done` (e.g., `T4` / direct `-> done`):
  - Reject agent/MCP transitions to `done` with a clear corrective error directing the agent to certify to `ready` instead, unless explicitly bypassed via `force: true` or `automation: "manual-override"` (or an authorized release reconciliation flow).
- Ensure release reconciliation (`gripm_release` / `release-management` / human UI actions) continues to work without regression.
- Do not add new MCP tools or alter existing `T0`/`T1`/`T2` semantics.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 `validateLifecycleTransition` in `server/services/backlog/lifecycleGates.ts` rejects transitions to `done` via MCP/agent mutations when neither `force: true` nor `automation: "manual-override"` is set, returning an actionable error message referencing `ready` as the agent finish line.
- [ ] #2 Transitions to `done` with `force: true` or under `manual-override` remain allowed so release reconciliation and explicit PO overrides continue working cleanly.
- [ ] #3 Automated lifecycle tests (`scripts/verify-mcp-lifecycle.js` / `npm test`) cover both the rejected direct `-> done` transition and the authorized override path, and pass with zero regressions.
<!-- AC:END -->
