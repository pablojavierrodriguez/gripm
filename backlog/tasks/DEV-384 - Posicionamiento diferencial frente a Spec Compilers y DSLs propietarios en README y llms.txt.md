---
id: DEV-384
title: "Posicionamiento diferencial frente a Spec Compilers y DSLs propietarios en README y llms.txt"
status: ideas
created_date: '2026-11-26'
updated_date: '2026-11-26'
labels:
  - "docs"
  - "positioning"
  - "llms-txt"
  - "community"
dependencies: []
priority: low
type: feature
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
En comunidades de desarrollo con agentes estan surgiendo herramientas tipo Spec Compilers (ej. SpecForge) que parten de una critica real ('el Markdown suelto en carpetas de planning deriva respecto al codigo porque nadie lo chequea'), pero proponen reemplazar Markdown por archivos en gramaticas propietarias (.spec) y binarios cerrados. Hoy las tablas comparativas de Gripm contrastan contra Cloud Issue Trackers y Static Markdown Files, dejando sin explicitar nuestra ventaja frente a este tercer arquetipo emergente.

### Exploratory Scope & Architecture Sketch
- **Posicionamiento en Documentacion Publica (`README.md`, `README.es.md`, `llms.txt`):**
  - Incorporar el contraste frente a *Custom Spec DSLs / Compilers*: Gripm entrega rigor de compilador (gates con exit code 0, verificacion de criterios, anti-self-certification y QA ciego en contexto limpio) **conservando Markdown nativo en Git** (ADR-0001).
  - Destacar los tres pilares diferenciales: (1) cero vendor lock-in (si desinstalas Gripm, tus tareas y ADRs siguen siendo legibles en GitHub), (2) priors nativos en cualquier LLM sin gastar tokens aprendiendo gramaticas nuevas, y (3) cockpit visual humano (`localhost:4100`) integrado con `gripm-mcp`.
- **Paridad Cross-Repo:** Alinear tambien la tabla comparativa de `@gripm/playbook` (`README.md` y `llms.txt`).
- **Nota:** Registrado en `ideas` pendiente de Gate R1.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 README.md y README.es.md actualizan su tabla comparativa incorporando el contraste frente a Spec Compilers / Custom DSLs (validacion por exit codes y QA ciego sobre Markdown nativo en Git vs. lenguajes propietarios .spec con lock-in y cero priors en LLMs).
- [ ] #2 llms.txt y public/llms.txt reflejan la propuesta diferencial de Gripm (Checked Git-Native Markdown + MCP + Context Isolation) sin usar em-dash ni en-dash.
- [ ] #3 Se coordina paridad de mensaje en el README.md de @gripm/playbook manteniendo coherencia entre ambos paquetes del ecosistema.
- [ ] #4 npm run backlog:check, npm run publish:check y node scripts/verify-changes.js --all pasan con codigo 0.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Refinar el copy comparativo bilingue (EN/ES) respetando estrictamente la regla Anti-Em-Dash y el tono sobrio de ingenieria.
2. Actualizar la tabla comparativa en README.md, README.es.md, llms.txt y public/llms.txt de @gripm/board (y coordinar paridad en @gripm/playbook).
3. Ejecutar npm run backlog:check, npm run publish:check y verify-changes.js --all.
<!-- SECTION:PLAN:END -->
