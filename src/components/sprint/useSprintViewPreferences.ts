import { useState, useEffect, useRef, useLayoutEffect, type MouseEvent } from 'react';
import { getStoredItem, setStoredItem, STORAGE_KEYS } from '../../utils/storage';
import { fetchRetros } from '../../api';
import {
  DEFAULT_COLS,
  normalizeVisibleCols,
  type OptionalCol,
} from '../../utils/sprintVisibleCols';

export interface RetroEntry {
  sprintId: string;
  title: string;
  date: string;
  content: string;
}

export type SprintSortField = 'order' | 'priority' | 'code' | 'status';

interface UseSprintViewPreferencesParams {
  projectId?: string;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function useSprintViewPreferences({
  projectId,
  onShowToast,
}: UseSprintViewPreferencesParams) {
  const [sortBy, setSortBy] = useState<SprintSortField>('order');
  const [sortAsc, setSortAsc] = useState(true);
  const [localToast, setLocalToast] = useState<{
    message: string;
    type: 'success' | 'info' | 'error';
  } | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotification = (message: string, type: 'success' | 'info' | 'error' = 'info') => {
    if (onShowToast) {
      onShowToast(message, type);
    }
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setLocalToast({ message, type });
    toastTimeoutRef.current = setTimeout(() => {
      setLocalToast(null);
    }, 3500);
  };

  // Retrospectives
  const [retros, setRetros] = useState<RetroEntry[]>([]);
  useEffect(() => {
    fetchRetros(projectId)
      .then((d) => {
        if (d?.retros) setRetros(d.retros);
      })
      .catch(() => {});
  }, [projectId]);

  // Show completed sprints toggle persistence
  const [showCompletedSprints, setShowCompletedSprints] = useState<boolean>(() => {
    try {
      const saved = getStoredItem(STORAGE_KEYS.SPRINTVIEW_SHOW_COMPLETED);
      return saved ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    setStoredItem(STORAGE_KEYS.SPRINTVIEW_SHOW_COMPLETED, JSON.stringify(showCompletedSprints));
  }, [showCompletedSprints]);

  // Columns visibility state
  const [visibleCols, setVisibleCols] = useState<Set<OptionalCol>>(() => {
    try {
      const saved = getStoredItem(STORAGE_KEYS.BACKLOG_VISIBLE_COLS);
      if (saved) {
        return normalizeVisibleCols(JSON.parse(saved) as string[]);
      }
    } catch {}
    return new Set<OptionalCol>(DEFAULT_COLS);
  });

  const toggleCol = (col: OptionalCol) => {
    setVisibleCols((prev) => {
      const next = new Set(prev);
      if (next.has(col)) next.delete(col);
      else next.add(col);
      setStoredItem(STORAGE_KEYS.BACKLOG_VISIBLE_COLS, JSON.stringify(Array.from(next)));
      return next;
    });
  };

  // Scroll-anchored sort toggle
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollSnapshotRef = useRef<{
    clickedEl?: HTMLElement;
    clickedTop?: number;
    windowTop: number;
    containerTop: number;
  } | null>(null);

  const toggleSort = (field: SprintSortField, e?: MouseEvent) => {
    const el = e?.currentTarget as HTMLElement | undefined;
    scrollSnapshotRef.current = {
      clickedEl: el,
      clickedTop: el ? el.getBoundingClientRect().top : undefined,
      windowTop: window.scrollY || document.documentElement.scrollTop || 0,
      containerTop: containerRef.current ? containerRef.current.scrollTop : 0,
    };

    if (sortBy === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortBy(field);
      setSortAsc(true);
    }
  };

  useLayoutEffect(() => {
    if (scrollSnapshotRef.current) {
      const { clickedEl, clickedTop, windowTop, containerTop } = scrollSnapshotRef.current;
      scrollSnapshotRef.current = null;

      if (clickedEl && typeof clickedTop === 'number' && document.body.contains(clickedEl)) {
        const newTop = clickedEl.getBoundingClientRect().top;
        const delta = newTop - clickedTop;
        if (Math.abs(delta) > 0.5) {
          window.scrollBy({ top: delta, behavior: 'instant' as ScrollBehavior });
        }
      } else {
        if (containerRef.current && containerRef.current.scrollTop !== containerTop) {
          containerRef.current.scrollTop = containerTop;
        }
        if ((window.scrollY || document.documentElement.scrollTop || 0) !== windowTop) {
          window.scrollTo({ top: windowTop, behavior: 'instant' as ScrollBehavior });
        }
      }
    }
  }, [sortBy, sortAsc]);

  return {
    sortBy,
    setSortBy,
    sortAsc,
    setSortAsc,
    toggleSort,
    localToast,
    showNotification,
    retros,
    showCompletedSprints,
    setShowCompletedSprints,
    visibleCols,
    setVisibleCols,
    toggleCol,
    containerRef,
  };
}
