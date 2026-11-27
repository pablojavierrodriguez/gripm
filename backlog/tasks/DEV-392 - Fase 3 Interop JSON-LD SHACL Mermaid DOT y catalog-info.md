---
id: DEV-392
title: "Fase 3: Interop con JSON-LD, SHACL, Mermaid, DOT y catalog-info"
status: draft
created_date: '2026-11-27'
updated_date: '2026-11-27'
labels:
  - "graph"
  - "interop"
  - "jsonld"
  - "shacl"
dependencies:
  - "DEV-387"
  - "DEV-388"
parent: "DEV-386"
priority: medium
type: feature
estimate: 5
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
El grafo interno resuelve las preguntas de Gripm, pero no habla con el ecosistema. Un auditor externo, una herramienta RDF, un visor de diagramas o un catálogo de servicios no pueden consumir un objeto JavaScript en memoria. Tampoco puede hacerlo un pipeline de cumplimiento que necesite validar reglas con SHACL.

La respuesta correcta no es adoptar RDF como modelo operativo, sino exportar la proyección a formatos estándar de forma opt-in, sin que esos formatos se conviertan en dependencia de runtime ni en segunda fuente de verdad.

### Estándares objetivo
| Formato | Estándar | Consumidor típico |
| :--- | :--- | :--- |
| JSON-LD | JSON-LD 1.1 (W3C Recommendation, 2020) | Herramientas RDF, auditoría, integración |
| SHACL | Shapes Constraint Language (W3C Recommendation, 2017) | Validación externa de invariantes |
| PROV-O | Provenance Ontology (W3C Recommendation, 2013) | Trazabilidad tarea, agente, release |
| SKOS | Simple Knowledge Organization System (W3C Recommendation, 2009) | Etiquetas, tipos, módulos y estados |
| Mermaid | Sintaxis `flowchart` | Documentación y pull requests |
| DOT | Graphviz | Diagramas estáticos y análisis |
| Backstage | Catalog entity model | Catálogo de servicios e interop ALM |

### Deliverables
1. `scripts/graph/export/jsonld.js`: serializador JSON-LD 1.1 con contexto local.
2. `scripts/graph/export/shacl.js`: generador de shapes para los invariantes de severidad `error`.
3. `scripts/graph/export/mermaid.js` y `scripts/graph/export/dot.js`.
4. `scripts/graph/export/catalogInfo.js`: exportador de entidad Backstage.
5. Flags `--export <formato>` y `--out <ruta>` en el subcomando `gripm graph`.
6. `scripts/test-graph-export.js` registrado en `scripts/run-tests.js`.
7. Documentación de formatos, mapeos y consumidores en `docs/GRAPH.md`.

### Mapeo semántico
- `task:` se exporta como `gripm:Task`, subtipo de `prov:Entity`.
- `release:` se exporta como `gripm:Release`; la relación `shipped_in` se expresa con `prov:wasGeneratedBy` cuando existe evidencia de release.
- `actor:` se exporta como `prov:Agent`, solo con `--include-actors`.
- `label:`, `module:` y los estados se exportan con `skos:prefLabel` y `skos:notation`.
- `adr:` se exporta como `gripm:Decision` con `prov:wasAttributedTo` al proyecto.
- `ac:` se exporta como `gripm:AcceptanceCriterion` con `gripm:checked` booleano.

### Privacidad por defecto
- Sin rutas absolutas del sistema de archivos.
- Sin identidades de actores (`assignee`, `claimed_by`) salvo `--include-actors`.
- Sin rutas de archivo salvo `--include-paths`.
- Los exports se escriben en `exports/` (ignorado por Git) o en la ruta explícita de `--out`.

### Bounded Scope & Decisions (Gate R1)
- **In-Scope:**
  - Exportadores, flags de CLI, tests estructurales y documentación.
  - Contexto JSON-LD local, sin resolución remota.
- **Out-of-Scope:**
  - Servir SPARQL o alojar un triplestore.
  - Validar con un procesador SHACL dentro del runtime de Gripm. La validación externa es opcional y se documenta.
  - Sincronización bidireccional con herramientas externas.
  - Publicar los exports en npm.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 `gripm graph --export jsonld --out <ruta>` emite JSON-LD 1.1 parseable, con un `@context` local que no requiere red, y mapea `Task`, `AcceptanceCriterion`, `Release`, `Sprint`, `ADR`, `Module` y `File` al vocabulario `gripm:` con `prov:Entity`, `prov:wasGeneratedBy`, `prov:wasAttributedTo`, `skos:prefLabel` y `skos:notation` donde aplica
