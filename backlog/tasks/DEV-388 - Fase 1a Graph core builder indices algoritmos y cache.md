---
id: DEV-388
title: "Fase 1a: Graph core con builder determinístico, índices y algoritmos"
status: draft
created_date: '2026-11-27'
updated_date: '2026-11-27'
labels:
  - "graph"
  - "algorithms"
  - "performance"
dependencies:
  - "DEV-387"
parent: "DEV-386"
priority: high
type: feature
estimate: 5
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
Con el contrato de DEV-387 fijado, falta el motor que materialice el grafo. Hoy no existe una estructura consultable: cada consumidor recorre los arreglos de tareas y resuelve relaciones a mano. `gripm_list_tasks` devuelve listas planas y el agente no puede pedir "los dependientes transitivos de DEV-123" ni "la cadena más larga hacia el release 1.13.0" sin leer cientos de tareas.

El volumen actual no justifica una base de datos de grafos: 382 nodos de tarea y 121 aristas de dependencia. Un builder en memoria con índices de adyacencia y algoritmos lineales es suficiente, cabe en menos de 1 MB y se reconstruye en decenas de milisegundos.

### Deliverables
1. `scripts/graph/types.js`: contratos JSDoc de `GraphNode`, `GraphEdge`, `Graph`, `GraphIndex`, `NodeId`, `EdgeType`.
2. `scripts/graph/buildGraph.js`: builder puro y determinístico desde tareas, releases, sprints, ADRs y skills.
3. `scripts/graph/index.js`: índices de adyacencia directa e inversa, por tipo de arista y por tipo de nodo.
4. `scripts/graph/algorithms.js`: ciclos, orden topológico, reachability, dependencias y dependientes transitivos, cadena más larga, ruta crítica, camino más corto y componentes conexas.
5. `scripts/graph/fingerprint.js`: huella de invalidación por mtime y tamaño de las fuentes.
6. `server/services/graphService.ts`: wrapper de servidor con cache por proyecto, siguiendo el patrón de `server/services/taskCache.ts`.
7. `scripts/test-graph-core.js`: tests de determinismo, algoritmos, paridad y performance, registrado en `scripts/run-tests.js`.

### Modelo de ejecución
```text
backlog/tasks/*.md ----\
backlog/releases.json ---\
backlog/sprints.json -----> buildGraph(input) --> Graph { nodes, edges, index, unresolvedRefs }
docs/adr/*.md ------------/                              |
.agents/skills/*/SKILL.md/                               +--> algorithms (O(V+E))
                                                         +--> invariants (DEV-389)
                                                         +--> CLI / MCP / API (DEV-389 a DEV-391)
```

### Decisiones de diseño
- **Determinismo total:** nodos ordenados por ID canónico y aristas ordenadas por `(from, type, to)`. Dos ejecuciones con la misma entrada producen exactamente el mismo JSON.
- **Sin pérdida silenciosa:** una referencia que no resuelve no se descarta. Se agrega a `unresolvedRefs` con origen, destino y tipo, para que DEV-389 la convierta en hallazgo I2.
- **Dirección canónica de bloqueo:** `blocks` se normaliza como `blocker -> blocked`, sin importar si el dato vino de `blocks` o de `blocked_by`. `depends_on` se mantiene como `task -> dependency`, porque expresa dependencia funcional y no bloqueo duro.
- **Simetría de `related_to`:** se materializa una sola arista canónica ordenada por ID para evitar duplicados y doble conteo.
- **Sin dependencias nuevas:** `Map`, `Set`, arreglos y `node:crypto` para la huella. Nada de librerías de grafos.

### Bounded Scope & Decisions (Gate R1)
- **In-Scope:**
  - Builder, índices, algoritmos y cache.
  - Tests unitarios sobre fixtures de DEV-387 y sobre el backlog real.
  - Presupuesto de performance medido, no estimado.
- **Out-of-Scope:**
  - Evaluación de invariantes y health report (DEV-389).
  - Herramientas MCP (DEV-390), API y UI (DEV-391).
  - Import graph de código (DEV-393).
  - PageRank, community detection o embeddings. No hay caso de uso que los justifique todavía.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 `scripts/graph/buildGraph.js` exporta `buildGraph(input)` y dos ejecuciones sobre la misma entrada producen un JSON byte a byte idéntico, con nodos ordenados por ID y aristas ordenadas por `(from, type, to)`
