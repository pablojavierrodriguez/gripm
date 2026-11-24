# Antigravity Marketplace Readiness - Gripm

This document tracks the Antigravity Marketplace submission package and validation checklist for the `gripm` plugin (`@gripm/board`).

## 1. Plugin Root Layout

- `.antigravity-plugin/plugin.json` - Plugin manifest (`name: "gripm"`, `version` synced with `package.json`, `assets/logo.svg`, 3 `suggestedPrompts`).
- `mcp_config.json` - Bundled MCP server (`mcpServers.board` running `node ${PLUGIN_ROOT}/bin/gripm-mcp.js`).
- `hooks.json` - Root lifecycle hooks (`gripm-board-session` and `gripm-board-status-guard`), both with `"enabled": false` by default.
- `scripts/hooks/session-start.mjs` - Portable `SessionStart` handler (silent no-op outside Gripm repos; 1-line summary when `backlog/tasks/` or `.gripm/backlog.json` exists).
- `scripts/hooks/pre-tool-use.mjs` - Portable `PreToolUse` handler (returns `force_ask` when promoting tasks to `done` outside release context).
- `rules/AGENTS.md` - Conditional workspace guidance (< 2 KB, no YAML frontmatter).
- `skills/gripm/SKILL.md` - Canonical Gripm skill synced from `.agents/skills/gripm/SKILL.md`.
- `assets/logo.svg` - Square SVG logo (>= 128x128 viewBox).

## 2. Opt-In Lifecycle Hooks

Both hook groups in `hooks.json` ship disabled (`"enabled": false`) so zero hooks execute without explicit user opt-in:

1. **`gripm-board-session` (`SessionStart`)**: Injects a single concise backlog summary line when the active workspace contains `backlog/tasks/` or `.gripm/backlog.json`. Outputs `{}` in all other repositories.
2. **`gripm-board-status-guard` (`PreToolUse`)**: Matches `gripm_update_task` and `gripm_bulk_update_tasks`. Prompts the user via `{"decision": "force_ask", ...}` if an agent attempts `status: "done"` outside a release context, while allowing `draft -> doing -> review -> ready` transitions without friction.

## 3. Pre-Submission Validation Checklist

1. Build and validate the plugin bundle:
   ```bash
   npm run build:plugin
   ```
2. Run strict Antigravity CLI validation (in an environment with `agy` installed):
   ```bash
   agy plugin validate --strict
   ```
3. Audit the public repository and npm tarball surface (ensures zero leaked `@gripm/playbook` dogfooding files or personal paths):
   ```bash
   npm run publish:check
   npm run validate
   npm test
   ```
4. Confirm repository visibility, `LICENSE` (MIT), `README.md` screenshots, and `package.json` version parity with `.antigravity-plugin/plugin.json`.

## 4. Ecosystem Cross-Linking (`gripm-playbook`)

- **Gripm Board (`gripm`)**: Software product (visual Kanban cockpit, Markdown backlog engine, MCP server, CLI, and Antigravity plugin).
- **Gripm Playbook (`https://github.com/pablojavierrodriguez/gripm-playbook`)**: Independent methodology framework for AI agent teams (roles, state machine, verification pyramid, UX audit). Dogfooding files in `.agents/` are strictly excluded from the distributed plugin and npm tarball.
