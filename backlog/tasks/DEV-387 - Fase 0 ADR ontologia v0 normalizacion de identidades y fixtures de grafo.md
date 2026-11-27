---
id: DEV-387
title: "Fase 0: ADR, ontología v0, normalización de identidades y fixtures de grafo"
status: draft
created_date: '2026-11-27'
updated_date: '2026-11-27'
labels:
  - "graph"
  - "ontology"
  - "adr"
  - "data-quality"
dependencies: []
parent: "DEV-386"
priority: high
type: feature
estimate: 3
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
Antes de escribir algoritmos hay que fijar el contrato. Hoy Gripm no tiene una definición canónica de qué es un nodo, qué es una arista, cómo se normaliza una identidad ni qué invariantes debe cumplir el grafo. Sin ese contrato, cada consumidor (CLI, MCP, API, Cockpit) inventaría su propio vocabulario y el grafo se convertiría en una segunda fuente de verdad de facto.

Además existe deuda real de identidades que un grafo ingenuo reportaría como falsos colgantes:

| Clase de drift | Evidencia medida (2026-11-27) |
| :--- | :--- |
| Release con prefijo `v` | 18 referencias: `v1.1.0` x4, `v1.2.0` x7, `v1.3.0` x7, frente a versiones sin prefijo en `backlog/releases.json` |
| Release inexistente | 6 referencias: `0.3.1` x3, `0.3.2` x2, `0.3.3` x1 |
| Release vacío o malformado | 5 casos: `release: ""` y `release: "` |
| Sprint vacío o malformado | 4 casos: `sprint: ""` x3, `sprint: ''` x1 |
| `done` sin `release` declarado | 188 de 331 tareas `done` |

La última fila no es un defecto: `backlog/releases.json.itemCodes` es la fuente autoritativa de envío. El contrato debe decirlo explícitamente para no generar 188 falsos positivos.

### Deliverables
1. **ADR 0007** en `docs/adr/0007-grafo-de-conocimiento-derivado.md` que fija: proyección derivada, Markdown canónico, sin graph DB, sin RDF/OWL en runtime, export JSON-LD opt-in, invariantes inspirados en SHACL.
2. **Ontología v0** en `docs/GRAPH.md` con 14 tipos de nodo, 18 tipos de arista, reglas de identidad y 12 invariantes con severidad.
3. **Normalizador de identidades** en `scripts/graph/identity.js` con JSDoc y `// @ts-check`.
4. **Especificación machine-readable de invariantes** en `scripts/graph/invariantsSpec.js` (solo datos: id, severidad, descripción, alcance). La evaluación se implementa en DEV-389.
5. **Fixtures de validación** en `scripts/fixtures/graph/` con siete escenarios y `expected.json` por escenario.
6. **Test estructural** en `scripts/test-graph-identity.js` registrado en `scripts/run-tests.js`.
7. **Sección corta** en `docs/ARCHITECTURE.md` que enlaza ADR 0007 y `docs/GRAPH.md`.

### Ontología v0: nodos (14)
`Project`, `Task`, `AcceptanceCriterion`, `Sprint`, `Release`, `Milestone`, `Module`, `File`, `Label`, `Actor`, `Skill`, `Gate`, `ADR`, `Evidence`.

IDs canónicos con prefijo de tipo: `task:DEV-123`, `ac:DEV-123#1`, `release:1.13.0`, `sprint:sprint-8`, `adr:0007`, `file:src/App.tsx`, `module:timeline`, `actor:human:pablo`.

### Ontología v0: aristas (18)
`part_of`, `parent_of`, `depends_on`, `blocks`, `related_to`, `has_ac`, `assigned_to`, `in_sprint`, `shipped_in`, `targets`, `in_module`, `touches`, `has_label`, `governed_by`, `documents`, `supersedes`, `imports`, `verified_by`.

### Invariantes v0 (12)
| ID | Severidad | Regla |
| :--- | :--- | :--- |
| I1 | error | `depends_on` es acíclico |
| I2 | error | Toda referencia resuelve a un nodo existente |
| I3 | warn | `status=done` implica dependencias en `done` |
| I4 | warn | `status=done` implica aparición en un release `released` de `releases.json` |
| I5 | error | `status=ready` implica todos los ACs tildados |
| I6 | error | `status=blocked` implica `blocked_reason` no vacío |
| I7 | error | `status=dismissed` implica `dismissed_reason` no vacío |
| I8 | error | Release `released` implica todos sus `itemCodes` en `done` |
| I9 | error | Ninguna arista cruza proyectos distintos |
| I10 | warn | Ningún AC tildado en tarea `draft` o `doing` |
| I11 | error | IDs de frontmatter únicos en `backlog/tasks/` |
| I12 | error | ADR `accepted` tiene decisión, fecha y `supersedes` válido |

