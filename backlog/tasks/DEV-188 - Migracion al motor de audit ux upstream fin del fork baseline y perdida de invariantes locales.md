---
id: DEV-188
title: "Migración al motor de audit:ux upstream: fin del fork, baseline y pérdida de INVARIantes locales"
status: ready
claimed_by: "antigravity:35bf2ca6-601a-4b85-9298-23f9fac351c5"
created_date: '2026-10-06'
updated_date: '2026-12-26'
labels:
 - "ux-audit"
 - "upstream"
 - "@gripm/playbook"
 - "technical-debt"
dependencies:
 - DEV-166
 - DEV-173
 - DEV-323
priority: high
type: tech_debt
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Dar de baja el fork local retirado (scripts/audit-ux-code.cjs) y adoptar el motor de
`@gripm/playbook` como consumidora común. Es la última pieza de la deuda que dejó
DEV-166, que forkeó el motor para poder meter baselining antes de que existiera
upstream.

### Estado actual del fork (relevado 2026-10-21)

> [!WARNING]
> **Seccion reescrita el 2026-10-21.** La version previa de este bloque afirmaba que la
> divergencia "quedó en cero" desde v1.0.3 y que el archivo era "byte a byte identico al
> tarball". **Ambas afirmaciones son falsas.** El fork esta vivo y medido abajo. Lo que si
> quedo resuelto upstream es el bloque `hasVisibleText`, ver la seccion final de esta
> descripcion.

**El fork local (scripts/audit-ux-code.cjs) sigue bifurcado y el fork sobrevive a cualquier sync.**

Medicion de 2026-10-21, hash SHA-256 contra tags upstream:

| Version | Hash | Lineas |
| --- | --- | --- |
| gripm | `4B57DB30` | 1225 |
| upstream `v2.2.2` | `D5E2EDDE` | 1206 |
| upstream `v2.3.0` / `v2.4.0` | `9710E158` | 1289 |
| upstream `v2.5.0` / `v2.6.0` | `E3ADBF5D` | 1355 |

El blob de gripm **no coincide con ningun tag upstream**. Divergencia contra `v2.2.2`:

- **65 lineas** que solo existen en `gripm`
- **46 lineas** que solo existen en upstream

El nucleo del fork es un parche de i18n en `stripExpressions` (lineas 473-536): preserva
`t('...')` / `i18n.t('...')` como token `__I18N_LABEL__` para que el 100% de etiquetas
`{t('...')}` de una app bilingue no disparen UX-010.

> [!IMPORTANT]
> **Ningun `playbook:sync` arregla esto solo.** `.playbook-lock.json` registra
> el antiguo fork local en `customizations`, y `classifyLocalFile` evalua
> `if (wasCustomization) return 'customization'` **antes** de mirar hash conocido ni
> buscar provenance. El archivo queda protegido y sin actualizar pase lo que pase. El
> retiro exige sacarlo del lockfile y correr `--force` para ese archivo, que es el
> objetivo de este item.

La divergencia no es cosmética: el fork tiene el sistema de baselining completo
(`fingerprint`, multiplicidad, ERROR-nunca-absorbido) y los invariantes `ENV-001` y
`ENV-002`, ninguno de los cuales existe upstream todavía.

El riesgo del fork no es técnico sino de contrato: **`.agents/skills/` sí se sincroniza,
así que el skill documenta un comportamiento que el motor que corre no tiene.** Un
fork se salta por construcción el control que `validate-repo.mjs` upstream existe para
aplicar.

### Qué resuelve upstream

`@gripm/playbook` ya aterrizo las tres piezas:

1. **Rediseño de `buildUnits`** con anidamiento real y tres granularidades por unidad (`text`, `ownContent`, `scopeText`). Resuelve la causa raíz de UX-010: el segmentador viejo contaba `<` contra `>` como caracteres y no distinguía un self-closing de un elemento con hijos.
2. **Eliminación del `break` por archivo.** Resultó ser la causa del bug de `needsContent`: cortaba el recorrido antes del segundo caso, lo que hacía el fixture de 2 casos incomprobable.
3. **Baselining como capacidad del auditor**, con `fingerprint` idéntico al local.

### Decisión tomada con upstream

