# 0008 - Esquema canónico único en `.gripm/config.json` con defaults Kanban puro

- **Estado:** Aceptado
- **Fecha:** 2026-12-25
- **Tareas:** DEV-423

## Contexto

Con la evolución de `@gripm/board`, `.gripm/config.json` acumuló pares de claves duplicadas y potencialmente contradictorias (`language` vs `locale`, `enabledTabs` vs `modules`), además de activar `visibleCardMetadata.sprint: true` incluso cuando el proyecto estaba configurado con `methodology: "kanban"`. Esto generaba confusión al auditar repositorios y obligaba a múltiples consumidores a adivinar qué clave tenía precedencia.

## Decision Drivers

1. Una única fuente de verdad por propiedad en `.gripm/config.json` (cero claves duplicadas al escribir).
2. Coherencia estricta con el perfil Kanban puro por defecto (`modules.sprint: false`, `visibleCardMetadata.sprint: false`).
3. Compatibilidad retroactiva total al leer repositorios existentes con configuraciones previas.
4. Incluir la configuración determinista de archivado (`archive: { autoOnRelease: true, includeDismissed: false }`) bajo el mismo esquema validado.

## Opciones consideradas

1. **Mantener ambos pares de claves sincronizados en escritura:** Descartada. Perpetúa deuda de esquema y facilita divergencias silenciosas cuando un usuario edita `.gripm/config.json` a mano.
2. **Rechazar archivos con claves legacy con error duro:** Descartada. Rompería instalaciones existentes de `@gripm/board` al actualizar.
3. **Normalizador canónico único en lectura y escritura limpia sin claves legacy (Elegida):** Acepta y traduce `language` -> `locale` y `enabledTabs` -> `modules` al leer, pero siempre persiste únicamente el esquema canónico limpio.

## Decisión

1. Se centraliza la normalización y los defaults en `scripts/configSchema.js` (y su espejo tipado en el servidor/UI).
2. El esquema canónico persistido usa exclusivamente `locale`, `modules`, `visibleCardMetadata` (con `sprint: false` para Kanban), y `archive: { autoOnRelease: true, includeDismissed: false }`.
3. Nunca se escriben `language` ni `enabledTabs` en archivos nuevos ni al guardar cambios, mientras que la lectura sigue interpretando esas claves legacy de forma transparente para garantizar actualizaciones sin fricción.

## Consecuencias

### Positivas
- `.gripm/config.json` es predecible, legible y libre de contradicciones.
- Un repositorio Kanban puro no muestra ruido de sprints en la configuración ni en las tarjetas.
- Las instalaciones previas migran de forma segura y automática al guardar desde Settings o `init`.

### Negativas
- Se mantiene una capa liviana de mapeo de lectura para `language` y `enabledTabs` hasta una futura versión mayor que depreque las claves legacy.

## Referencias

- [`scripts/configSchema.js`](../../scripts/configSchema.js)
- [`scripts/test-config-schema.js`](../../scripts/test-config-schema.js)
- [`.gripm/config.json`](../../.gripm/config.json)
