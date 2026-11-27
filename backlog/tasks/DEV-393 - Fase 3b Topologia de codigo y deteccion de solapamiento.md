---
id: DEV-393
title: "Fase 3b: Topología de código y detección de solapamiento entre tareas"
status: draft
created_date: '2026-11-27'
updated_date: '2026-11-27'
labels:
  - "graph"
  - "code-topology"
  - "c4"
  - "duplicates"
dependencies:
  - "DEV-388"
parent: "DEV-386"
priority: medium
type: feature
estimate: 8
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
El grafo de backlog responde qué tarea depende de qué tarea, pero no qué código toca cada tarea ni qué módulos se ven afectados por un cambio. `docs/ARCHITECTURE.md` describe la topología en prosa y DEV-072 introdujo documentación de topología y uso de CodeGraph MCP, pero no existe una proyección determinística del import graph del repositorio ni un vínculo mecánico entre tareas y archivos.

Tampoco hay detección de solapamiento: dos tareas pueden declarar el mismo módulo, los mismos labels y criterios de aceptación casi idénticos, y nadie lo advierte antes de que dos agentes trabajen en paralelo sobre el mismo archivo.

### Deliverables
1. `scripts/graph/codeGraph.js`: import graph de `src/`, `server/` y `scripts/` usando la API del compilador de TypeScript.
2. Aristas `touches` derivadas de `impactedFile` y `module` del frontmatter, sin LLM.
3. `scripts/graph/duplicates.js`: detección de solapamiento por módulo, labels y similitud léxica de criterios de aceptación.
4. `docs/architecture/workspace.dsl`: DSL de Structurizr con el modelo C4 de contenedores y componentes.
5. Comando `gripm graph --code [--out <ruta>]` y `gripm graph --duplicates`.
6. Overlay opcional de módulos en la vista de grafo, alimentado por el artefacto precomputado.
7. `scripts/test-code-graph.js` y `scripts/test-graph-duplicates.js`, registrados en `scripts/run-tests.js`.

### Restricción de bundling
El compilador de TypeScript es una devDependency y no debe entrar en el paquete de runtime. Por eso:
- `scripts/graph/codeGraph.js` se importa solo desde la CLI y desde tests.
- `server/` y `scripts/mcp-server.ts` no lo importan nunca.
- El resultado se materializa como artefacto `exports/code-graph.json`, que el servidor puede leer si existe y responder `404` con una instrucción explícita si no existe.

Esto evita inflar `bin/gripm-mcp.js` y el daemon con varios megabytes de compilador.

### Modelo C4
- Nivel 1 y 2: Gripm como sistema, Cockpit, daemon, servidor MCP, CLI y sistema de archivos.
- Nivel 3: componentes de `server/` (`api`, `backlog`, `audit`, `sse`, `registry`) y de `src/` (`kanban`, `sprint`, `release`, `timeline`, `graph`, `settings`).
- El DSL se versiona y se valida estructuralmente; la generación automática de diagramas es opcional.

### Bounded Scope & Decisions (Gate R1)
- **In-Scope:**
  - Import graph determinístico, aristas `touches`, detección de solapamiento y DSL de C4.
  - Artefacto precomputado para consumo opcional.
- **Out-of-Scope:**
  - SCIP o LSIF para índices de símbolos. Se evalúan solo si el nivel de archivo no alcanza.
  - Extracción de relaciones con LLM.
  - Refactor automático o fusión de tareas duplicadas.
  - Renderizado de diagramas C4 dentro del Cockpit.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 `scripts/graph/codeGraph.js` construye el import graph de todos los archivos `.ts` y `.tsx` bajo `src/`, `server/` y `scripts/`, resuelve imports relativos y reporta imports no resueltos en lugar de descartarlos
