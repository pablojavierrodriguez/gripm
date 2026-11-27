---
id: DEV-394
title: "Fase 4: Sugerencias semánticas opt-in para relaciones no obvias"
status: ideas
created_date: '2026-11-27'
updated_date: '2026-11-27'
labels:
  - "graph"
  - "discovery"
  - "semantic"
  - "graphrag"
dependencies:
  - "DEV-388"
parent: "DEV-386"
priority: low
type: feature
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
### Problem Statement
El grafo determinístico captura las relaciones que el usuario declaró: dependencias, jerarquías, sprints, releases, módulos y archivos. No captura relaciones latentes: dos tareas que abordan el mismo problema con vocabulario distinto, una decisión de arquitectura que explica un bug, o un criterio de aceptación que contradice otro.

La tentación es aplicar GraphRAG o embeddings. Para Gripm, esa es la opción con peor relación valor/costo: los datos ya son estructurados y determinísticos, el volumen es de cientos de nodos y el costo de un pipeline de extracción con LLM es alto en latencia, dinero y superficie de alucinación.

Esta tarea es de descubrimiento. No se implementa nada hasta que exista evidencia de que la similitud léxica y la expansión por grafo de DEV-393 no alcanzan.

### Hipótesis a validar
1. Existe una clase de relación útil que ni el frontmatter ni la similitud léxica detectan.
2. Esa clase de relación justifica el costo de un modelo semántico.
3. Un enfoque local-first puede entregarla sin enviar el backlog a un tercero.

### Opciones a evaluar
| Opción | Ventaja | Riesgo |
| :--- | :--- | :--- |
| Solo léxico y grafo (baseline de DEV-393) | Determinístico, cero costo, auditable | No detecta sinónimos ni paráfrasis |
| Embeddings locales con un modelo pequeño | Privacidad, sin red | Peso del modelo, calidad variable, mantenimiento |
| Embeddings vía proveedor externo | Calidad alta | Envía datos del backlog a un tercero, costo por token |
| Extracción de relaciones con LLM | Relaciones ricas | Alucinación, revisión humana obligatoria, costo alto |
| GraphRAG con comunidades y resúmenes | Buen retrieval global | Complejidad y costo desproporcionados para 382 nodos |

### Guardrails no negociables
- Toda relación sugerida se marca como `proposed`, con `confidence` y `source`.
- Ninguna relación sugerida se persiste sin aprobación humana explícita.
- Ningún dato del backlog se envía a un proveedor externo por defecto.
- La sugerencia nunca modifica el estado de una tarea ni la promueve a `ready`.
- El baseline determinístico debe seguir siendo el comportamiento por defecto.

### Criterios de promoción a `draft`
Esta tarea solo se refina si se cumplen los cuatro:
1. El baseline léxico de DEV-393 tiene una tasa de falsos negativos medida y documentada sobre una muestra etiquetada por el PO.
2. Se identifican al menos diez relaciones reales que el baseline no detecta.
3. Existe una opción local-first cuyo costo de instalación y peso sean compatibles con la distribución de npm.
4. El PO aprueba el costo y el riesgo residual por escrito en la tarea.

### Bounded Scope & Decisions (Gate R1)
- **In-Scope:**
  - Investigación, benchmark del baseline, evaluación de opciones y memo de decisión.
- **Out-of-Scope:**
  - Implementar embeddings, GraphRAG, extracción con LLM o cualquier dependencia nueva.
  - Modificar el grafo canónico.
  - Cambiar el comportamiento por defecto de Gripm.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 Existe un memo de decisión en `docs/` que compara las cinco opciones con costo, privacidad, calidad esperada y riesgo, y recomienda una sola con justificación
- [ ] #2 Se midió el baseline léxico de DEV-393 sobre una muestra etiquetada por el PO y se documentaron precisión, recall y falsos negativos
- [ ] #3 Se identificaron al menos diez relaciones reales no detectadas por el baseline, con enlaces a las tareas concretas
- [ ] #4 Se evaluó al menos una opción local-first con peso, licencia, requisitos de runtime y compatibilidad con Node 20 y con el empaquetado de npm
- [ ] #5 Los cuatro criterios de promoción a `draft` están respondidos de forma explícita y el PO registró su decisión en esta tarea
- [ ] #6 Si la decisión es no avanzar, la tarea se marca `dismissed` con `dismissed_reason` que explique por qué el baseline determinístico es suficiente
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. **Baseline.**
   - Tomar la salida de `gripm graph --duplicates` de DEV-393.
   - Seleccionar una muestra de 30 a 50 pares de tareas con el PO.
   - Etiquetar manualmente como relación real, falso positivo o falso negativo.

2. **Investigación de opciones.**
   - Medir peso y licencia de al menos un modelo de embeddings local compatible con Node.
   - Estimar costo por 1.000 tareas para la opción de proveedor externo.
   - Revisar la documentación de GraphRAG y evaluar si el caso de uso justifica comunidades y resúmenes.

3. **Memo.**
   - Escribir `docs/SEMANTIC_RELATIONS_EVALUATION.md` con la comparación y la recomendación.
   - Incluir el riesgo de alucinación y el costo de revisión humana.

4. **Decisión.**
   - Registrar en esta tarea la decisión del PO: promover a `draft`, mantener en `ideas` o `dismissed`.
   - Si se promueve, crear la tarea de implementación con ACs verificables y guardrails.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- **No implementar nada en esta fase.** El único entregable es evidencia y una decisión.
- **El baseline puede ser suficiente.** Si el 80% del valor está en dependencias, releases, módulos y archivos, invertir en semántica es optimización prematura.
- **Privacidad primero.** Un backlog contiene decisiones internas, nombres de clientes y deuda técnica. Enviarlo a un proveedor externo sin consentimiento explícito es inaceptable.
- **Relación con la épica:** DEV-394 no bloquea el cierre de DEV-386. Es una línea de exploración independiente.
<!-- SECTION:NOTES:END -->
