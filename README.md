<p align="center">
  <img src="https://raw.githubusercontent.com/pablojavierrodriguez/gripm/main/docs/brand/gripm-logo-lockup.png" alt="gripm logo" width="140" />
</p>

<h1 align="center">gripm</h1>

<p align="center">
  <strong>The Verified Delivery Cockpit for Tech Leads & AI Builders - local-first Git backlog, embedded MCP App, and mechanical quality gates.</strong>
</p>

<p align="center">
  🌐 <strong><a href="README.md">English</a></strong> | <strong><a href="README.es.md">Español</a></strong>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@gripm/board"><img src="https://img.shields.io/npm/v/@gripm/board.svg" alt="npm version" /></a>
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/Node.js-%3E%3D20.0.0-339933.svg?logo=nodedotjs&logoColor=white" alt="Node.js: >=20.0.0 (LTS)" /></a>
  <a href="https://modelcontextprotocol.io/"><img src="https://img.shields.io/badge/MCP-Protocol%20Ready-6366f1.svg" alt="MCP Protocol: 2024-11-05" /></a>
  <a href="https://github.com/pablojavierrodriguez/gripm-playbook"><img src="https://img.shields.io/badge/Methodology-gripm%20Playbook-purple.svg" alt="Methodology: gripm Playbook" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
  <a href="https://gripm.vercel.app"><img src="https://img.shields.io/badge/Live%20Demo-gripm.vercel.app-6366f1.svg" alt="Live interactive demo" /></a>
</p>

<p align="center">
  <a href="https://gripm.vercel.app">Try it live at <strong>gripm.vercel.app</strong></a> - a zero-install sandbox running on sample data. Changes stay in your browser and never touch the cloud.
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/pablojavierrodriguez/gripm/main/docs/screenshots/01-kanban-dark.png" alt="Gripm Board Kanban view in dark mode" width="100%" />
</p>

> **Agents ship to `ready`; humans ship to `done`.** The bottleneck in AI-assisted engineering is no longer writing code - it is trusting what 1 or more autonomous agents built without reading thousands of lines of diff blind. Gripm keeps your backlog versioned alongside your code in Git, connects directly to your AI agents (Cursor, Claude Code, Antigravity) over native MCP, and enforces mechanical verification gates before anything ships. Read the full thesis in **[docs/VISION.md](docs/VISION.md)**.

---

## Why gripm

Static `TODO.md` files fail as projects expand, while cloud issue trackers lock your roadmap behind proprietary APIs, network latency, and third-party databases. Gripm pairs the ergonomics of a modern web board with the sovereignty of Git and native AI agent tooling:

| Factor | Cloud Issue Trackers | Static Markdown Files | gripm |
| :--- | :--- | :--- | :--- |
| **Storage & Privacy** | Stored on third-party cloud infrastructure | Flat local text files | **Local-first**. Distributed Markdown (`backlog/tasks/*.md`) or single JSON. |
| **Git Integration** | External webhooks and sync scripts | Raw edits without structure | Version tasks in the same commits and Pull Requests as the code. |
| **Human Interface** | Web apps requiring logins and accounts | Plain text editor | **Local web cockpit** (`localhost:4100`) with Kanban, Sprints, and Releases. |
| **AI Agent Access** | Rate-limited web plugins and scrapers | High token consumption | **Native stdio MCP server** (`gripm-mcp`) with mechanical quality gates. |
| **Offline Operation** | Requires active internet connection | 100% offline | **100% offline execution** with zero telemetry or cloud dependencies. |

---

## Quickstart (60-Second Wedge)

Requires Node.js 20.0.0 (LTS) or later.

### 1. Audit your repo in seconds (zero install)

Scan any repository for hidden `@ts-ignore` suppressions, files over 1000 LOC, and technical debt before opening a board:

```bash
npx @gripm/board audit
```

### 2. Initialize your project with 2 clear presets

Run inside your repository:

```bash
npx @gripm/board --init
```

