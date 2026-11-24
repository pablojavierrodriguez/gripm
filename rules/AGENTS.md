# Gripm - Workspace Backlog Guidance

Use the bundled `gripm` MCP server (`gripm_board_*`) and `gripm` skill **only** when the active workspace already contains a Gripm backlog (`backlog/tasks/` or `.gripm/`).

- **Silent by default:** If the workspace has no `backlog/tasks/` or `.gripm/`, do not mention Gripm, do not suggest backlog scaffolding, and do not create task files unless the user explicitly asks.
- **When a Gripm backlog is present:**
  - Read `skills/gripm/SKILL.md` only when you need tool parameter details.
  - Move a task to `doing` before editing code and tick acceptance criteria with `gripm_update_task` as they are verified.
  - Never promote a task to `done` during development; `ready` is the terminal dev state.
