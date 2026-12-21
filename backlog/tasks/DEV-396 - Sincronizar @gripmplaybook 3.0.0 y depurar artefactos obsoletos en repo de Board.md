---
id: DEV-396
title: "Sincronizar @gripm/playbook 3.0.0 y depurar artefactos obsoletos en repo de Board"
status: done
releasedAt: "v1.13.0"
created_date: '2026-12-07'
updated_date: '2026-12-20'
labels: []
dependencies: []
priority: high
type: tech_debt
milestone: "1.13.0"
estimate: 3
releases:
  - "1.13.0"
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
`@gripm/playbook@3.0.0` ya fue publicado en produccion (Open Skills, Standalone Core, Progressive Governance, perfiles de `audit-ux`, soporte multi-harness y plugin nativo de Antigravity), pero el repositorio de `@gripm/board` (`gripm`) todavia consume `@gripm/playbook@^2.11.0` en `package.json` y mantiene `.gripm/playbook-lock.json` y `.agents/` sincronizados en `2.10.0`.

Si bien `DEV-385` actualizo el fallback de `npx` en `scripts/init/playbookDelegate.js` a `^3.0.0`, falta completar la migracion real del repositorio de Board, sincronizar los artefactos gobernados y depurar configuraciones, scripts o archivos que hayan quedado obsoletos tras el salto de v2.x a v3.0.0.

### Bounded Scope & Decisions (Confirmed by PO - Gate R1)
- **Zero local forks of Playbook scope:** Mantener todo lo perteneciente al alcance de `@gripm/playbook` 3.0.0 sincronizado directamente desde el paquete, sin forks ni copias manuales locales. Solo permanecen locales las skills y docs fuera del scope del playbook (ej. `.agents/skills/gripm/`, `.agents/skills/list-views-filters/`, `.agents/rules/gripm-domain.md`, `.agents/rules/security.md`, `.agents/rules/backlog-dogfooding.md`, `.agents/rules/codebase-navigation.md`).
- **In-Scope:**
  - Actualizar `devDependencies["@gripm/playbook"]` a `^3.0.0` en `package.json` y regenerar `package-lock.json`.
  - Ejecutar `npm run playbook:sync` para actualizar `.gripm/playbook-lock.json`, `.agents/TEAM_PLAYBOOK.md`, `.agents/STATE_MACHINE.md`, `.agents/rules/git-workflow.md`, todas las skills de rol de Playbook (incluyendo `release-management`) y templates gobernados por Playbook 3.0.0.
  - Auditar y depurar archivos obsoletos, huerfanos o duplicados de Playbook v2.x en `.agents/`, `templates/`, `scripts/` y `package.json`.
  - Alinear `.github/workflows/ci.yml`, `package.json`, `.gripm/.uxaudit.json` y `.gripm/audit-ux-baseline.json` con los breaking changes de v3.0.0 (`audit-ux --profile all` en CI para conservar cobertura v2.x; saneamiento de entradas obsoletas del baseline tras fixes de `UX-010`/`UX-016`).
  - Verificar que el tarball de `@gripm/board` (`npm run publish:check`) excluya todos los artefactos de dogfooding de Playbook 3.0.0 y preserve `.agents/skills/gripm/`.
- **Out-of-Scope:**
  - Implementar Modo Zero-Ceremony en `gripm init` (cubierto en `DEV-373`).
  - Refactorizar `App.tsx` o sanear toda la deuda historica de `audit-ux-baseline` (cubierto en `DEV-315` / `DEV-365`).
  - Modificar `@gripm/playbook` upstream.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `package.json` y `package-lock.json` actualizados a `@gripm/playbook@^3.0.0`, y `.gripm/playbook-lock.json` sincronizado a `3.0.0` sin drift (`npm run playbook:check` en verde).
- [x] #2 Artefactos sincronizados de `.agents/` (`TEAM_PLAYBOOK.md`, `STATE_MACHINE.md`, `rules/git-workflow.md`, skills de rol incluida `release-management`, y templates) actualizados a Playbook 3.0.0 y depurados de copias obsoletas, duplicados o archivos huerfanos de v2.x (preservando intacta `.agents/skills/gripm/`).
- [x] #3 Scripts de `package.json`, `.github/workflows/ci.yml`, `.gripm/.uxaudit.json` y `.gripm/audit-ux-baseline.json` alineados con los breaking changes de Playbook 3.0.0 (perfiles de `audit-ux` en CI sin perdida de cobertura respecto a v2.x, y limpieza de entradas obsoletas del baseline tras fixes de `UX-010`/`UX-016`).
- [x] #4 Superficie de distribucion de `@gripm/board` verificada sin fugas de archivos de Playbook 3.0.0 (`npm run publish:check` en verde) y compatibilidad con `gripm --init` verificada.
- [x] #5 Piramide de Verificacion completa en verde (`npx tsc --noEmit`, `npm test`, `npm run audit:ux:strict`, `npm run backlog:check`, `npm run publish:check`, `npm run build`, `npm run validate`).
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Actualizar `@gripm/playbook` a `^3.0.0` en `package.json` y ejecutar `npm install`.
2. Revisar `.gripm/playbook-lock.json` (incluyendo `release-management` y selecciones activas) y ejecutar `npm run playbook:sync`.
3. Auditar `.agents/`, `templates/`, `scripts/` y `package.json` para depurar artefactos duplicados, huerfanos o referencias desactualizadas de v2.x (sin tocar `.agents/skills/gripm/`).
4. Alinear `audit:ux` en `package.json`, `.github/workflows/ci.yml`, `.gripm/.uxaudit.json` y `.gripm/audit-ux-baseline.json` con los perfiles de v3.0.0.
5. Ejecutar la Piramide de Verificacion completa (`tsc`, `npm test`, `audit:ux:strict`, `playbook:check`, `backlog:check`, `publish:check`, `build`, `validate`).
<!-- SECTION:PLAN:END -->
