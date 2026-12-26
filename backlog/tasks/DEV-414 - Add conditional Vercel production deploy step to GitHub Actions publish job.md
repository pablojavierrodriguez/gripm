---
id: DEV-414
title: "Add conditional Vercel production deploy step to GitHub Actions publish job"
status: done
releasedAt: "v1.15.0"
claimed_by: "antigravity:0edb4890-3232-4bd3-ab9e-1c64c2bddd5e"
created_date: '2026-12-24'
updated_date: '2026-12-26'
labels:
  - "ci"
  - "deploy"
  - "vercel"
dependencies:
  - "DEV-413"
priority: high
type: enhancement
milestone: "1.15.0"
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Publishing `main` in `.github/workflows/ci.yml` handled npm, git tags, and GitHub Releases but left Vercel production (`gripm.vercel.app`) as a separate manual local step. Adding a conditional Vercel deploy step inside `publish` (activated automatically when `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` secrets are configured) unifies full production release into a single pipeline without breaking CI when secrets are absent.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `.github/workflows/ci.yml` `publish` job includes a conditional `Deploy to Vercel Production` step using `npx -y vercel pull/build/deploy --prebuilt --prod --yes`.
- [x] #2 Step exits `0` cleanly with an informative message when Vercel secrets are not configured.
- [x] #3 `ui-smoke` uses `npx -y playwright install --with-deps chromium` (non-interactive).
<!-- AC:END -->