### Bounded Scope & Decisions (Gate R1)
- **In-Scope:**
  - Documentar la ontología y los invariantes.
  - Implementar canonicalización de identidades sin reescribir los datos fuente.
  - Crear fixtures sintéticos que cubran cada clase de defecto.
  - Definir el contrato de severidad: `error` bloquea, `warn` reporta.
- **Out-of-Scope:**
  - Implementar el builder, los algoritmos o la evaluación de invariantes (DEV-388 y DEV-389).
  - Reescribir las 29 referencias de release con drift en los archivos de tarea. La normalización ocurre en el boundary del grafo; un saneamiento de datos, si el PO lo aprueba, va en una tarea separada.
  - Introducir SHACL, JSON-LD o cualquier serialización RDF en runtime.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 `docs/adr/0007-grafo-de-conocimiento-derivado.md` existe, sigue la estructura de `docs/adr/0000-plantilla.md`, está indexado en `docs/adr/README.md` y registra decisión, contexto, alternativas rechazadas (RDF/OWL runtime, graph DB, segunda fuente de verdad) y consecuencias
- [ ] #2 `docs/GRAPH.md` documenta los 14 tipos de nodo, los 18 tipos de arista, las reglas de identidad canónica y los 12 invariantes con su severidad, y `docs/ARCHITECTURE.md` enlaza ambos documentos
- [ ] #3 `scripts/graph/identity.js` declara `// @ts-check`, exporta `canonicalTaskId`, `canonicalReleaseId`, `canonicalSprintId`, `canonicalModuleId` y `toNodeId`, y sus tests cubren al menos: `v1.3.0` a `1.3.0`, `1.3.0` a `1.3.0`, `""` a `null`, `"` a `null`, `0.3.1` preservado como no resuelto, `dev-7` a `DEV-007` y `sin sprint` a `null`
- [ ] #4 `scripts/graph/invariantsSpec.js` expone las 12 invariantes como datos con `id`, `severity`, `description` y `scope`, sin lógica de evaluación, y un test verifica que no haya IDs ni severidades duplicadas o inválidas
- [ ] #5 `scripts/fixtures/graph/` contiene los siete escenarios `clean`, `cycle`, `dangling`, `release-drift`, `done-without-release`, `ready-unchecked-ac` y `duplicate-id`, cada uno con `tasks/`, `releases.json`, `sprints.json` y `expected.json`; un test estructural verifica que cada escenario parsea y que cada `expected.json` referencia solo IDs de invariantes existentes en `invariantsSpec.js`
- [ ] #6 `scripts/test-graph-identity.js` está registrado en el arreglo `STEPS` de `scripts/run-tests.js` y `npm test` lo ejecuta y lo reporta en verde
- [ ] #7 `npx tsc --noEmit` reporta 0 errores con los nuevos archivos `.js` bajo `@ts-check`
- [ ] #8 `package.json` no incorpora dependencias de runtime nuevas y `npm run publish:check` pasa sin incluir `scripts/fixtures/` ni artefactos de export en el tarball
- [ ] #9 `npm run backlog:sync` y `npm run backlog:check` pasan con código 0
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. **ADR 0007.**
   - Crear `docs/adr/0007-grafo-de-conocimiento-derivado.md` siguiendo `docs/adr/0000-plantilla.md`.
   - Estado `Aceptado`, fecha `2026-11-27`.
   - Decisión: proyección derivada en memoria, Markdown como fuente de verdad, sin graph DB ni RDF en runtime, export JSON-LD opt-in, invariantes inspirados en SHACL.
   - Alternativas rechazadas: Kùzu/Oxigraph embebidos (binarios nativos y peso de paquete), Neo4j (viola local-first), RDF/OWL con reasoner (complejidad desproporcionada para 382 nodos), grafo persistido como canónico (segunda fuente de verdad).
   - Consecuencias: rebuild determinístico, cache por mtime o hash, costo O(V+E) por consulta.
   - Indexar en `docs/adr/README.md`.

