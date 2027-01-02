---
id: DEV-432
title: "MCP App Mini-Board project switcher, sprint filter, stage groups, and implementation plan view (PR #29)"
status: draft
created_date: '2027-01-02'
updated_date: '2027-01-02'
labels:
  - "mcp-app"
  - "ui"
  - "feature"
  - "community"
dependencies:
  - "DEV-431"
priority: medium
type: feature
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
The embedded Gripm Mini-Board MCP App (`src/mcp-app/`) currently displays a flat list for a single active project without sprint filtering, stage grouping, or implementation plan visibility in task detail.

### Bounded Scope
- Community PR #29 (`edus41/gripm`, branch `feature/mini-board-projects-sprints-groups`), targeting `dev`.
- Expose selectable registered projects (`projects: [{ id, name, repoPath }]` filtered to valid Gripm backlogs) in `gripm_open_board` / `gripm_app_list_tasks` and render a project switcher `<select>` in `src/mcp-app/App.tsx`.
- Expose `sprint` on `MiniTaskSummary`, add numeric descending sprint filtering (`extractSprintOptions`), and add collapsible stage grouping (`Pending`, `In Progress`, `Completed`) with a `Grouped` / `Flat` toggle in `src/mcp-app/TaskListView.tsx`.
- Display `Sprint` and `Implementation Plan` in `src/mcp-app/TaskDetailView.tsx` and include `Implementation Plan` in `formatTaskContextText`.
- Review follow-ups before merge:
  - Rebase on `dev` after PR #28 (DEV-431) and rebuild `bin/gripm-mcp.js`.
  - Default the `Completed` stage group to collapsed so large backlogs stay compact on initial open.
  - Reset `sprintFilter` when `board.projectId` changes via host `ontoolresult` (not only via `<select>`).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 `gripm_open_board` and `gripm_app_list_tasks` return selectable registered projects with valid backlogs and `sprint` metadata on task summaries, respecting SEC-03 workspace validation on switch.
- [ ] #2 Mini-Board supports project switching, descending numeric sprint filtering (including `All sprints` and `No sprint`), and `Grouped` (Pending / In Progress / Completed, with `Completed` collapsed by default) vs `Flat` views.
- [ ] #3 `TaskDetailView` renders Sprint and Implementation Plan, and `formatTaskContextText` includes Implementation Plan when attaching context to the prompt.
- [ ] #4 Rebased on `dev` with `bin/gripm-mcp.js` rebuilt; `npx tsc --noEmit`, `npm test`, `npm run audit:ux`, and `npm run build` pass.
<!-- AC:END -->
