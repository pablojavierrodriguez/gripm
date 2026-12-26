---
name: gripm
description: Gripm skill for agile management and Backlog.md. Guides AI agents and LLMs (Antigravity, Cursor, Claude Code) to query, pick, update, plan, and complete backlog tasks using the MCP server or native Markdown files.
---

# Gripm Agent Skill

This skill instructs AI agents and LLMs to interact with **gripm** (*"grip-em"*), the local agile cockpit and execution engine compatible with the **Backlog.md** standard.

---

## 1. MCP Server Configuration

Gripm includes a standalone MCP server over `stdio` (`bin/gripm-mcp.js`). To integrate it with Antigravity, Cursor, or Claude Code:

### Option A: Via npm run (Recommended in this repository)
```json
{
  "mcpServers": {
    "gripm": {
      "command": "npm",
      "args": ["run", "mcp"]
    }
  }
}
```

### Option B: Via global binary (installed with `npm install -g @gripm/board`)
```json
{
  "mcpServers": {
    "gripm": {
      "command": "gripm-mcp",
      "args": ["--repo", "/path/to/your/project"]
    }
  }
}
```

### Option C: Via direct npx
```json
{
  "mcpServers": {
    "gripm": {
      "command": "npx",
      "args": ["-y", "-p", "@gripm/board", "gripm-mcp"]
    }
  }
}
```

The MCP server is included in the `@gripm/board` package. It exposes Board's backlog to agents over `stdio` and can run without opening the web UI; it is not a separate product/package. `gripm playbook sync` only syncs Playbook materials into a project - it does not install Gripm Playbook.

---

## 2. Available MCP Tools

| Tool | Purpose | Key Parameters |
| :--- | :--- | :--- |
| **`gripm_list_projects`** | Lists registered projects in the cockpit. | None |
| **`gripm_get_stats`** | Gets project health and progress metrics. | `projectId` |
| **`gripm_list_tasks`** | Lists tasks in the active project. Supports compact token-efficient filtering and optional archived history. | `projectId`, `status`, `openOnly`, `includeArchived`, `search`, `priority`, `format` |
| **`gripm_bulk_update_tasks`** | Batch updates tasks by IDs or prefix in a single atomic call. | `projectId`, `taskIds`, `updates` |
| **`gripm_archive_tasks`** | Archives closed `done` (and optionally `dismissed`) tasks into `backlog/archive/<version>/`. | `projectId`, `version`, `includeDismissed`, `dryRun` |
| **`gripm_list_releases`** | Inspects releases, changelog notes and associated items. | `projectId`, `version` |
| **`gripm_get_task`** | Reads full task details and acceptance criteria. | `taskId` (e.g. `"DEV-001"`) |
| **`gripm_create_task`** | Creates a new task in the backlog. | `title`, `description`, `type`, `priority`, `acceptanceCriteria` |
| **`gripm_update_task`** | Updates status, plan, or ticks acceptance criteria (AC). | `taskId`, `status`, `toggleAcIndex`, `implementationPlan` |
| **`gripm_export_backlog`** | Exports or refreshes the consolidated `BACKLOG.md` file. | `projectId` |
| **`gripm_sync_backlog`** | Audits and reconciles out-of-sync tasks with acceptance criteria. | `projectId`, `autoFix` |
| **`gripm_create_retro`** | Records a structured sprint retrospective in Markdown. | `projectId`, `sprintId`, `sprintName`, `date`, `author` |
| **`gripm_list_retros`** | Lists recorded sprint retrospectives in `backlog/retros/`. | `projectId` |
| **`gripm_get_repo_health`** | Returns static architecture and code health diagnostic (LOC budgets, suppressions, test framework, and TODOs). | `projectId`, `category`, `limit` |

---

## 3. Agent Interaction Rules
1. Dogfooding: Every code modification must be linked to a task in `backlog/tasks/`.
2. Move task to `doing` before writing code.
3. Check acceptance criteria step by step with `gripm_update_task`.
4. Terminal development state is `ready` (never promote to `done` autonomously).
