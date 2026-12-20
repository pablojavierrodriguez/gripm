# Gripm Vision - The Verified Delivery Cockpit

> **Agents ship to `ready`; humans ship to `done`.**

---

## 1. The Real Bottleneck in AI-Assisted Engineering

Writing code is no longer the bottleneck. A single engineer with Cursor, Claude Code, or Antigravity can produce thousands of lines of code across parallel branches in an afternoon.

The real bottleneck is **verification and trust**:
- Knowing what an autonomous agent actually changed without reading 2,000 lines of diff blind.
- Preventing "state lies" - tasks marked done while acceptance criteria are unchecked, builds are broken, or code never reached production.
- Keeping product context, business invariants, and task state close to the code so neither humans nor agents drift into hallucinated abstractions.

Cloud issue trackers were built for human-speed ticket shuffling. Static `TODO.md` files collapse once a project passes 20 tasks. **Gripm** exists for the space in between: a local-first, Git-versioned delivery cockpit built from day one for hybrid teams of humans and AI agents.

---

## 2. Core Principles

### 2.1 Agents Ship to `ready`; Humans Ship to `done`
Delivery has two distinct boundaries:
1. **Development & Verification (`draft` -> `doing` -> `review` -> `ready`):** Agents implement code, run headless checks, and hand off to an isolated QA pass. `ready` is the terminal finish line of development.
2. **Release & Production (`ready` -> `done`):** Humans (or an explicit release pipeline) package `ready` items into a versioned release, deploy to production, and only then reconcile `ready` -> `done`.

No item can exist in production without being `done`, and no item can be `done` without an actual production release.

### 2.2 Mechanical Gates Over Prompt Wishes
Asking an LLM politely in a system prompt to "remember to run tests and check all acceptance criteria" fails silently under context pressure. Gripm moves invariants out of prose and into deterministic, executable code:
- **MCP Gatekeeper (`gripm-mcp`):** Blocks transitions to `ready` if acceptance criteria remain unchecked or `verifyCommand` fails.
- **Executable Acceptance Criteria:** Declarative, allowlisted checks attached directly to tasks and runnable from both the board and MCP.
- **Verifiable Review Evidence:** Every card in `review` surfaces diff summaries, gate status, `claimed_by`, and worktree context alongside 1-click **Approve** (`review` -> `ready`) and **Request Changes** (`review` -> `doing`).
- **Pre-Commit & Release Audit Gates:** Structural checks (`verify-changes`, `release-audit`, `gate-qa`) run in milliseconds with zero network calls.

### 2.3 Local-First Git Sovereignty
Your backlog is code:
- Tasks live as individual Markdown files in `backlog/tasks/` (or a single `.gripm/backlog.json`).
- Every task change travels in the same commit, branch, and Pull Request as the code that satisfies it.
- Multi-agent parallelism uses native Git worktrees with near-zero merge conflicts.
- Zero vendor lock-in, zero cloud database, zero telemetry on local instances, 100% offline capable.

### 2.4 Zero-Friction Wedge, Progressive Depth
A developer should get real value in under 60 seconds:
1. `npx @gripm/board audit` - instant static repo health score without installing anything.
2. `npx @gripm/board --init --solo` - lean Kanban + MCP + mechanical gates with zero agile ceremony.
3. Opt-in modules (`--hybrid`, Sprints, Releases, Changelog, Playbook roles) only when the team actually needs them.

---

## 3. The Two-Product Ecosystem

Gripm is deliberately split into two standalone, composable packages:

| Package | Role | Works Standalone? |
| :--- | :--- | :--- |
| **`@gripm/board`** | Visual local web cockpit, embedded MCP App, CLI, Markdown/JSON storage engine, and `gripm-mcp` server. | Yes - requires no methodology files or Playbook. |
| **`@gripm/playbook`** | Deterministic agile governance for AI agents: role skills, state machine, Verification Pyramid, static UX auditor, Spec-to-Code Drift detector, and Release Audit CLI. | Yes - works with Jira, Linear, Gripm Board, or plain Markdown. |

Together, they form a closed loop: `@gripm/board` gives humans and agents a shared, visual, Git-native source of truth, while `@gripm/playbook` provides the mechanical guardrails that keep autonomous delivery honest.

---

## 4. Explicit Non-Goals

To stay fast, legible, and trustworthy, Gripm intentionally refuses to become:
- **A hosted SaaS clone of Jira or Linear.** No accounts, no cloud sync server, no seat-based paywalls.
- **An autonomous agent orchestrator that replaces your IDE.** Gripm integrates cleanly with Antigravity, Cursor, Claude Code, and OpenCode via standard MCP and CLI contracts.
- **A heavyweight process framework.** Every module (Sprints, Estimation, Timeline, Releases, Playbook) is strictly opt-in.
- **A browser-heavy test runner.** Logic, state, and contracts are verified headlessly in milliseconds.