Pick the preset that fits your workflow from second 1 - every module can be toggled anytime in **Settings > Modules & Add-ons**:
- **`Solo / Minimal` (`--solo`, alias `--minimal`):** Kanban + MCP + mechanical quality gates. Zero ceremony, zero timeboxes.
- **`Hybrid Team / Agile` (`--hybrid`, alias `--full`):** Adds Sprints/Cycles, Releases, Changelog, Timeline, Metrics, Estimation, and `AGENTS.md` governance.

*Non-interactive initialization for CI or scripts:*
```bash
npx @gripm/board --init --solo -y
npx @gripm/board --init --hybrid --with-playbook -y
```

### 3. Launch the visual cockpit

```bash
npx @gripm/board
```
*Or via package script:*
```bash
npm run board
```

The cockpit starts on `http://localhost:4100` and opens automatically in your browser.

> [!TIP]
> Install globally with `npm install -g @gripm/board` to use the direct commands `gripm`, `gripm add`, `gripm audit`, `gripm export`, and `gripm-mcp`.

---

## AI Agent Integration (MCP)

Gripm provides a built-in **Model Context Protocol (MCP)** server over `stdio` (`gripm-mcp`), allowing AI coding assistants to query, create, and update tasks in real time.

### Configuration

#### Antigravity (1-Step Native Plugin)

Install the bundled Antigravity plugin (includes `gripm-mcp`, embedded MCP App board, and `skills/gripm/SKILL.md` progressive disclosure with zero `npx` cold-start):

```bash
agy plugin install https://github.com/pablojavierrodriguez/gripm
```

> **Global Antigravity Plugin vs. Per-Repo `gripm --init`:** The global plugin exposes `gripm-mcp` and `skills/gripm/SKILL.md` across all workspaces without injecting a global `rules/AGENTS.md` file, so non-Gripm repositories incur zero rule overhead and never collide with project `AGENTS.md` files. Run `npx @gripm/board --init` inside any repository where you want to bootstrap `.gripm/config.json`, `backlog/tasks/`, or optional `@gripm/playbook` governance - both coexist cleanly.

#### Cursor / Claude Code / Other MCP Clients

Add Gripm to your AI client's configuration (e.g. `claude_desktop_config.json` or Cursor's MCP settings):

```json
{
  "mcpServers": {
    "gripm": {
      "command": "npx",
      "args": ["-y", "-p", "@gripm/board", "gripm-mcp", "--repo", "/absolute/path/to/my-project"]
    }
  }
}
```
*(If `--repo` is omitted, the server defaults to the current working directory provided by the AI client).*

### Mechanical Quality Gatekeeper (Zero-Hallucination Delivery)

The MCP server enforces delivery integrity before allowing transitions to `ready` or `done`:
- **Unchecked Acceptance Criteria Protection:** Rejects task promotion if any criteria remain uncompleted (`- [ ]`), reporting the exact pending items to the agent.
- **Verification Command Gate (`verifyCommand`):** Can execute automated checks (e.g. `npm test`, `npx tsc --noEmit`) before certifying a state change.
- **Deterministic Status Vocabulary:** Restricts task progression to valid delivery states (`draft`, `doing`, `review`, `ready`, `done`).

<details>
<summary><strong>View all 22 Model-Visible MCP Tools</strong></summary>

