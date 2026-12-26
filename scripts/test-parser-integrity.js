import assert from 'node:assert';
import path from 'node:path';
import {
  parseBacklogMd,
  serializeBacklogMd,
  generateTaskFilename,
  parseInlineList,
  extractSectionBlock
} from './backlogMdParser.ts';

console.log('Testing backlogMdParser integrity (DEV-132 / DEV-137 / DEV-281 / DEV-289 / DEV-292)...');

// 8. DEV-132: Marcadores literales de sección en texto libre (descripción, plan, notas).
{
  const taskWithLiteralMarkers = {
    id: 'DEV-132-TEST',
    title: 'Tarea de prueba con marcadores literales',
    status: 'draft',
    priority: 'high',
    type: 'bug',
    description: [
      'Esta tarea documenta cómo redactar criterios de aceptación.',
      'Por ejemplo, un bloque de criterios tiene este formato:',
      '```markdown',
      '<!-- AC:BEGIN -->',
      '- [ ] #1 Criterio falso dentro de la descripción',
      '<!-- AC:END -->',
      '```',
      'Y un plan tiene:',
      '<!-- SECTION:PLAN:BEGIN -->',
      '1. Plan falso en descripción',
      '<!-- SECTION:PLAN:END -->'
    ].join('\n'),
    acceptanceCriteria: [
      { index: 1, text: 'Primer criterio real y verificado', checked: true },
      { index: 2, text: 'Segundo criterio real pendiente', checked: false }
    ],
    implementationPlan: [
      '1. Implementar la solución real.',
      'Nota: también incluye un marcador de notas de ejemplo:',
      '<!-- SECTION:NOTES:BEGIN --> notas de ejemplo <!-- SECTION:NOTES:END -->'
    ].join('\n'),
    implementationNotes: [
      'Notas técnicas reales.',
      'Ejemplo de resumen:',
      '<!-- SECTION:FINAL_SUMMARY:BEGIN --> resumen ejemplo <!-- SECTION:FINAL_SUMMARY:END -->'
    ].join('\n')
  };

  const serialized = serializeBacklogMd(taskWithLiteralMarkers);

  assert.ok(serialized.includes('<!\\-- AC:BEGIN -->'), 'DEV-132: el marcador AC:BEGIN en texto libre debe neutralizarse en el write path');
  assert.ok(serialized.includes('<!\\-- SECTION:PLAN:BEGIN -->'), 'DEV-132: el marcador SECTION:PLAN:BEGIN en texto libre debe neutralizarse');

  assert.ok(serialized.includes('## Acceptance Criteria\n\n<!-- AC:BEGIN -->'), 'DEV-132: el marcador estructural real de AC debe preservarse');
  assert.ok(serialized.includes('## Implementation Plan\n\n<!-- SECTION:PLAN:BEGIN -->'), 'DEV-132: el marcador estructural real de PLAN debe preservarse');

  const reparsed = parseBacklogMd(serialized);

  assert.strictEqual(reparsed.acceptanceCriteria?.length, 2, 'DEV-132: deben recuperarse exactamente los 2 ACs reales');
  assert.strictEqual(reparsed.acceptanceCriteria?.[0].text, 'Primer criterio real y verificado');
  assert.strictEqual(reparsed.acceptanceCriteria?.[0].checked, true);
  assert.strictEqual(reparsed.acceptanceCriteria?.[1].text, 'Segundo criterio real pendiente');
  assert.strictEqual(reparsed.acceptanceCriteria?.[1].checked, false);

  assert.ok(reparsed.implementationPlan?.includes('1. Implementar la solución real.'), 'DEV-132: el plan real debe preservarse');
  assert.ok(reparsed.implementationPlan?.includes('<!-- SECTION:NOTES:BEGIN -->'), 'DEV-132: el texto literal dentro del plan debe desescaparse');

  assert.ok(reparsed.implementationNotes?.includes('Notas técnicas reales.'), 'DEV-132: las notas reales deben preservarse');
  assert.ok(reparsed.implementationNotes?.includes('<!-- SECTION:FINAL_SUMMARY:BEGIN -->'), 'DEV-132: el texto literal dentro de notas debe desescaparse');

  assert.ok(reparsed.description?.includes('<!-- AC:BEGIN -->'), 'DEV-132: la descripción debe recuperar el texto literal original');
  assert.ok(reparsed.description?.includes('<!-- SECTION:PLAN:BEGIN -->'), 'DEV-132: el plan literal en la descripción debe recuperarse');

  const rawLegacyMarkdown = [
    '---',
    'id: DEV-RAW-TEST',
    'title: "Tarea con marcadores crudos"',
    'status: draft',
    'priority: p1',
    'type: bug',
    '---',
    '',
    '## Description',
    '',
    '<!-- SECTION:DESCRIPTION:BEGIN -->',
    'Texto con marcador crudo no escapado:',
    '<!-- AC:BEGIN -->',
    '- [ ] #1 AC intruso',
    '<!-- AC:END -->',
    '<!-- SECTION:DESCRIPTION:END -->',
    '',
    '## Acceptance Criteria',
    '',
    '<!-- AC:BEGIN -->',
    '- [x] #1 AC genuino',
    '<!-- AC:END -->',
    '',
    '## Implementation Plan',
    '',
    '<!-- SECTION:PLAN:BEGIN -->',
    'Plan genuino',
    '<!-- SECTION:PLAN:END -->'
  ].join('\n');

  const parsedRaw = parseBacklogMd(rawLegacyMarkdown);
  assert.strictEqual(parsedRaw.acceptanceCriteria?.length, 1, 'DEV-132: no debe capturar el AC intruso de la descripción');
  assert.strictEqual(parsedRaw.acceptanceCriteria?.[0].text, 'AC genuino');
  assert.strictEqual(parsedRaw.acceptanceCriteria?.[0].checked, true);
  assert.strictEqual(parsedRaw.implementationPlan, 'Plan genuino');
}
console.log('✅ DEV-132: Section markers in free text isolated, escaped and round-tripped without pollution');