- `ENV-001` (gutter de scrollbar) **no se promueve**: ya está cubierto por el test 6.3 de `scripts/test-parser.js`, que lee `src/index.css` directamente y es independiente del fork. Solo hay que desacoplar los 4 asserts de 6.2 que sí dependen del archivo bifurcado.
- `ENV-002` (`truncate` en diálogo) queda en discusión upstream; se promueve a firma propia cuando lo decidan.
- **La Tarea 1 (dejar de preservar el archivo) NO está bloqueada por `ENV-002`.** Está bloqueada porque el auditor upstream no expone API, así que no hay forma de componer sin bifurcar. Upstream libera la extensión en **2.2.0**.
- **Mientras tanto: seguir bifurcado, con fecha de fin.**

### Riesgo de la migración

El baseline actual quedó construido sobre una señal no confiable: UX-010 tenía
~101 falsos positivos sobre 191 candidatos. Esas entradas están lockeadas y
`audit:ux` reporta 0, así que nadie las va a limpiar jamás.

**No se debe correr `--update-baseline` a ciegas sobre las 487 observaciones.** Eso
dejaría el gate verde con 101 supresiones falsas y congelaría el problema.
<!-- SECTION:DESCRIPTION:END -->

### Defecto de portabilidad del snapshot (CI en Windows)

**Síntoma:** la matriz de CI pasa en macOS y falla en `windows-latest` con ~390
observaciones conocidas reparecidas como nuevas.

**Causa raíz, en el motor upstream:** `fingerprint()` usa `finding.file` crudo, y ese
campo sale de `path.relative(root, filePath)` en `audit-ux-code.cjs:792`. En Windows
eso produce `src\App.tsx`, así que la clave es `UX-011|src\App.tsx|<hash>` mientras el
snapshot commiteado tiene `UX-011|src/App.tsx|<hash>`. **Ninguna coincide y el snapshot
entero se ignora.**

**Por qué no lo parcheamos:** el motor es byte a byte idéntico al tarball 2.2.1 y esa
es la garantía que nos dio freedom para dejar de bifurcar. Reintroducir un fork para
arreglar esto undo exactly what was resolved.

**Indicio de que es una omisión y no una decisión:** el motor ya normaliza separadores
para `exclude`, con `toPosixPath()` en la línea 366. La misma normalización falta en el
fingerprint y en `finding.file`.

**Workaround local:** la suite de DEV-166 detecta `process.platform === 'win32'`,
avisa por stderr y omite las aserciones de delta en esa plataforma. El resto de la
suite sigue corriendo, porque la lógica de fingerprint sí es independiente del SO una
vez normalizadas las rutas.

**Fix upstream:** normalizar `finding.file` con `toPosixPath()` al construir el
fingerprint. Una línea.

### `hasVisibleText` no reconoce hijos de expresión JSX

Con 2.2.1, UX-010 baja de 127 hallazgos a 15 sobre `gripm/src`: 3 genuinos y 12 falsos.
Los 3 se corrigieron. Los 12 restantes tienen causa raíz aislada:

```tsx
<button type="button" className="p-1">
  <Plus />
  <span>{t('header.newItem')}</span>   {/* se reporta como icon-only */}
</button>
```

`hasVisibleText` solo reconoce nodos de texto literales. Como `gripm` es bilingüe, **el
100% de sus etiquetas son expresiones `{t('...')}`**, así que la regla no puede verlas
por construcción. Un control con texto literal en el mismo lugar pasa limpio.

Es el mismo patrón que el del snapshot portable: un default razonable que no cubre el
caso de una app internacionalizada.

#### Causa raíz exacta en el motor

`unit.textContent` se construye con `stripExpressions(...)`, que borra **toda** expresión
`{...}` antes de que `hasVisibleText(unit)` decida si el control expone un nombre. El borrado
existe por una razón válida que hay que preservar: evitar que una arrow function dentro de
un **atributo** (`onClick={() => ...}`) se confunda con una etiqueta. Por eso el arreglo no
puede ser "dejar de borrar expresiones": tiene que **distinguir la ubicación** de la
expresión. Una expresión en la **lista de hijos** que sea una llamada o un literal
(`{t('common.delete')}`) **sí** es texto visible; una expresión en el **tag de apertura** no.

#### Los 12 sitios y la etiqueta que cada uno ya expone

Verificado archivo por archivo en el árbol a 2026-10-13: los 12 son falsos positivos.

