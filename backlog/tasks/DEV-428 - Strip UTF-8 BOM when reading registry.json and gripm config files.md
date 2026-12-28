---
id: DEV-428
title: "Strip UTF-8 BOM when reading registry.json and .gripm/config.json"
status: draft
created_date: '2026-12-28'
updated_date: '2026-12-28'
labels:
  - "windows"
  - "config"
  - "reliability"
dependencies: []
priority: medium
type: bug
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
On Windows (especially when PowerShell 5.1 writes or edits JSON files), `~/.gripm/registry.json` and `.gripm/config.json` can be saved with a leading UTF-8 BOM (`\uFEFF`). Currently, `JSON.parse(fs.readFileSync(..., 'utf8'))` throws on BOM-prefixed files and the error is swallowed, causing `loadRegistryFile()` to silently return an empty project list and `readProjectConfig()` to fall back to defaults.

### Bounded Scope
- Strip any leading UTF-8 BOM (`\uFEFF`) before `JSON.parse` in:
  - `scripts/registryConfig.js` (`loadRegistryFile`, `resolveProjectIdentity`)
  - `server/services/registry.ts` (`readProjectConfig`, `writeProjectConfig`)
  - `server/services/backlog/lifecycleGates.ts` (`readGripmConfig`)
  - `server/services/backlog/gatekeeperSecurity.ts` (`.gripm/config.json` read)
- Keep writes strictly UTF-8 without BOM (no behavior change on write).
- Do not change the registry schema or config schema.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 `loadRegistryFile()` in `scripts/registryConfig.js` parses UTF-8 BOM-prefixed `registry.json` cleanly and returns all registered projects without falling back to an empty registry.
- [ ] #2 `resolveProjectIdentity()`, `readProjectConfig()`, `readGripmConfig()`, and `gatekeeperSecurity.ts` parse UTF-8 BOM-prefixed `.gripm/config.json` without error or silent fallback to defaults.
- [ ] #3 Automated unit tests cover reading BOM-prefixed `registry.json` and `.gripm/config.json` files and pass via `npm test`.
<!-- AC:END -->
