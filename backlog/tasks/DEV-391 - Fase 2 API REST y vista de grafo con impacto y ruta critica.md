---
id: DEV-391
title: "Fase 2: API REST y vista de grafo con impacto y ruta crítica en el Cockpit"
status: draft
created_date: '2026-11-27'
updated_date: '2026-11-27'
labels:
  - "graph"
  - "ui"
  - "api"
  - "cockpit"
dependencies:
  - "DEV-388"
  - "DEV-389"
parent: "DEV-386"
priority: high
type: feature
estimate: 8
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
Hoy el Cockpit muestra relaciones de forma superficial: desde v0.4.0 (DEV-048) las tarjetas exponen `parent` y `blocks`, `blockedBy` y `relatedTo`, pero no hay una vista que permita explorar el grafo completo, entender qué bloquea un release o ver el impacto de una tarea. El usuario y el agente trabajan sobre listas y tablas, no sobre topología.

La vista de grafo es valiosa, pero secundaria a la confiabilidad del grafo. Por eso esta fase llega después de DEV-388 y DEV-389: primero se garantiza que el dato sea correcto, después se dibuja.

### Deliverables
1. `server/routes/graphRoutes.ts` con los endpoints de grafo.
2. Registro de las rutas en `server/routes/api.ts`.
3. `src/types/graph.ts` con los tipos de request y response del cliente.
4. `src/components/graph/GraphView.tsx`, `GraphCanvas.tsx`, `GraphFilters.tsx`, `ImpactPanel.tsx` y `useGraphData.ts`.
5. `src/App.tsx` con la pestaña `graph`.
6. `src/types.ts` con `ModulesConfig.graph` y `isGraphModuleActive`.
7. `src/components/Header.tsx` y `src/components/header/HeaderMobileMenu.tsx` con la entrada de navegación.
8. `src/locales/es.json` y `src/locales/en.json` con las cadenas nuevas.
9. `scripts/test-graph-api.js` y `scripts/test-graph-ui-logic.js`, registrados en `scripts/run-tests.js`.
10. Actualización de `docs/GRAPH.md` y `docs/ARCHITECTURE.md`.

### Endpoints
| Método y ruta | Propósito |
| :--- | :--- |
| `GET /api/graph?projectId=&root=&depth=&edgeTypes=` | Subgrafo acotado en JSON |
| `GET /api/graph/health?projectId=&release=` | Health report y release readiness |
| `GET /api/graph/impact?node=&direction=&depth=` | Impacto aguas arriba y aguas abajo |
| `GET /api/graph/path?from=&to=` | Camino más corto entre dos nodos |
| `GET /api/graph/critical-path?release=` | Ruta crítica hacia un release |

Todos los endpoints respetan el proyecto activo, devuelven `400` ante parámetros inválidos y `404` ante un nodo inexistente. No exponen rutas absolutas del sistema de archivos.

### Layout determinístico
- Capas por longest-path sobre `depends_on` y `parent_of`.
- Orden dentro de cada capa por barycenter simple y desempate por ID canónico.
- Sin posiciones aleatorias ni simulación de fuerzas. Dos renders del mismo grafo producen las mismas coordenadas, lo que hace estables los tests visuales y las capturas.
- SVG para hasta 300 nodos renderizados. Por encima de ese umbral, agregación por módulo o estado, con posibilidad de expandir.
- La vista por defecto es un subgrafo enfocado, nunca las 382 tareas completas.

### Bounded Scope & Decisions (Gate R1)
- **In-Scope:**
  - API de solo lectura, vista interactiva, panel de impacto, ruta crítica, filtros, feature flag y fallback móvil.
  - Layout determinístico en SVG sin dependencias nuevas.
- **Out-of-Scope:**
  - Edición de relaciones desde la vista de grafo. La edición sigue en `ItemModal`.
  - Exportadores de archivo (DEV-392).
  - Topología de código (DEV-393).
  - Canvas o WebGL. Se evalúan solo si el umbral de 300 nodos se vuelve un problema real.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 `server/routes/graphRoutes.ts` expone los cinco endpoints de la tabla, registrados en `server/routes/api.ts`, con validación de parámetros, scoping por proyecto y códigos `400` y `404` correctos
