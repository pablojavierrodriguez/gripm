---
id: DEV-386
title: "Épica: Grafo de conocimiento derivado y topología de proyecto en Gripm"
status: draft
created_date: '2026-11-27'
updated_date: '2026-11-27'
labels:
  - "graph"
  - "knowledge-graph"
  - "ontology"
  - "mcp"
  - "epic"
dependencies: []
priority: high
type: epic
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
Gripm ya contiene un grafo de conocimiento latente y sano, pero subexplotado: tareas, criterios de aceptación, sprints, releases, ADRs, skills, gates y archivos de código viven en Markdown y JSON sin una proyección consultable. El agente y el usuario solo pueden hacer preguntas planas (`gripm_list_tasks`), no preguntas relacionales: qué bloquea realmente un release, qué se rompe si se cambia una tarea, qué contexto mínimo necesita un agente para trabajar un ítem, o si una relación introdujo un ciclo.

Medición del estado actual al 2026-11-27 sobre `backlog/tasks/`:

| Métrica | Valor |
| :--- | :--- |
| Archivos de tarea | 382 |
| IDs de frontmatter únicos | 382 |
| Aristas `dependencies` | 121 |
| Tareas con dependencias no vacías | 82 |
| Aristas `parent` | 9 |
| Referencias colgantes (`dependencies` + `parent`) | 0 |
| Auto-dependencias | 0 |
| Ciclos detectados | 0 |
| Cadena de dependencia más larga | 5 (desde DEV-038) |
| Releases registradas | 29 (1 sin publicar: 1.13.0) |
| Sprints registrados | 9 |
| Tareas que usan `blocks`, `blocked_by` o `related_to` | 0 |

El grafo es sano en su topología dura, pero tiene deuda de normalización de identidades: 18 referencias de release con prefijo `v` (`v1.1.0` x4, `v1.2.0` x7, `v1.3.0` x7) frente a versiones sin prefijo en `backlog/releases.json`; 6 referencias a versiones inexistentes (`0.3.1` x3, `0.3.2` x2, `0.3.3` x1); y 5 valores vacíos o malformados. Además, 188 de 331 tareas `done` no declaran `release` en frontmatter, por lo que la fuente autoritativa de envío es `backlog/releases.json.itemCodes` y no el campo de la tarea.

### Thesis
Gripm no necesita OWL, un triplestore ni GraphRAG como núcleo. Necesita una **proyección de grafo derivada, tipada, validable y reconstruible**, con vocabulario alineado a estándares (SHACL, PROV-O, SKOS, JSON-LD, GQL, C4) y con Markdown como única fuente de verdad (ADR 0001). El grafo se construye en memoria desde los artefactos existentes, se consume por CLI, MCP, API y Cockpit, y nunca se escribe como canónico.

### Scope
Esta épica agrupa ocho fases de entrega:

1. **DEV-387 (Fase 0 - Fundación):** ADR 0007, ontología v0 en `docs/GRAPH.md`, normalización canónica de identidades y fixtures de validación.
2. **DEV-388 (Fase 1a - Graph core):** builder determinístico, índices de adyacencia y algoritmos (ciclos, topológico, reachability, cadena más larga, ruta crítica) en `scripts/graph/`.
3. **DEV-389 (Fase 1b - Invariantes y gate):** invariantes I1 a I12 con severidad, health report, CLI `gripm graph` y gate pre-commit no mutante.
4. **DEV-390 (Fase 1c - MCP):** cuatro herramientas MCP compactas para agentes: `query`, `impact`, `health` y `trace`.
5. **DEV-391 (Fase 2 - Cockpit):** API REST de grafo, vista interactiva con layout determinístico, panel de impacto y ruta crítica, con fallback móvil.
6. **DEV-392 (Fase 3 - Interop):** exportadores JSON-LD 1.1, shapes SHACL, Mermaid, DOT y `catalog-info.yaml` opt-in.
7. **DEV-393 (Fase 3b - Topología de código):** import graph vía TypeScript API, aristas `touches`, detección de solapamiento y DSL de C4.
8. **DEV-394 (Fase 4 - Opcional):** sugerencias semánticas opt-in, registradas como `ideas` y fuera del criterio de cierre de la épica.

### Regla de Ciclo de Vida
Como épica contenedora:
- Entra en `doing` cuando cualquiera de las tareas hijas obligatorias (`DEV-387` a `DEV-393`) inicie desarrollo activo.
- Pasa a `review` cuando las siete tareas hijas obligatorias alcancen `ready`.
- Pasa a `ready` solo tras la certificación de la Pirámide de Verificación sobre el conjunto.
- `DEV-394` no bloquea el cierre de la épica.

