import assert from 'node:assert';
import {
  parseBacklogMd,
  serializeBacklogMd,
  unquoteYamlScalar,
  getCodeFenceRanges,
  isOffsetInFence,
  extractMarkerContent,
  extractSectionBlock,
  parseInlineList,
  generateMonolithicBacklogMd
} from './backlogMdParser.ts';
import { runParserRoundtripSectionTests } from './testHelpers/parserRoundtripSections.js';
import { runParserRoundtripPart2 } from './test-parser-roundtrip-part2.js';

console.log('🧪 Iniciando suite de pruebas de integridad round-trip (DEV-300)...');
let testsPassed = 0;

function runTest(name, fn) {
  try {
    fn();
    testsPassed++;
  } catch (err) {
    console.error(`❌ Test falló: "${name}"`);
    throw err;
  }
}

// ============================================================================
// Categoría 1: UTF-8 BOM y Saltos de Línea
// ============================================================================

runTest('1. Soporte para archivo con UTF-8 BOM (\\uFEFF)', () => {
  const md = '\uFEFF---\nid: DEV-BOM-1\ntitle: "Task with BOM"\nstatus: draft\n---\n\n## Description\nHello BOM';
  const task = parseBacklogMd(md);
  assert.strictEqual(task.id, 'DEV-BOM-1');
  assert.strictEqual(task.title, 'Task with BOM');
  assert.strictEqual(task.description, 'Hello BOM');
});

runTest('2. Soporte para archivo sin salto de línea final tras el cierre ---', () => {
  const md = '---\nid: DEV-NO-NL\ntitle: "Task without trailing newline"\nstatus: draft\n---';
  const task = parseBacklogMd(md);
  assert.strictEqual(task.id, 'DEV-NO-NL');
  assert.strictEqual(task.title, 'Task without trailing newline');
  assert.strictEqual(task.description, undefined);
});

runTest('3. Soporte para archivo con BOM y sin salto de línea final tras ---', () => {
  const md = '\uFEFF---\nid: DEV-BOM-NO-NL\ntitle: "BOM no newline"\nstatus: doing\n---';
  const task = parseBacklogMd(md);
  assert.strictEqual(task.id, 'DEV-BOM-NO-NL');
  assert.strictEqual(task.title, 'BOM no newline');
  assert.strictEqual(task.status, 'doing');
});

runTest('4. Archivo con saltos de línea Windows CRLF (\\r\\n)', () => {
  const md = '---\r\nid: DEV-CRLF\r\ntitle: "Windows CRLF"\r\nstatus: ready\r\n---\r\n\r\n## Description\r\n\r\n<!-- SECTION:DESCRIPTION:BEGIN -->\r\nLinea 1\r\nLinea 2\r\n<!-- SECTION:DESCRIPTION:END -->\r\n';
  const task = parseBacklogMd(md);
  assert.strictEqual(task.id, 'DEV-CRLF');
  assert.strictEqual(task.status, 'ready');
  assert.ok(task.description?.includes('Linea 1'));
  assert.ok(task.description?.includes('Linea 2'));
});

runTest('5. Archivo con saltos de línea mixtos LF y CRLF', () => {
  const md = '---\nid: DEV-MIXED\r\ntitle: "Mixed Linebreaks"\nstatus: draft\r\n---\n## Description\r\nContenido mixto\n';
  const task = parseBacklogMd(md);
  assert.strictEqual(task.id, 'DEV-MIXED');
  assert.strictEqual(task.description, 'Contenido mixto');
});

// ============================================================================
// Categoría 2: Bloques de Código Cercados y Falsos Delimitadores
// ============================================================================