| Archivo:línea | Etiqueta visible que ya existe |
| :--- | :--- |
| `src/App.tsx:1581` | `<span>{t('header.trash')}</span>` |
| `src/components/CompleteSprintModal.tsx:326` | `<span>{t('completeSprint.addAction')}</span>` |
| `src/components/CompleteSprintModal.tsx:343` | texto del botón de creación desde acción |
| `src/components/Header.tsx:565` | `<span>{t('header.newItem')}</span>` |
| `src/components/Header.tsx:577` | `<span>{t('header.newProject')}</span>` |
| `src/components/Header.tsx:616` | `<span>{t('settings.title')}</span>` |
| `src/components/ItemModal.tsx:774` | `<span>{t('itemModal.acAddCriterion')}</span>` |
| `src/components/ItemModal.tsx:2001` | `<span>{t('common.delete')}</span>` |
| `src/components/ReleaseAssembler.tsx:405` | `<span>{t('release.newReleaseBtn')}</span>` |
| `src/components/ReleaseAssembler.tsx:992` | `<span>{t('release.linkTask')}</span>` |
| `src/components/ReleaseAssembler.tsx:1176` | `<span>{t('release.modalCreateBtn')}</span>` |
| `src/components/SettingsView.tsx:2406` | `t('settings.addTypeBtn')` / `t('settings.updateTypeBtn')` |

**Prohibido agregar `aria-label` a estos 12 para silenciar el warning:** trataría el síntoma
sobre código que ya es accesible y dejaría al detector mintiendo sobre el patrón de botón más
usado del producto.

#### Costo de no resolverlo

`node scripts/audit-ux-code.cjs --strict` queda permanentemente en exit 1, y cada warning
real de UX-010 que aparezca en el futuro queda enterrado entre 12 falsos conocidos. Es deuda
de **sensibilidad del detector**, no de accesibilidad de la UI.

### `hasVisibleText` ya esta resuelto upstream (relevado 2026-10-21)

**Este bloque supera al descriptivo de arriba.** El fix que el AC #9 pide hacer en
upstream **ya existe desde `v2.6.0`**, y con una implementacion mejor a la que
imaginabamos: no parchea `stripExpressions` inline, le pasa un predicado.

```js
// upstream v2.6.0
function stripExpressions(source, keep = () => false)                                        // 503
frame.unit.textContent = stripExpressions(segments.join(''), isTextExpression)               // 778
```

`isTextExpression` distingue **posicion**, que es exactamente lo que el parche de gripm no
hace y por lo cual produce falsas negativas:

| Criterio | Upstream `isTextExpression` | Parche de gripm (`/\b(?:i18n\.)?t\s*\(/`) |
| --- | --- | --- |
| Llamada o literal en posicion de hijo (`t('x')`, `` `Saved ${n}` ``) | acepta | acepta |
| Constructor de subtree (`{cond && <X />}`, `{items.map(...)}`) | **rechaza** | acepta |
| `=>` dentro de la expresion | **rechaza de plano** | acepta |
| Argumentos entrecomillados | **blanquea antes de decidir** | no aplica |

`text` incluye el tag de apertura y sus atributos, asi que con el parche de gripm algo como
`onClick={() => t('save')}` genera el token y el boton parece tener texto visible: UX-010
deja de detectar icon-only. Es la falsa negativa que el AC #9 anticipaba.

Consecuencia para este item: **el AC #9 ya no exige tocar upstream.** Basta retirar la
customizacion del lockfile y dejar que `playbook:sync` traiga `v2.6.0`. El AC #10 sigue
siendo el gate de regresion que certifica que el motor traido se comporta como esperamos.