- [ ] #2 Los tipos de nodo y arista del builder coinciden exactamente con los documentados en `docs/GRAPH.md`, y cualquier relación desconocida o no resuelta se expone en `unresolvedRefs` en lugar de descartarse
- [ ] #3 `scripts/graph/algorithms.js` implementa y testea `detectCycles` (SCC de Tarjan), `topologicalSort` (Kahn, devuelve `null` ante ciclo), `reachable`, `transitiveDependencies`, `transitiveDependents`, `longestPath`, `criticalPath`, `shortestPath` y `connectedComponents`
- [ ] #4 `transitiveDependencies` produce el mismo conjunto que `collectTransitiveDependencies` de `@gripm/playbook` sobre el backlog real, verificado por un test de paridad
- [ ] #5 `server/services/graphService.ts` cachea el grafo por proyecto con una huella de mtime y tamaño, y un test que modifica un fixture fuerza la reconstrucción y devuelve el grafo actualizado
- [ ] #6 Sobre el backlog real el builder reporta 0 ciclos y 0 referencias colgantes, y el conteo de aristas coincide con la suma de relaciones parseadas, sin valores hardcodeados de 382 o 121
- [ ] #7 El presupuesto de performance se cumple y se mide en el test: menos de 200 ms para el backlog real y menos de 1 s para un grafo sintético de 5.000 nodos y 10.000 aristas
- [ ] #8 Todos los archivos de `scripts/graph/` declaran `// @ts-check` y `npx tsc --noEmit` reporta 0 errores
- [ ] #9 `package.json` no incorpora dependencias de runtime nuevas y `npm run publish:check` pasa
- [ ] #10 `scripts/test-graph-core.js` está registrado en `STEPS` de `scripts/run-tests.js` y `npm test` lo ejecuta en verde
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. **Tipos y contratos.**
   - Crear `scripts/graph/types.js` con definiciones JSDoc: `GraphNode = { id, type, label, status?, meta }`, `GraphEdge = { from, to, type, weight?, meta? }`, `Graph = { nodes, edges, index, unresolvedRefs, fingerprint }`.
   - Documentar que `meta` nunca contiene rutas absolutas ni identidades de actores por defecto.

2. **Builder.**
   - Crear `scripts/graph/buildGraph.js` con `buildGraph({ tasks, releases, sprints, adrs, skills, project })`.
   - Crear nodos `task:` desde cada tarea parseada, `ac:` desde sus criterios, `release:`, `sprint:`, `adr:`, `skill:`.
   - Crear aristas `part_of`, `parent_of`, `depends_on`, `blocks`, `related_to`, `has_ac`, `assigned_to`, `in_sprint`, `shipped_in`, `targets`, `in_module`, `has_label`, `governed_by`, `documents`.
   - Resolver `shipped_in` contra `backlog/releases.json.itemCodes` además del campo `release` de la tarea.
   - Aplicar `canonicalReleaseId`, `canonicalSprintId` y `canonicalTaskId` de DEV-387 en el boundary.
   - Registrar referencias no resueltas en `unresolvedRefs`.

3. **Índices.**
   - Crear `scripts/graph/index.js` con `buildIndex(nodes, edges)`.
   - Estructuras: `out: Map<NodeId, GraphEdge[]>`, `in: Map<NodeId, GraphEdge[]>`, `byType: Map<EdgeType, GraphEdge[]>`, `nodesByType: Map<string, GraphNode[]>`.

4. **Algoritmos.**
   - Crear `scripts/graph/algorithms.js`.
   - `detectCycles`: Tarjan SCC sobre `depends_on` y `blocks`, devolviendo componentes de tamaño mayor a uno y auto-loops.
   - `topologicalSort`: Kahn sobre `depends_on`, devolviendo `null` si queda un remanente.
   - `reachable`, `transitiveDependencies`, `transitiveDependents`: BFS con conjunto visitado.
   - `longestPath`: programación dinámica sobre el orden topológico.
   - `criticalPath`: camino más largo entre un nodo raíz y un release objetivo.
   - `shortestPath`: BFS no ponderado.
   - `connectedComponents`: unión de aristas no dirigidas.

5. **Huella y cache.**
   - Crear `scripts/graph/fingerprint.js` con `computeFingerprint(paths)` usando `node:fs` y `node:crypto`.
   - Crear `server/services/graphService.ts` con `getGraph(project)`, `invalidate(projectId)` y `getImpact(project, node, options)`.
   - Reutilizar el patrón de invalidación de `server/services/taskCache.ts`.

6. **Tests.**
   - Crear `scripts/test-graph-core.js` con `node:assert`.
   - Cubrir: determinismo, cada algoritmo sobre `scripts/fixtures/graph/`, paridad con Playbook, invalidación de cache y presupuesto de performance.
   - Generar el grafo sintético de 5.000 nodos en memoria dentro del test, sin escribir archivos.
   - Registrar el paso `graph-core` en `scripts/run-tests.js`.

7. **Verificación.**
   - Ejecutar `npx tsc --noEmit`, `npm test` y `npm run backlog:check`.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- **Complejidad:** todas las operaciones son O(V+E). Para 382 nodos y 121 aristas el costo es despreciable. El presupuesto de 200 ms incluye lectura y parseo de los 382 archivos; si el parseo domina, se reutiliza el cache de `server/services/taskCache.ts`.
- **No hardcodear el baseline:** los tests no deben afirmar "382 tareas" ni "121 aristas". Deben afirmar invariantes (0 ciclos, 0 colgantes) y relaciones (conteo de aristas igual a la suma de relaciones parseadas). El backlog crece todos los días.
- **`shipped_in` es derivado:** el campo `release` de la tarea es una intención; `releases.json.itemCodes` es la verdad de envío. El builder debe exponer ambos y marcar la discrepancia.
- **Sin `related_to` todavía:** hoy hay 0 usos. El builder lo soporta desde el día uno para que DEV-391 y DEV-393 puedan empezar a usarlo sin migración.
- **Riesgo residual:** los algoritmos de ruta crítica dependen de que el grafo de dependencias sea un DAG. Si DEV-389 detecta un ciclo, la ruta crítica debe degradar a `null` con un motivo explícito, nunca a un resultado arbitrario.
<!-- SECTION:NOTES:END -->
