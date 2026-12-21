---
id: DEV-379
title: "Resolucion multi-workspace dinamica en gripm-mcp (MCP roots y repoPath) para plugin global"
status: done
releasedAt: "v1.13.0"
created_date: '2026-11-24'
updated_date: '2026-12-20'
labels:
  - "mcp"
  - "antigravity"
  - "plugin"
  - "multi-workspace"
  - "security"
  - "epic-antigravity-plugin"
dependencies: []
priority: high
type: feature
milestone: "1.13.0"
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
In `scripts/mcp-server.ts`, `getRegistry()` currently resolves the target repository using `cliRepo || process.cwd()`. When `gripm-mcp` is launched globally by an Antigravity plugin (`~/.gemini/config/plugins/gripm/mcp_config.json`), a single stdio MCP server process may start with `process.cwd()` pointing to the plugin directory or user home rather than the user's active workspace, breaking automatic project discovery unless the user hardcodes `--repo` per project.

### Bounded Scope & Decisions (Gate R1)
- **In-Scope:**
  - Add dynamic multi-workspace resolution to `scripts/mcp-server.ts` and `scripts/mcpToolSchemas.ts` with strict precedence:
    1. Explicit `repoPath` optional tool argument (on project-scoped tools like `gripm_list_tasks`, `gripm_get_stats`, `gripm_get_task`, `gripm_create_task`, `gripm_update_task`, `gripm_bulk_update_tasks`, `gripm_list_releases`, `gripm_export_backlog`, `gripm_sync_backlog`, `gripm_create_retro`, `gripm_list_retros`, `gripm_get_repo_health`, and `gripm_list_projects` discovery).
    2. Client-declared MCP `roots` (`roots/list` request during or after `initialized` handshake when the host advertises `capabilities.roots`, parsing `file://` URIs safely cross-platform including Windows drive letters).
    3. Explicit `projectId` lookup in the Gripm registry (`.gripm` / global registry).
    4. Legacy `--repo` CLI flag or `process.cwd()` fallback (100% backward compatible).
  - **Security Invariant (`SEC-03`):** Every `repoPath` or MCP `root` URI MUST pass `fs.existsSync`, `isDirectory`, `!isSystemRootDir`, and `isAllowedBrowsePath` containment validation before reading or writing any file. Invalid or out-of-bounds paths return a clean structured JSON-RPC/tool error without crashing the server.
  - Keep `scripts/mcp-server.ts` modular (< 1000 LOC) by extracting workspace/roots resolution into a focused helper module (`scripts/mcpWorkspaceResolver.ts` < 250 LOC).
- **Out-of-Scope:**
  - Remote Streamable HTTP transport.
  - Modifying Web UI server routing.
  - Changing existing tool names or breaking existing parameters.

### Technical Blast Radius
- `scripts/mcp-server.ts`
- `scripts/mcpToolSchemas.ts`
- `scripts/mcpWorkspaceResolver.ts` (new helper < 250 LOC)
- `scripts/build-binaries.js`
- `scripts/verify-mcp-binary.js`
- `scripts/test-mcp-workspace-resolver.js`
- `scripts/run-tests.js`
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `gripm-mcp` supports optional `repoPath` on workspace-scoped MCP tools (declared in `scripts/mcpToolSchemas.ts`) so a globally installed plugin MCP server can operate cleanly across multiple open repositories without restarting or hardcoding `--repo`.
- [x] #2 When the MCP client advertises `roots` capability during `initialize`, `gripm-mcp` queries `roots/list`, parses `file://` URIs safely on Windows and POSIX, and auto-discovers Gripm backlogs (`backlog/tasks` or `.gripm/backlog.json`) in active roots.
- [x] #3 All `repoPath` and `roots` inputs enforce `SEC-03` containment checks (`!isSystemRootDir`, `isAllowedBrowsePath`, directory existence) and reject traversal or protected system paths cleanly.
- [x] #4 Existing `--repo`, `projectId`, and `process.cwd()` workflows remain 100% backward compatible, `scripts/mcp-server.ts` stays under 1000 LOC, and rebuilt `bin/gripm-mcp.js` passes `npx tsc --noEmit`, `npm test`, `npm run test:linux`, and `npm run build`.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Inspect `scripts/mcp-server.ts` (`getRegistry`, JSON-RPC `initialize` handler, tool dispatch) and `server/services/fsExplorer.ts` (`isAllowedBrowsePath`, `isSystemRootDir`).
2. Extract a dedicated helper module `scripts/mcpWorkspaceResolver.ts` (< 250 LOC) handling: (a) cross-platform `file://` URI to filesystem path conversion (Windows `file:///C:/...` and POSIX `file:///...`), (b) `SEC-03` validation, and (c) deterministic resolution priority (`repoPath` arg -> `projectId` -> MCP `roots` -> `--repo` -> `process.cwd()`).
3. Update `scripts/mcpToolSchemas.ts` to document optional `repoPath` on workspace-scoped tools.
4. Wire MCP `roots/list` negotiation (optional, non-blocking fallback if host does not advertise `capabilities.roots`) and `repoPath` resolution into `scripts/mcp-server.ts`.
5. Rebuild binaries (`npm run build:bin`), add headless unit/integration tests covering multi-workspace resolution, Windows/POSIX URI parsing, and `SEC-03` rejection, and wire into `scripts/run-tests.js`.
6. Run the full Verification Pyramid (`npx tsc --noEmit`, `npm test`, `npm run test:linux`, `npm run build`, `npm run publish:check`).
<!-- SECTION:PLAN:END -->
