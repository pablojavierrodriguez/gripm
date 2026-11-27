---
id: DEV-390
title: "Fase 1c: Herramientas MCP de grafo para agentes"
status: draft
created_date: '2026-11-27'
updated_date: '2026-11-27'
labels:
  - "graph"
  - "mcp"
  - "context"
  - "agents"
dependencies:
  - "DEV-388"
related_to:
  - "DEV-383"
parent: "DEV-386"
priority: high
type: feature
estimate: 3
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
El agente que trabaja sobre Gripm no puede consultar el grafo. `gripm_list_tasks(format: 'compact')` optimiza el listado plano, pero para responder "qué desbloquea completar DEV-123" o "qué se rompe si cambio DEV-123" el agente debe listar cientos de tareas y reconstruir relaciones por su cuenta. Eso consume contexto, introduce errores de razonamiento y produce respuestas inconsistentes entre sesiones.

La solución no es exponer el grafo completo: es ofrecer cuatro consultas acotadas, con profundidad y límite explícitos, que devuelvan el subgrafo mínimo necesario con la razón de cada arista.

### Herramientas propuestas

#### 1. `gripm_graph_query`
Devuelve el vecindario de un nodo.
```json
{
  "repoPath": "opcional",
  "projectId": "opcional",
  "node": "DEV-123",
  "direction": "upstream | downstream | both",
  "depth": 1,
  "edgeTypes": ["depends_on", "blocks", "parent_of"],
  "limit": 50,
  "format": "compact | detailed"
}
```
Respuesta compacta: `{ root, nodes: [{ id, status, via }], truncated }`. En `detailed` agrega `title`, `type`, `priority`.

#### 2. `gripm_graph_impact`
Analiza impacto inverso: qué tareas, releases y módulos dependen de un nodo.
```json
{
  "node": "DEV-123",
  "direction": "upstream | downstream | both",
  "depth": 5,
  "includeReleases": true,
  "limit": 100
}
```
Respuesta: `{ node, upstream: { byStatus, tasks }, downstream: { byStatus, tasks }, releasesAffected, reasons }`.

#### 3. `gripm_graph_health`
Reporta la salud del grafo y el estado de un release.
```json
{
  "repoPath": "opcional",
  "projectId": "opcional",
  "release": "1.13.0",
  "includeWarnings": true
}
```
Respuesta: `{ topology, debt, coverage, releaseReadiness, findings }`.

#### 4. `gripm_graph_trace`
Traza la cadena completa de un ítem: tarea, ACs, sprint, release, módulo, ADR y evidencia.
```json
{
  "node": "DEV-123",
  "includeEvidence": true
}
```
Respuesta: `{ task, acs, sprint, release, module, adrs, evidence }`, con `null` explícito para vínculos ausentes.

### Presupuesto de contexto
| Consulta | Objetivo | Límite duro |
| :--- | :--- | :--- |
| `query` compacta, profundidad 2 | menos de 2 KB | 4 KB |
| `impact` profundidad 3 | menos de 4 KB | 8 KB |
| `health` sin release | menos de 3 KB | 6 KB |
| `trace` de una tarea | menos de 2 KB | 4 KB |

Cuando el resultado se recorta por `limit` o `depth`, la respuesta incluye `truncated: true` y el conteo omitido. Nunca se recorta en silencio.

### Relación con DEV-383
`DEV-383` (ideas) propone consultas de grafo y un esquema de estado compacto en `gripm-mcp`. Esta tarea absorbe la parte de consultas de grafo. El esquema de estado compacto queda fuera de alcance y se reconcilia por separado: al cerrar DEV-390, el PO decide si DEV-383 se reduce a ese remanente o se descarta.

### Bounded Scope & Decisions (Gate R1)
- **In-Scope:**
  - Cuatro herramientas MCP con esquemas, validación y respuestas compactas.
  - Registro en el catálogo canónico y en el despachador del servidor.
  - Regeneración del binario y actualización de documentación.
- **Out-of-Scope:**
  - API REST y UI (DEV-391).
  - Exportadores JSON-LD, SHACL, Mermaid y DOT (DEV-392).
  - Escritura de relaciones desde MCP. Las herramientas son de solo lectura.
  - Cualquier llamada a LLM o embedding.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 Las cuatro herramientas están registradas en `CANONICAL_TOOLS` de `scripts/mcpToolSchemas.ts` con `inputSchema` completo, descripciones en inglés consistentes con el catálogo existente y soporte de `repoPath` para resolución multi-workspace
