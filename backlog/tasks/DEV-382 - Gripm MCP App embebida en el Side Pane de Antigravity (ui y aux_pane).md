---
id: DEV-382
title: "Gripm MCP App embebida en el Side Pane de Antigravity (ui:// y aux_pane / global sidebar)"
status: done
releasedAt: "v1.13.0"
created_date: '2026-11-24'
updated_date: '2026-12-20'
labels:
  - "antigravity"
  - "mcp-app"
  - "ui"
  - "cockpit"
  - "wave-3"
  - "epic-antigravity-plugin"
dependencies:
  - "DEV-379"
  - "DEV-380"
priority: low
type: feature
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
Opening the full Gripm web cockpit (`localhost:4100`) forces context switching out of the AI IDE. Antigravity implements MCP Apps (SEP-1865 + `com.google.antigravity/ui`), allowing an MCP server to expose a `ui://` HTML resource rendered directly inside the conversation, the **Side Pane (`aux_pane`)**, or the **left sidebar (`global`)**, with direct agent interaction (`app.updateModelContext()` and `app.sendMessage()`).

### Exploratory Scope & Architecture Sketch (Wave 3 - Deferred until Plugin Core Matures)
- Expose a compact, purpose-built **Mini-Board / Backlog Inspector** MCP App (`ui://gripm/board.html`, MIME `text/html;profile=mcp-app`) from `gripm-mcp` (declaring MCP `resources` capability), plus an entrypoint tool `gripm_open_board` annotated with `com.google.antigravity/ui.entrypoints` (`aux_pane` and `global`, callable with `{}` empty args).
- **Architecture Constraints (why deferred to Wave 3):**
  - Must compile into a **single self-contained HTML document (< 10 MiB)** (e.g., dedicated Vite entry + `vite-plugin-singlefile`) because default CSP is `default-src 'none'`.
  - Zero `fetch` to localhost and zero `localStorage`/`IndexedDB` reliance (iframe runs on an isolated ephemeral origin): all reads/mutations go through app-only MCP tools (`visibility: ["app"]` via `app.callServerTool()`, max 4 in-flight).
  - Adopt `@modelcontextprotocol/ext-apps` (`App` / `useApp` / `useHostStyles`) to inherit Antigravity light/dark theme tokens (`--color-background-primary`, `--color-text-primary`, `--font-sans`) reactively via `onhostcontextchanged`.
  - Agent superpower buttons (gated on `app.getHostCapabilities()`): "Attach task to next prompt" (`app.updateModelContext()`) and "Start implementing this task" (`app.sendMessage()`).
  - Keep the standalone local web cockpit (`localhost:4100`) intact as the full-featured experience; do not replace it.
- **Note:** Kept in `ideas` as Wave 3 differentiator; requires dedicated PoC + Gate R1 before implementation.

### Technical Blast Radius
- `scripts/mcp-server.ts` (`resources` capability + `ui://gripm/board.html` + app-only tools)
- `src/mcp-app/` (isolated frontend entry + single-file Vite config)
- `scripts/build-binaries.js`
- `scripts/verify-publish-surface.js`
- Headless MCP resource/tool tests
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `gripm-mcp` advertises MCP `resources` capability, serves `ui://gripm/board.html` (`text/html;profile=mcp-app`, < 10 MiB single-file HTML), and exposes an `aux_pane` / `global` entrypoint tool accepting `{}` empty input.
- [x] #2 Embedded Mini-Board renders open tasks by status/priority under strict default CSP (`default-src 'none'`), persists status/AC toggles via app-only MCP tools (`app.callServerTool`), and adapts live to host light/dark theme variables (`useHostStyles`).
- [x] #3 When `message` / `updateModelContext` capabilities are present on the host surface, users can attach a selected task as model context or dispatch a prompt to the owning conversation (buttons hidden gracefully on `global` view where absent).
- [x] #4 Standalone Gripm Web Cockpit (`localhost:4100`) and existing MCP tools remain 100% unaffected, and headless tests verify resource MIME, payload budget (< 1 MiB tool results / < 10 MiB HTML), and app-only tool visibility.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Build a minimal isolated PoC using `@modelcontextprotocol/ext-apps` + Vite single-file build to validate `aux_pane` and `global` rendering inside Antigravity under default CSP.
2. Add MCP `resources` capability and app-only read/mutate tools (`visibility: ["app"]`) to `scripts/mcp-server.ts` (reusing `BacklogService` and `DEV-379` workspace resolution).
3. Implement the compact Mini-Board React entry (`src/mcp-app/`) with host CSS variables, eager server persistence (no reliance on `ui/resource-teardown`), and capability-gated `updateModelContext` / `sendMessage` actions.
4. Integrate single-file HTML bundling into `npm run build`, add size/CSP/protocol tests to `scripts/run-tests.js`, and verify zero regressions in the main web cockpit.
<!-- SECTION:PLAN:END -->
