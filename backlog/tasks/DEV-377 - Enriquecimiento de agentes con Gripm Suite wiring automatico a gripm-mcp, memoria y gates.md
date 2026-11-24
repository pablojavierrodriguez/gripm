---
id: DEV-377
title: "Enriquecimiento de agentes con Gripm Suite: wiring automatico a gripm-mcp, memoria y gates"
status: ideas
created_date: '2026-11-15'
updated_date: '2026-11-15'
labels:
  - "agents"
  - "mcp"
  - "memory"
  - "onboarding"
  - "epic-agents-suite"
dependencies:
  - "DEV-371"
  - "DEV-373"
  - "DEV-374"
priority: medium
type: feature
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
Playbook agents work in Standalone Mode out of the box, but when installed alongside `@gripm/board` ("Gripm Suite"), they should automatically unlock the local platform's superpowers: real backlog/AC access via `gripm-mcp`, persistent decision memory (`gripm_recall` / `gripm_remember` from `DEV-371`), repository health gates, and concurrency lease awareness (`claimed_by`).

### Exploratory Scope & Architecture Sketch
- **Suite Context Bridge:** Add a modular bridge (`scripts/init/agentBridge.js` < 300 LOC) invoked during `gripm --init` and `gripm agent sync` whenever both `@gripm/board` and `@gripm/playbook` are active.
- **Pre-Wired Capabilities:** Inject suite context (methodology `kanban|scrum`, task prefix, `enforceLocCeiling`, `gripm-mcp` server presence, and `DEV-371` memory scopes per role) into Playbook's multi-harness agent compiler.
- **Boundary Integrity:** When `@gripm/board` is used standalone (without Playbook), preserve current zero-imposition behavior (`skills/gripm/SKILL.md` + `gripm-mcp` only).
- **Dependencies:** Intra-repo `DEV-371` (Project Memory), `DEV-373` (Zero-Ceremony Init), `DEV-374` (Multi-Harness MCP Setup). Cross-repo upstream dependency: `PLAY-084` in `@gripm/playbook`. Exploratory `ideas` item pending Gate R1 refinement.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 `gripm --init` and `gripm agent sync` detect active `@gripm/board` configuration (`.gripm/config.json`, `gripm-mcp`, memory engine) and pass suite context to Playbook's agent compiler.
- [ ] #2 Compiled project agents include explicit `gripm-mcp` workflow hooks (task/AC lookup, `gripm_recall` / `gripm_remember` memory tags, `claimed_by` / worktree lease rules) without modifying standalone Playbook behavior when Board is absent.
- [ ] #3 Pure-board installs (`gripm --init` without Playbook) continue installing only `skills/gripm/SKILL.md` and `gripm-mcp` ("100% offered, 0% imposed").
- [ ] #4 Integration tests verify suite-enriched agent output vs. standalone output and modular file size remains under 500 LOC.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Define the `GripmSuiteAgentContext` contract passed from `@gripm/board` to `@gripm/playbook`'s agent compiler.
2. Implement `scripts/init/agentBridge.js` to collect `.gripm/config.json`, MCP setup, and memory tag mappings per agent role.
3. Wire `gripm agent sync` (and `gripm --init` Playbook delegation) to invoke the bridge when Playbook is installed.
4. Add headless integration tests verifying enriched vs. standalone agent generation.
<!-- SECTION:PLAN:END -->
