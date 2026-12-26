---
id: DEV-418
title: "Modo Simulate Agent Run en gripm.vercel.app (demo interactiva client-side)"
status: ideas
created_date: '2026-12-24'
updated_date: '2026-12-24'
labels:
  - "demo"
  - "onboarding"
  - "ux"
  - "adoption"
dependencies: []
priority: medium
type: feature
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
Hoy el sandbox `gripm.vercel.app` muestra un tablero estatico con datos de ejemplo. Un Tech Lead que entra durante 15 segundos puede interpretarlo como otro Kanban en Markdown, sin percibir el diferencial central de Gripm: compuertas mecanicas que frenan mentiras de estado, evidencia de review y el limite `"Agents ship to ready; humans ship to done"`.

### Exploratory Scope & Architecture Sketch
- **Inspiracion:** Patrones de demo interactiva estilo Dojo (`ag-ui-protocol/ag-ui`), 100% client-side, deterministico, sin backend ni LLM.
- **Flujo guiado (~20s) opt-in en modo demo:**
  1. Un agente simulado toma una tarjeta de ejemplo (`draft` -> `doing`) y muestra progreso paso a paso.
  2. Intenta promover a `ready` con un criterio de aceptacion sin tildar -> la compuerta mecanica bloquea la transicion y muestra el motivo exacto.
  3. Completa el criterio, adjunta evidencia verificable y pasa a `review`.
  4. Invita al visitante a aprobar en 1 click (`review` -> `ready`) y empaquetarla en un release (`ready` -> `done`).
- **Nota:** Registrado en `ideas` pendiente de refinamiento (Gate R1). Priorizado despues de Wave 2 (`gripm-action`) y Wave 3 (`DEV-371`).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 El modo demo (`gripm.vercel.app`) expone un boton opt-in "Simulate Agent Run" que ejecuta un recorrido deterministico client-side sin afectar repositorios locales.
- [ ] #2 La simulacion demuestra visiblemente el bloqueo mecanico ante un AC incompleto, la transicion a `review` con evidencia y el handoff humano `review` -> `ready` -> `done`.
- [ ] #3 La simulacion se puede pausar, reiniciar o cerrar en cualquier momento sin degradar el tablero demo ni requerir red externa.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Definir la maquina de estados deterministica del recorrido simulado (solo activa en modo demo).
2. Integrar el controlador visual sobre las tarjetas y el panel de review existentes sin duplicar componentes.
3. Validar con `tsc --noEmit`, `npm test` y `npm run build`.
<!-- SECTION:PLAN:END -->