- [ ] #2 `gripm graph --export shacl` emite shapes para todas las invariantes de severidad `error` (I1, I2, I5, I6, I7, I8, I9, I11, I12) y `docs/GRAPH.md` incluye la tabla de mapeo invariante a shape
- [ ] #3 Cada shape SHACL tiene un fixture que lo viola y un test estructural verifica que el shape declara `sh:targetClass`, `sh:path` y `sh:severity` coherentes con el invariante que modela
- [ ] #4 `gripm graph --export mermaid` emite un `flowchart` parseable y `gripm graph --export dot` emite un `digraph` parseable; un test verifica nodos y aristas declarados, llaves balanceadas y ausencia de identificadores inválidos
- [ ] #5 `gripm graph --export catalog-info` emite una entidad Backstage con `apiVersion: backstage.io/v1alpha1`, `kind: Component`, `metadata.name`, `spec.type`, `spec.owner` y `spec.dependsOn`, omitiendo las claves opcionales ausentes
- [ ] #6 Los exports omiten rutas absolutas e identidades de actores por defecto, y solo las incluyen con `--include-paths` o `--include-actors`; un test verifica ambos modos
- [ ] #7 Los archivos generados se escriben en `exports/` o en la ruta de `--out`, `exports/` está ignorado por Git y `npm run publish:check` confirma que no forman parte del tarball
- [ ] #8 `scripts/test-graph-export.js` está registrado en `STEPS` de `scripts/run-tests.js` y `npm test` lo ejecuta en verde
- [ ] #9 `package.json` no incorpora dependencias de runtime nuevas y `npx tsc --noEmit`, `npm test` y `npm run publish:check` pasan
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. **Contrato de exportación.**
   - Crear `scripts/graph/export/index.js` con `exportGraph(graph, format, options)` y un registro de formatos.
   - Definir `options = { includeActors: false, includePaths: false, release: null }`.

2. **JSON-LD.**
   - Crear `scripts/graph/export/jsonld.js`.
   - Emitir `@context` embebido con prefijos `gripm`, `prov`, `skos` y `xsd`.
   - Serializar nodos como objetos con `@id`, `@type` y propiedades.
   - Serializar aristas como propiedades anidadas cuando son funcionales y como nodos de relación cuando son N:M.

3. **SHACL.**
   - Crear `scripts/graph/export/shacl.js`.
   - Generar un `sh:NodeShape` por invariante `error`, con `sh:targetClass`, `sh:path`, `sh:minCount`, `sh:maxCount`, `sh:severity` y `sh:message`.
   - Documentar que SHACL modela la forma, no la semántica completa: I1 (aciclicidad) requiere `sh:sparql` o validación externa y se documenta como tal.

4. **Mermaid y DOT.**
   - Crear `scripts/graph/export/mermaid.js` y `scripts/graph/export/dot.js`.
   - Escapar identificadores y etiquetas.
   - Agrupar por `subgraph` en Mermaid y por `cluster` en DOT según módulo o release.

5. **Backstage.**
   - Crear `scripts/graph/export/catalogInfo.js`.
   - Emitir YAML válido con `metadata.name` derivado del ID del proyecto, `spec.owner` desde configuración y `spec.dependsOn` desde `depends_on` de tareas de tipo iniciativa o módulo.

6. **CLI.**
   - Extender `scripts/graph/cli.js` con `runExport(graph, format, options)`.
   - En `scripts/gripm-cli.ts`, parsear `--export` y `--out`, validar el formato contra el registro y escribir con `atomicWriteFileSync`.

7. **Privacidad y superficie.**
   - Agregar `exports/` a `.gitignore`.
   - Verificar que `scripts/verify-publish-surface.js` no incluya `exports/` ni fixtures.
   - Documentar los flags de opt-in.

8. **Tests.**
   - Crear `scripts/test-graph-export.js` con aserciones estructurales por formato y pruebas de privacidad.
   - Registrar el paso `graph-export` en `scripts/run-tests.js`.

9. **Documentación.**
   - Ampliar `docs/GRAPH.md` con una sección por formato, ejemplo de salida y consumidor esperado.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- **Exportar no es adoptar.** Gripm no ejecuta un reasoner ni sirve SPARQL. Los formatos son una salida de interop, no el modelo operativo.
- **El contexto JSON-LD es local.** Un `@context` remoto haría que el export dependiera de red y de un tercero. Se embebe y se versiona.
- **SHACL no cubre todo.** La aciclicidad y algunas reglas cruzadas no se expresan con shapes básicos. Se documenta la limitación en lugar de fingir cobertura total.
- **Sin secretos ni rutas:** el export es la superficie más fácil de filtrar. Los tests de privacidad son obligatorios, no opcionales.
- **Riesgo residual:** un consumidor externo puede interpretar los datos como canónicos. La documentación debe declarar que el export es una foto derivada y que Markdown sigue siendo la fuente de verdad.
<!-- SECTION:NOTES:END -->