- [ ] #2 El import graph usa exclusivamente la API del paquete `typescript` ya presente como devDependency y `package.json` no incorpora dependencias de runtime nuevas
- [ ] #3 `server/` y `scripts/mcp-server.ts` no importan `scripts/graph/codeGraph.js`, verificado por un test de grep, y `bin/gripm-mcp.js` no crece por encima del umbral documentado tras `npm run build:bin`
- [ ] #4 Las aristas `touches` se derivan de forma determinística desde `impactedFile` y `module` del frontmatter, con 0 llamadas a LLM, y los archivos inexistentes se reportan como `unresolved` salvo que la tarea los marque explícitamente como planificados
- [ ] #5 `scripts/graph/duplicates.js` detecta pares de tareas con mismo módulo, labels superpuestos y similitud léxica de criterios por encima de un umbral configurable, y devuelve candidatos con `confidence` numérica
- [ ] #6 Las sugerencias de solapamiento se emiten como relaciones `proposed` y nunca se persisten automáticamente en Markdown
- [ ] #7 `docs/architecture/workspace.dsl` describe los niveles 1 a 3 del modelo C4 y un test estructural verifica que declara los contenedores y componentes mínimos documentados en `docs/ARCHITECTURE.md`
- [ ] #8 El build del import graph del repositorio actual tarda menos de 1 segundo y el test lo mide
- [ ] #9 `scripts/test-code-graph.js` y `scripts/test-graph-duplicates.js` están registrados en `STEPS` de `scripts/run-tests.js` y `npm test` los ejecuta en verde
- [ ] #10 `npx tsc --noEmit`, `npm test` y `npm run publish:check` pasan, y `exports/code-graph.json` no forma parte del tarball
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. **Import graph.**
   - Crear `scripts/graph/codeGraph.js` con `buildCodeGraph({ roots, tsconfigPath })`.
   - Usar `ts.createProgram` y `program.getSourceFiles()`.
   - Extraer `ImportDeclaration`, `ExportDeclaration` y `require` con `ts.forEachChild`.
   - Resolver rutas relativas y alias de `tsconfig` si existen.
   - Emitir nodos `file:` y aristas `imports`.

2. **Aristas `touches`.**
   - Leer `impactedFile` y `module` desde `BacklogMdTask`.
   - Normalizar rutas a separador `/` y relativas a la raíz del repo.
   - Crear aristas `touches` de `task:` a `file:` y `in_module` de `task:` a `module:`.
   - Reportar archivos inexistentes como `unresolved`.

3. **Solapamiento.**
   - Crear `scripts/graph/duplicates.js` con `findOverlaps(tasks, options)`.
   - Señales: mismo `module`, intersección de labels, similitud Jaccard de tokens de ACs, y superposición de archivos impactados.
   - Puntaje compuesto con pesos documentados y umbral por defecto `0.6`.
   - Devolver `{ a, b, score, signals }`.

4. **C4.**
   - Crear `docs/architecture/workspace.dsl` con `workspace`, `model`, `person`, `softwareSystem`, `container` y `component`.
   - Mapear los contenedores a `docs/ARCHITECTURE.md` y los componentes a los directorios reales.
   - Documentar que el DSL es curado, no generado, para evitar deriva semántica.

5. **CLI.**
   - Extender `scripts/graph/cli.js` con `runCodeGraph` y `runDuplicates`.
   - En `scripts/gripm-cli.ts`, parsear `--code` y `--duplicates`, con `--out` para el artefacto.
   - Escribir con `atomicWriteFileSync` en `exports/`.

6. **Consumo opcional.**
   - En `server/routes/graphRoutes.ts`, agregar `GET /api/graph/code` que lee `exports/code-graph.json` si existe y devuelve `404` con instrucción si no.
   - En la UI, overlay de módulos solo si el artefacto está disponible.

7. **Tests.**
   - `scripts/test-code-graph.js`: cobertura de archivos, resolución de imports, imports no resueltos y tiempo.
   - `scripts/test-graph-duplicates.js`: pares conocidos, umbral y ausencia de persistencia.
   - Verificar por grep que `server/` y `scripts/mcp-server.ts` no importan `codeGraph.js`.
   - Registrar ambos pasos en `scripts/run-tests.js`.

8. **Documentación.**
   - Ampliar `docs/GRAPH.md` con la topología de código y el artefacto.
   - Enlazar `docs/architecture/workspace.dsl` desde `docs/ARCHITECTURE.md`.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- **El compilador no entra al runtime.** Es la restricción más importante de esta fase. Un import accidental desde `server/` o desde el servidor MCP multiplicaría el tamaño del binario y rompería el presupuesto de distribución.
- **Artefacto, no servicio:** la topología de código es una foto. Se regenera con un comando y se consume si existe. No se recalcula en cada request.
- **Sugerencias, no decisiones:** el solapamiento es una señal para el PO y el agente. Nunca fusiona tareas ni crea aristas canónicas.
- **Sin embeddings:** la similitud léxica es suficiente para detectar duplicados obvios y es determinística, barata y auditable. La similitud semántica queda en DEV-394.
- **Riesgo residual:** el import graph no captura dependencias dinámicas, `require` construidos en runtime ni imports por alias no declarados. Se documenta la cobertura y se reportan los no resueltos.
<!-- SECTION:NOTES:END -->
