---
id: DEV-431
title: "Include app-only gripm_app_* tools in slim MCP tools/list (PR #28)"
status: review
created_date: '2027-01-02'
updated_date: '2027-01-02'
labels:
  - "mcp"
  - "mcp-app"
  - "bug"
  - "community"
dependencies:
  - "DEV-426"
priority: high
type: bug
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
In `v1.16.0` (DEV-426), `gripm-mcp` defaulted to slim mode exposing only the 6 model-visible `SLIM_TOOLS` in `tools/list`, omitting the 5 app-only UI tools (`gripm_app_list_tasks`, `gripm_app_get_task`, `gripm_app_update_task`, `gripm_app_get_evidence`, `gripm_app_review_task`). MCP App hosts like Antigravity validate `app.callServerTool(...)` against `tools/list`, resulting in `[permission_denied]` when clicking tasks in the embedded Gripm Mini-Board.

### Bounded Scope
- Community PR #28 (`edus41/gripm`, branch `fix/slim-mcp-expose-app-tools`), merged into `dev`.
- Export `SLIM_APP_ONLY_TOOLS` and `SLIM_SERVER_TOOLS` in `scripts/mcpSchemasSlim.ts` while keeping `SLIM_TOOLS` (6 items) and `SLIM_TOOL_NAMES` untouched for docs parity.
- Serve `SLIM_SERVER_TOOLS` in `scripts/mcp-server.ts` during default slim mode so hosts register the 5 `_meta.ui.visibility: ['app']` tools without adding them to the LLM prompt.
- Update `scripts/test-mcp-slim.js`, `scripts/test-mcp-app.js`, and rebuild `bin/gripm-mcp.js`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 Default slim `tools/list` exposes the 6 model-visible tools plus the 5 `_meta.ui.visibility: ['app']` UI tools (`SLIM_SERVER_TOOLS`).
- [x] #2 `SLIM_TOOLS` and `SLIM_TOOL_NAMES` remain unchanged (6 tools) and `scripts/test-docs-parity.js` passes.
- [x] #3 `scripts/test-mcp-slim.js` and `scripts/test-mcp-app.js` assert both the 6 model-visible tools and 5 app-only UI tools, and `bin/gripm-mcp.js` is rebuilt.
<!-- AC:END -->
