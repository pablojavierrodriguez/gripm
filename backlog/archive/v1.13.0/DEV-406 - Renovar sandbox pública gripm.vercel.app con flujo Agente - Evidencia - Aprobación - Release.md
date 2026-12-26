---
id: DEV-406
title: "Renovar sandbox pública gripm.vercel.app con flujo Agente -> Evidencia -> Aprobación -> Release"
status: done
releasedAt: "v1.13.0"
created_date: '2026-12-14'
updated_date: '2026-12-20'
labels: ["phase-3", "sandbox", "demo", "evidence", "release"]
dependencies: ["DEV-404", "DEV-405"]
priority: high
type: feature
claimed_by: 'antigravity:a8d54622-4176-4852-9f11-84699b1c4764'
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Como tercer slice vertical de la Fase 3 en `@gripm/board`, renovar la sandbox pública (`gripm.vercel.app`) para que en el primer clic un visitante recorra el flujo diferencial completo de Gripm: *Tarjeta ejecutada por agente -> Evidencia (`git diff` + `gate-qa` verde + `audit-ux` atrapando un bug mobile + ACs ejecutables) -> Contexto vivo (`DOMAIN.md`/ADRs) -> Aprobación humana -> Release*.

**Decisiones aprobadas por PO (Gate R1):**
- Enriquecer `src/data/demo-backlog.json` y modularizar fixtures de evidencia/contexto en `src/data/sandboxFixtures.ts` (evitando inflar `src/data/sandbox.ts`).
- Permitir ejecutar interactivamente en la sandbox los gates simulados, ACs ejecutables, copia de resumen de PR, lectura/scaffold de contexto de producto y transición `review -> ready -> Release`, preservando `resetSandbox()`.
- Mantener comandos de ejemplo compatibles con `@gripm/playbook@3.0.0` sin prometer comandos exclusivos de v4.

**Alcance negativo (out of scope):**
- Despliegue real a Vercel (se hace desde `main` al cortar release).
- Cambios en `@gripm/playbook`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] `src/data/demo-backlog.json` y `src/data/sandboxFixtures.ts` presentan el escenario completo *Agente -> Evidencia -> Aprobación humana -> Release* con al menos una tarjeta en `review` (`claimed_by` de agente, ACs ejecutables, diff simulado, `gate-qa` verde y `audit-ux` reportando un hallazgo mobile accionable) y tarjetas listas para empaquetar en Release.
- [x] `src/data/sandbox.ts` implementa en memoria `fetchTaskEvidence`, `runTaskEvidenceGate`, `runAcCheck`, `fetchProductContext`, `scaffoldDomainMd`, `fetchGithubBridgeStatus` y `fetchPrEvidenceSummary` de forma interactiva y reversible con `resetSandbox()`.
- [x] La verificación de sandbox (`scripts/verify-sandbox.js`) y `npm test` validan el nuevo flujo interactivo de evidencia, contexto de producto, resumen de PR y aprobación -> release sin regresiones ni errores de build.
<!-- AC:END -->
