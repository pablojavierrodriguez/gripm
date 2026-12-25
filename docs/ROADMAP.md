# Gripm Board - Roadmap & Strategic Direction

> **Status (2026-12-25):** `@gripm/board` current release is **v1.14.0**. Next release (**v1.15.0**) is QA-certified `ready` on `dev` (`DEV-413`..`DEV-416`, `DEV-422`, `DEV-423`). Companion `@gripm/playbook` is live at **v3.2.0** (with **v3.3.0** `ready` on `dev`).
>
> **North Star:** Keep `@gripm/board` focused on its core value proposition - **Order, Tracking, Gates, Control** - as a local-first Git backlog cockpit and `stdio` MCP server with zero bloat and clean boundaries.

---

## 1. Strategic Focus & Pruning Decisions

To prevent feature creep and preserve a crisp ecosystem boundary with `@gripm/playbook`:

- **Living Context Without Parallel Memory Engines:** `DEV-371` (persistent memory engine `gripm_remember`/`gripm_recall`) and `DEV-372` (visual memory panel) were intentionally moved to `status: ideas`. Existing primitives (`DOMAIN.md`, `.agents/rules/`, `docs/adr/`, and `gripm_get_product_context`) already provide versioned, human-auditable project context in Git without introducing a parallel memory store.
- **Lean Active Backlog:** `DEV-422` introduces automatic release archiving (`backlog/archive/vX.Y.Z/`) so `backlog/tasks/` holds live work only, while History stays queryable on demand in the UI and MCP (`includeArchived: true`).
- **Clean Configuration Contract:** `DEV-423` removes duplicate/contradictory keys (`language` vs `locale`, `enabledTabs` vs `modules`) from `.gripm/config.json` and aligns defaults with pure Kanban (`visibleCardMetadata.sprint: false`, `archive: { autoOnRelease: true, includeDismissed: false }`), keeping backwards-compatible read normalization for existing repos.

---

## 2. Ready for Release (`v1.15.0` on `dev`)

| ID | Title | Status |
| :--- | :--- | :--- |
| `DEV-413`..`DEV-416` | Wave 2 improvements (review evidence, AC checks, UX & hygiene polish) | `ready` |
| `DEV-422` | Automatic release archiving into `backlog/archive/vX.Y.Z/` + `gripm archive` + `gripm_archive_tasks` + History on-demand | `ready` |
| `DEV-423` | Single canonical `.gripm/config.json` schema + pure Kanban defaults + backwards-compatible normalization | `ready` |

---

## 3. Parked / Discovery (`ideas`)

Items intentionally parked until validated by real user demand:
- `DEV-371` / `DEV-372` - Parallel persistent decision memory engine & panel (superseded for now by `DOMAIN.md` + ADRs + `gripm_get_product_context`).
- `DEV-418`..`DEV-421` - Exploratory ideas awaiting prioritization.

---

## 4. Companion `@gripm/playbook` Alignment

- **`v3.2.0` (live):** Baseline ratchet in `audit-ux`, pure Kanban templates, maintenance lane, portable lockfile refs, CI hygiene.
- **`v3.3.0` (`ready` on `dev`):** Single minimalist deterministic `playbook init` default + 4 direct opt-in flags (`--board`, `--sprints`, `--roles`, `--ci`) (`PLAY-118`) and mechanical test-integrity anti-gaming rules (`SLOP-004`, `SLOP-005`) (`PLAY-119`).
