---
id: DEV-407
title: "Elevar health score propio de gripm de 32/100 a >= 85/100"
status: done
releasedAt: "v1.13.0"
created_date: '2026-12-14'
updated_date: '2026-12-20'
labels: ["health", "tech-debt", "modularity", "quality"]
dependencies: []
priority: high
type: refactor
claimed_by: 'antigravity:a8d54622-4176-4852-9f11-84699b1c4764'
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Elevar el puntaje de salud estática del propio repositorio `@gripm/board` desde `32/100` hasta el estándar de producción (`>= 85/100`) eliminando las tres causas mecánicas de penalización sin alterar el comportamiento funcional ni perder cobertura de pruebas:

1. Eliminar las 6 supresiones `eslint-disable` en `src/types/gripm-playbook.ts` reemplazando `any` por tipos estructurales estrictos.
2. Dividir los 2 archivos de pruebas que superan el techo de 1000 LOC (`scripts/test-parser-roundtrip.js` y `scripts/verify-integration.js`) en módulos coesivos `< 600` LOC preservando el 100% de las aserciones.
3. Limpiar los 4 marcadores de deuda detectados en `scripts/import-docs.js` y en los fixtures sintéticos de `scripts/test-init-suite.js`.

**Alcance negativo (out of scope):**
- Refactorizar los warnings de archivos entre 500 y 999 LOC (se mantiene el límite de `-15` pts -> score objetivo `85/100`).
- Cambios en `@gripm/playbook`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] `src/types/gripm-playbook.ts` declara tipos estrictos sin `any` ni comentarios `eslint-disable` (0 supresiones en todo el repositorio).
- [x] Ningún archivo del repositorio supera 1000 LOC (`scripts/test-parser-roundtrip.js` y `scripts/verify-integration.js` modularizados preservando todas sus pruebas).
- [x] 0 marcadores `TODO`/`FIXME`/`BUG` detectados en `audit-repo`.
- [x] `audit-repo` reporta un Health Score `>= 85/100` y pasan `npx tsc --noEmit`, `npm test`, `npm run build` y `node scripts/verify-changes.js --all`.
<!-- AC:END -->
