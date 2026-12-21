---
id: DEV-410
title: "Unify gripm CLI help and runtime output to English"
status: done
releasedAt: "v1.13.1"
priority: high
type: chore
labels:
  - "cli"
  - "craftsmanship"
  - "dx"
created_date: '2026-12-20'
updated_date: '2026-12-20'
dependencies: []
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Several CLI entrypoints (`gripm-runner.js`, `gripm-cli.ts`, `cliAdd.ts`, `cliExport.ts`, and `vite.config.ts`) emitted Spanish help text and runtime messages while README, `--init` defaults, and MCP responses were in English, creating a jarring Spanglish developer experience.

Unify all default CLI help, status, and error messages across `gripm`, `gripm add`, `gripm export`, `gripm import`, `gripm audit`, `gripm mcp`, and `gripm-cli` to clear, concise English while preserving `--language es` for scaffolded project templates.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `gripm --help`, `gripm add --help`, `gripm export --help`, `gripm import --help`, `gripm audit --help`, `gripm mcp --help`, and `gripm-cli --help` output clean English.
- [x] #2 Runtime startup banners, error messages, and bulk update / export outputs in `gripm-runner.js`, `gripm-cli.ts`, `cliAdd.ts`, `cliExport.ts`, and `vite.config.ts` are in English.
- [x] #3 `npm run build` rebuilds standalone binaries (`bin/*.js`) with the unified English CLI and all CLI tests pass.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Translate user-facing CLI strings in `scripts/gripm-runner.js`, `scripts/gripm-cli.ts`, `scripts/cliAdd.ts`, `scripts/cliExport.ts`, and `vite.config.ts` to English.
2. Update CLI test assertions in `scripts/test-cli-add.js`, `scripts/test-backlog-service.js`, `scripts/test-package-smoke.js`, and `scripts/verify-dist.js`.
3. Rebuild binaries (`npm run build`) and verify with full test suite.
<!-- SECTION:PLAN:END -->
