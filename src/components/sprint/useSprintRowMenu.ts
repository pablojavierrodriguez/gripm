import { useState, useEffect, useMemo, useRef, type MouseEvent as ReactMouseEvent } from 'react';
import type { BacklogItem } from '../../types';

export interface RowMenuState {
  itemId: string;
  top: number;
  left: number;
  group: { key: string; items: BacklogItem[] };
  rowIdx: number;
}

interface UseSprintRowMenuParams {
  items: BacklogItem[];
  groupedData: { key: string; items: BacklogItem[] }[];
}

export function useSprintRowMenu({ items, groupedData }: UseSprintRowMenuParams) {
  const [rowMenuState, setRowMenuState] = useState<RowMenuState | null>(null);
  const rowMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!rowMenuState) return;
    const handleMouseDown = (e: MouseEvent | TouchEvent) => {
      if (rowMenuRef.current && rowMenuRef.current.contains(e.target as Node)) {
        return;
      }
      setRowMenuState(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRowMenuState(null);
    };
    const handleScroll = (e: Event) => {
      if (
        rowMenuRef.current &&
        (rowMenuRef.current === e.target || rowMenuRef.current.contains(e.target as Node))
      ) {
        return;
      }
      setRowMenuState(null);
    };
    const handleResize = () => setRowMenuState(null);

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('touchstart', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('touchstart', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [rowMenuState]);

  const handleOpenRowMenu = (e: ReactMouseEvent, item: BacklogItem, rowIdx: number) => {
    e.stopPropagation();
    if (rowMenuState?.itemId === item.id) {
      setRowMenuState(null);
    } else {
      const rect = e.currentTarget.getBoundingClientRect();
      const menuWidth = 208;
      const left = Math.max(16, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 16));
      const top =
        rect.bottom + 4 + 280 > window.innerHeight
          ? Math.max(16, rect.top - 280)
          : rect.bottom + 4;
      const group = groupedData.find((g) => g.items.some((i) => i.id === item.id)) || {
        key: '',
        items: [],
      };
      setRowMenuState({
        itemId: item.id,
        top,
        left,
        group,
        rowIdx,
      });
    }
  };

  const targetRowMenuItem = useMemo(() => {
    if (!rowMenuState) return null;
    return items.find((it) => it.id === rowMenuState.itemId) || null;
  }, [rowMenuState, items]);

  return {
    rowMenuState,
    setRowMenuState,
    rowMenuRef,
    handleOpenRowMenu,
    targetRowMenuItem,
  };
}
