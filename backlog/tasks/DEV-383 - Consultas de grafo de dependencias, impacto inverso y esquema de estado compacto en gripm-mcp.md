---
id: DEV-383
title: "Consultas de grafo de dependencias, impacto inverso y esquema de estado compacto en gripm-mcp"
status: ideas
created_date: '2026-11-26'
updated_date: '2026-11-26'
labels:
  - "mcp"
  - "graph"
  - "dependencies"
  - "context"
dependencies: []
priority: medium
type: feature
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
Inspirado en el analisis comparativo con herramientas de grafos de especificacion (como SpecForge query / model): hoy gripm_list_tasks(format: 'compact') optimiza el listado plano, pero el agente aun no puede consultar directamente el grafo relacional del backlog (que tareas en draft estan realmente listas para iniciar sin dependencias transitivas abiertas, que items desbloquea completar DEV-XXX o si existe un ciclo en dependencies) ni consultar el esquema canonico de estados en una llamada ultracompacta.

### Exploratory Scope & Architecture Sketch
- **Consultas de Grafo en gripm-mcp:** Extender el motor en memoria de BacklogService para calcular sobre los archivos Markdown existentes (cero base de datos externa y cero DSL propietario):
  - `readyToStart`: tareas en `draft` cuyas `dependencies` directas y transitivas estan 100% en `ready` o `done`.
  - `impact` / `unblocks`: dado un `taskId`, devolver la tajada del grafo de tareas aguas abajo que dependen directa o transitivamente de el.
  - Deteccion determinista de ciclos y referencias inexistentes en `dependencies` (cerrando el punto a vigilar documentado en ADR-0001).
- **Esquema Compacto de Maquina de Estados:** Exponer un recurso MCP (`gripm://schema/state-machine`) o modo de consulta que entregue en menos de 25 lineas los estados canonicos, actores y guardas sin releer `STATE_MACHINE.md` completo.
- **Nota:** Registrado en `ideas` a la espera de Gate R1 y definicion de contrato MCP junto con la arquitectura de grafos de conocimiento del ecosistema.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 gripm-mcp expone consultas de grafo de tareas (cola readyToStart sin bloqueos transitivos, impacto inverso unblocks y deteccion de ciclos en dependencies) con salida compacta en tokens.
- [ ] #2 BacklogService valida integridad referencial entre dependencies / blocks y reporta referencias huerfanas o circulares sin degradar el tiempo de carga en repositorios grandes.
- [ ] #3 gripm-mcp publica un recurso o herramienta compacta con el esquema canonico de estados y transiciones validas para que los agentes consulten las reglas sin leer documentos extensos.
- [ ] #4 Se reconstruye bin/gripm-mcp.js con npm run build:bin y la suite headless de integracion MCP valida ciclos, desbloqueos transitivos y presupuesto de tokens.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Disenar en Gate R1 si las consultas de grafo se exponen como parametros de gripm_list_tasks / gripm_get_task o como una herramienta dedicada gripm_query_graph + recurso MCP de esquema.
2. Implementar resolucion de grafo dirigido en un modulo dedicado (< 300 LOC) reutilizado por BacklogService (topological sort, deteccion de ciclos Tarjan/DFS, readyToStart e impacto inverso).
3. Exponer la capacidad en scripts/mcp-server.ts y documentarla en .agents/skills/gripm/SKILL.md.
4. Recompilar bin/gripm-mcp.js y cubrir grafos aciclicos, ciclos y referencias huerfanas con tests headless.
<!-- SECTION:PLAN:END -->
