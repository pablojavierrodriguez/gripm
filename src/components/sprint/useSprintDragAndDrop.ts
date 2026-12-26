import { useState, type DragEvent } from 'react';
import type { BacklogItem } from '../../types';
import type { GroupBy } from './SprintHeaderControls';

interface UseSprintDragAndDropParams {
  groupBy: GroupBy;
  onUpdateSprint?: (id: string, newSprint: string) => void;
  onReorderItem?: (draggedId: string, targetSprint: string, targetIndex: number) => void;
  setSortBy: (field: 'order' | 'priority' | 'code' | 'status') => void;
}

export function useSprintDragAndDrop({
  groupBy,
  onUpdateSprint,
  onReorderItem,
  setSortBy,
}: UseSprintDragAndDropParams) {
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dropTargetRow, setDropTargetRow] = useState<{
    itemId: string;
    position: 'before' | 'after';
  } | null>(null);
  const [activeDropGroup, setActiveDropGroup] = useState<string | null>(null);

  const handleGroupDragOver = (e: DragEvent, groupKey: string) => {
    if (groupBy === 'sprint' && onUpdateSprint) {
      e.preventDefault();
      setActiveDropGroup((prev) => (prev === groupKey ? prev : groupKey));
    }
  };

  const handleGroupDragLeave = (groupKey: string) => {
    if (activeDropGroup === groupKey) setActiveDropGroup(null);
  };

  const handleGroupDrop = (e: DragEvent, grp: { key: string; items: BacklogItem[] }) => {
    e.preventDefault();
    if (draggedItemId && groupBy === 'sprint') {
      const isNoSprint =
        grp.key === 'Backlog' || grp.key.includes('Sin Sprint') || grp.key === 'Sin Asignar';
      const targetSprintVal = isNoSprint ? '' : grp.key;
      if (onReorderItem) {
        onReorderItem(draggedItemId, targetSprintVal, grp.items.length);
        setSortBy('order');
      } else if (onUpdateSprint) {
        onUpdateSprint(draggedItemId, targetSprintVal);
      }
    }
    setActiveDropGroup(null);
    setDraggedItemId(null);
    setDropTargetRow(null);
  };

  const handleRowDragStart = (e: DragEvent, id: string) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
    setDraggedItemId(id);
  };

  const handleRowDragEnd = () => {
    setDraggedItemId(null);
    setDropTargetRow(null);
    setActiveDropGroup(null);
  };

  const handleRowDragOver = (e: DragEvent, it: BacklogItem) => {
    e.preventDefault();
    e.stopPropagation();
    if (draggedItemId && draggedItemId !== it.id) {
      const rect = e.currentTarget.getBoundingClientRect();
      const isUpper = e.clientY < rect.top + rect.height / 2;
      const nextPos: 'before' | 'after' = isUpper ? 'before' : 'after';
      setDropTargetRow((prev) =>
        prev?.itemId === it.id && prev?.position === nextPos
          ? prev
          : { itemId: it.id, position: nextPos }
      );
    }
  };

  const handleRowDragLeave = (e: DragEvent, it: BacklogItem) => {
    if (dropTargetRow?.itemId === it.id) {
      const related = e.relatedTarget as Node | null;
      if (!e.currentTarget.contains(related)) {
        setDropTargetRow(null);
      }
    }
  };

  const handleRowDrop = (
    e: DragEvent,
    targetItem: BacklogItem,
    rowIdx: number,
    grp: { key: string; items: BacklogItem[] }
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (draggedItemId && draggedItemId !== targetItem.id) {
      const isUpper = dropTargetRow?.position === 'before';
      const isNoSprint =
        grp.key === 'Backlog' || grp.key.includes('Sin Sprint') || grp.key === 'Sin Asignar';
      const targetSprintVal = isNoSprint ? '' : grp.key;
      const insertIdx = isUpper ? rowIdx : rowIdx + 1;
      if (onReorderItem) {
        onReorderItem(draggedItemId, targetSprintVal, insertIdx);
        setSortBy('order');
      } else if (onUpdateSprint) {
        onUpdateSprint(draggedItemId, targetSprintVal);
      }
    }
    setDraggedItemId(null);
    setDropTargetRow(null);
    setActiveDropGroup(null);
  };

  return {
    draggedItemId,
    dropTargetRow,
    activeDropGroup,
    handleGroupDragOver,
    handleGroupDragLeave,
    handleGroupDrop,
    handleRowDragStart,
    handleRowDragEnd,
    handleRowDragOver,
    handleRowDragLeave,
    handleRowDrop,
  };
}
