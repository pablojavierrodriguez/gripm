---
id: DEV-380
title: "Plugin nativo de Antigravity para @gripm/board (.antigravity-plugin) con gripm-mcp embebido via PLUGIN_ROOT"
status: done
releasedAt: "v1.13.0"
created_date: '2026-11-24'
updated_date: '2026-12-20'
labels:
  - "antigravity"
  - "plugin"
  - "mcp"
  - "distribution"
  - "marketplace"
  - "epic-antigravity-plugin"
dependencies:
  - "DEV-375"
  - "DEV-379"
priority: high
type: feature
milestone: "1.13.0"
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
Installing `@gripm/board` into Antigravity today requires manual `mcp_config.json` edits or `npx` cold-starts that depend on network access and add latency. Antigravity plugins allow shipping `plugin.json`, `mcp_config.json` (with `${PLUGIN_ROOT}`), `skills/gripm/SKILL.md`, `rules/AGENTS.md`, and `assets/logo.svg` as one offline-capable, zero-config installable bundle (`agy plugin install`).

### Bounded Scope & Decisions (Gate R1)
- **In-Scope:**
  - Create the native Antigravity plugin packaging for `@gripm/board` decoupled from `@gripm/playbook` (DEV-250 boundary preserved):
    - `.antigravity-plugin/plugin.json` (valid Antigravity schema only: `name: "gripm"`, `displayName: "Gripm"`, `version` synced with `package.json`, `description`, `logo: "assets/logo.svg"`, `author`, `homepage`, `repository`, and 3 starter `suggestedPrompts`).
    - `mcp_config.json` launching `node ${PLUGIN_ROOT}/bin/gripm-mcp.js` (instant offline startup, zero `npx` cold start; choose a clean server key such as `"board"` or `"backlog"` so Antigravity's `<plugin>_<server>` namespacing stays readable instead of redundant `gripm_gripm`).
    - `skills/gripm/SKILL.md` in byte parity with `.agents/skills/gripm/SKILL.md` (reusing `DEV-375` mirror).
    - Lean `rules/AGENTS.md` (< 2 KB, plain Markdown without frontmatter) instructing the agent to use `gripm` MCP tools only when the active workspace contains a Gripm backlog (`backlog/tasks/` or `.gripm/`), strictly upholding "100% offered, 0% imposed" and protecting the 20K-token global rules budget. *(Note: Superseded in `DEV-385`, which removed `rules/AGENTS.md` from the plugin bundle in favor of pure `skills/gripm/SKILL.md` progressive disclosure to avoid global `AGENTS.md` collisions across workspaces).*
    - `assets/logo.svg`: square high-contrast Gripm brand asset (>= 128x128 viewBox, transparent background, ~10% margin).
  - Ensure `scripts/verify-publish-surface.js` and `scripts/verify-changes.js` validate plugin manifest integrity, `version` parity with `package.json`, `rules/AGENTS.md` size cap, zero em/en-dashes, and clean npm tarball surface (no `@gripm/playbook` dogfooding skills leaked into `@gripm/board` tarball or plugin bundle).
  - Document 1-step Antigravity installation (`agy plugin install`) in `README.md`, `README.es.md`, and `llms.txt` (`DEV-375`).
- **Out-of-Scope:**
  - Bundling `@gripm/playbook` role subagents inside `@gripm/board` plugin (owned by `PLAY-095`/`PLAY-096`).
  - `hooks.json` (deferred to `DEV-381`).
  - `sidecars/sidecar.json` (unnecessary while `gripm-mcp` runs over stdio).
  - MCP App Side Pane UI (deferred to `DEV-382`).

### Technical Blast Radius
- `.antigravity-plugin/plugin.json`
- `mcp_config.json`
- `assets/logo.svg`
- `rules/AGENTS.md` (plugin bundle / staging output)
- `scripts/build-antigravity-plugin.js`
- `scripts/verify-publish-surface.js`
- `scripts/verify-changes.js`
- `scripts/test-antigravity-plugin.js`
- `scripts/run-tests.js`
- `package.json`
- `README.md`
- `README.es.md`
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `.antigravity-plugin/plugin.json` (and staged/distributable plugin bundle) declares valid Antigravity manifest fields (`name: "gripm"`, `displayName`, `version` equal to `package.json`, `description`, `logo`, 3 `suggestedPrompts`, `author`, `homepage`, `repository`) with zero unknown fields and zero em/en-dashes.
- [x] #2 Plugin `mcp_config.json` launches the bundled `bin/gripm-mcp.js` via `node` and `${PLUGIN_ROOT}` (zero `npx` network dependency), with a clean non-redundant server key, and works with `DEV-379` multi-workspace resolution.
- [x] #3 Plugin includes `skills/gripm/SKILL.md` (in parity with `.agents/skills/gripm/SKILL.md`), `assets/logo.svg`, and a lean `rules/AGENTS.md` (< 2 KB) that stays silent in workspaces without a Gripm backlog and leaks zero `@gripm/playbook` dogfooding files.
- [x] #4 `scripts/verify-publish-surface.js` and automated tests verify manifest parity, plugin layout, and zero dogfooding leakage; `agy plugin validate --strict` passes when `agy` CLI is available locally.
- [x] #5 Full Verification Pyramid passes (`npx tsc --noEmit`, `npm test`, `npm run publish:check`, `npm run build`, `node scripts/verify-changes.js --all`).
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Design plugin bundle layout and staging/build script (`scripts/build-antigravity-plugin.js` < 250 LOC, hooked into `npm run build` or `build:plugin`) so `.antigravity-plugin/plugin.json`, `mcp_config.json`, `assets/logo.svg`, `rules/AGENTS.md`, `skills/gripm/SKILL.md`, and `bin/gripm-mcp.js` stay deterministically in sync with `package.json`.
2. Author `assets/logo.svg` (square transparent SVG with 10% padding, high contrast) and the lean `rules/AGENTS.md` (< 2 KB, workspace-conditional guidance).
3. Author `mcp_config.json` using `node ${PLUGIN_ROOT}/bin/gripm-mcp.js` and verify server namespacing (`gripm_board` or `gripm_backlog`) avoids redundant tool prefixes.
4. Extend `scripts/verify-publish-surface.js` to validate manifest version parity, allowed schema keys, rule byte budget, and strict exclusion of `@gripm/playbook` dogfooding files.
5. Add a headless plugin layout + clean-room stdio spawn test (`scripts/test-antigravity-plugin.js`) and register it in `scripts/run-tests.js`; verify locally with `agy plugin validate --strict` if `agy` is installed.
6. Update `README.md`, `README.es.md`, and `llms.txt` with Antigravity plugin installation instructions and run the full Verification Pyramid.
<!-- SECTION:PLAN:END -->
