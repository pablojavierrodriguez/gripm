/**
 * scripts/cliHelp.js
 *
 * Clean, minimalist CLI help printers for @gripm/board (`gripm`).
 */

export function printAuditHelp() {
  console.log(`
  gripm audit - Static code health and quality audit

  Usage:
    gripm audit [options] [path]

  Description:
    Runs a static repository diagnostic analyzing line-count (LOC) budgets,
    quality suppressions (@ts-ignore, eslint-disable), spec drift, test setup, and TODO markers.

  Options:
    --format json, --json          Emit structured JSON output only
    --strict                       Exit with code 1 on critical violations (>= 1000 LOC or suppressions)
    --quiet, -q                    Quiet mode with minimal one-line summary
    --repo, -r <path>              Target directory to inspect (default: current directory)
    --max, --max-lines <n>         Hard line-count ceiling per file (default: 1000)
    --warn, --warn-lines <n>       Warning line-count threshold (default: 500)
    --exclude <pattern>            Additional exclusion pattern
    --help, -h                     Show this help
`);
}

export function printInitHelp() {
  console.log(`
  gripm init - Initialize Gripm Board in the current repository

  Usage:
    gripm init [options]
    gripm --init [options]

  Default (minimalist Kanban + MCP):
    Creates canonical .gripm/config.json (Kanban, zero duplicate keys),
    backlog/tasks/, .agents/skills/gripm/SKILL.md, and project MCP configs.

  Options:
    --repo, -r <path>              Target repository directory (default: current directory)
    --lang, --language <en|es>     Project language (default: en)
    --playbook                     Also install @gripm/playbook deterministic governance
    --no-playbook                  Skip @gripm/playbook installation
    --prefix <CODE>                Custom task ID prefix (e.g. DEV, APP)
    --name <name>                  Custom project name
    --yes, -y                      Accept minimalist defaults non-interactively
    --force                        Overwrite existing generated files
    --help, -h                     Show this help
`);
}

export function printMainHelp() {
  console.log(`
  gripm CLI - Local-first Git backlog and AI agent cockpit

  Usage:
    gripm [options]                Launch Gripm Board in the browser (default)
    gripm <command> [options]      Run a specific subcommand

  Commands:
    gripm init [options]           Initialize Gripm Board (minimalist Kanban + MCP default)
    gripm add "<title>" [options]  Quick task capture from the terminal without opening the browser
    gripm archive [options]        Archive closed tasks to backlog/archive/<version>/ (--release, --dismissed, --dry-run)
    gripm export [options]         Generate consolidated BACKLOG.md on demand (--out, --check)
    gripm audit [options]          Static code health, LOC budget, and quality audit
    gripm mcp                      Start the stdio MCP server for AI agents
    gripm mcp --setup              Auto-configure gripm-mcp for Claude Code, Cursor, VS Code Copilot, Windsurf, OpenCode
    gripm playbook sync            Synchronize Gripm Playbook materials into the current project
    gripm import --file <path>     Import tasks from Jira, Linear, or CSV into the local backlog

  Cockpit Options:
    --port, -p <port>              Web server port (default: 4100)
    --host <host>                  Bind address (default: 127.0.0.1)
    --repo, -r <path>              Target project directory (default: current directory)
    --dev                          Start in Vite HMR development mode (requires devDependencies)
    --no-open                      Do not open the browser automatically
    --single                       Force single-project mode
    --hub, --multi                 Open in multi-project hub mode

  Management Options:
    --init                         Alias for "gripm init"
    --yes, -y                      Accept defaults non-interactively (for CI / scripts)
    --uninstall, --clean           Detach gripm from this repository (never deletes backlog/)
    --global, --all                With --uninstall: also purge global device registry
    --remove-agents                With --uninstall: remove agent skill and AGENTS.md
    --version, -v                  Show installed version
    --help, -h                     Show this help

  AI Agent Integration (MCP):
    Run "gripm mcp" or "gripm-mcp" for stdio JSON-RPC 2.0 integration with AI agents.
`);
}

export function printMcpHelp() {
  console.log(`
  gripm mcp - Model Context Protocol (MCP) server for AI agents

  Usage:
    gripm mcp [options]
    gripm mcp --setup [options]
    gripm-mcp [options]

  Description:
    Starts the Gripm MCP server over stdio (JSON-RPC 2.0), or with --setup
    non-destructively merges gripm-mcp entries into project harness configs
    (.mcp.json, .cursor/mcp.json, .vscode/mcp.json, .windsurf/mcp.json, opencode.json).

  Options:
    --setup                        Non-destructively configure gripm-mcp in project harness JSON files
    --harness <list>               Comma-separated harnesses (claude,cursor,copilot,windsurf,opencode,all)
    --all                          Configure all supported project-level harnesses
    --dry-run                      With --setup: preview changes without writing files
    --repo, -r <path>              Target repository path (default: current directory)
    --version, -v                  Show installed version
    --help, -h                     Show this help
`);
}

export function printPlaybookHelp() {
  console.log(`
  gripm playbook - Gripm Playbook tools and synchronization

  Usage:
    gripm playbook sync [options]

  Commands:
    sync                           Synchronize Gripm Playbook files and templates into the current project

  Options:
    --repo, -r <path>              Target project directory (default: current directory)
    --skills <list>                Sync specific skills without overwriting local git rules
    --commands, --slash-commands   Sync slash commands only while preserving local git rules
    --tier <lite|standard|strict>  Target governance tier for synced templates
    --harness <id>                 Target harness adapter (repeatable)
    --preserve-git-rules           Explicitly preserve local .agents/rules/git-workflow.md
    --branch, -b <branch>          Remote Git branch to synchronize (default: main)
    --remote <url>                 Remote Gripm Playbook repository URL
    --dry-run                      Preview changes without writing to disk
    --force                        Overwrite existing files
    --help, -h                     Show this help

  Note:
    This command synchronizes Gripm Playbook materials into a project; it does not install @gripm/playbook as a standalone CLI.
`);
}

export function printImportHelp() {
  console.log(`
  gripm import - Universal offline backlog importer (Jira, Linear, CSV)

  Usage:
    gripm import --file <path> [options]
    gripm import -f <path> [options]

  Description:
    Parses a Jira (JSON or CSV), Linear (CSV or JSON), or generic CSV export,
    converting each item into an individual Markdown task in backlog/tasks/
    100% locally with zero cloud calls.

  Options:
    --file, -f <path>              Path to the file to import (JSON, CSV, or MD) [Required]
    --repo, -r <path>              Target repository path (default: current directory)
    --prefix <prefix>              Task code prefix (e.g., DEV, TASK)
    --dry-run                      Preview detected tasks without writing to disk
    --help, -h                     Show this help
`);
}