El token tambien cambio: upstream usa `EXPRESSION_LABEL = 'label'` (linea 486), gripm usa
`'__I18N_LABEL__'`. Es interno al parser, no afecta el formato del baseline.

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 Registrar la fecha de fin del fork: quitar el antiguo fork local (scripts/audit-ux-code.cjs) de `customizations` en `.gripm/playbook-lock.json` y eliminar la nota que lo justifica. `@gripm/playbook@2.6.0` ya está publicado; el gate de espera superado
- [x] #2 Mover el baseline heredado (scripts/audit-ux-baseline.json) a `.gripm/audit-ux-baseline.json`, donde upstream lo ancla vía `path.join(ROOT, BASELINE_NAME)`
- [x] #3 Agregar el script `audit:ux:baseline` a `package.json`; hoy no existe y la guía upstream lo invoca
- [x] #4 Desacoplar los 4 asserts de la sección 6.2 de `scripts/test-parser.js` que dependen de la existencia de `ENV_GUTTER` y `auditEnvInvariants`, conservando 6.1 (UX-009 acotado a diálogos) y 6.3 (gutter leído del CSS)
- [x] #5 Regenerar el baseline **con revisión manual de los hallazgos**, no con `--update-baseline` ciego: separar lo genuino de los falsos positivos de UX-010 antes de snapshotear
- [x] #6 Confirmar que `ENV-002` (truncate en diálogo) queda promovido upstream o, si no, reimplementarlo localmente después del sync, con su opt-out `audit-ux:allow-ENV-002` y las dos supresiones de `FolderPickerModal.tsx`
- [x] #7 Verificar que la contraparte de UX-010 en el motor nuevo reporte el conteo **real** de botones sin nombre accesible, y que ese número sea el que se use para cerrar AC #4 de DEV-173
- [x] #8 `npm run audit:ux` en verde con exit 0, `npx tsc --noEmit` con 0 errores, `npm test` y `npm run backlog:check` con código 0
- [x] #9 Sacar el antiguo fork local (scripts/audit-ux-code.cjs) de `customizations` en `.gripm/playbook-lock.json` y traer el motor upstream (`node_modules/@gripm/playbook/scripts/audit-ux-code.cjs`). El fix de `hasVisibleText` **ya existe upstream desde `v2.6.0`** (`stripExpressions(source, keep)` + `isTextExpression`, que distingue posición), así que no hay que tocar `gripm-playbook`: basta dejar de preservar el fork
- [x] #10 Regresión en el motor con caso positivo **y** negativo: un botón con `<span>{t('x')}</span>` no se reporta, un botón sólo-icono sin nombre accesible sí se reporta, y un hijo condicional (`{cond && <span>texto</span>}`) **no** cuenta como etiqueta para no perder sensibilidad. Con el fix, `npm run audit:ux:strict` devuelve exit 0 con 0 warnings
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. **Prerequisito: DEV-323 ejecutado.** El sync de `v2.6.0` ya tiene que haber corrido; si no, este item arranca sobre un lockfile viejo en `v2.4.0` y el `--force` traeria cambios sin revisar.
2. Sacar el fork local (scripts/audit-ux-code.cjs) de `customizations` en `.gripm/playbook-lock.json`. No hay que editar `sync-playbook.mjs`: la preservacion vive en el lockfile, no en el script.
3. `npm run playbook:sync -- --tag v2.6.0 --yes --force`. El `--force` es solo necesario para el archivo recien descustomizado; el resto del core ya quedo actualizado por DEV-323.
4. Correr `npm run audit:ux` con el motor nuevo y **leer la salida completa** antes de snapshotear: es la primera vez que se ve el estado real.
5. Clasificar los hallazgos: los falsos positivos de UX-010 no entran al baseline; los genuinos, sí.
6. Regenerar el baseline y pasar la Pirámide de Verificación completa.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
### Redeteccion en QA y estado de duplicidad (2026-10-13)

- Los 12 warnings `UX-010` reaparecieron en el gate durante la certificación de **DEV-260**
  (`docs/adr/`, sin cambios en `src/`), lo que confirma que son deuda viva y no un residuo.
- **DEV-173 se cerró igual, y por eso este ítem es el único owning del defecto.** En su
  propio texto figuraba como bloqueada: *"Requiere el conteo real de botones sin nombre
  accesible, que depende de adoptar el motor upstream con los dos fixes de UX-010 (DEV-188).
  No se cierra declarando '0' porque el 0 de UX-010 es un techo, no una prueba"*. El ítem
  está en `done`, pero la medición que su AC #4 exigía nunca se pudo cerrar: el conteo real
  sigue siendo desconocido. **Este es el único ítem del backlog que puede producir ese dato.**
