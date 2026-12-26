import { useMemo } from 'react';
import type { BoardData, FilterState, GripmConfig } from '../types';
import { filterItems, getAvailableModules } from '../utils/filterItems';

export function useProjectCollections(
  boardData: BoardData | null,
  selectedProjectId: string,
  config: GripmConfig,
  filters: FilterState
) {
  const allProjectItems = useMemo(() => {
    if (!boardData) return [];
    if (selectedProjectId === 'all' || boardData.singleProject || (boardData.projects && boardData.projects.length <= 1)) {
      return boardData.items;
    }
    return boardData.items.filter((i) => i.projectId === selectedProjectId);
  }, [boardData, selectedProjectId]);

  const availableModules = useMemo(() => {
    return getAvailableModules(allProjectItems, config?.modulesList);
  }, [allProjectItems, config?.modulesList]);

  const projectSprints = useMemo(() => {
    if (!boardData?.sprints) return [];
    if (selectedProjectId === 'all' || boardData.singleProject || (boardData.projects && boardData.projects.length <= 1)) {
      return boardData.sprints;
    }
    return boardData.sprints.filter((s) => s.projectId === selectedProjectId || !s.projectId);
  }, [boardData?.sprints, boardData?.singleProject, boardData?.projects, selectedProjectId]);

  const availableSprints = useMemo(() => {
    const set = new Set<string>();
    projectSprints.forEach((s) => {
      if (s.name) set.add(s.name);
    });
    for (const it of allProjectItems) {
      const sp = it.sprint || it.targetSprint;
      if (sp && typeof sp === 'string' && sp.trim() && sp.toLowerCase() !== 'backlog' && !sp.toLowerCase().includes('sin sprint') && sp !== '-') {
        set.add(sp.trim());
      }
    }
    return Array.from(set).sort();
  }, [projectSprints, allProjectItems]);

  const sprintNamesForAutocomplete = useMemo(() => {
    const set = new Set<string>(availableSprints);
    for (const it of allProjectItems) {
      if (it.sprint) set.add(it.sprint);
      else if (it.targetSprint) set.add(it.targetSprint);
    }
    return Array.from(set).sort();
  }, [availableSprints, allProjectItems]);

  const projectReleases = useMemo(() => {
    if (!boardData?.releases) return [];
    if (selectedProjectId === 'all' || boardData.singleProject || (boardData.projects && boardData.projects.length <= 1)) {
      return boardData.releases;
    }
    return boardData.releases.filter((r) => r.projectId === selectedProjectId);
  }, [boardData?.releases, boardData?.singleProject, boardData?.projects, selectedProjectId]);

  const availableReleases = useMemo(() => {
    const set = new Set<string>();
    for (const r of projectReleases) {
      if (r.version) set.add(r.version);
    }
    return Array.from(set).sort();
  }, [projectReleases]);

  const stats = useMemo(() => {
    const active = allProjectItems.filter((i) => !i.isDeleted && i.status !== 'dismissed' && i.status !== 'cancelled');
    const pending = active.filter((i) => i.status === 'draft' || i.status === 'ideas' || i.status === 'backlog').length;
    const inProgress = active.filter((i) => i.status === 'doing' || i.status === 'in_progress' || i.status === 'review' || i.status === 'testing_qa').length;
    const completed = active.filter((i) => i.status === 'ready' || i.status === 'done' || i.status === 'finish').length;
    return {
      total: active.length,
      pending,
      inProgress,
      completed
    };
  }, [allProjectItems]);

  const archivedCount = useMemo(() => {
    return allProjectItems.filter((i) =>
      (i.status === 'dismissed' || i.status === 'cancelled') && !i.isDeleted
    ).length;
  }, [allProjectItems]);

  const trashedItems = useMemo(() => {
    return allProjectItems.filter((i) => Boolean(i.isDeleted));
  }, [allProjectItems]);

  const visibleItems = useMemo(() => {
    return filterItems(allProjectItems, filters);
  }, [allProjectItems, filters]);

  return {
    allProjectItems,
    availableModules,
    projectSprints,
    availableSprints,
    sprintNamesForAutocomplete,
    projectReleases,
    availableReleases,
    stats,
    archivedCount,
    trashedItems,
    visibleItems
  };
}