runTest('6. Descripción con H2 (## Acceptance Criteria) dentro de fence con backticks (```)', () => {
  const md = `---
id: DEV-FENCE-H2
title: "Fence with H2"
status: draft
---

## Description
<!-- SECTION:DESCRIPTION:BEGIN -->
Ejemplo de sintaxis:
\`\`\`markdown
## Acceptance Criteria
- [ ] fake ac 1
- [ ] fake ac 2
\`\`\`
Texto posterior que debe preservarse intacto.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Criterio real
<!-- AC:END -->
`;
  const task = parseBacklogMd(md);
  assert.ok(task.description?.includes('## Acceptance Criteria'));
  assert.ok(task.description?.includes('Texto posterior que debe preservarse intacto.'));
  assert.strictEqual(task.acceptanceCriteria?.length, 1);
  assert.strictEqual(task.acceptanceCriteria?.[0].text, 'Criterio real');
  assert.strictEqual(task.acceptanceCriteria?.[0].checked, true);
});

runTest('7. Descripción con H2 (## Implementation Plan) dentro de fence con tildes (~~~)', () => {
  const md = `---
id: DEV-TILDE-H2
title: "Tilde fence"
status: draft
---

## Description
<!-- SECTION:DESCRIPTION:BEGIN -->
\`\`\`
code
\`\`\`
~~~markdown
## Implementation Plan
1. Fake step
~~~
Texto final descripción.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Plan
<!-- SECTION:PLAN:BEGIN -->
1. Paso real
<!-- SECTION:PLAN:END -->
`;
  const task = parseBacklogMd(md);
  assert.ok(task.description?.includes('## Implementation Plan'));
  assert.ok(task.description?.includes('Texto final descripción.'));
  assert.strictEqual(task.implementationPlan, '1. Paso real');
});

runTest('8. Fence de 4 backticks que encierra bloque de 3 backticks con H2', () => {
  const md = `---
id: DEV-NESTED-FENCE
title: "Nested Fences"
status: draft
---

## Description
<!-- SECTION:DESCRIPTION:BEGIN -->
\`\`\`\`markdown
\`\`\`markdown
## Acceptance Criteria
- [ ] Nested fake AC
\`\`\`
\`\`\`\`
Texto post 4 backticks.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 AC fuera de código
<!-- AC:END -->
`;
  const task = parseBacklogMd(md);
  assert.ok(task.description?.includes('Texto post 4 backticks.'));
  assert.strictEqual(task.acceptanceCriteria?.length, 1);
  assert.strictEqual(task.acceptanceCriteria?.[0].text, 'AC fuera de código');
});

runTest('9. Marcador HTML <!-- AC:BEGIN --> dentro de bloque de código', () => {
  const md = `---
id: DEV-AC-MARKER-IN-CODE
title: "AC Marker in Code"
status: draft
---

## Description
<!-- SECTION:DESCRIPTION:BEGIN -->
Código con marcador:
\`\`\`markdown
<!-- AC:BEGIN -->
- [ ] AC intruso en bloque de código
<!-- AC:END -->
\`\`\`
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 AC genuino
<!-- AC:END -->
`;
  const task = parseBacklogMd(md);
  assert.strictEqual(task.acceptanceCriteria?.length, 1);
  assert.strictEqual(task.acceptanceCriteria?.[0].text, 'AC genuino');
});

runTest('10. Marcador HTML <!-- SECTION:PLAN:BEGIN --> dentro de bloque de código', () => {
  const md = `---
id: DEV-PLAN-MARKER-IN-CODE
title: "Plan Marker in Code"
status: draft
---

## Description
<!-- SECTION:DESCRIPTION:BEGIN -->
\`\`\`markdown
<!-- SECTION:PLAN:BEGIN -->
Plan falso
<!-- SECTION:PLAN:END -->
\`\`\`
<!-- SECTION:DESCRIPTION:END -->

## Implementation Plan
<!-- SECTION:PLAN:BEGIN -->
Plan auténtico
<!-- SECTION:PLAN:END -->
`;
  const task = parseBacklogMd(md);
  assert.strictEqual(task.implementationPlan, 'Plan auténtico');
});