- [ ] #2 Los endpoints no devuelven rutas absolutas del sistema de archivos ni identidades de actores, y pasan por el middleware de seguridad existente
- [ ] #3 `src/types/graph.ts` declara los tipos de response y un test de contrato verifica que la forma devuelta por la API coincide con los tipos declarados
- [ ] #4 `GraphView` usa un layout determinístico por capas y dos renders del mismo subgrafo producen exactamente las mismas coordenadas, verificado por un test de lógica pura
- [ ] #5 La vista por defecto es un subgrafo enfocado y nunca renderiza las 382 tareas completas; por encima de 300 nodos agregados aplica agrupación por módulo o estado
- [ ] #6 El panel de impacto muestra impacto aguas arriba y aguas abajo agrupado por estado, con el tipo de arista que justifica cada nodo
- [ ] #7 La ruta crítica se resalta y se puede activar o desactivar, y muestra un mensaje explícito cuando el grafo tiene un ciclo y no puede calcularse
- [ ] #8 La pestaña se controla con `modules.graph` en `GripmConfig` mediante `isGraphModuleActive`, con valor por defecto `false`, y al activarla aparece en `Header` y en `HeaderMobileMenu`
- [ ] #9 En viewports de 375 y 390 px no hay overflow horizontal, el fallback es una lista o tabla navegable y los objetivos táctiles cumplen el mínimo de 44x44 px
- [ ] #10 La vista es navegable por teclado, tiene anillos de foco visibles, etiquetas ARIA y respeta `prefers-reduced-motion`
- [ ] #11 `npm run audit:ux:strict`, `npm test`, `npx tsc --noEmit` y `npm run publish:check` pasan sin errores
- [ ] #12 `package.json` no incorpora dependencias de runtime nuevas: el layout y el render se implementan con SVG y utilidades propias
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. **API.**
   - Crear `server/routes/graphRoutes.ts` con `handleGraphRoutes(req, res, ctx)`.
   - Reutilizar `getBody`, `sendJson` y la resolución de proyecto de `server/routes/api.ts`.
   - Obtener datos desde `server/services/graphService.ts`.
   - Serializar solo IDs canónicos, estados, títulos y tipos de arista.

2. **Tipos de cliente.**
   - Crear `src/types/graph.ts` con `GraphNodeDTO`, `GraphEdgeDTO`, `GraphResponse`, `GraphHealthResponse`, `GraphImpactResponse` y `CriticalPathResponse`.
   - No importar tipos de `server/` ni de `scripts/`; el contrato es el JSON de la API.

3. **Datos y estado.**
   - Crear `src/components/graph/useGraphData.ts` con fetch, cache en memoria, `AbortController` y estados `idle`, `loading`, `error`, `empty`.
   - Evitar refetch en cada render; invalidar por cambio de proyecto o de `updatedAt` global.

4. **Layout y render.**
   - Crear `src/components/graph/layout.ts` con `computeLayeredLayout(nodes, edges)` puro y testeable.
   - Crear `src/components/graph/GraphCanvas.tsx` con SVG, pan y zoom accesibles, selección de nodo y resaltado de vecinos.
   - Crear `src/components/graph/GraphFilters.tsx` con filtros por tipo de arista, estado, release y módulo.
   - Crear `src/components/graph/ImpactPanel.tsx` con el detalle del nodo seleccionado.
   - Crear `src/components/graph/GraphView.tsx` que compone todo y gestiona el modo foco.

5. **Integración en el Cockpit.**
   - En `src/types.ts`, agregar `graph?: boolean` a `ModulesConfig` y `isGraphModuleActive(config)` con default `false`.
   - En `src/App.tsx`, agregar `activeTab === 'graph'` y el render lazy del componente.
   - En `src/components/Header.tsx` y `HeaderMobileMenu.tsx`, agregar la entrada condicionada por el flag.
   - En `src/locales/es.json` y `en.json`, agregar títulos, filtros, estados vacíos y mensajes de error.

6. **Accesibilidad y móvil.**
   - Fallback de lista o tabla cuando el ancho es menor a 768 px o cuando el grafo supera el umbral.
   - Navegación por teclado entre nodos con `Tab` y activación con `Enter`.
   - Anillo de foco visible y `aria-label` por nodo.
   - Respetar `prefers-reduced-motion` en transiciones.

7. **Tests.**
   - `scripts/test-graph-api.js`: endpoints, validación, códigos de error y contrato de tipos.
   - `scripts/test-graph-ui-logic.js`: determinismo del layout, umbral de agregación, filtros y estado vacío.
   - Registrar ambos pasos en `scripts/run-tests.js`.

8. **Documentación.**
   - Actualizar `docs/GRAPH.md` con la referencia de API.
   - Actualizar `docs/ARCHITECTURE.md` con la capa de presentación del grafo.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- **Sin dependencias nuevas:** el layout por capas y el SVG cubren el caso de uso. `d3-force` o `cytoscape` se evalúan solo si el umbral de 300 nodos y la interacción lo exigen, y esa decisión requiere un ADR.
- **Determinismo primero:** un layout aleatorio hace que los tests visuales sean inútiles y que el usuario pierda el contexto entre renders. El desempate por ID canónico es obligatorio.
- **La vista no es la fuente de verdad:** seleccionar un nodo no modifica datos. La edición sigue en `ItemModal`, con sus validaciones y su bloqueo optimista.
- **Feature flag apagado por defecto:** la pestaña se habilita con `modules.graph: true` después de la certificación de QA. Esto evita exponer una vista experimental a todos los usuarios en el primer release.
- **Riesgo residual:** el grafo puede ser percibido como "completo" cuando la cobertura de relaciones es baja. La vista debe mostrar el porcentaje de cobertura y marcar nodos huérfanos.
<!-- SECTION:NOTES:END -->
