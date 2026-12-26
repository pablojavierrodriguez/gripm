import { useState, useEffect, useMemo, useRef } from 'react';
import type { BacklogItem, ItemStatus, ViewMode, ColumnConfig, GripmConfig, Sprint } from '../../types';
import { isSprintModuleActive } from '../../types';
import { getStoredItem, setStoredItem, STORAGE_KEYS } from '../../utils/storage';
import {
  IDEAS_COLUMN,
  SIMPLIFIED_BASE_COLUMNS,
  DISMISSED_COLUMN,
  EXPANDED_COLUMNS
} from './kanbanConstants';

interface UseKanbanBoardStateParams {
  items: BacklogItem[];
  allItems?: BacklogItem[];
  viewMode: ViewMode;
  config?: GripmConfig;
  availableSprints?: string[];
  sprints: Sprint[];
  includePreviousDone?: boolean;
  onTogglePreviousDone?: (include: boolean) => void;
  includeDismissedCancelled?: boolean;
  includeIdeas?: boolean;
  onToggleIdeas?: (include: boolean) => void;
}

export function useKanbanBoardState({
  items,
  allItems,
  viewMode,
  config,
  availableSprints,
  sprints,
  includePreviousDone,
  onTogglePreviousDone,
  includeDismissedCancelled,
  includeIdeas,
  onToggleIdeas,
}: UseKanbanBoardStateParams) {
  const [internalShowIdeas, setInternalShowIdeas] = useState<boolean>(() => {
    if (config?.kanban?.showIdeasByDefault !== undefined) {
      return config.kanban.showIdeasByDefault;
    }
    try {
      const stored = getStoredItem(STORAGE_KEYS.KANBAN_SHOW_IDEAS);
      return stored !== null ? JSON.parse(stored) : false;
    } catch {
      return false;
    }
  });

  const showIdeas = includeIdeas !== undefined ? includeIdeas : internalShowIdeas;

  const handleToggleIdeas = (val: boolean) => {
    if (onToggleIdeas) {
      onToggleIdeas(val);
    }
    setInternalShowIdeas(val);
    setStoredItem(STORAGE_KEYS.KANBAN_SHOW_IDEAS, JSON.stringify(val));
  };

  const [internalShowPreviousDone, setInternalShowPreviousDone] = useState<boolean>(() => {
    if (config?.kanban?.showDoneHistoryByDefault !== undefined) {
      return config.kanban.showDoneHistoryByDefault;
    }
    try {
      const stored = getStoredItem(STORAGE_KEYS.KANBAN_SHOW_DONE_HISTORY);
      return stored !== null ? JSON.parse(stored) : false;
    } catch {
      return false;
    }
  });

  const showPreviousDone = includePreviousDone !== undefined
    ? includePreviousDone
    : internalShowPreviousDone;

  const setShowPreviousDone = (val: boolean) => {
    if (onTogglePreviousDone) {
      onTogglePreviousDone(val);
    }
    setInternalShowPreviousDone(val);
    setStoredItem(STORAGE_KEYS.KANBAN_SHOW_DONE_HISTORY, JSON.stringify(val));
  };

  const columns = useMemo(() => {
    let baseCols: ColumnConfig[];
    if (viewMode === 'simplificada') {
      if (config?.kanban?.simplifiedColumns && config.kanban.simplifiedColumns.length > 0) {
        baseCols = config.kanban.simplifiedColumns.filter((c) => c.id !== 'col-ideas');
      } else {
        baseCols = SIMPLIFIED_BASE_COLUMNS;
      }
    } else if (config?.kanban?.columns && config.kanban.columns.length > 0) {
      baseCols = config.kanban.columns.filter((c) => c.id !== 'col-ideas');
    } else {
      baseCols = EXPANDED_COLUMNS.filter((c) => c.id !== 'col-ideas');
    }
    const finalCols = [...baseCols];
    if (showIdeas) {
      finalCols.unshift(IDEAS_COLUMN);
    }
    if (includeDismissedCancelled) {
      finalCols.push(DISMISSED_COLUMN);
    }
    return finalCols;
  }, [viewMode, showIdeas, includeDismissedCancelled, config]);

  const assignedStatuses = useMemo(() => {
    const set = new Set<ItemStatus>();
    columns.forEach((col) => {
      col.statuses.forEach((st) => set.add(st));
    });
    return set;
  }, [columns]);

  const orphanItems = useMemo(() => {
    return items.filter(
      (item) => !assignedStatuses.has(item.status) && item.status !== 'dismissed' && item.status !== 'cancelled'
    );
  }, [items, assignedStatuses]);

  const availableSprintsList = useMemo(() => {
    const set = new Set<string>();
    if (availableSprints && availableSprints.length > 0) {
      availableSprints.forEach((s) => set.add(s));
    }
    items.forEach((item) => {
      if (item.sprint) set.add(item.sprint);
      if (item.targetSprint) set.add(item.targetSprint);
    });
    return Array.from(set).filter(Boolean).sort().reverse();
  }, [items, availableSprints]);

  const isSprintActive = isSprintModuleActive(config);

  const [activeSprint, setActiveSprint] = useState<string>(() => {
    try {
      const saved = getStoredItem(STORAGE_KEYS.KANBAN_SPRINT);
      if (saved) return saved;
    } catch {}
    if (config?.methodology !== 'kanban' && sprints && sprints.length > 0) {
      const active = sprints.find((s) => s.status === 'active');
      if (active) return active.name;
    }
    return 'all';
  });

  useEffect(() => {
    if (activeSprint) {
      setStoredItem(STORAGE_KEYS.KANBAN_SPRINT, activeSprint);
    }
  }, [activeSprint]);

  const activeSprintEntity = useMemo(() => {
    return sprints?.find((s) => s.status === 'active');
  }, [sprints]);

  const hasInitializedSprintRef = useRef(false);
  useEffect(() => {
    if (hasInitializedSprintRef.current) return;
    if (config?.methodology !== 'kanban' && activeSprintEntity) {
      const saved = getStoredItem(STORAGE_KEYS.KANBAN_SPRINT);
      if (saved === null) {
        setActiveSprint(activeSprintEntity.name);
      }
      hasInitializedSprintRef.current = true;
    }
  }, [config?.methodology, activeSprintEntity]);

  useEffect(() => {
    if (activeSprint !== 'all' && activeSprint !== 'backlog' && availableSprintsList.length > 0 && !availableSprintsList.includes(activeSprint)) {
      setActiveSprint(activeSprintEntity?.name || (availableSprintsList.length >= 2 ? 'all' : (availableSprintsList[0] || 'backlog')));
    } else if (activeSprint === 'all' && availableSprintsList.length < 2) {
      setActiveSprint(availableSprintsList[0] || 'backlog');
    }
  }, [activeSprint, availableSprintsList, activeSprintEntity]);

  const scopedItems = useMemo(() => {
    if (config?.methodology === 'kanban' || !activeSprint || activeSprint === 'all') {
      return items;
    }
    if (activeSprint === 'backlog') {
      return items.filter((i) => !i.sprint && !i.targetSprint);
    }
    return items.filter(
      (i) => i.sprint === activeSprint || i.targetSprint === activeSprint
    );
  }, [items, activeSprint, config?.methodology]);

  const ideasCount = useMemo(() => {
    const sourceItems = allItems && allItems.length > 0 ? allItems : items;
    const scopedSource = (config?.methodology === 'kanban' || !activeSprint || activeSprint === 'all')
      ? sourceItems
      : activeSprint === 'backlog'
        ? sourceItems.filter((i) => !i.sprint && !i.targetSprint)
        : sourceItems.filter((i) => i.sprint === activeSprint || i.targetSprint === activeSprint);
    return scopedSource.filter((i) => (i.status === 'ideas' || i.labels?.includes('idea')) && !i.isDeleted).length;
  }, [allItems, items, activeSprint, config?.methodology]);

  const sprintStats = useMemo(() => {
    if (config?.methodology === 'kanban' || !activeSprint || activeSprint === 'all') return null;
    const total = scopedItems.length;
    const done = scopedItems.filter((i) => i.status === 'ready' || i.status === 'done' || i.status === 'finish').length;
    const inProgress = scopedItems.filter((i) =>
      ['doing', 'in_progress', 'review', 'testing_qa'].includes(i.status)
    ).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, inProgress, pct };
  }, [scopedItems, activeSprint, config?.methodology]);

  const isItemHistoricalDone = useMemo(() => {
    const recentLimit = config?.kanban?.doneHistoryLimit ?? 5;
    const currentSprint = (activeSprint && activeSprint !== 'all' && activeSprint !== 'backlog')
      ? activeSprint
      : (availableSprintsList[0] || null);

    return (item: BacklogItem): boolean => {
      const isDone = item.status === 'done' || item.status === 'finish';
      if (!isDone) return false;

      if (activeSprint === 'all' && currentSprint) {
        const itemSprint = item.sprint || item.targetSprint;
        if (itemSprint && itemSprint !== currentSprint) return true;
        if (!itemSprint) {
          const unsprintedDone = scopedItems.filter(
            (i) => (i.status === 'done' || i.status === 'finish') && !i.sprint && !i.targetSprint
          );
          const idx = unsprintedDone.indexOf(item);
          if (idx >= recentLimit) return true;
        }
      }

      if (viewMode === 'simplificada') {
        if (currentSprint) {
          const itemSprint = item.sprint || item.targetSprint;
          if (itemSprint && itemSprint !== currentSprint) return true;
        }
        const doneInScope = scopedItems.filter((i) => i.status === 'done' || i.status === 'finish');
        const idx = doneInScope.indexOf(item);
        if (idx >= recentLimit) return true;
      }

      return false;
    };
  }, [activeSprint, availableSprintsList, viewMode, scopedItems, config?.kanban?.doneHistoryLimit]);

  const totalHistoricalDoneCount = useMemo(() => {
    return scopedItems.filter(isItemHistoricalDone).length;
  }, [scopedItems, isItemHistoricalDone]);

  const parentLookupMap = useMemo(() => {
    const map = new Map<string, BacklogItem>();
    const pool = allItems && allItems.length > 0 ? allItems : items;
    for (const it of pool) {
      if (it.id) map.set(it.id, it);
      if (it.code) map.set(it.code, it);
    }
    return map;
  }, [allItems, items]);

  const activeOrAvailableSprintNames = useMemo(() => {
    const nonCompleted = sprints.filter((s) => s.status !== 'completed' && Boolean(s.name)).map((s) => s.name);
    if (nonCompleted.length > 0) {
      return Array.from(new Set(nonCompleted)).sort();
    }
    const set = new Set<string>();
    if (availableSprints && availableSprints.length > 0) {
      availableSprints.forEach((s) => set.add(s));
    }
    sprints.forEach((s) => {
      if (s.name) set.add(s.name);
    });
    return Array.from(set).filter(Boolean).sort();
  }, [availableSprints, sprints]);

  return {
    showIdeas,
    handleToggleIdeas,
    showPreviousDone,
    setShowPreviousDone,
    columns,
    orphanItems,
    availableSprintsList,
    isSprintActive,
    activeSprint,
    setActiveSprint,
    scopedItems,
    ideasCount,
    sprintStats,
    isItemHistoricalDone,
    totalHistoricalDoneCount,
    parentLookupMap,
    activeOrAvailableSprintNames
  };
}
