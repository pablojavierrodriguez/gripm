---
id: DEV-417
title: "Configure Vercel GitHub Actions secrets for automated production deploys"
status: draft
created_date: '2026-12-24'
updated_date: '2026-12-24'
labels:
  - "ci"
  - "deploy"
  - "vercel"
  - "ops"
dependencies:
  - "DEV-414"
priority: medium
type: chore
milestone: "1.15.0"
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Activate the conditional `Deploy to Vercel Production` step added to `.github/workflows/ci.yml` in `DEV-414` by configuring the required repository secrets in GitHub (`Settings -> Secrets and variables -> Actions`):

- `VERCEL_TOKEN`: Personal access token generated from Vercel (`https://vercel.com/account/tokens`).
- `VERCEL_ORG_ID`: `team_R3Wemyv7UFj2zniNq5G2Zbqf`
- `VERCEL_PROJECT_ID`: `prj_JoJybxNTuTdDXHlnJ4fm1RjIU4Gx`

Once configured, every release merge into `main` will deploy `https://gripm.vercel.app` automatically inside the `publish` job without needing manual local `npm run deploy:prod`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` secrets are configured in GitHub repository Actions settings.
- [ ] #2 Next `publish` workflow run on `main` executes `Deploy to Vercel Production` cleanly and updates `https://gripm.vercel.app`.
<!-- AC:END -->