2. **Ontología v0.**
   - Crear `docs/GRAPH.md` con las secciones: propósito, modelo de nodos, modelo de aristas, reglas de identidad, invariantes, ciclo de vida de la proyección, formatos de export previstos.
   - Incluir una tabla de origen por nodo: `Task` desde `backlog/tasks/*.md`, `Release` desde `backlog/releases.json`, `Sprint` desde `backlog/sprints.json`, `ADR` desde `docs/adr/*.md`, `Skill` desde `.agents/skills/*/SKILL.md`, `File` desde el árbol de código.
   - Documentar que `blocks` y `blocked_by` son la misma arista vista desde extremos opuestos y que `related_to` es simétrica.

3. **Normalizador de identidades.**
   - Crear `scripts/graph/identity.js` como ESM puro, sin dependencias, con `// @ts-check` y tipos JSDoc.
   - `canonicalTaskId(raw)`: trim, prefijo en mayúsculas, padding numérico a tres dígitos (`dev-7` a `DEV-007`). No inventa IDs.
   - `canonicalReleaseId(raw)`: trim, quita prefijo `v` o `V`, colapsa vacíos y comillas sueltas a `null`, preserva versiones desconocidas tal cual para que I2 las reporte.
   - `canonicalSprintId(raw)`: trim, colapsa `""`, `"`, `backlog-futuro`, `sin sprint`, `sin-sprint`, `none` y `null` a `null`.
   - `canonicalModuleId(raw)`: trim y minúsculas para matching, preservando el valor de display en un campo aparte.
   - `toNodeId(type, raw)`: compone el ID con prefijo de tipo y aplica el normalizador correspondiente.

4. **Especificación de invariantes.**
   - Crear `scripts/graph/invariantsSpec.js` con un arreglo congelado de 12 objetos `{ id, severity, description, scope }`.
   - No importar nada del builder ni del parser. Es contrato de datos, no motor.

5. **Fixtures.**
   - Crear `scripts/fixtures/graph/<escenario>/` con `tasks/*.md`, `releases.json`, `sprints.json` y `expected.json`.
   - `clean`: backlog mínimo sano, sin hallazgos.
   - `cycle`: `DEV-001` depende de `DEV-002`, `DEV-002` de `DEV-003`, `DEV-003` de `DEV-001`.
   - `dangling`: dependencia a `DEV-999` y `parent` a `DEV-998`.
   - `release-drift`: `v1.3.0` frente a `1.3.0` en `releases.json`, más `0.3.1` inexistente y `release: ""`.
   - `done-without-release`: tarea `done` ausente de todos los `itemCodes`.
   - `ready-unchecked-ac`: tarea `ready` con un AC sin tildar.
   - `duplicate-id`: dos archivos con el mismo `id` de frontmatter.
   - Cada `expected.json` declara `{ "findings": [{ "invariant": "I1", "severity": "error", "nodes": ["task:DEV-001"] }] }`.

6. **Test estructural.**
   - Crear `scripts/test-graph-identity.js` con aserciones de canonicalización y de integridad de fixtures.
   - Registrar el paso `graph-identity` en `STEPS` de `scripts/run-tests.js`, después de `parser` y antes de `integration`.

7. **Documentación de arquitectura.**
   - Añadir en `docs/ARCHITECTURE.md` una subsección "Knowledge Graph Projection" con el diagrama de flujo Markdown a builder a consumidores y enlaces a ADR 0007 y `docs/GRAPH.md`.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- **No tocar datos fuente:** la canonicalización es una función pura en el boundary. Si el PO decide sanear las 29 referencias con drift, se hace en una tarea aparte con su propio AC y su propio diff.
- **`0.3.1`, `0.3.2` y `0.3.3` no se inventan:** se preservan y se reportan como referencias no resueltas (I2). Inventar un release para satisfacer el validador sería exactamente el tipo de falsa confianza que la épica quiere evitar.
- **Severidad como contrato:** `warn` no es un error disfrazado. El gate pre-commit de DEV-389 bloquea solo `error`; `--strict` promueve `warn` para auditorías.
- **Compatibilidad Node 20:** el núcleo se escribe en ESM JavaScript con `// @ts-check` para que el pre-commit pueda ejecutarlo sin loader de TypeScript. `tsc` lo valida gracias a `allowJs`.
- **Riesgo residual:** la ontología v0 puede quedarse corta. Cada nodo o arista nuevo deberá justificar un caso de uso y, si aplica, un invariante. No se agregan tipos "por si acaso".
<!-- SECTION:NOTES:END -->
