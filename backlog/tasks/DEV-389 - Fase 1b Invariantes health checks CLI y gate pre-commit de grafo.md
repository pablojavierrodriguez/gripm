---
id: DEV-389
title: "Fase 1b: Invariantes, health checks, CLI de grafo y gate pre-commit"
status: draft
created_date: '2026-11-27'
updated_date: '2026-11-27'
labels:
  - "graph"
  - "invariants"
  - "cli"
  - "quality-gate"
dependencies:
  - "DEV-388"
parent: "DEV-386"
priority: high
type: feature
estimate: 5
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
Hoy las reglas de integridad del backlog viven en prosa: `AGENTS.md`, `.agents/STATE_MACHINE.md` y `.agents/rules/gripm-domain.md`. El gate T0 de Playbook valida dependencias directas de la tarea que inicia, pero nadie valida el grafo completo. No hay detección de ciclos, ni de referencias colgantes, ni de `ready` con criterios sin tildar, ni de releases publicados con ítems que no están en `done`.

El resultado es una asimetría peligrosa: el grafo actual está sano, pero nada impide que un agente introduzca un ciclo o una referencia rota en el próximo commit. La salud actual es suerte, no garantía.

### Deliverables
1. `scripts/graph/invariants.js`: evaluación de I1 a I12 con severidad, devolviendo hallazgos estructurados.
2. `scripts/graph/health.js`: reporte agregado con topología, deuda histórica, cobertura y release readiness.
3. `scripts/graph/cli.js`: implementación compartida de los comandos, para que CLI, hook y tests usen exactamente la misma lógica.
4. `scripts/gripm-cli.ts`: subcomando `graph` con `--check`, `--impact`, `--blocking` y `--critical-path`.
5. `scripts/graph-check.js`: wrapper ESM JavaScript para el pre-commit, compatible con Node 20 sin loader de TypeScript.
6. `.githooks/pre-commit`: ejecución condicional del chequeo de grafo.
7. `scripts/test-graph-invariants.js` y `scripts/test-graph-cli.js`, registrados en `scripts/run-tests.js`.
8. Actualización de `docs/GRAPH.md` con la referencia de CLI y la matriz de severidad.

### Contrato de severidad
| Severidad | Significado | Efecto en el gate |
| :--- | :--- | :--- |
| `error` | Topología dura rota: ciclo, colgante, ID duplicado, release publicado inconsistente | Bloquea el commit y devuelve exit code 1 |
| `warn` | Deuda histórica o cobertura baja: `done` sin release registrado, AC tildado en `draft` | Reporta y no bloquea, salvo `--strict` |

Esta distinción es deliberada: 188 de 331 tareas `done` no declaran `release` en frontmatter, y `backlog/releases.json.itemCodes` es la fuente autoritativa. Bloquear por eso paralizaría el repositorio por deuda histórica en lugar de protegerlo de defectos nuevos.

### Superficie de CLI
```text
gripm graph --check [--json] [--strict]
gripm graph --impact <ID> [--depth N] [--json]
gripm graph --blocking <ID> [--json]
gripm graph --critical-path [--release <version>] [--json]
gripm graph --help
```

Códigos de salida: `0` sin hallazgos `error`, `1` con hallazgos `error` o con `warn` bajo `--strict`, `2` error de uso.

### Bounded Scope & Decisions (Gate R1)
- **In-Scope:**
  - Evaluación de invariantes, health report y CLI.
  - Gate pre-commit condicional y no mutante.
  - Tests de cada invariante con fixtures que lo violan y con el escenario limpio.
- **Out-of-Scope:**
  - Herramientas MCP (DEV-390).
  - API REST y UI (DEV-391).
  - Saneamiento masivo de datos históricos.
  - Exportadores (DEV-392).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 `scripts/graph/invariants.js` evalúa las 12 invariantes de `scripts/graph/invariantsSpec.js` y devuelve hallazgos `{ id, severity, message, nodes }`; existe al menos un test por invariante que verifica que el fixture violador falla y que el escenario `clean` pasa
