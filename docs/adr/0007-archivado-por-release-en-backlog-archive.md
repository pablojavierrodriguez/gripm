# 0007 - Archivado determinista por release en `backlog/archive/vX.Y.Z/`

- **Estado:** Aceptado
- **Fecha:** 2026-12-25
- **Tareas:** DEV-422

## Contexto

En repositorios con cientos de tareas cerradas (`done` / `dismissed`), mantener todos los archivos `.md` históricos dentro de `backlog/tasks/` degrada la señal de búsqueda, infla el contexto que leen los agentes de IA y ralentiza escaneos y validadores del árbol activo. Sin embargo, eliminar tareas cerradas destruiría la trazabilidad en Git y rompería la consulta histórica desde el cockpit web y el servidor MCP.

## Decision Drivers

1. Mantener `backlog/tasks/` acotado exclusivamente al trabajo vivo.
2. Preservar 100% de la trazabilidad en Git sin bases de datos externas ni pérdida de historial.
3. Permitir consulta histórica bajo demanda desde el board (**History**) y desde MCP (`includeArchived: true`) sin penalizar el costo por defecto.
4. Impedir colisiones de ID entre tareas activas y tareas ya archivadas.

## Opciones consideradas

1. **Mantener todas las tareas en `backlog/tasks/` y filtrar solo en memoria:** Descartada. No reduce el ruido en el filesystem ni en herramientas de búsqueda de código (`grep`, contexto de agentes).
2. **Consolidar tareas cerradas en un único archivo `ARCHIVE.md`:** Descartada. Pierde granularidad por archivo, genera conflictos de merge en Git y dificulta restaurar o inspeccionar una tarea puntual por ID.
3. **Mover tareas cerradas por versión a `backlog/archive/<version>/` con carga on-demand y validación cross-zone (Elegida):** Preserva cada tarea como archivo Markdown individual agrupado por release, deja `backlog/tasks/` limpio y permite lectura histórica bajo demanda.

## Decisión

1. Al cerrar un release (`POST /api/releases` con `status: "released"`), si `archive.autoOnRelease` es `true` (default), `server/services/archiveService.ts` mueve atómicamente las tareas `done` correspondientes (y opcionalmente `dismissed` si `archive.includeDismissed: true`) desde `backlog/tasks/` hacia `backlog/archive/<version>/`.
2. Se exponen puntos de entrada explícitos para archivado manual y simulación (`--dry-run`): CLI `gripm archive`, REST `POST /api/archive` y herramienta MCP `gripm_archive_tasks`.
3. Las lecturas por defecto (`GET /api/data`, `gripm_list_tasks`) operan sobre `backlog/tasks/`; el historial archivado se carga bajo demanda con `includeArchived=true` (conectado al toggle **History** del board) y `gripm_get_task` resuelve tanto tareas activas como archivadas.
4. `scripts/verify-backlog-sync.js` verifica unicidad de IDs de forma cross-zone entre `backlog/tasks/` y `backlog/archive/**`.

## Consecuencias

### Positivas
- `backlog/tasks/` se mantiene liviano y enfocado en trabajo en curso.
- El historial por release es navegable en Git, en el cockpit web y vía MCP.
- Cero riesgo de reutilizar IDs históricos por accidente.

### Negativas
- Los scripts externos que asuman que toda tarea histórica reside en `backlog/tasks/*.md` deben considerar `backlog/archive/**` o consultar vía MCP/API con `includeArchived: true`.
- El archivado de un release mueve archivos en Git (`git mv` equivalente en disco), lo cual agrega operaciones de rename en el commit de reconciliación del release.

## Referencias

- [`server/services/archiveService.ts`](../../server/services/archiveService.ts)
- [`scripts/cliArchive.ts`](../../scripts/cliArchive.ts)
- [`scripts/verify-backlog-sync.js`](../../scripts/verify-backlog-sync.js)
- [`scripts/test-archive-service.js`](../../scripts/test-archive-service.js)