| Tool | Description | Key Arguments |
| :--- | :--- | :--- |
| `gripm_list_projects` | Lists registered projects and their storage format. | None |
| `gripm_get_stats` | Consolidated metrics (% completion, open/closed, prefix distribution). | `projectId` |
| `gripm_list_tasks` | Token-efficient query with 1-line `compact` format, `openOnly`, prefix, and optional archived history. | `projectId`, `status`, `openOnly`, `includeArchived`, `prefix`, `taskIds`, `format`, `limit` |
| `gripm_get_task` | Full task details, acceptance criteria, and technical plan (resolves active and archived tasks). | `taskId` (e.g. `"DEV-001"`) |
| `gripm_create_task` | Creates a new task in native Markdown or JSON format. | `title`, `description`, `type`, `priority`, `acceptanceCriteria` |
| `gripm_update_task` | Updates status, toggles acceptance criteria, or updates plans. | `taskId`, `status`, `toggleAcIndex`, `implementationPlan`, `verifyCommand` |
| `gripm_bulk_update_tasks` | Atomic batch update across multiple tasks (by prefix or ID list). | `projectId`, `taskIds`, `filterPrefix`, `updates` |
| `gripm_archive_tasks` | Archives closed `done` (and optionally `dismissed`) tasks into `backlog/archive/<version>/`. | `projectId`, `version`, `includeDismissed`, `dryRun` |
| `gripm_get_task_evidence` | Collects verifiable review evidence for a task (diff summary, quality gates, `claimed_by`, worktree). | `taskId`, `repoPath` |
| `gripm_review_task` | Executes structured review decisions: Approve (`review` -> `ready`) or Request Changes (`review` -> `doing`). | `taskId`, `decision`, `comment`, `repoPath` |
| `gripm_run_ac_check` | Executes a declarative, allowlisted executable Acceptance Criterion check safely. | `taskId`, `acIndex`, `repoPath` |
| `gripm_get_product_context` | Surfaces living product context (`DOMAIN.md`, business invariants, and ADRs). | `repoPath` |
| `gripm_import_github_issue` | Imports a GitHub Issue into the local-first backlog via `gh` CLI. | `issue`, `repo`, `repoPath` |
| `gripm_format_pr_evidence` | Formats task review evidence into a Markdown summary ready for a Pull Request. | `taskId`, `repoPath` |
| `gripm_publish_pr_evidence` | Publishes structured task review evidence as a comment on a GitHub Pull Request. | `taskId`, `pr`, `repo`, `repoPath` |
| `gripm_get_repo_health` | Runs deterministic repository health, LOC budget, suppression, and debt diagnostics. | `repoPath` |
| `gripm_open_board` | Opens the embedded interactive Kanban board inside MCP Apps (`aux_pane`). | `repoPath` |
| `gripm_list_releases` | Queries published releases, changelog notes, and linked items. | `projectId`, `version` |
| `gripm_export_backlog` | Generates or refreshes the consolidated `BACKLOG.md` report on demand. | `projectId` |
| `gripm_sync_backlog` | Audits and reconciles completed tasks with acceptance criteria. | `projectId`, `autoFix` |
| `gripm_create_retro` | Saves a structured sprint retrospective in `backlog/retros/`. | `projectId`, `sprintId`, `sprintName`, `whatWentWell`, `whatWentWrong` |
| `gripm_list_retros` | Lists historical sprint retrospectives. | `projectId` |

</details>

---

## Product Views

| Iterations & Backlog Planning | Release Notes & Changelog |
| :---: | :---: |
| <img src="https://raw.githubusercontent.com/pablojavierrodriguez/gripm/main/docs/screenshots/03-backlog-sprints.png" alt="Sprint and backlog planning view" width="100%" /> | <img src="https://raw.githubusercontent.com/pablojavierrodriguez/gripm/main/docs/screenshots/04-release-changelog.png" alt="Release notes generator" width="100%" /> |
| **Kanban - Light Mode** | **Kanban - Dark Mode** |
| <img src="https://raw.githubusercontent.com/pablojavierrodriguez/gripm/main/docs/screenshots/02-kanban-light.png" alt="Kanban board in light mode" width="100%" /> | <img src="https://raw.githubusercontent.com/pablojavierrodriguez/gripm/main/docs/screenshots/01-kanban-dark.png" alt="Kanban board in dark mode" width="100%" /> |

---

## Core Capabilities

### Verified Delivery & Review Workflow
- **Verifiable Review Evidence & Structured Actions:** Review cards surface diff summaries, quality gate results, `claimed_by`, and worktree context with 1-click **Approve** (`review` -> `ready`) and **Request Changes** (`review` -> `doing`) in both the web cockpit and the embedded MCP App.
- **Executable Acceptance Criteria (v1):** Attach safe, declarative, allowlisted check references directly to acceptance criteria and run them from the board or over MCP.
- **Living Product Context (`DOMAIN.md`, Invariants & ADRs):** Keep business vocabulary, invariants, and architectural decisions visible to humans and agents alike.
- **Lightweight GitHub Bridge:** Import GitHub Issues into `backlog/tasks/` and publish structured review evidence onto Pull Requests.

