---
id: DEV-421
title: "Evaluacion de Decision Queue HITL mid-flight alineada con memoria persistente DEV-371"
status: ideas
created_date: '2026-12-24'
updated_date: '2026-12-24'
labels:
  - "mcp"
  - "hitl"
  - "decisions"
  - "ux"
dependencies:
  - "DEV-371"
priority: low
type: feature
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
Gripm resuelve el Human-in-the-Loop al cierre de la implementacion (`review` -> `approve` / `request_changes` en `reviewService.ts`), pero cuando un agente encuentra una ambiguedad o trade-off durante `doing`, la pregunta queda enterrada en el historial del chat del IDE y fuera de Git.

### Exploratory Scope & Open Risks
- **Inspiracion:** Patron `INTERRUPT` de `ag-ui-protocol/ag-ui`.
- **Limitacion real de protocolo a resolver:** A diferencia de runtimes propios (LangGraph/AG-UI), en MCP sobre IDEs (Antigravity, Cursor, Claude Code) cuando un agente se frena a preguntar, su turno termina; responder desde el Cockpit no despierta automaticamente un turno dormido en el IDE.
- **Dependencia de arquitectura:** Debe evaluarse **despues** de implementar `DEV-371` y `DEV-372` (Motor y Panel de Memoria Persistente de Decisiones) para evitar duplicar donde viven las decisiones (`## Decisions` en la tarea vs. `.gripm/memory.json`).
- **Nota:** Registrado en `ideas` bloqueado conceptualmente hasta validar el uso real de `DEV-371`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 Se define un modelo de datos unico de decisiones compatible con `.gripm/memory.json` (`DEV-371`) sin duplicar fuentes de verdad.
- [ ] #2 Se resuelve o documenta con claridad la UX de reanudacion del agente en el IDE (ej. boton "Copy resume prompt" o polling/trigger soportado por el harness).
- [ ] #3 Las decisiones respondidas quedan trazables en Git y consultables via `gripm-mcp`.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Reevaluar la necesidad real una vez entregado `DEV-371` y `DEV-372` en produccion.
2. Definir si las decisiones mid-flight se almacenan como entradas enlazadas en `.gripm/memory.json` o en el `.md` de la tarea.
3. Disenar el flujo minimo de respuesta y reanudacion desde el Cockpit / MCP App.
<!-- SECTION:PLAN:END -->
