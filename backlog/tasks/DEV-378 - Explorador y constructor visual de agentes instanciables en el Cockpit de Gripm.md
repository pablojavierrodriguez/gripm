---
id: DEV-378
title: "Explorador y constructor visual de agentes instanciables en el Cockpit de Gripm"
status: ideas
created_date: '2026-11-15'
updated_date: '2026-11-15'
labels:
  - "ui"
  - "agents"
  - "cockpit"
  - "settings"
  - "epic-agents-suite"
dependencies:
  - "DEV-376"
  - "DEV-377"
priority: low
type: feature
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
Developers using the local Gripm Web Cockpit have no visual way to inspect which specialized agents are instantiated in their repository, see how they map across IDE harnesses (Claude, Cursor, Copilot, OpenCode), or instantiate/customize project agents without editing YAML frontmatter manually.

### Exploratory Scope & Architecture Sketch
- **Design-Time Studio (No Runtime Spawning):** Extends `DEV-376` ("Agent Skills & Stack Packs" explorer) with an "Agents" tab to inspect, instantiate, and customize declarative agent profiles in the repository. Explicitly out of scope: spawning or streaming live LLM subprocesses from the web server.
- **Local Backend Endpoints:** Add focused routes (`GET /api/agents`, `POST /api/agents/instantiate`, `POST /api/agents/custom`) delegating validation and multi-harness compilation to `@gripm/playbook` APIs and `agentBridge`.
- **Visual Builder & Inspector:** Show role, permission boundary (`read-only` vs. `write`), isolation (`clean` vs. `worktree`), linked Skills/Stack Packs, `DEV-371` memory scopes, and per-harness compilation status.
- **Dependencies:** Intra-repo `DEV-376` (Skills/Harnesses explorer) and `DEV-377` (Suite agent bridge). Cross-repo upstream dependencies: `PLAY-085` and `PLAY-086` in `@gripm/playbook`. Exploratory `ideas` item pending Gate R1 refinement.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 Settings / Diagnostics view extends the `DEV-376` explorer with an "Agents" section listing instantiated `.agents/agents/*.md` profiles, their permission boundaries, memory tags, and multi-harness sync status.
- [ ] #2 Users can instantiate curated specialist agents from `@gripm/playbook` or create a custom project agent (name, read-only vs. write boundary, skills, stack packs, memory tags, `DOMAIN.md` link) directly from the local Cockpit UI.
- [ ] #3 Local backend API endpoints validate inputs, stay under 500 LOC, delegate compilation to `@gripm/playbook`, and enforce zero arbitrary shell execution (SEC-01..SEC-10).
- [ ] #4 UI passes `npm run audit:ux:strict` and headless API + component tests verify safe agent instantiation and compilation.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Design backend endpoints and strict schema validation for listing, instantiating catalog agents, and authoring custom `.agents/agents/*.md` files.
2. Extend the Settings / Diagnostics Skills & Harnesses module (`DEV-376`) with an "Agents" tab and modal/form composer using semantic design tokens.
3. Wire 1-click harness recompilation and `gripm-mcp` / memory scope badges in the UI.
4. Run `npm run audit:ux:strict`, headless API/component tests, and full Verification Pyramid.
<!-- SECTION:PLAN:END -->
