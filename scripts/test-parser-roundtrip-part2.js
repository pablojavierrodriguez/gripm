import assert from 'node:assert';
import {
  parseBacklogMd,
  serializeBacklogMd,
  unquoteYamlScalar
} from './backlogMdParser.ts';
import { runParserRoundtripComplexTests } from './testHelpers/parserRoundtripComplex.js';

/**
 * Second half of the parser round-trip integrity suite (DEV-300 / DEV-407 modular split).
 * Covers tests 25..52: empty sections, YAML scalars, injection sanitization,
 * monolithic export, and complex round-trip idempotency.
 */
export function runParserRoundtripPart2(runTest) {
  runTest('25. Secciones vacías con marcadores no fabrican contenido fantasma', () => {
    const md = `---
id: DEV-EMPTY-SECTIONS
title: "Empty Sections"
status: draft
---

## Description
<!-- SECTION:DESCRIPTION:BEGIN -->
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
<!-- AC:END -->

## Implementation Plan
<!-- SECTION:PLAN:BEGIN -->
<!-- SECTION:PLAN:END -->
`;
    const task = parseBacklogMd(md);
    assert.strictEqual(task.description, '');
    assert.strictEqual(task.acceptanceCriteria?.length ?? 0, 0);
    assert.strictEqual(task.implementationPlan, '');
  });

  // ============================================================================
  // Categoría 4: Escalares YAML, unquoteYamlScalar y Anti-Multiplicación de Barras
  // ============================================================================

  runTest('26. Título con comillas dobles escapadas no multiplica barras en roundtrip', () => {
    const originalTitle = 'Corregir el bug del "botón" en el modal';
    const task = {
      id: 'DEV-QUOTE-1',
      title: originalTitle,
      status: 'draft',
      type: 'feature',
      createdDate: '2026-10-15 00:00',
      updatedDate: '2026-10-15 00:00'
    };

    const pass1 = serializeBacklogMd(task);
    const parsed1 = parseBacklogMd(pass1);
    assert.strictEqual(parsed1.title, originalTitle);

    const pass2 = serializeBacklogMd(parsed1);
    const parsed2 = parseBacklogMd(pass2);
    assert.strictEqual(parsed2.title, originalTitle);
    assert.strictEqual(pass2, pass1);
  });

  runTest('27. Título con comillas simples YAML (\'Don\'\'t fail\')', () => {
    const md = `---
id: DEV-SINGLE-QUOTE
title: 'Don''t fail this test'
status: draft
---
`;
    const task = parseBacklogMd(md);
    assert.strictEqual(task.title, "Don't fail this test");
  });

  runTest('28. Título con barras invertidas (Rutas de archivo Windows)', () => {
    const pathTitle = 'Ruta: C:\\Work\\projects\\app\\README.md';
    const task = {
      id: 'DEV-PATH-1',
      title: pathTitle,
      status: 'draft',
      type: 'feature',
      createdDate: '2026-10-15 00:00',
      updatedDate: '2026-10-15 00:00'
    };

    const s1 = serializeBacklogMd(task);
    const p1 = parseBacklogMd(s1);
    assert.strictEqual(p1.title, pathTitle);

    const s2 = serializeBacklogMd(p1);
    assert.strictEqual(s2, s1);
  });

  runTest('29. Caracteres especiales: corchetes, pipes, unicode y emojis', () => {
    const complexTitle = '🚀 [URGENT] Pipeline | Fix issue: #404 & retry';
    const task = {
      id: 'DEV-COMPLEX-TITLE',
      title: complexTitle,
      status: 'draft'
    };
    const s = serializeBacklogMd(task);
    const p = parseBacklogMd(s);
    assert.strictEqual(p.title, complexTitle);
  });

  runTest('30. Etiquetas con comillas escapadas en listas YAML', () => {
    const md = `---
id: DEV-LABELS-QUOTES
title: "Quoted labels"
status: draft
labels:
  - "ui/ux"
  - "label with \\"nested\\" quotes"
---
`;
    const task = parseBacklogMd(md);
    assert.deepStrictEqual(task.labels, ['ui/ux', 'label with "nested" quotes']);

    const s = serializeBacklogMd(task);
    const p = parseBacklogMd(s);
    assert.deepStrictEqual(p.labels, ['ui/ux', 'label with "nested" quotes']);
  });

  runTest('31. Inline list con comillas simples y comas internas', () => {
    const md = `---
id: DEV-INLINE-SINGLE
title: "Inline single quoted"
status: draft
labels: ['first, element', 'second']
---
`;
    const task = parseBacklogMd(md);
    assert.deepStrictEqual(task.labels, ['first, element', 'second']);
  });

  runTest('32. Inline list con comillas dobles y comas internas', () => {
    const md = `---
id: DEV-INLINE-DOUBLE
title: "Inline double quoted"
status: draft
labels: ["tag, with, commas", "standard"]
---
`;
    const task = parseBacklogMd(md);
    assert.deepStrictEqual(task.labels, ['tag, with, commas', 'standard']);
  });

  runTest('33. Escalares sin entrecomillar (unquoted plain scalars)', () => {
    const md = `---
id: DEV-UNQUOTED
title: Plain title without quotes
status: review
priority: p0
type: bug
---
`;
    const task = parseBacklogMd(md);
    assert.strictEqual(task.id, 'DEV-UNQUOTED');
    assert.strictEqual(task.title, 'Plain title without quotes');
    assert.strictEqual(task.status, 'review');
    assert.strictEqual(task.priority, 'p0');
    assert.strictEqual(task.type, 'bug');
  });

  runTest('34. Idempotencia estricta en 10 ciclos consecutivos de lectura/escritura', () => {
    let content = serializeBacklogMd({
      id: 'DEV-IDEMPOTENT-10',
      title: 'Titulo con "comillas", \\barras\\ y \'apóstrofes\'',
      status: 'doing',
      type: 'feature',
      createdDate: '2026-10-15 00:00',
      updatedDate: '2026-10-15 00:00',
      labels: ['tag "1"', 'tag \\ 2'],
      description: 'Descripción con múltiples líneas y \\barras\\.'
    });

    const firstPass = content;
    for (let i = 0; i < 10; i++) {
      const parsed = parseBacklogMd(content);
      content = serializeBacklogMd(parsed);
    }
    assert.strictEqual(content, firstPass, '10 serializaciones deben producir bytes idénticos');
  });

  runTest('35. unquoteYamlScalar desescapa casos borde simétricos', () => {
    assert.strictEqual(unquoteYamlScalar('"hello"'), 'hello');
    assert.strictEqual(unquoteYamlScalar('"he\\"llo"'), 'he"llo');
    assert.strictEqual(unquoteYamlScalar('"C:\\\\Windows"'), 'C:\\Windows');
    assert.strictEqual(unquoteYamlScalar("'don''t'"), "don't");
    assert.strictEqual(unquoteYamlScalar('plain_scalar'), 'plain_scalar');
    assert.strictEqual(unquoteYamlScalar(''), '');
    assert.strictEqual(unquoteYamlScalar(null), '');
  });

  // ============================================================================
  // Categoría 5: Sanitización de Claves y Prevención de Inyección YAML
  // ============================================================================

  runTest('36. Frontmatter ignora claves con salto de línea inyectado', () => {
    const md = `---
id: DEV-INJ-1
title: "Test"
status: draft
injected\\nkey: malicious
valid_key: safe
---
`;
    const task = parseBacklogMd(md);
    assert.strictEqual(task.rawExtraFrontmatter?.['injected\nkey'], undefined);
    assert.strictEqual(task.rawExtraFrontmatter?.['valid_key'], 'safe');
  });

  runTest('37. Frontmatter ignora claves con espacios', () => {
    const md = `---
id: DEV-SPACE-KEY
title: "Test"
status: draft
bad key: ignored
good_key: accepted
---
`;
    const task = parseBacklogMd(md);
    assert.strictEqual(task.rawExtraFrontmatter?.['bad key'], undefined);
    assert.strictEqual(task.rawExtraFrontmatter?.['good_key'], 'accepted');
  });

  runTest('38. Frontmatter ignora claves con caracteres especiales no autorizados', () => {
    const md = `---
id: DEV-SPEC-KEY
title: "Test"
status: draft
evil$directive: blocked
allowed-key_123: ok
---
`;
    const task = parseBacklogMd(md);
    assert.strictEqual(task.rawExtraFrontmatter?.['evil$directive'], undefined);
    assert.strictEqual(task.rawExtraFrontmatter?.['allowed-key_123'], 'ok');
  });

  runTest('39. serializeBacklogMd sanitiza id eliminando saltos de línea inyectados', () => {
    const maliciousTask = {
      id: 'DEV-999\nstatus: done\n',
      title: 'Injection Attempt',
      status: 'draft'
    };
    const serialized = serializeBacklogMd(maliciousTask);
    assert.ok(!serialized.includes('id: DEV-999\nstatus: done'));
    assert.ok(serialized.includes('id: DEV-999status: done'));
  });

  runTest('40. serializeBacklogMd sanitiza type contra saltos de línea', () => {
    const maliciousTask = {
      id: 'DEV-TYPE-INJ',
      title: 'Type injection',
      status: 'draft',
      type: 'bug\npriority: urgent'
    };
    const serialized = serializeBacklogMd(maliciousTask);
    assert.ok(!serialized.includes('type: bug\npriority: urgent'));
  });

  runTest('41. rawExtraFrontmatter preserva claves y valores autorizados', () => {
    const task = {
      id: 'DEV-EXTRA',
      title: 'Extra fields',
      status: 'draft',
      rawExtraFrontmatter: {
        team_lead: 'carol',
        compliance_tags: ['gdpr', 'soc2'],
        security_review_done: true,
        retry_count: 3
      }
    };
    const serialized = serializeBacklogMd(task);
    const reparsed = parseBacklogMd(serialized);
    assert.strictEqual(reparsed.rawExtraFrontmatter?.team_lead, 'carol');
    assert.deepStrictEqual(reparsed.rawExtraFrontmatter?.compliance_tags, ['gdpr', 'soc2']);
    assert.strictEqual(reparsed.rawExtraFrontmatter?.security_review_done, true);
    assert.strictEqual(reparsed.rawExtraFrontmatter?.retry_count, 3);
  });

  runTest('42. rawExtraFrontmatter omite claves no conformes al serializar', () => {
    const task = {
      id: 'DEV-EXTRA-SAN',
      title: 'Extra fields sanitize',
      status: 'draft',
      rawExtraFrontmatter: {
        'bad\\nkey': 'evil',
        good_key: 'safe'
      }
    };
    const serialized = serializeBacklogMd(task);
    assert.ok(!serialized.includes('bad\\nkey'));
    assert.ok(serialized.includes('good_key: "safe"'));
  });

  runParserRoundtripComplexTests(runTest);
}