// DEV-137: Estimation model, persistence and parsing (Fibonacci & T-shirt)
{
  const fibonacciMd = `---
id: DEV-EST-1
title: "Fibonacci estimation test"
status: draft
estimate: 5
priority: p2
---

## Description
Test
`;
  const parsedFib = parseBacklogMd(fibonacciMd);
  assert.strictEqual(parsedFib.estimate, 5, 'DEV-137: Debe parsear estimación numérica Fibonacci como número');

  const serializedFib = serializeBacklogMd(parsedFib);
  assert.ok(serializedFib.includes('estimate: 5'), 'DEV-137: Debe serializar estimate numérico en frontmatter');
  const roundTripFib = parseBacklogMd(serializedFib);
  assert.strictEqual(roundTripFib.estimate, 5, 'DEV-137: Round-trip numérico debe conservar el valor');

  const tshirtMd = `---
id: DEV-EST-2
title: "T-shirt estimation test"
status: draft
estimate: XL
priority: p1
---

## Description
Test
`;
  const parsedTshirt = parseBacklogMd(tshirtMd);
  assert.strictEqual(parsedTshirt.estimate, 'XL', 'DEV-137: Debe parsear estimación T-shirt como string');

  const serializedTshirt = serializeBacklogMd(parsedTshirt);
  assert.ok(serializedTshirt.includes('estimate: "XL"'), 'DEV-137: Debe serializar estimate string en frontmatter');
  const roundTripTshirt = parseBacklogMd(serializedTshirt);
  assert.strictEqual(roundTripTshirt.estimate, 'XL', 'DEV-137: Round-trip string debe conservar el valor');

  const aliasMd = `---
id: DEV-EST-3
title: "Story points alias test"
status: draft
story_points: 13
---

## Description
Test
`;
  const parsedAlias = parseBacklogMd(aliasMd);
  assert.strictEqual(parsedAlias.estimate, 13, 'DEV-137: Debe soportar story_points como alias de estimate');
}
console.log('✅ DEV-137: Estimation model parsing, serialization and aliases passed');

// DEV-281: startDate and dueDate parsing, serialization and round-trip
{
  const timelineMd = `---
id: DEV-TL-1
title: "Timeline task test"
status: doing
start_date: '2026-10-15'
due_date: '2026-10-30'
---

## Description
Timeline test description
`;
  const parsed = parseBacklogMd(timelineMd);
  assert.strictEqual(parsed.startDate, '2026-10-15', 'DEV-281: Debe parsear start_date');
  assert.strictEqual(parsed.dueDate, '2026-10-30', 'DEV-281: Debe parsear due_date');

  const serialized = serializeBacklogMd(parsed);
  assert.ok(serialized.includes('start_date: "2026-10-15"'), 'DEV-281: Debe serializar start_date');
  assert.ok(serialized.includes('due_date: "2026-10-30"'), 'DEV-281: Debe serializar due_date');

  const roundTrip = parseBacklogMd(serialized);
  assert.strictEqual(roundTrip.startDate, '2026-10-15', 'DEV-281: Round-trip debe preservar startDate');
  assert.strictEqual(roundTrip.dueDate, '2026-10-30', 'DEV-281: Round-trip debe preservar dueDate');

  const aliasMd = `---
id: DEV-TL-2
title: "Target date alias test"
status: draft
startDate: '2026-11-01'
target_date: '2026-11-20'
---

## Description
Alias test
`;
  const parsedAlias = parseBacklogMd(aliasMd);
  assert.strictEqual(parsedAlias.startDate, '2026-11-01', 'DEV-281: Debe soportar startDate');
  assert.strictEqual(parsedAlias.dueDate, '2026-11-20', 'DEV-281: Debe soportar target_date como alias de dueDate');
}
console.log('✅ DEV-281: Timeline dates parsing, serialization and aliases passed');