runTest('11. Marcador HTML <!-- SECTION:NOTES:BEGIN --> dentro de bloque de código', () => {
  const md = `---
id: DEV-NOTES-IN-CODE
title: "Notes in Code"
status: draft
---

## Description
<!-- SECTION:DESCRIPTION:BEGIN -->
\`\`\`
<!-- SECTION:NOTES:BEGIN -->
Notas falsas
<!-- SECTION:NOTES:END -->
\`\`\`
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes
<!-- SECTION:NOTES:BEGIN -->
Notas verdaderas
<!-- SECTION:NOTES:END -->
`;
  const task = parseBacklogMd(md);
  assert.strictEqual(task.implementationNotes, 'Notas verdaderas');
});

runTest('12. Marcador HTML <!-- SECTION:FINAL_SUMMARY:BEGIN --> dentro de bloque de código', () => {
  const md = `---
id: DEV-SUMMARY-IN-CODE
title: "Summary in Code"
status: draft
---

## Description
<!-- SECTION:DESCRIPTION:BEGIN -->
\`\`\`
<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Resumen falso
<!-- SECTION:FINAL_SUMMARY:END -->
\`\`\`
<!-- SECTION:DESCRIPTION:END -->

## Final Summary
<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Resumen verificado
<!-- SECTION:FINAL_SUMMARY:END -->
`;
  const task = parseBacklogMd(md);
  assert.strictEqual(task.finalSummary, 'Resumen verificado');
});

runTest('13. Acceptance Criteria con checkbox dentro de bloque de código', () => {
  const md = `---
id: DEV-AC-CHECKBOX-IN-CODE
title: "Checkbox in Code"
status: draft
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 AC exterior 1
\`\`\`markdown
- [ ] Fake checkbox inside code snippet
\`\`\`
- [ ] #2 AC exterior 2
<!-- AC:END -->
`;
  const task = parseBacklogMd(md);
  assert.strictEqual(task.acceptanceCriteria?.length, 2);
  assert.strictEqual(task.acceptanceCriteria?.[0].text, 'AC exterior 1');
  assert.strictEqual(task.acceptanceCriteria?.[0].checked, true);
  assert.strictEqual(task.acceptanceCriteria?.[1].text, 'AC exterior 2');
  assert.strictEqual(task.acceptanceCriteria?.[1].checked, false);
});

runTest('14. Implementation Plan con bloque de código mencionando ## Implementation Notes', () => {
  const md = `---
id: DEV-PLAN-WITH-H2
title: "Plan with H2 code"
status: draft
---

## Implementation Plan
<!-- SECTION:PLAN:BEGIN -->
1. Revisar configuración.
\`\`\`markdown
## Implementation Notes
Nota en código
\`\`\`
2. Ejecutar validación.
<!-- SECTION:PLAN:END -->

## Implementation Notes
<!-- SECTION:NOTES:BEGIN -->
Nota técnica real.
<!-- SECTION:NOTES:END -->
`;
  const task = parseBacklogMd(md);
  assert.ok(task.implementationPlan?.includes('2. Ejecutar validación.'));
  assert.strictEqual(task.implementationNotes, 'Nota técnica real.');
});

runTest('15. Implementation Notes con bloque de código mencionando ## Final Summary', () => {
  const md = `---
id: DEV-NOTES-WITH-H2
title: "Notes with H2 code"
status: draft
---

## Implementation Notes
<!-- SECTION:NOTES:BEGIN -->
Detalles de integración:
\`\`\`markdown
## Final Summary
Resumen en código
\`\`\`
Fin de notas.
<!-- SECTION:NOTES:END -->

## Final Summary
<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Resumen final auténtico.
<!-- SECTION:FINAL_SUMMARY:END -->
`;
  const task = parseBacklogMd(md);
  assert.ok(task.implementationNotes?.includes('Fin de notas.'));
  assert.strictEqual(task.finalSummary, 'Resumen final auténtico.');
});

// ============================================================================
// Categoría 3: Extracción de las 5 Secciones con y sin Marcadores HTML
// ============================================================================
runParserRoundtripSectionTests(runTest);

runParserRoundtripPart2(runTest);

console.log(`\n🎉 Suite completada con éxito: ${testsPassed}/52 pruebas pasaron cleanly!`);
