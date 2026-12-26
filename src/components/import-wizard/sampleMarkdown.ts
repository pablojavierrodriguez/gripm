import { escapeSectionMarkers, type UniversalImportItem } from '../../utils/universalImporter';

export const SAMPLE_MARKDOWN = `# Backlog del Proyecto

## Sprint 1: Fundaciones
- [x] Configuración inicial del repositorio #p0 #feat
  Setup de Vite, React y TypeScript con build validado.
- [ ] Optimizar bundle inicial y carga de fuentes [P1] [UX]
- [ ] Corregir salto visual en navegación móvil [BUG] [P1]
  Flicker apreciable al cambiar de pestaña.

## Sprint 2: Características Core
- [ ] Asistente de importación legacy #feature #p2
- [ ] Refactorización de queries a base de datos #tech_debt #p3
`;

export function formatItemsForImport(items: UniversalImportItem[]): UniversalImportItem[] {
  return items.map((it) => {
    let description = it.description || '';
    if (
      it.acceptanceCriteria &&
      it.acceptanceCriteria.length > 0 &&
      !description.includes('<!-- AC:BEGIN -->')
    ) {
      const acLines = it.acceptanceCriteria.map(
        (ac) => `- [${ac.checked ? 'x' : ' '}] #${ac.index} ${escapeSectionMarkers(ac.text)}`
      );
      description = `${description ? description + '\n\n' : ''}## Acceptance Criteria\n\n<!-- AC:BEGIN -->\n${acLines.join('\n')}\n<!-- AC:END -->`;
    }

    return {
      ...it,
      description,
    };
  });
}