### Dual Storage Engine & Automatic Release Archiving
Choose how to persist your project without external databases:
- **Distributed Markdown (`backlog-md`):** Individual files at `backlog/tasks/<CODE> - <Title>.md` with YAML frontmatter. Designed for version control with near-zero merge conflicts.
- **Automatic Release Archiving (`backlog/archive/vX.Y.Z/`):** Keeps `backlog/tasks/` lean with live work only. When a release is marked `released` (or on demand via `gripm archive` / `gripm_archive_tasks`), closed `done` tasks move atomically into `backlog/archive/<version>/` while preserving cross-zone ID uniqueness. History stays queryable on demand in the board (**History** toggle) and over MCP (`includeArchived: true`). Configurable in `.gripm/config.json` via `archive: { "autoOnRelease": true, "includeDismissed": false }`.
- **Canonical `.gripm/config.json` Schema:** Single canonical schema (`locale`, `modules`, `visibleCardMetadata`, `archive`) with pure Kanban defaults (`visibleCardMetadata.sprint: false`, `modules.sprint: false`). Existing installations using legacy keys (`language`, `enabledTabs`) are normalized automatically on read with zero breaking changes.
- **Single JSON File (`json`):** Compact storage at `.gripm/backlog.json`.
- **Bidirectional Conversion:** Switch formats at any time from project settings with a single click.

### Hybrid Team & Corporate Add-ons (Opt-in)
Start lean with `Solo / Minimal`, or enable team and corporate modules anytime under **Settings > Modules & Add-ons** (or via `--hybrid`):
- **Sprints & Cycles:** Optional timeboxed planning for hybrid human + agent teams.
- **Releases & Changelog:** Package verified `ready` items into SemVer releases and generate `CHANGELOG.md` independently of sprints.
- **Multi-Project Hub & LAN Access (`--hub`, `--host 0.0.0.0`):** Manage multiple repositories from a single cockpit.
- **Universal Offline Importer (`gripm import`):** Migrate existing Jira (JSON/CSV) or Linear (CSV) backlogs locally with zero cloud tokens.

### Concurrent Multi-Agent Isolation with Git Worktrees
When running parallel autonomous agents or human developers, prevent dirty working tree collisions by checking out tasks in isolated worktrees:
```bash
git worktree add ../my-app-DEV-221 -b feature/DEV-221
cd ../my-app-DEV-221
gripm-mcp --repo .
```
Because Gripm stores items as independent Markdown files, merging branches back into the main tree produces clean, conflict-free merges.

---

## CLI Reference

| Command / Flag | Purpose |
| :--- | :--- |
| `gripm` | Starts the web cockpit on `http://localhost:4100` and launches the browser. |
| `gripm --init [--solo\|--hybrid]` | Onboarding wizard with 2 presets (`Solo / Minimal` or `Hybrid Team / Agile`). |
| `gripm add "<title>" [options]` | Quick task capture from the terminal (`--priority`, `--type`, `--due`, `--labels`). |
| `gripm export [options]` | Generates a consolidated `BACKLOG.md` report strictly on demand (`--out`, `--check`). |
| `gripm archive [options]` | Moves closed `done` (and optionally `--include-dismissed`) tasks into `backlog/archive/<version>/` (`--version`, `--dry-run`). |
| `gripm audit [options]` | Static repository health, LOC budget, and suppression diagnostics. |
| `gripm import --file <path>` | Universal offline importer for Jira (JSON/CSV), Linear (CSV), or generic CSV files. |
| `gripm mcp` | Starts the `stdio` MCP server (identical to `gripm-mcp`). |
| `gripm playbook sync` | Synchronizes role skills and agile methodology guides from Gripm Playbook into `.agents/`. |
| `gripm --uninstall` | Cleanly detaches Gripm from the repository (preserves `backlog/` and `BACKLOG.md`). |
| `--port <num>` | Custom port for the web server (default: `4100`). |
| `--host <address>` | Bind address (e.g. `--host 0.0.0.0` for LAN access with an ephemeral security token). |
| `--repo <path>` | Targets an explicit repository directory instead of the current folder. |
| `--hub` / `--single` | Forces Multi-Project Hub mode or isolated Single-Project mode. |
| `--no-open` | Starts the server without automatically opening the browser. |