- El hallazgo ya estaba documentado además en DEV-217 (*"los 12 casos residuales de UX-010"*,
  preservados en el baseline con rutas POSIX) y DEV-258 (*"las 12 advertencias son los falsos
  positivos documentados de UX-010"*). **Nadie debe abrir una tarea nueva para esto**: este
  ítem es el owning del defecto.
- Se descartó crear una tarea propia para el fix: habría duplicado el ítem. El alcance,
  la evidencia y la tabla de los 12 sitios viven acá.
### Medición contra el tarball publicado (2026-10-06)

`@gripm/playbook@2.1.0` verificado por shasum: `dcf2e433b8ad616bf0bc724db2496644ac7eade9`,
coincidente con el declarado. Todas las corridas son contra el **tarball del
registro**, no contra el repo, y con **baseline vacío** (sin `audit-ux-baseline.json`
al lado del script, que es lo que ancla a `ROOT`).

**UX-010 sobre `gripm/src` con el motor 2.1.0: 0 hallazgos.** De los 127 que reportaba
el fork, **0 son reales**. Confirma el diagnóstico y lo mejora: la estimación previa
era "~101 falsos sobre 191 candidatos, genuinos entre 0 y 90"; el valor real es 0.

| Regla | Fork local | Upstream 2.1.0 | Δ |
| :--- | ---: | ---: | :--- |
| UX-002 atajos físicos | 5 | 0 | −5 |
| UX-006 oclusión inferior | 1 | 0 | −1 |
| UX-007 hacinamiento | 34 | 71 | **×2** |
| UX-010 sin nombre accesible | 127 | **0** | −127 |
| UX-011 tamaño de fuente | 294 | 294 | = |
| UX-012 sin feedback táctil | 23 | 23 | = |

**UX-002 → 0 es una corrección genuina, no sobre-supresión.** Los dos `<kbd>` reales
(`FilterBar.tsx:187` con `hidden sm:inline`, `SettingsView.tsx:667` con
`hidden sm:inline-block`) tienen exactamente el escape que la regla documenta. Los
otros 3 hallazgos del fork eran comentarios de código (`// Keyboard shortcut ⌘S...`),
que no se renderizan.

### UX-010 en 2.1.0: dos defectos residuales

Aun así, **el 0 no es totalmente confiable**. Aislados contra el tarball:

| Fixture | Resultado esperado | 2.1.0 |
| :--- | :--- | :--- |
| `<button aria-label="editar"><Icon/></button>` | no reportar | ✅ |
| `<button>Guardar</button>` | no reportar | ✅ |
| `<button><span>Cerrar</span></button>` | no reportar | ✅ |
| `<button><Icon/></button>` | **reportar** | ✅ |
| `<button>` multilínea, solo `<Trash/>` | **reportar** | ✅ (su AC #4) |
| `<button>` multilínea + `<span>Eliminar</span>` | no reportar | ❌ **reporta** |
| `<div role="button" tabIndex={0}>` + solo `<Settings/>` | **reportar** | ❌ **no reporta** |

**Defecto A - `unlessVisibleText` no cubre el caso multilínea.** El escape existe pero
no lee el texto cuando el elemento ocupa varias líneas. Réplica mínima:

```tsx
<button type="button" onClick={() => {}} className="p-1">
  <Trash />
  <span>Eliminar</span>
</button>
```

**Defecto B - no detecta icon-only en elementos que no son `<button>`.** `role="button"`
está en la lista `line` de UX-010, pero un `div` con `role="button"` y solo un icono
como hijo pasa limpio. Réplica mínima:

```tsx
<div role="button" tabIndex={0} onClick={() => {}} className="p-1">
  <Settings />
</div>
```

Impacto en `gripm`: bajo, porque el código usa `<button>` nativo casi siempre. Pero
significa que **AC #4 de DEV-173 no puede cerrarse declarando "0 accesibilidad"**: el
0 de UX-010 es un techo, no una prueba.

### UX-006 → 0: no concluyente, requiere verificación visual

El precondición estructural de UX-006 **sí está presente**: `App.tsx:1450` define una
navegación fija `fixed bottom-0 ... md:hidden` y `App.tsx:1272` es el `<main>` con
`pb-16`. Midiendo alturas, la navegación ronda los 57px (botones `min-h-[48px]` +
`py-1` + borde) contra `pb-16` = 64px, así que probablemente no haya oclusión real y
el 0 sea correcto.

No se puede afirmar sin renderizar. Queda como verificación pendiente, no como
regresión confirmada.

### UX-007 se duplica: 34 → 71

El rediseño de `buildUnits` produce unidades más pequeñas, así que la misma línea se
cuenta en más de una unidad. No es un aumento de defectos reales sino de granularidad.
Al migrar, el baseline debe regenerarse con el conteo nuevo.

### Formato del snapshot: compatible

El `fingerprint` de upstream es **byte a byte idéntico** al local:

```js
const normalized = (finding.snippet || finding.message || '').replace(/\s+/g, ' ').trim();
const digest = crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 12);
return `${finding.rule}|${finding.file}|${digest}`;
```

No hay migración de formato. El snapshot se regenera de todos modos porque el motor
cambió (rediseño de `buildUnits` +fin de `break`), y eso reagrupa las unidades y
mueve los hashes.

### Estado de `ENV-001`: ya cubierto, no hay nada que migrar

`scripts/test-parser.js` sección 6.3 ya verifica el invariante leyendo `src/index.css`
directamente, sin pasar por el auditor:

```js
const cssNow = fs.readFileSync(path.join(ROOT_DIR, 'src', 'index.css'), 'utf8');
const htmlBlock = cssNow.match(/(^|[,\s}])html\s*\{([\s\S]*?)\}/);
assert.ok(htmlBlock[2].includes('overflow-y: scroll'), ...);
assert.ok(htmlBlock[2].includes('scrollbar-gutter: stable'), ...);
```

Ese test sobrevive al sync. Lo único que depende del fork son 4 asserts de 6.2:
`ENV_GUTTER = 'ENV-001'`, `auditEnvInvariants`, y las dos cadenas de propiedades
dentro del fuente del auditor.

### Corrección al registro de DEV-173

La causa raíz del falso positivo de UX-010 **no era `lineMatches`**. Era `buildUnits`:
contaba `<` contra `>` como caracteres, sin distinguir un self-closing `<Icon />` de
un elemento con hijos, así que `<button>` y su contenido caían en unidades distintas y
"el contenido de este elemento" no era una pregunta computable.

Aplicar solo el fix de `lineMatches` (usar `unit.text` en vez de `content`) es
correcto pero **insuficiente**, y por sí solo **regresiona `UX-006`**: deja de detectar
el caso multilínea que el fixture original no cubría.

Upstream lo resolvió con anidamiento real y tres granularidades por unidad:

| Campo | Incluye | Checks que lo leen |
| :--- | :--- | :--- |
| `text` | Tag de apertura y sus atributos | `line`, `alsoLine`, `unlessLine` |
| `ownContent` | Apertura, cierre y nodos de texto propios, sin descendientes | `alsoContent` |
| `scopeText` | El elemento más todos sus descendientes | `needsContent`, `unlessContent`, `unlessVisibleText` |

### Contato con upstream

Respuesta enviada en este ítem (no por chat), según lo que pidió la carta upstream.

Correcciones que aceptamos sobre nuestro reporte:

- La reproducción mínima declaraba "2 hallazgos, ambos falsos" **contra la copia local
  sin `break`**. Contra upstream (con `break`) reporta **1**, porque el `break` cortaba
  antes del segundo caso. Es decir, el `break` era lo que ocultaba el bug de
  `needsContent`, y por eso el fixture de 2 casos era incomprobable.
- El AC de diagnóstico del bug de `needsContent` apuntaba a `lineMatches`; la causa
  real era `buildUnits`. Corregido acá.

---

## Respuesta a la carta upstream del 2026-10-06

> Publicada en este ítem, no por chat, según lo que pidió la carta.
> Fecha: 2026-10-06 · Referencia upstream: `@gripm/playbook` (motor sin publicar,
> se coordina por release `@gripm/playbook@2.2.0`).

Recibimos la carta. Coincidimos con el diagnóstico y aceptamos las dos correcciones.

**Aceptamos la corrección sobre el `break`.** Nuestro reporte decía "2 hallazgos,
ambos falsos" sin aclarar contra qué copia, y eso fue impreciso. Era contra nuestra
copia local, que ya no tenía el `break`. Contra upstream reporta 1, porque el `break`
cortaba el recorrido antes del segundo caso. La lectura que hacen - que el `break`
era lo que ocultaba el bug de `needsContent`, y que por eso nuestro fixture de 2
casos era incomprobable - es correcta y no la habíamos visto.

**Aceptamos la corrección sobre la causa raíz.** Apuntamos a `lineMatches`. La causa
era `buildUnits`. El rediseño con `text` / `ownContent` / `scopeText` resuelve el
caso multilínea que nuestra reproducción no cubría, y el finding de que el fix
literal de `lineMatches` regresiona UX-006 es un dato que no teníamos.

**Medición de la divergencia, corregida:** 270 líneas solo en `gripm`, 358 solo en
upstream.

**Confirmado: `ENV-001` y `ENV-002` viven dentro del archivo bifurcado** (0
ocurrencias upstream). Tenías razón en que no pueden "seguir locales" si dejamos de
preservar el archivo, y en que la Tarea 1 no está bloqueada por `ENV-002` sino por
la falta de API para componer. Queda acordado: seguimos bifurcados hasta 2.2.0, con
fecha de fin.

**Dos hallazgos de la migración que no estaban en la carta**, por si los quieren
del lado de ustedes:

1. El snapshot se ancla a `path.join(ROOT, BASELINE_NAME)`, o sea la **raíz del
   proyecto**. El nuestro estaba en scripts/audit-ux-baseline.json. Hay que moverlo o
   el motor no lo encuentra.
2. `npm run audit:ux:baseline` no existe en `gripm`; ese paso fallaría tal cual.

**Sobre `ENV-001`:** revisamos y ya está cubierto por el test 6.3 de
`scripts/test-parser.js`, que lee `src/index.css` directo y es independiente del
fork. Sobrevive al sync. Solo 4 asserts de 6.2 dependen del archivo bifurcado.

**Sobre el warning de la Tarea 3:** lo aceptamos y es el riesgo real de la
migración. No vamos a correr `--update-baseline` sobre las 487. El `fingerprint` es
byte a byte idéntico al nuestro, así que no hay migración de formato; se regenera
porque el motor cambió y eso reagrupa las unidades. La secuencia será leer la salida
completa con el motor nuevo, clasificar, y solo entonces snapshotear.

Una pregunta antes del próximo ciclo: **¿`ENV-002` entra en 2.1.0 o 2.2.0?** La
migración depende de que `truncate` en diálogo tenga una firma propia antes del sync,
porque mientras tanto no hay forma de expresarlo sin bifurcar. Si queda en discusión,
asumimos que habría que reimplementarlo localmente después del sync.

---

## Medición entregada a upstream (2026-10-06)

Corresponde a lo que pidieron: medir contra el tarball antes de invertir el día de
migración. Shasum verificado: `dcf2e433b8ad616bf0bc724db2496644ac7eade9`.

**UX-010 sobre `gripm/src` con 2.1.0 y baseline vacío: 0 hallazgos.** De los 127 del
fork, **0 son reales**. Mejora la estimación previa ("~101 falsos sobre 191, genuinos
entre 0 y 90"): el valor real es 0. Diagnóstico confirmado.

Pero **el 0 no es confiable al 100%**, con dos defectos residuales verificados sobre
el tarball:

1. `unlessVisibleText` no cubre el caso multilínea. Un `<button>` de varias líneas con
   icono **y** etiqueta de texto visible se reporta igual:
   ```tsx
   <button type="button" onClick={() => {}} className="p-1">
     <Trash />
     <span>Eliminar</span>
   </button>
   ```
2. No detecta icon-only en elementos que no son `<button>`. Un `div` con
   `role="button"` y solo un icono pasa limpio, aunque `role="button"` está en la
   lista `line` de UX-010:
   ```tsx
   <div role="button" tabIndex={0} onClick={() => {}} className="p-1">
     <Settings />
   </div>
   ```

Los cinco casos que sí importan están correctos: `aria-label` omitido, texto visible
omitido, `<span>` de texto visible omitido, icon-only reportado, y multilínea icon-only
reportado (su AC #4).

**UX-002 → 0 es corrección genuina**, no sobre-supresión: los dos `<kbd>` reales tienen
`hidden sm:inline` / `hidden sm:inline-block`, y los otros 3 hallazgos del fork eran
comentarios de código.

**UX-007 se duplica (34 → 71)** por granularidad de unidad, no por más defectos reales.

**UX-006 → 0 no es concluyente:** la precondición estructural está presente
(`App.tsx:1450` nav fija + `App.tsx:1272` `<main>` con `pb-16`), pero midiendo alturas
la nav ronda 57px contra 64px de `pb-16`, así que probablemente no haya oclusión. Se
verifica visualmente, no se presume regresión.

**Sobre el aviso de bins:** verificado. `gripm/package.json` declara `"gripm":
"bin/gripm.js"` sin prefijo `./`, así que no está afectado. Aplicamos `--dry-run` antes
de cada publish de todos modos.

**No ejecutamos nada:** la preservación del fork local (scripts/audit-ux-code.cjs) sigue intacta y no
corrimos `playbook:sync --force`. Seguimos bifurcados hasta 2.2.0, con fecha de fin.
<!-- SECTION:NOTES:END -->
<!-- SECTION:NOTES:END -->