### Fuera de Alcance
- Adoptar un motor de base de datos de grafos (Kùzu, Oxigraph, Neo4j) como dependencia de runtime.
- Adoptar RDF/OWL como modelo operativo o ejecutar un reasoner.
- Reemplazar Markdown o `backlog/releases.json` como fuente de verdad.
- Extraer relaciones con LLM y persistirlas sin revisión humana.
- Introducir binarios nativos o dependencias de runtime nuevas en el paquete `@gripm/board`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 DEV-387 completada y certificada: ADR 0007 aceptado, ontología v0 documentada, normalización de identidades implementada y fixtures de validación verdes
- [ ] #2 DEV-388 completada y certificada: graph core determinístico con builder, índices y algoritmos, sin dependencias nuevas y con presupuesto de performance verificado
- [ ] #3 DEV-389 completada y certificada: invariantes I1 a I12 con severidad, health report y CLI `gripm graph`, con gate pre-commit no mutante que bloquea solo errores
- [ ] #4 DEV-390 completada y certificada: cuatro herramientas MCP de grafo registradas, documentadas y con `bin/gripm-mcp.js` regenerado
- [ ] #5 DEV-391 completada y certificada: API REST de grafo y vista en el Cockpit con panel de impacto, ruta crítica, feature flag y fallback móvil accesible
- [ ] #6 DEV-392 completada y certificada: exportadores JSON-LD 1.1, SHACL, Mermaid, DOT y `catalog-info.yaml` opt-in, sin datos sensibles por defecto
- [ ] #7 DEV-393 completada y certificada: import graph de código, aristas `touches`, detección de solapamiento y DSL de C4, sin dependencias de runtime nuevas
- [ ] #8 Markdown permanece como única fuente de verdad: el grafo se reconstruye de forma determinística y nunca se persiste como canónico
- [ ] #9 `package.json` no incorpora dependencias de runtime nuevas y `npm run publish:check` pasa sin fugas de datos ni artefactos generados
- [ ] #10 Pirámide de Verificación completa en verde (`npx tsc --noEmit`, `npm test`, `npm run test:linux`, `npm run backlog:sync`, `npm run backlog:check`, `npm run publish:check`, `npm run build`, `node scripts/verify-changes.js --all`)
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
### Grafo de dependencias entre tareas hijas

```text
DEV-387 (Fase 0: ADR + ontología + identidades + fixtures)
   |
   +--> DEV-388 (Fase 1a: graph core)
           |
           +--> DEV-389 (Fase 1b: invariantes + CLI + pre-commit)
           |
           +--> DEV-390 (Fase 1c: MCP)
           |
           +--> DEV-391 (Fase 2: API REST + Cockpit)  [requiere DEV-389 para health]
           |
           +--> DEV-392 (Fase 3: interop)             [requiere DEV-387 y DEV-388]
           |
           +--> DEV-393 (Fase 3b: código)             [requiere DEV-388]
           |
           +--> DEV-394 (Fase 4: ideas, opcional)
```

### Secuencia recomendada
1. **MVP de valor real:** DEV-387 + DEV-388 + DEV-389. Responde las preguntas más caras (qué bloquea un release, qué se rompe si cambio algo, qué contexto necesita un agente) sin UI ni RDF.
2. **Consumo por agentes:** DEV-390. Reduce tokens frente a listar 382 tareas.
3. **Cockpit:** DEV-391. La visualización es valiosa pero secundaria a la confiabilidad del grafo.
4. **Interop y código:** DEV-392 + DEV-393. Solo cuando el grafo ya es confiable.
5. **Semántica:** DEV-394. Solo con evidencia de que el retrieval léxico y la expansión por grafo no alcanzan.

### Decisiones de arquitectura que la épica fija
- **Proyección, no almacén:** el grafo se construye desde `backlog/tasks/*.md`, `backlog/releases.json`, `backlog/sprints.json`, `docs/adr/*.md`, `.agents/skills/*/SKILL.md` y el árbol de código. Se invalida por hash o mtime y se reconstruye completo en menos de 200 ms para el backlog actual.
- **Cero dependencias nuevas de runtime:** algoritmos propios en `scripts/graph/` sobre arrays y `Map`. Sin Kùzu, sin Oxigraph, sin Neo4j, sin `d3` en el MVP.
- **JS con JSDoc en el núcleo:** el graph core se implementa como ESM JavaScript con `// @ts-check` para poder ejecutarse en el pre-commit sobre Node 20 sin loader de TypeScript, y sigue siendo tipado por `tsc` gracias a `allowJs`.
- **Severidad explícita:** los invariantes se dividen en `error` (topología dura: ciclos, colgantes, IDs duplicados) y `warn` (deuda histórica: `done` sin release registrado, cobertura baja). El gate bloquea solo `error`; `--strict` promueve `warn`.
- **Export opt-in:** JSON-LD, SHACL, Mermaid, DOT y `catalog-info.yaml` se generan a demanda y quedan fuera de la superficie publicada en npm.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
### Anti-patrones prohibidos
- Montar un triplestore o un reasoner OWL para 382 tareas.
- Crear un lenguaje de consulta tipo Cypher o GQL para un grafo de este tamaño.
- Convertir la vista de grafo en la pestaña principal o renderizar las 382 tareas por defecto.
- Persistir el grafo como archivo canónico o como segunda fuente de verdad.
- Escribir aristas sugeridas por LLM sin aprobación humana y sin estado `proposed`.
- Bloquear commits por deuda histórica de datos en lugar de reportarla como advertencia.

### Métricas de éxito de la épica
- 0 ciclos en `depends_on`.
- 0 referencias colgantes en `depends_on`, `parent_of`, `shipped_in`, `in_sprint` y `touches`.
- 0 tareas `ready` con criterios de aceptación sin tildar.
- 100% de releases `released` con todos sus `itemCodes` en `done`.
- Build del grafo menor a 200 ms para el backlog actual y menor a 1 s para 5.000 tareas.
- Reducción medible de tokens en consultas de impacto frente a listar el backlog completo.

### Riesgos principales
- **Falsa confianza:** un grafo incompleto puede reportar "todo OK". Mitigación: publicar cobertura de relaciones y nodos huérfanos en el health report.
- **Deuda de datos:** 0 usos de `blocks`, `blocked_by` y `related_to`. Mitigación: priorizar affordances de UI y sugerencias revisables, no solo algoritmos.
- **Drift de identidades:** versiones con y sin prefijo `v`. Mitigación: canonicalización en el boundary del grafo (DEV-387) y reporte de referencias no resueltas.
- **Performance de UI:** SVG hasta aproximadamente 1.000 nodos. Mitigación: vista enfocada por defecto, clustering y canvas por encima del umbral.
<!-- SECTION:NOTES:END -->