<details>
<summary><strong>Universal Importer Details (Jira, Linear, CSV)</strong></summary>

Import existing backlogs directly into individual Markdown task files with zero cloud calls:

```bash
# Preview detected tasks without writing to disk
gripm import --file ./jira-export.json --dry-run

# Import and set custom task code prefix
gripm import --file ./linear-export.csv --prefix FEAT
```
Supported formats: Jira JSON/CSV, Linear CSV, and generic tabular CSV exports.
</details>

<details>
<summary><strong>Repository Privacy & Git Strategies</strong></summary>

Gripm is local-first: tasks live on your filesystem.
- **Public Backlog as Code:** For internal or open-source projects with public roadmaps, commit `backlog/tasks/` to Git for full PR traceability.
- **Private Backlog in Public Repos:** Add `.gripm/` and `backlog/` to `.gitignore` to use the board and MCP locally without pushing task contents to GitHub.
- **Dedicated Backlog Repository:** Maintain tasks in a private sibling repository and point Gripm or MCP via `--repo ../my-project-backlog`.
</details>

<details>
<summary><strong>Keyboard Shortcuts</strong></summary>

- `?`: Open keyboard shortcuts cheat sheet
- `N`: Create new backlog task
- `⌘K` / `Ctrl+K` or `/`: Focus instant search bar
- `1` - `4`: Switch tabs (`1`: Board, `2`: Sprints & Backlog, `3`: Releases, `4`: Trash)
- `⌘,` / `Ctrl+,`: Toggle Settings view
- `Esc`: Close open modal / drawer
- `⌘+Enter` / `Ctrl+Enter`: Save task / form
- `⌘S` / `Ctrl+S`: Save configuration (in Settings)
</details>

---

## Gripm Tools Ecosystem

The Gripm ecosystem consists of two decoupled, standalone tools designed to complement each other:

- **Gripm Board ([`@gripm/board`](https://www.npmjs.com/package/@gripm/board), this package):** The local web cockpit, CLI, Markdown/JSON storage engine, and native MCP server. Fully autonomous; does not require Gripm Playbook.
- **[Gripm Playbook](https://github.com/pablojavierrodriguez/gripm-playbook) ([`@gripm/playbook`](https://www.npmjs.com/package/@gripm/playbook)):** Deterministic agile delivery governance for AI agents (role skills: `pm-orchestrator`, `principal-engineer`, `qa-auditor`, `product-designer`, and executable static UX auditing). Can be used with Jira, Linear, Gripm Board, or no visual board at all.

To equip your repository with Playbook roles using Gripm Board, run `gripm playbook sync`.

---

<details>
<summary><strong>Contributing & Core Development</strong></summary>

Gripm manages its own development with Gripm Board; every code modification is tracked in `backlog/tasks/`.

```bash
git clone https://github.com/pablojavierrodriguez/gripm.git
cd gripm
npm install
npm run dev
```

Verification suite:
```bash
npm run lint          # TypeScript strict typechecking (tsc --noEmit)
npm test              # Unified headless test suite (40 sequential steps)
npm run backlog:check # Backlog and task integrity verification
npm run build         # Bundle Vite assets and package binaries
```

Guides:
- **[docs/VISION.md](docs/VISION.md)** - Product thesis, principles, ecosystem boundaries, and non-goals.
- **[CONTRIBUTING.md](CONTRIBUTING.md)** - Verification pyramid, coding standards, and branch conventions.
- **[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)** - Contributor Covenant v2.1.
- **[SECURITY.md](SECURITY.md)** - Vulnerability reporting policy.
- **[CHANGELOG.md](CHANGELOG.md)** - Version history generated from releases.
- **[AGENTS.md](AGENTS.md)** - Operational guidelines for developers and autonomous agents.
</details>

---

## License

MIT © 2026 gripm Contributors