// DEV-289 & SEC-01 DEV-292: Parser Integrity, Custom YAML lists, Code fence preservation & Path Traversal Sanitization
{
  // 1. Custom YAML lists and scalar fields preservation (AC #1 & PoC Caso 1)
  const mdWithCustomYaml = `---
id: DEV-999
title: "Task with custom YAML fields"
status: draft
tags:
  - security
  - audit
reviewers:
  - alice
  - bob
custom_scalar: "verified"
custom_empty_list: []
---

## Description
<!-- SECTION:DESCRIPTION:BEGIN -->
Test description for custom YAML.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 AC test
<!-- AC:END -->
`;

  const parsedCustom = parseBacklogMd(mdWithCustomYaml, 'DEV-999');
  assert.deepStrictEqual(parsedCustom.rawExtraFrontmatter?.tags, ['security', 'audit'], 'DEV-289: tags custom list must be parsed');
  assert.deepStrictEqual(parsedCustom.rawExtraFrontmatter?.reviewers, ['alice', 'bob'], 'DEV-289: reviewers custom list must be parsed');
  assert.strictEqual(parsedCustom.rawExtraFrontmatter?.custom_scalar, 'verified', 'DEV-289: custom_scalar must be parsed');
  assert.deepStrictEqual(parsedCustom.rawExtraFrontmatter?.custom_empty_list, [], 'DEV-289: custom_empty_list must be parsed as empty array');

  const serializedCustom = serializeBacklogMd(parsedCustom);
  assert.ok(serializedCustom.includes('tags:'), 'DEV-289: serialized markdown must include tags');
  assert.ok(serializedCustom.includes('- "security"'), 'DEV-289: serialized markdown must include security tag');
  assert.ok(serializedCustom.includes('reviewers:'), 'DEV-289: serialized markdown must include reviewers');
  assert.ok(serializedCustom.includes('- "alice"'), 'DEV-289: serialized markdown must include alice reviewer');
  assert.ok(serializedCustom.includes('custom_empty_list: []'), 'DEV-289: serialized markdown must include custom_empty_list: []');

  const roundTripCustom = parseBacklogMd(serializedCustom);
  assert.deepStrictEqual(roundTripCustom.rawExtraFrontmatter?.tags, ['security', 'audit'], 'DEV-289: tags must survive round-trip');
  assert.deepStrictEqual(roundTripCustom.rawExtraFrontmatter?.reviewers, ['alice', 'bob'], 'DEV-289: reviewers must survive round-trip');
  assert.strictEqual(roundTripCustom.rawExtraFrontmatter?.custom_scalar, 'verified', 'DEV-289: custom_scalar must survive round-trip');
  assert.deepStrictEqual(roundTripCustom.rawExtraFrontmatter?.custom_empty_list, [], 'DEV-289: custom_empty_list must survive round-trip');

  // 2. Inline lists with quoted commas (AC #2)
  const mdWithInlineLists = `---
id: DEV-INLINE-1
title: "Inline lists test"
status: draft
labels: ["ui/ux", "auth, login"]
tags: ["a", "b, c"]
single_quoted: ['first, item', 'second']
unquoted: [one, two, three]
---

## Description
Test inline.
`;

  const parsedInline = parseBacklogMd(mdWithInlineLists);
  assert.deepStrictEqual(parsedInline.labels, ['ui/ux', 'auth, login'], 'DEV-289: labels with commas in quotes must not be split');
  assert.deepStrictEqual(parsedInline.rawExtraFrontmatter?.tags, ['a', 'b, c'], 'DEV-289: custom inline tags with commas in quotes must not be split');
  assert.deepStrictEqual(parsedInline.rawExtraFrontmatter?.single_quoted, ['first, item', 'second'], 'DEV-289: single quoted inline list with commas must not be split');
  assert.deepStrictEqual(parsedInline.rawExtraFrontmatter?.unquoted, ['one', 'two', 'three'], 'DEV-289: unquoted inline list must be parsed');

  const serializedInline = serializeBacklogMd(parsedInline);
  const reparsedInline = parseBacklogMd(serializedInline);
  assert.deepStrictEqual(reparsedInline.labels, ['ui/ux', 'auth, login'], 'DEV-289: labels must survive round trip');
  assert.deepStrictEqual(reparsedInline.rawExtraFrontmatter?.tags, ['a', 'b, c'], 'DEV-289: tags must survive round trip');

  // Direct parseInlineList tests
  assert.deepStrictEqual(parseInlineList('["a", "b, c"]'), ['a', 'b, c'], 'DEV-289: parseInlineList handles quoted commas');
  assert.deepStrictEqual(parseInlineList("['x', 'y, z']"), ['x', 'y, z'], 'DEV-289: parseInlineList handles single quoted commas');
  assert.deepStrictEqual(parseInlineList('[]'), [], 'DEV-289: parseInlineList handles empty array');

  // 3. Code fence protection in Markdown descriptions (AC #3 & PoC Caso 2)
  const mdWithFencedCode = `---
id: DEV-FENCE-1
title: "Code fence test"
status: draft
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Intro text.
\`\`\`markdown
## Acceptance Criteria
- [ ] fake AC in code
- [ ] another fake AC in code
\`\`\`
Text after code block that must NOT be truncated.
~~~markdown
## Implementation Plan
1. Fake step
~~~
Final description text.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 Real acceptance criterion
- [ ] #2 Second real criterion
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Real implementation step 1.
<!-- SECTION:PLAN:END -->
`;

  const parsedFenced = parseBacklogMd(mdWithFencedCode);
  assert.ok(parsedFenced.description?.includes('## Acceptance Criteria'), 'DEV-289: description must include code snippet');
  assert.ok(parsedFenced.description?.includes('Text after code block that must NOT be truncated.'), 'DEV-289: text after code block must be preserved');
  assert.ok(parsedFenced.description?.includes('Final description text.'), 'DEV-289: text after second code block must be preserved');

  assert.strictEqual(parsedFenced.acceptanceCriteria?.length, 2, 'DEV-289: only the 2 real ACs outside code blocks must be parsed');
  assert.strictEqual(parsedFenced.acceptanceCriteria?.[0].text, 'Real acceptance criterion');
  assert.strictEqual(parsedFenced.acceptanceCriteria?.[0].checked, true);
  assert.strictEqual(parsedFenced.acceptanceCriteria?.[1].text, 'Second real criterion');
  assert.strictEqual(parsedFenced.acceptanceCriteria?.[1].checked, false);

  assert.ok(parsedFenced.implementationPlan?.includes('Real implementation step 1.'), 'DEV-289: real plan outside code blocks must be preserved');

  const descBlock = extractSectionBlock(mdWithFencedCode, 'Description');
  assert.ok(descBlock.includes('Text after code block that must NOT be truncated.'), 'DEV-289: extractSectionBlock must not cut off at H2 inside code block');

  // 4. Full round-trip of complex task with code blocks and custom YAML metadata (AC #4)
  const complexSerialized = serializeBacklogMd(parsedFenced);
  const complexReparsed = parseBacklogMd(complexSerialized);
  assert.strictEqual(complexReparsed.id, 'DEV-FENCE-1');
  assert.strictEqual(complexReparsed.description, parsedFenced.description, 'DEV-289: complex description must match 100% after round-trip');
  assert.deepStrictEqual(complexReparsed.acceptanceCriteria, parsedFenced.acceptanceCriteria, 'DEV-289: complex ACs must match 100% after round-trip');
  assert.strictEqual(complexReparsed.implementationPlan, parsedFenced.implementationPlan, 'DEV-289: complex plan must match 100% after round-trip');

  // 5. Sanitización de Path Traversal en generateTaskFilename (SEC-01 de DEV-292)
  const fn1 = generateTaskFilename('../../../danger', 'Evil');
  assert.strictEqual(fn1, 'DANGER - Evil.md', 'DEV-292 SEC-01: generateTaskFilename must sanitize path traversal in id');
  assert.ok(!fn1.includes('..') && !fn1.includes('/') && !fn1.includes('\\'), 'Filename must not contain directory traversal characters');

  const tasksBaseDir = path.resolve('backlog/tasks');
  const resolvedTarget = path.resolve(tasksBaseDir, fn1);
  const relPath = path.relative(tasksBaseDir, resolvedTarget);
  assert.ok(!relPath.startsWith('..') && !path.isAbsolute(relPath), 'DEV-292 SEC-01: resolved task file must be strictly contained inside backlog/tasks');

  const fn2 = generateTaskFilename('..\\..\\etc\\passwd', 'System File');
  assert.strictEqual(fn2, 'ETCPASSWD - System File.md', 'DEV-292 SEC-01: backslashes and dots stripped');

  const fn3 = generateTaskFilename('../..', '../evil');
  assert.strictEqual(fn3, 'TASK - evil.md', 'DEV-292 SEC-01: empty traversal id must fall back to TASK');

  const fn4 = generateTaskFilename('', '');
  assert.strictEqual(fn4, 'TASK - Task.md', 'DEV-292 SEC-01: empty id and title fallback safely');
}
console.log('✅ DEV-289 & SEC-01 DEV-292: Parser Integrity, custom YAML fields, code fence preservation & Path Traversal sanitization verified');

console.log('🎉 All parser integrity tests passed successfully!');
