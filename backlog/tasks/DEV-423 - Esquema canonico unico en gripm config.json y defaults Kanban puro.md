---
id: DEV-423
title: "Esquema canonico unico en .gripm/config.json eliminando flags duplicados y limpiando defaults Kanban puro"
status: done
releasedAt: "v1.15.0"
claimed_by: "antigravity:35bf2ca6-601a-4b85-9298-23f9fac351c5"
created_date: '2026-12-24'
updated_date: '2026-12-26'
labels:
  - "config"
  - "kanban"
  - "onboarding"
  - "dx"
dependencies: []
priority: high
type: bug
milestone: "1.15.0"
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
El esquema generado en `.gripm/config.json` por `gripm --init` presenta campos duplicados o contradictorios en proyectos reales:
- `language: "es"` junto a `locale: "en"`.
- `enabledTabs.release: true` junto a `modules.release: false`.
- `visibleCardMetadata.sprint: true` incluso cuando `methodology: "kanban"`.

### Bounded Scope (Draft)
- Definir una unica fuente de verdad para cada preferencia en `.gripm/config.json` (`locale`, `modules.*`, `visibleCardMetadata.*`) y normalizar la lectura retrocompatible de claves legadas (`language`, `enabledTabs.*`).
- Asegurar que `gripm --init` con `methodology: "kanban"` (o preset Lite/Solo) genere un `.gripm/config.json` coherente sin claves duplicadas y con `visibleCardMetadata.sprint: false`.
- Agregar tests unitarios de esquema/normalizacion de configuracion.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `gripm --init` genera `.gripm/config.json` sin campos duplicados ni contradictorios (`locale` canonico, `modules` alineado con tabs, y `visibleCardMetadata.sprint: false` cuando `methodology: "kanban"`).
- [x] #2 La lectura de configuracion mantiene retrocompatibilidad limpia con repositorios existentes que tengan claves legadas (`language`, `enabledTabs`).
- [x] #3 Tests unitarios de configuracion e inicializacion pasan con codigo 0 en la Piramide de Verificacion.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Auditar todos los puntos de lectura/escritura de `.gripm/config.json` en `scripts/initScaffold.js`, `server/` y `src/`.
2. Consolidar esquema canonico + normalizador retrocompatible.
3. Ajustar defaults de `methodology: "kanban"` y agregar tests de contrato.
<!-- SECTION:PLAN:END -->
