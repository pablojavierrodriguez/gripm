---
id: DEV-429
title: "Add sprint filter and dependency-aware filtering to gripm_task(action: next) and gripm next"
status: draft
created_date: '2026-12-28'
updated_date: '2026-12-28'
labels:
  - "mcp"
  - "cli"
  - "agents"
dependencies: []
priority: medium
type: improvement
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
`gripm_task({ action: "next" })` in `scripts/mcpSlimDispatcher.ts` and `gripm next` in `scripts/cliAgentCommands.ts` return actionable tasks sorted by priority and status, but currently ignore the `sprint` parameter (even though `sprint` is already declared in `gripm_task`'s slim schema) and do not evaluate unresolved `dependencies`. As a result, agents executing a sprint sequentially must manually track a text queue in prompts and can be handed tasks that immediately fail Gate R1 (`T0`) due to unresolved dependencies.

### Bounded Scope
- **Zero new MCP tools:** enhance the existing `gripm_task({ action: "next" })` action in `scripts/mcpSlimDispatcher.ts` and keep parity with `gripm next [--sprint <name>]` in `scripts/cliAgentCommands.ts`.
- Honor `sprint` filtering (matching `sprint`, `targetSprint`, or `sprints` case-insensitively, consistent with `filterAndPaginateTasks`).
- Reuse `findUnresolvedDependencies` from `server/services/backlog/lifecycleGates.ts` so tasks with unresolved dependencies (dependencies not in `ready` or `done`) are excluded from executable `next` results (or clearly separated/reported as blocked by dependencies) instead of being recommended ahead of their prerequisites.
- Keep compact JSON output token-efficient and all modified files under 500 LOC.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 `gripm_task({ action: "next", sprint: "<name>" })` and `gripm next --sprint <name> --json` filter actionable tasks to the specified sprint (matching `sprint`, `targetSprint`, and `sprints` case-insensitively).
- [ ] #2 Tasks whose `dependencies` (or `blockedBy`) are not in `ready` or `done` are not returned as the next actionable item ahead of their prerequisites (reusing `findUnresolvedDependencies`).
- [ ] #3 Existing `gripm_task({ action: "next" })` and `gripm next --json` behavior without `--sprint` or dependencies remains backwards compatible.
- [ ] #4 Automated tests in `scripts/test-mcp-slim.js` and CLI agent tests verify sprint filtering and dependency-aware selection, and `npm test` passes.
<!-- AC:END -->