- [ ] #2 `scripts/graph/health.js` devuelve un reporte con ciclos, referencias colgantes, IDs duplicados, deuda histórica (`done` sin release registrado), cobertura de relaciones (porcentaje de tareas con al menos una arista distinta de `part_of`), release readiness por release sin publicar y tiempo de build
- [ ] #3 `gripm graph --check` devuelve exit code 0 sobre el backlog real, exit code 1 sobre cada fixture con violación `error`, y exit code 1 con `--strict` cuando solo hay `warn`
- [ ] #4 `gripm graph --impact <ID>` imprime impacto aguas arriba y aguas abajo agrupado por estado e incluye el tipo de arista que justifica cada nodo; `--json` emite la misma información en formato parseable
- [ ] #5 `gripm graph --blocking <ID>` lista los bloqueadores transitivos y responde explícitamente si la tarea es iniciable según sus dependencias
- [ ] #6 `gripm graph --critical-path --release <version>` devuelve la cadena de dependencia más larga hacia esa versión, y degrada a `null` con motivo explícito si detecta un ciclo
- [ ] #7 `scripts/graph-check.js` se ejecuta en Node 20 sin `--experimental-strip-types` y sin loader de TypeScript, y expone `shouldRun(stagedFiles)` y `run(stagedFiles)` como funciones puras testeables
- [ ] #8 `.githooks/pre-commit` ejecuta el chequeo de grafo solo cuando hay archivos stageados en `backlog/tasks/`, `backlog/releases.json` o `backlog/sprints.json`, bloquea solo ante hallazgos `error` y no escribe en el índice de Git
- [ ] #9 Un test verifica que `shouldRun` omite el chequeo para un commit de solo código y lo ejecuta para un commit con una tarea de backlog, sin stagear archivos reales
- [ ] #10 `scripts/test-graph-invariants.js` y `scripts/test-graph-cli.js` están registrados en `STEPS` de `scripts/run-tests.js` y `npm test` los ejecuta en verde
- [ ] #11 `npx tsc --noEmit`, `npm run backlog:check` y `npm run publish:check` pasan sin errores
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. **Evaluación de invariantes.**
   - Crear `scripts/graph/invariants.js` con `evaluate(graph, options)`.
   - I1: `detectCycles` sobre `depends_on`; reportar la SCC completa.
   - I2: recorrer `unresolvedRefs` y nodos referenciados inexistentes; reportar origen, destino y tipo.
   - I3: para cada tarea `done`, verificar que sus dependencias estén `done`.
   - I4: para cada tarea `done`, verificar que aparezca en `itemCodes` de algún release `released`; severidad `warn`.
   - I5: para cada tarea `ready`, verificar que todos sus ACs estén tildados.
   - I6 e I7: verificar `blocked_reason` y `dismissed_reason` según estado.
   - I8: para cada release `released`, verificar que todos sus `itemCodes` estén en `done`.
   - I9: verificar que ninguna arista conecte tareas de proyectos distintos.
   - I10: detectar ACs tildados en tareas `draft` o `doing`; severidad `warn`.
   - I11: detectar IDs de frontmatter duplicados en `backlog/tasks/`.
   - I12: para cada ADR `accepted`, verificar decisión, fecha y `supersedes` válido.

2. **Health report.**
   - Crear `scripts/graph/health.js` con `buildHealthReport(graph, findings, metrics)`.
   - Incluir `topology`, `debt`, `coverage`, `releaseReadiness` y `performance`.
   - `releaseReadiness` por release sin publicar: ítems totales, en `done`, bloqueados por dependencias abiertas y bloqueadores transitivos.

3. **Implementación compartida de CLI.**
   - Crear `scripts/graph/cli.js` con `runCheck`, `runImpact`, `runBlocking` y `runCriticalPath`, todas devolviendo estructuras de datos puras.
   - El formateo de texto y JSON vive en `scripts/gripm-cli.ts`, no en la lógica.

4. **Subcomando en la CLI.**
   - En `scripts/gripm-cli.ts`, agregar el despacho `args[0] === 'graph'` junto al subcomando `audit` existente.
   - Parsear `--check`, `--impact`, `--blocking`, `--critical-path`, `--release`, `--depth`, `--json`, `--strict` y `--help`.
   - Respetar la resolución de proyecto existente (`getProject`, `loadTasks`).

5. **Wrapper de pre-commit.**
   - Crear `scripts/graph-check.js` como ESM JavaScript puro, con `// @ts-check`.
   - `shouldRun(stagedFiles)` devuelve verdadero solo si hay rutas bajo `backlog/tasks/` o los archivos `backlog/releases.json` y `backlog/sprints.json`.
   - `run(stagedFiles)` construye el grafo, evalúa invariantes y devuelve exit code.
   - Sin `--experimental-strip-types`, sin imports de TypeScript.

6. **Integración en el hook.**
   - Editar `.githooks/pre-commit` para ejecutar `node scripts/graph-check.js` después de `verify-backlog-sync.js` y antes de `verify-changes.js`.
   - Mantener el contrato existente: el hook verifica, nunca muta.
   - Imprimir un resumen legible de `warn` sin bloquear.

7. **Tests.**
   - `scripts/test-graph-invariants.js`: un caso por invariante usando `scripts/fixtures/graph/`.
   - `scripts/test-graph-cli.js`: salidas de `--check`, `--impact`, `--blocking`, `--critical-path` y `shouldRun`.
   - Registrar ambos pasos en `scripts/run-tests.js`.

8. **Documentación.**
   - Añadir en `docs/GRAPH.md` la referencia de CLI, los códigos de salida y la matriz de severidad.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- **El gate no debe bloquear deuda histórica.** I4 e I3 son `warn` a propósito. Si el PO decide sanear el histórico, se promueven a `error` en una tarea posterior con evidencia de que la deuda llegó a cero.
- **El hook no muta.** Igual que `verify-backlog-sync.js`, el chequeo de grafo solo lee, reporta y devuelve exit code. Nunca reescribe tareas ni stagea archivos.
- **Node 20 es requisito.** Por eso el wrapper es JavaScript puro. Un import de `.ts` desde el hook funcionaría en Node 22.6 o superior y fallaría en Node 20, que es el engine declarado.
- **Idempotencia de la CLI:** `--check` no debe escribir cache en disco. La cache vive en memoria del proceso del servidor; el CLI construye y descarta.
- **Riesgo residual:** la detección de IDs duplicados debe leer solo el frontmatter, no todo el archivo. `DEV-293` contiene un `id: DEV-997` dentro de un bloque de código de ejemplo y no es un duplicado real.
<!-- SECTION:NOTES:END -->
