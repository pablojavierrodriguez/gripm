---
id: DEV-424
title: Web discoverability, SEO metadata, robots-sitemap, absolute npm README images, and llms.txt sync
status: done
releasedAt: "v1.15.0"
milestone: "1.15.0"
type: feature
priority: medium
labels:
  - seo
  - discoverability
  - docs
created_date: '2026-12-25'
updated_date: '2026-12-26'
---

## Description
<!-- SECTION:DESCRIPTION:BEGIN -->
Implement Phase 1 of the Gripm ecosystem web discoverability plan in `@gripm/board`: add SEO metadata, OpenGraph/Twitter tags, JSON-LD `SoftwareApplication` structured data, and semantic `<noscript>` fallback in `index.html` (with `https://gripm.vercel.app/` as canonical URL); add `public/robots.txt` and `public/sitemap.xml`; synchronize `llms.txt` and `public/llms.txt` with all 22 MCP tools (including `gripm_archive_tasks`) and absolute URLs; and replace relative `docs/` image paths in `README.md` / `README.es.md` with absolute `raw.githubusercontent.com` URLs plus cross-links to `npmjs.com/package/@gripm/playbook`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 `index.html` declares `lang="en"`, meta description, canonical `https://gripm.vercel.app/`, OpenGraph + Twitter cards, JSON-LD `SoftwareApplication` with `sameAs` links to both repos and npm packages, and a semantic `<noscript>` block.
- [x] #2 `public/robots.txt` and `public/sitemap.xml` exist and are emitted into `dist/` by `npm run build`.
- [x] #3 `llms.txt` and `public/llms.txt` are byte-identical, document all 22 MCP tools (including `gripm_archive_tasks`) and `gripm archive`, and use absolute URLs for all documentation and package links.
- [x] #4 `README.md` and `README.es.md` use absolute `raw.githubusercontent.com` URLs for all `docs/` images and cross-link `https://www.npmjs.com/package/@gripm/board` and `https://www.npmjs.com/package/@gripm/playbook`.
- [x] #5 Verification Pyramid passes cleanly (`npx tsc --noEmit`, `npm test`, `npm run backlog:check`, `npm run publish:check`, `npm run build`, `node scripts/verify-changes.js --all`).
<!-- AC:END -->

## Implementation Notes
<!-- SECTION:NOTES:BEGIN -->
- Google Search Console verification meta tag (`google-site-verification`) included in `index.html` per PO input.
- Canonical URL set to `https://gripm.vercel.app/` per PO decision.
<!-- SECTION:NOTES:END -->