- [ ] #2 `scripts/mcp-server.ts` despacha las cuatro herramientas por nombre, valida enteros positivos, topes de profundidad, enums de dirección y tipos de arista, y devuelve errores de validación con el mismo formato que las herramientas existentes
- [ ] #3 `gripm_graph_query` y `gripm_graph_impact` respetan `depth` y `limit`, y cuando recortan resultados devuelven `truncated: true` con el conteo omitido, sin recortes silenciosos
- [ ] #4 Una consulta compacta de profundidad 2 sobre un nodo con al menos tres vecinos produce una respuesta de menos de 2 KB, verificado por un test que mide el tamaño serializado
- [ ] #5 `gripm_graph_health` sobre el backlog real reporta 0 hallazgos de severidad `error` y publica cobertura de relaciones y deuda histórica
- [ ] #6 `gripm_graph_trace` resuelve tarea, ACs, sprint, release, módulo, ADR y evidencia, y usa `null` explícito para vínculos ausentes en lugar de omitir claves
- [ ] #7 `npm run build:bin` regenera `bin/gripm-mcp.js` y la verificación de sincronía de binarios de `scripts/verify-changes.js` pasa
- [ ] #8 `README.md`, `README.es.md`, `llms.txt` y `public/llms.txt` reflejan el nuevo conteo y la tabla de herramientas MCP, y `npm run backlog:check` deja de emitir la advertencia de conteo desactualizado
- [ ] #9 `scripts/test-mcp-graph.js` está registrado en `STEPS` de `scripts/run-tests.js` y `npm test` lo ejecuta en verde, incluyendo el paso existente `mcp-binary`
- [ ] #10 DEV-383 queda reconciliada de forma explícita: absorbida o reducida a su remanente, sin duplicar superficie de herramientas
- [ ] #11 `npx tsc --noEmit`, `npm test` y `npm run publish:check` pasan sin errores
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. **Esquemas.**
   - En `scripts/mcpToolSchemas.ts`, agregar cuatro entradas a `CANONICAL_TOOLS` después de `gripm_get_repo_health`.
   - Reutilizar `REPO_PATH_PROP` para `repoPath`.
   - Definir `depth` con `minimum: 1`, `maximum: 5`; `limit` con `minimum: 1`, `maximum: 200`.
   - Documentar en la descripción que las herramientas son de solo lectura y que devuelven subgrafos acotados.

2. **Handlers.**
   - En `scripts/mcp-server.ts`, agregar ramas `if (name === 'gripm_graph_*')` siguiendo el patrón de `gripm_get_repo_health`.
   - Resolver el proyecto con la misma lógica existente (`repoPath`, `projectId`, workspace resolver).
   - Obtener el grafo desde `server/services/graphService.ts`.
   - Delegar la lógica a `scripts/graph/cli.js` (`runImpact`, `runCheck`) y a `scripts/graph/health.js`.
   - Formatear en modo compacto por defecto.

3. **Respuestas compactas.**
   - Definir un formateador que omita `title` y `type` salvo en `format: detailed`.
   - Incluir `via` con el tipo de arista que conecta cada nodo con la raíz.
   - Aplicar `limit` y `depth` antes de serializar.

4. **Trazabilidad.**
   - Implementar `gripm_graph_trace` combinando `has_ac`, `in_sprint`, `shipped_in`, `in_module`, `documents` y `verified_by`.
   - Resolver evidencia desde los comandos de verificación registrados en la tarea y en el release.

5. **Binario y documentación.**
   - Ejecutar `npm run build:bin`.
   - Actualizar `README.md`, `README.es.md`, `llms.txt` y `public/llms.txt` con el conteo y la tabla de herramientas.
   - Actualizar `docs/GRAPH.md` con ejemplos de request y response.

6. **Tests.**
   - Crear `scripts/test-mcp-graph.js` con un proyecto fixture y aserciones sobre tamaño, `truncated`, validación de parámetros y `null` explícito.
   - Registrar el paso `mcp-graph` en `scripts/run-tests.js`.

7. **Reconciliación de DEV-383.**
   - Añadir una nota en DEV-383 indicando qué parte fue absorbida por DEV-390 y qué remanente queda, con decisión del PO registrada.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- **Solo lectura:** ninguna herramienta MCP de esta fase escribe relaciones. La escritura de aristas sigue el flujo normal de `gripm_update_task` con sus validaciones.
- **Contexto antes que completitud:** es mejor devolver 20 nodos con la razón de cada arista que 382 tareas sin relaciones. El agente puede pedir profundidad adicional en una segunda llamada.
- **`truncated` no es opcional:** un recorte silencioso hace que el agente concluya "no hay más impacto" cuando sí lo hay. Es el defecto más caro posible en una herramienta de análisis.
- **Sin LLM:** el grafo ya es estructurado y determinístico. Usar un modelo para responder estas consultas agregaría latencia, costo y alucinación sin valor.
- **Riesgo residual:** el esquema de estado compacto de DEV-383 queda pendiente de decisión. Si se implementa, debe reutilizar el mismo vocabulario de nodos y aristas, no inventar uno paralelo.
<!-- SECTION:NOTES:END -->
