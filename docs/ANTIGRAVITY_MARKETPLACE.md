# Antigravity Marketplace Readiness - Gripm

🌐 **[English](#antigravity-marketplace-readiness---gripm)** | **[Español](#preparacion-para-antigravity-marketplace---gripm)**

This document tracks the Antigravity Marketplace submission package and validation checklist for the `gripm` plugin (`@gripm/board`).

## 1. Plugin Root Layout

- `plugin.json` - Plugin manifest (`name: "gripm"`, `version` synced with `package.json`, `assets/logo.svg`, 3 `suggestedPrompts`).
- `mcp_config.json` - Bundled MCP server (`mcpServers.board` running `node ${PLUGIN_ROOT}/bin/gripm-mcp.js`).
- `hooks.json` - Root lifecycle hooks (`gripm-board-session` and `gripm-board-status-guard`), both with `"enabled": false` by default.
- `scripts/hooks/session-start.mjs` - Portable `SessionStart` handler (silent no-op outside Gripm repos; 1-line summary when `backlog/tasks/` or `.gripm/backlog.json` exists).
- `scripts/hooks/pre-tool-use.mjs` - Portable `PreToolUse` handler (returns `force_ask` when promoting tasks to `done` outside release context).
- `skills/gripm/SKILL.md` - Canonical Gripm skill synced from `.agents/skills/gripm/SKILL.md` (progressive disclosure; no `rules/AGENTS.md` is shipped so global rules never collide with repository `AGENTS.md` files).
- `assets/logo.svg` - Square SVG logo (>= 128x128 viewBox).

## 2. Global Antigravity Plugin vs. Per-Repo `gripm --init`

- **Global Antigravity Plugin (`agy plugin install`)**: Registers `gripm-mcp`, the embedded MCP App board, and `skills/gripm/SKILL.md` globally across all Antigravity workspaces with zero `rules/AGENTS.md` injection. Non-Gripm repositories incur zero global rule overhead.
- **Per-Repo `gripm --init`**: Bootstraps `.gripm/config.json`, `backlog/tasks/`, package scripts, and optional `@gripm/playbook` `AGENTS.md` governance inside a specific repository. Both mechanisms coexist cleanly without duplicating or overriding `AGENTS.md` rules.

## 3. Opt-In Lifecycle Hooks

Both hook groups in `hooks.json` ship disabled (`"enabled": false`) so zero hooks execute without explicit user opt-in:

1. **`gripm-board-session` (`SessionStart`)**: Injects a single concise backlog summary line when the active workspace contains `backlog/tasks/` or `.gripm/backlog.json`. Outputs `{}` in all other repositories.
2. **`gripm-board-status-guard` (`PreToolUse`)**: Matches `gripm_update_task` and `gripm_bulk_update_tasks`. Prompts the user via `{"decision": "force_ask", ...}` if an agent attempts `status: "done"` outside a release context, while allowing `draft -> doing -> review -> ready` transitions without friction.

## 4. Pre-Submission Validation Checklist

1. Build and validate the plugin bundle:
   ```bash
   npm run build:plugin
   ```
2. Run Antigravity CLI validation (in an environment with `agy` installed):
   ```bash
   agy plugin validate .
   ```
3. Audit the public repository and npm tarball surface (ensures zero leaked `@gripm/playbook` dogfooding files, zero `rules/AGENTS.md`, and zero personal paths):
   ```bash
   npm run publish:check
   npm run validate
   npm test
   ```
4. Confirm repository visibility, `LICENSE` (MIT), `README.md` screenshots, and `package.json` version parity with `plugin.json`.

## 5. Ecosystem Cross-Linking (`gripm-playbook`)

- **Gripm Board (`gripm`)**: Software product (visual Kanban cockpit, Markdown backlog engine, MCP server, CLI, and Antigravity plugin).
- **Gripm Playbook (`https://github.com/pablojavierrodriguez/gripm-playbook`)**: Independent methodology framework for AI agent teams (roles, state machine, verification pyramid, UX audit). Dogfooding files in `.agents/` are strictly excluded from the distributed plugin and npm tarball.

---

# Preparacion para Antigravity Marketplace - Gripm

Este documento registra el paquete de distribucion y la lista de verificacion para el plugin `gripm` (`@gripm/board`) en Antigravity Marketplace.

## 1. Estructura Raiz del Plugin

- `plugin.json` - Manifiesto del plugin (`name: "gripm"`, `version` sincronizada con `package.json`, `assets/logo.svg`, 3 `suggestedPrompts`).
- `mcp_config.json` - Servidor MCP embebido (`mcpServers.board` ejecutando `node ${PLUGIN_ROOT}/bin/gripm-mcp.js`).
- `hooks.json` - Hooks de ciclo de vida en la raiz (`gripm-board-session` y `gripm-board-status-guard`), ambos con `"enabled": false` por defecto.
- `skills/gripm/SKILL.md` - Skill canonica sincronizada desde `.agents/skills/gripm/SKILL.md` por progressive disclosure (sin `rules/AGENTS.md` para evitar colisiones con el `AGENTS.md` de cada repositorio).
- `assets/logo.svg` - Logo SVG cuadrado (`viewBox >= 128x128`).

## 2. Coexistencia: Plugin Global de Antigravity vs. `gripm --init` por Repositorio

- **Plugin Global de Antigravity (`agy plugin install`)**: Conecta `gripm-mcp`, el tablero MCP App y `skills/gripm/SKILL.md` de forma global sin inyectar `rules/AGENTS.md`, manteniendo cero consumo de presupuesto de reglas en proyectos que no usan Gripm.
- **Inicializacion por Repositorio (`gripm --init`)**: Crea `.gripm/config.json`, `backlog/tasks/`, scripts de proyecto y opcionalmente la gobernanza `AGENTS.md` de `@gripm/playbook` en un repositorio puntual. Ambos mecanismos coexisten sin duplicar ni pisar reglas `AGENTS.md`.
