import assert from 'node:assert';
import { parseBacklogMd } from '../backlogMdParser.ts';

/**
 * Category 3 of the parser round-trip integrity suite (DEV-300):
 * tests 16..24 covering the 5 standard sections with/without HTML markers and custom H2 headers.
 */
export function runParserRoundtripSectionTests(runTest) {
  runTest('16. Tarea con las 5 secciones completas usando marcadores HTML', () => {
    const md = `---
id: DEV-ALL-WITH-MARKERS
title: "All Sections with Markers"
status: doing
---

## Description
<!-- SECTION:DESCRIPTION:BEGIN -->
Descripción detallada con marcadores.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Primer criterio
- [ ] #2 Segundo criterio
<!-- AC:END -->

## Implementation Plan
<!-- SECTION:PLAN:BEGIN -->
1. Paso 1
2. Paso 2
<!-- SECTION:PLAN:END -->

## Implementation Notes
<!-- SECTION:NOTES:BEGIN -->
Notas de arquitectura y rendimiento.
<!-- SECTION:NOTES:END -->

## Final Summary
<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Cierre formal y métricas de entrega.
<!-- SECTION:FINAL_SUMMARY:END -->
`;
    const task = parseBacklogMd(md);
    assert.strictEqual(task.description, 'Descripción detallada con marcadores.');
    assert.strictEqual(task.acceptanceCriteria?.length, 2);
    assert.strictEqual(task.implementationPlan, '1. Paso 1\n2. Paso 2');
    assert.strictEqual(task.implementationNotes, 'Notas de arquitectura y rendimiento.');
    assert.strictEqual(task.finalSummary, 'Cierre formal y métricas de entrega.');
  });

  runTest('17. Tarea con las 5 secciones estándar SIN marcadores HTML (Markdown puro)', () => {
    const md = `---
id: DEV-ALL-NO-MARKERS
title: "All Sections Pure Markdown"
status: doing
---

## Description
Descripción pura sin marcadores HTML.

## Acceptance Criteria
- [x] #1 Criterio sin marcador
- [ ] #2 Criterio pendiente

## Implementation Plan
1. Paso sin marcador

## Implementation Notes
Nota pura sin marcador

## Final Summary
Resumen puro sin marcador
`;
    const task = parseBacklogMd(md);
    assert.strictEqual(task.description, 'Descripción pura sin marcadores HTML.');
    assert.strictEqual(task.acceptanceCriteria?.length, 2);
    assert.strictEqual(task.acceptanceCriteria?.[0].text, 'Criterio sin marcador');
    assert.strictEqual(task.acceptanceCriteria?.[0].checked, true);
    assert.strictEqual(task.acceptanceCriteria?.[1].text, 'Criterio pendiente');
    assert.strictEqual(task.acceptanceCriteria?.[1].checked, false);
    assert.strictEqual(task.implementationPlan, '1. Paso sin marcador');
    assert.strictEqual(task.implementationNotes, 'Nota pura sin marcador');
    assert.strictEqual(task.finalSummary, 'Resumen puro sin marcador');
  });

  runTest('18. Tarea con solo Description sin marcadores', () => {
    const md = `---
id: DEV-ONLY-DESC
title: "Only Description"
status: draft
---

## Description
Solo descripción.
`;
    const task = parseBacklogMd(md);
    assert.strictEqual(task.description, 'Solo descripción.');
    assert.strictEqual(task.acceptanceCriteria?.length ?? 0, 0);
    assert.strictEqual(task.implementationPlan, undefined);
    assert.strictEqual(task.implementationNotes, undefined);
    assert.strictEqual(task.finalSummary, undefined);
  });

  runTest('19. Tarea con solo Acceptance Criteria sin marcadores', () => {
    const md = `---
id: DEV-ONLY-AC
title: "Only AC"
status: draft
---

## Acceptance Criteria
- [ ] #1 Criterio único
`;
    const task = parseBacklogMd(md);
    assert.strictEqual(task.acceptanceCriteria?.length, 1);
    assert.strictEqual(task.acceptanceCriteria?.[0].text, 'Criterio único');
  });

  runTest('20. Tarea con solo Implementation Plan sin marcadores', () => {
    const md = `---
id: DEV-ONLY-PLAN
title: "Only Plan"
status: draft
---

## Implementation Plan
1. Paso solitario
`;
    const task = parseBacklogMd(md);
    assert.strictEqual(task.implementationPlan, '1. Paso solitario');
  });

  runTest('21. Tarea con solo Implementation Notes sin marcadores', () => {
    const md = `---
id: DEV-ONLY-NOTES
title: "Only Notes"
status: draft
---

## Implementation Notes
Nota solitaria
`;
    const task = parseBacklogMd(md);
    assert.strictEqual(task.implementationNotes, 'Nota solitaria');
  });

  runTest('22. Tarea con solo Final Summary sin marcadores', () => {
    const md = `---
id: DEV-ONLY-SUMMARY
title: "Only Summary"
status: draft
---

## Final Summary
Resumen solitario
`;
    const task = parseBacklogMd(md);
    assert.strictEqual(task.finalSummary, 'Resumen solitario');
  });

  runTest('23. Tarea con combinación mixta (unas con marcadores, otras sin)', () => {
    const md = `---
id: DEV-MIXED-MARKERS
title: "Mixed Markers"
status: draft
---

## Description
<!-- SECTION:DESCRIPTION:BEGIN -->
Descripción con marcador
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
- [x] #1 AC sin marcador

## Implementation Plan
<!-- SECTION:PLAN:BEGIN -->
Plan con marcador
<!-- SECTION:PLAN:END -->

## Implementation Notes
Notas sin marcador

## Final Summary
<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Resumen con marcador
<!-- SECTION:FINAL_SUMMARY:END -->
`;
    const task = parseBacklogMd(md);
    assert.strictEqual(task.description, 'Descripción con marcador');
    assert.strictEqual(task.acceptanceCriteria?.length, 1);
    assert.strictEqual(task.acceptanceCriteria?.[0].text, 'AC sin marcador');
    assert.strictEqual(task.implementationPlan, 'Plan con marcador');
    assert.strictEqual(task.implementationNotes, 'Notas sin marcador');
    assert.strictEqual(task.finalSummary, 'Resumen con marcador');
  });

  runTest('24. Encabezados H2 personalizados intercalados', () => {
    const md = `---
id: DEV-CUSTOM-H2
title: "Custom H2"
status: draft
---

## Description
Desc text

## Technical Context
Contexto que no debe pisar ninguna sección

## Acceptance Criteria
- [ ] #1 AC test
`;
    const task = parseBacklogMd(md);
    assert.strictEqual(task.description, 'Desc text');
    assert.strictEqual(task.acceptanceCriteria?.length, 1);
  });
}
