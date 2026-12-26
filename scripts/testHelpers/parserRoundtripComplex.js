import assert from 'node:assert';
import {
  parseBacklogMd,
  serializeBacklogMd,
  generateMonolithicBacklogMd
} from '../backlogMdParser.ts';

/**
 * Categories 6 & 7 of the parser round-trip integrity suite (DEV-300):
 * tests 43..52 covering monolithic export, cancelled status, and complex round-trip idempotency.
 */
export function runParserRoundtripComplexTests(runTest) {
  // ============================================================================
  // Categoría 6: Exportación Monolítica y Estado Cancelled
  // ============================================================================

  runTest('43. generateMonolithicBacklogMd incluye tareas en estado cancelled', () => {
    const tasks = [
      { id: 'DEV-C1', title: 'Tarea cancelada 1', status: 'cancelled' },
      { id: 'DEV-C2', title: 'Tarea cancelada 2', status: 'cancelled' },
      { id: 'DEV-D1', title: 'Tarea en draft', status: 'draft' }
    ];
    const md = generateMonolithicBacklogMd('Test Repo', tasks);
    assert.ok(md.includes('### 🚫 Canceladas / Cancelled (2)'));
    assert.ok(md.includes('#### [DEV-C1] Tarea cancelada 1'));
    assert.ok(md.includes('#### [DEV-C2] Tarea cancelada 2'));
  });

  runTest('44. generateMonolithicBacklogMd agrupa todos los estados estándar', () => {
    const statuses = ['ideas', 'doing', 'review', 'ready', 'draft', 'done', 'dismissed', 'cancelled'];
    const tasks = statuses.map((st, i) => ({
      id: `DEV-${i}`,
      title: `Tarea en ${st}`,
      status: st
    }));
    const md = generateMonolithicBacklogMd('All Statuses', tasks);
    assert.ok(md.includes('💡 Ideas / Discovery'));
    assert.ok(md.includes('⚡ In Progress / Doing'));
    assert.ok(md.includes('🔍 Review & QA'));
    assert.ok(md.includes('🚀 Ready for Deploy'));
    assert.ok(md.includes('📋 Backlog / Draft'));
    assert.ok(md.includes('✅ Done / Deployed'));
    assert.ok(md.includes('📦 Archivadas / Descartadas'));
    assert.ok(md.includes('🚫 Canceladas / Cancelled'));
  });

  runTest('45. generateMonolithicBacklogMd no genera secciones para estados sin tareas', () => {
    const tasks = [{ id: 'DEV-ONLY', title: 'Unica tarea', status: 'doing' }];
    const md = generateMonolithicBacklogMd('Single Task', tasks);
    assert.ok(md.includes('⚡ In Progress / Doing (1)'));
    assert.ok(!md.includes('🚫 Canceladas / Cancelled'));
    assert.ok(!md.includes('📦 Archivadas / Descartadas'));
  });

  runTest('46. generateMonolithicBacklogMd incluye ACs y prioridades', () => {
    const tasks = [
      {
        id: 'DEV-WITH-ACS',
        title: 'Tarea detallada',
        status: 'ready',
        priority: 'p1',
        acceptanceCriteria: [
          { index: 1, text: 'AC completado', checked: true },
          { index: 2, text: 'AC pendiente', checked: false }
        ]
      }
    ];
    const md = generateMonolithicBacklogMd('Details', tasks);
    assert.ok(md.includes('- **Prioridad**: `p1`'));
    assert.ok(md.includes('- [x] #1 AC completado'));
    assert.ok(md.includes('- [ ] #2 AC pendiente'));
  });

  // ============================================================================
  // Categoría 7: Casos Borde Complejos e Idempotencia Round-Trip
  // ============================================================================

  runTest('47. Tarea masiva compleja con todas las combinaciones', () => {
    const complexTask = {
      id: 'DEV-MASSIVE-1',
      title: 'Reingeniería del "motor" de parsing (v1.5.0): C:\\Ruta & `código`',
      status: 'doing',
      type: 'architecture',
      priority: 'p0',
      assignees: ['@pablo', '@qa-lead'],
      labels: ['parser', 'data-integrity', 'core/engine'],
      dependencies: ['DEV-100', 'DEV-200'],
      estimate: 13,
      startDate: '2026-10-15',
      dueDate: '2026-10-31',
      description: [
        'Esta es una descripción exhaustiva.',
        'Contiene código cercado con encabezados falsos:',
        '```markdown',
        '## Acceptance Criteria',
        '- [ ] Criterio falso dentro de código',
        '<!-- AC:BEGIN -->',
        '```',
        'Y un segundo bloque:',
        '~~~markdown',
        '## Implementation Notes',
        'Nota falsa',
        '~~~',
        'Texto final de descripción.'
      ].join('\n'),
      acceptanceCriteria: [
        { index: 1, text: 'AC 1 con `backticks` y "comillas"', checked: true },
        { index: 2, text: 'AC 2 pendiente de verificación', checked: false }
      ],
      implementationPlan: '1. Diseñar scanner\n2. Ejecutar suite de pruebas',
      implementationNotes: 'Notas técnicas sobre rendimiento y zero-allocation.',
      finalSummary: 'Entrega completada exitosamente sin regresiones.',
      rawExtraFrontmatter: {
        custom_module: 'core-parser',
        custom_flag: true
      }
    };

    const serialized = serializeBacklogMd(complexTask);
    const parsed = parseBacklogMd(serialized);

    assert.strictEqual(parsed.id, complexTask.id);
    assert.strictEqual(parsed.title, complexTask.title);
    assert.strictEqual(parsed.status, complexTask.status);
    assert.strictEqual(parsed.type, complexTask.type);
    assert.strictEqual(parsed.priority, 'urgent');
    assert.deepStrictEqual(parsed.assignees, complexTask.assignees);
    assert.deepStrictEqual(parsed.labels, complexTask.labels);
    assert.deepStrictEqual(parsed.dependencies, complexTask.dependencies);
    assert.strictEqual(parsed.estimate, 13);
    assert.strictEqual(parsed.startDate, complexTask.startDate);
    assert.strictEqual(parsed.dueDate, complexTask.dueDate);
    assert.strictEqual(parsed.description, complexTask.description);
    assert.deepStrictEqual(parsed.acceptanceCriteria, complexTask.acceptanceCriteria);
    assert.strictEqual(parsed.implementationPlan, complexTask.implementationPlan);
    assert.strictEqual(parsed.implementationNotes, complexTask.implementationNotes);
    assert.strictEqual(parsed.finalSummary, complexTask.finalSummary);
    assert.strictEqual(parsed.rawExtraFrontmatter?.custom_module, 'core-parser');
    assert.strictEqual(parsed.rawExtraFrontmatter?.custom_flag, true);

    const pass2 = serializeBacklogMd(parsed);
    assert.strictEqual(pass2, serialized, 'La segunda serialización debe ser idéntica a la primera');
  });

  runTest('48. Archivo con frontmatter vacío (--- \\n ---)', () => {
    const md = '---\n---\n## Description\nSolo contenido';
    const task = parseBacklogMd(md);
    assert.strictEqual(task.description, 'Solo contenido');
  });

  runTest('49. Estimaciones Fibonacci numéricas y T-shirt strings', () => {
    const fibTask = { id: 'DEV-FIB', title: 'Fib', status: 'draft', estimate: 5 };
    const sFib = serializeBacklogMd(fibTask);
    assert.ok(sFib.includes('estimate: 5'));
    assert.strictEqual(parseBacklogMd(sFib).estimate, 5);

    const tshirtTask = { id: 'DEV-TSHIRT', title: 'T-shirt', status: 'draft', estimate: 'XXL' };
    const sTshirt = serializeBacklogMd(tshirtTask);
    assert.ok(sTshirt.includes('estimate: "XXL"'));
    assert.strictEqual(parseBacklogMd(sTshirt).estimate, 'XXL');
  });

  runTest('50. Fechas de cronograma startDate y dueDate en roundtrip', () => {
    const task = {
      id: 'DEV-DATES',
      title: 'Dates test',
      status: 'draft',
      startDate: '2026-11-01',
      dueDate: '2026-11-15'
    };
    const s = serializeBacklogMd(task);
    const p = parseBacklogMd(s);
    assert.strictEqual(p.startDate, '2026-11-01');
    assert.strictEqual(p.dueDate, '2026-11-15');
  });

  runTest('51. Asignados múltiples con caracteres especiales', () => {
    const task = {
      id: 'DEV-ASSIGNEES',
      title: 'Assignees test',
      status: 'draft',
      assignees: ['@alice_dev', '@bob-qa', '@charlie.lead']
    };
    const s = serializeBacklogMd(task);
    const p = parseBacklogMd(s);
    assert.deepStrictEqual(p.assignees, task.assignees);
  });

  runTest('52. Idempotencia formal serialize(parse(serialize(x))) === serialize(x)', () => {
    const baseTask = {
      id: 'DEV-CANONICAL-ROUNDTRIP',
      title: 'Tarea de certificación de idempotencia',
      status: 'ready',
      type: 'feature',
      priority: 'p1',
      description: 'Descripción formal para certificación.',
      acceptanceCriteria: [
        { index: 1, text: 'Primer criterio certificado', checked: true },
        { index: 2, text: 'Segundo criterio certificado', checked: true }
      ],
      implementationPlan: 'Paso 1.\nPaso 2.',
      implementationNotes: 'Notas certificadas.',
      finalSummary: 'Cierre formal.'
    };

    const initial = serializeBacklogMd(baseTask);
    const pass1 = serializeBacklogMd(parseBacklogMd(initial));
    const pass2 = serializeBacklogMd(parseBacklogMd(pass1));
    const pass3 = serializeBacklogMd(parseBacklogMd(pass2));

    assert.strictEqual(pass1, initial);
    assert.strictEqual(pass2, pass1);
    assert.strictEqual(pass3, pass2);
  });
}
