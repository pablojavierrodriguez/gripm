---
id: DEV-411
title: "Publish docs/VISION.md, README positioning link, and refreshed v1.13 screenshots"
status: done
releasedAt: "v1.13.1"
priority: medium
type: chore
labels:
  - "docs"
  - "craftsmanship"
  - "positioning"
created_date: '2026-12-20'
updated_date: '2026-12-20'
dependencies: []
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Publish a sharp, zero-fluff product thesis in `docs/VISION.md`, link it prominently from `README.md`, and refresh the 4 product screenshots in `docs/screenshots/` (`01-kanban-dark.png`, `02-kanban-light.png`, `03-backlog-sprints.png`, `04-release-changelog.png`) from the live `v1.13.0` build so documentation matches the real product UI.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `docs/VISION.md` exists and articulates the Verified Delivery Cockpit thesis, core principles, two-product ecosystem, and explicit non-goals with zero em-dashes.
- [x] #2 `README.md` links directly to `docs/VISION.md`.
- [x] #3 All 4 screenshots in `docs/screenshots/` are regenerated cleanly from the live `v1.13.0` UI.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Author `docs/VISION.md` and link it from `README.md`.
2. Build `gripm` (`npm run build`) with the build-time injected `v1.13.0` version.
3. Capture fresh `v1.13.0` screenshots for dark Kanban, light Kanban, Sprints & Backlog, and Releases & Changelog using Playwright against the built cockpit.
<!-- SECTION:PLAN:END -->
