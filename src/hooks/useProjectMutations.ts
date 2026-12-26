import { useCallback } from 'react';
import type { BacklogItem, BoardData, ItemStatus, Priority, ViewMode } from '../types';
import { SIMPLIFIED_COLUMNS, EXPANDED_COLUMNS } from '../components/KanbanBoard';
import {
  createItem,
  updateItem,
  deleteItem,
  bulkUpdateItems,
  restoreItem,
  purgeItem
} from '../api';
import type { TranslationKey } from '../utils/i18n';
import { getErrorMessage } from '../utils/errors';
import { useSprintMutations } from './useSprintMutations';
import { useWorkspaceMutations } from './useWorkspaceMutations';

interface UseProjectMutationsParams {
  boardData: BoardData | null;
  setBoardData: React.Dispatch<React.SetStateAction<BoardData | null>>;
  selectedProjectId: string;
  setSelectedProjectId: (id: string) => void;
  viewMode: ViewMode;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  loadData: (silent?: boolean) => Promise<void>;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  setPlanGuardItem: (item: BacklogItem | null) => void;
  setPlanGuardOpen: (open: boolean) => void;
}

export function useProjectMutations({
  boardData,
  setBoardData,
  selectedProjectId,
  setSelectedProjectId,
  viewMode,
  showToast,
  loadData,
  t,
  setPlanGuardItem,
  setPlanGuardOpen
}: UseProjectMutationsParams) {
  const sprintMutations = useSprintMutations({
    boardData,
    setBoardData,
    selectedProjectId,
    showToast,
    t
  });

  const workspaceMutations = useWorkspaceMutations({
    setBoardData,
    selectedProjectId,
    setSelectedProjectId,
    showToast,
    loadData,
    t
  });

  const handleUpdateStatus = useCallback(async (
    id: string,
    newStatus: ItemStatus,
    bypassGuard = false,
    targetColId?: string,
    targetIndex?: number,
    calculatedOrder?: number
  ) => {
    if (!boardData) return;
    const targetItem = boardData.items.find((i) => i.id === id);
    if (!targetItem) return;

    const statusChanged = targetItem.status !== newStatus;

    if ((newStatus === 'doing' || newStatus === 'in_progress') && statusChanged && !bypassGuard) {
      const hasSpecOrPlan =
        (targetItem.implementationPlan && targetItem.implementationPlan.trim().length > 10) ||
        (targetItem.acceptanceCriteriaList && targetItem.acceptanceCriteriaList.length > 0) ||
        (targetItem.fix && targetItem.fix.trim().length > 10) ||
        (targetItem.description && targetItem.description.trim().length > 50) ||
        targetItem.sourceDoc;

      if (!hasSpecOrPlan) {
        setPlanGuardItem(targetItem);
        setPlanGuardOpen(true);
        return;
      }
    }

    let newOrder = calculatedOrder;

    if (newOrder === undefined) {
      let targetStatuses: ItemStatus[] = [newStatus];
      if (targetColId) {
        const cols = viewMode === 'simplificada' ? SIMPLIFIED_COLUMNS : EXPANDED_COLUMNS;
        const foundCol = cols.find((c) => c.id === targetColId);
        if (foundCol) targetStatuses = foundCol.statuses;
      }

      const colItems = boardData.items
        .filter((it) => targetStatuses.includes(it.status) && it.id !== id)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

      const insertIdx = targetIndex !== undefined
        ? Math.max(0, Math.min(targetIndex, colItems.length))
        : colItems.length;

      const prevItem = insertIdx > 0 ? colItems[insertIdx - 1] : null;
      const nextItem = insertIdx < colItems.length ? colItems[insertIdx] : null;

      if (prevItem && nextItem) {
        const p = prevItem.order ?? 0;
        const n = nextItem.order ?? (p + 20);
        newOrder = n > p ? p + (n - p) / 2 : p + 1;
      } else if (nextItem) {
        newOrder = (nextItem.order ?? 10) - 10;
      } else if (prevItem) {
        newOrder = (prevItem.order ?? 0) + 10;
      } else {
        newOrder = 10;
      }
    }

    const orderChanged = targetItem.order !== newOrder;

    if (!statusChanged && !orderChanged) {
      return;
    }

    const newItems = boardData.items.map((it) => {
      if (it.id === id) {
        return { ...it, status: newStatus, order: newOrder };
      }
      return it;
    });

    const prevItems = [...boardData.items];
    setBoardData((prev) => (prev ? { ...prev, items: newItems } : null));

    try {
      const updated = await updateItem(id, { status: newStatus, order: newOrder });
      setBoardData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((it) => (it.id === id ? { ...it, ...updated, order: newOrder } : it))
        };
      });
      if (statusChanged) {
        showToast(t('app.statusUpdated', { code: updated.code, status: newStatus }), 'info');
      } else if (orderChanged) {
        showToast(t('app.itemOrderUpdated', { code: targetItem.code }), 'success');
      }
    } catch (err: unknown) {
      setBoardData((prev) => (prev ? { ...prev, items: prevItems } : null));
      showToast(t('app.statusUpdateError', { error: getErrorMessage(err) }), 'error');
    }
  }, [boardData, viewMode, showToast, t, setPlanGuardItem, setPlanGuardOpen, setBoardData]);

  const handleConfirmStartWithPlan = useCallback(async (itemId: string, updatedPlan?: string) => {
    if (!boardData) return;
    const updates: Partial<BacklogItem> = { status: 'doing' };
    if (updatedPlan) {
      updates.implementationPlan = updatedPlan;
      updates.fix = updatedPlan;
    }
    const updated = await updateItem(itemId, updates);
    setBoardData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((it) => (it.id === itemId ? updated : it))
      };
    });
    setPlanGuardOpen(false);
    setPlanGuardItem(null);
  }, [boardData, setBoardData, setPlanGuardOpen, setPlanGuardItem]);

  const handleUpdatePriority = useCallback(async (id: string, newPriority: Priority) => {
    if (!boardData) return;
    const existing = boardData.items.find((it) => it.id === id);
    if (existing && existing.priority === newPriority) return;
    try {
      const updated = await updateItem(id, { priority: newPriority });
      setBoardData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((it) => (it.id === id ? updated : it))
            }
          : null
      );
      showToast(t('app.priorityUpdated', { code: updated.code, priority: newPriority.toUpperCase() }), 'info');
    } catch (err: unknown) {
      showToast(t('app.priorityUpdateError', { error: getErrorMessage(err) }), 'error');
    }
  }, [boardData, showToast, t, setBoardData]);

  const handleReorderBacklogItem = useCallback(async (
    draggedId: string,
    targetSprint: string,
    targetIndex: number
  ) => {
    if (!boardData) return;
    const item = boardData.items.find((it) => it.id === draggedId);
    if (!item) return;

    const groupItems = boardData.items
      .filter((it) => {
        const itSprint = it.sprint || it.targetSprint || '';
        return itSprint === targetSprint && it.id !== draggedId;
      })
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    const insertIdx = Math.max(0, Math.min(targetIndex, groupItems.length));

    const updatedItem = {
      ...item,
      sprint: targetSprint,
      targetSprint: targetSprint
    };
    groupItems.splice(insertIdx, 0, updatedItem);

    const orderMap = new Map<string, number>();
    groupItems.forEach((it, i) => {
      orderMap.set(it.id, (i + 1) * 10);
    });

    const newOrder = orderMap.get(draggedId) ?? item.order;

    const prevItems = [...boardData.items];
    const newItems = boardData.items.map((it) => {
      if (it.id === draggedId) {
        return { ...it, sprint: targetSprint, targetSprint: targetSprint, order: newOrder };
      }
      if (orderMap.has(it.id)) {
        return { ...it, order: orderMap.get(it.id)! };
      }
      return it;
    });

    setBoardData((prev) => (prev ? { ...prev, items: newItems } : null));

    try {
      const patches = [
        {
          id: draggedId,
          sprint: targetSprint,
          targetSprint: targetSprint,
          order: newOrder
        },
        ...Array.from(orderMap.entries())
          .filter(([id]) => id !== draggedId)
          .map(([id, ord]) => ({ id, order: ord }))
      ];
      await bulkUpdateItems(patches);
      showToast(t('app.taskOrderUpdated'), 'success');
    } catch (err: unknown) {
      setBoardData((prev) => (prev ? { ...prev, items: prevItems } : null));
      showToast(t('app.taskOrderUpdateError', { error: getErrorMessage(err) }), 'error');
    }
  }, [boardData, showToast, t, setBoardData]);

  const handleAssignSprint = useCallback(async (item: BacklogItem, targetSprint: string) => {
    try {
      await updateItem(item.id, {
        sprint: targetSprint,
        targetSprint: targetSprint,
        sprints: targetSprint ? [targetSprint] : []
      });
      setBoardData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((i) =>
            i.id === item.id
              ? {
                  ...i,
                  sprint: targetSprint,
                  targetSprint: targetSprint,
                  sprints: targetSprint ? [targetSprint] : []
                }
              : i
          )
        };
      });
      showToast(targetSprint ? t('app.assignedToSprint', { sprint: targetSprint }) : t('app.returnedToBacklog'), 'success');
    } catch (err: unknown) {
      showToast(t('app.assignSprintError', { error: getErrorMessage(err) }), 'error');
    }
  }, [showToast, t, setBoardData]);

  const handleDeleteItem = useCallback(async (id: string) => {
    if (!boardData) return;
    try {
      await deleteItem(id);
      setBoardData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((it) =>
            it.id === id
              ? {
                  ...it,
                  isDeleted: true,
                  deletedAt: new Date().toISOString(),
                  previousStatus: it.previousStatus || it.status,
                }
              : it
          ),
        };
      });
      showToast(t('app.itemMovedToTrash'), 'success');
    } catch (err: unknown) {
      showToast(t('app.itemMoveToTrashError', { error: getErrorMessage(err) }), 'error');
    }
  }, [boardData, showToast, t, setBoardData]);

  const handleSaveItem = useCallback(async (itemData: Partial<BacklogItem> & { expectedMtime?: number; force?: boolean }) => {
    if (!boardData) return;
    if (itemData.id) {
      const updated = await updateItem(itemData.id, itemData);
      setBoardData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((it) => (it.id === updated.id ? updated : it))
            }
          : null
      );
      showToast(t('app.itemSaved', { code: updated.code }), 'success');
    } else {
      const created = await createItem({
        ...itemData,
        projectId: itemData.projectId || (selectedProjectId === 'all' ? (boardData?.projects[0]?.id || '') : selectedProjectId)
      });
      setBoardData((prev) =>
        prev
          ? {
              ...prev,
              items: [created, ...prev.items]
            }
          : null
      );
      showToast(t('app.itemCreated', { code: created.code }), 'success');
    }
  }, [boardData, selectedProjectId, showToast, t, setBoardData]);

  const handleUnlinkChildTask = useCallback(async (childId: string) => {
    if (!boardData) return;
    const child = boardData.items.find((i) => i.id === childId || i.code === childId);
    if (!child) return;
    try {
      const updated = await updateItem(child.id, { parentId: '' });
      setBoardData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((it) => (it.id === child.id ? updated : it)),
            }
          : null
      );
      showToast(`${t('itemModal.unlinkChild')}: ${child.code || child.id}`, 'info');
    } catch (err: unknown) {
      showToast(t('app.genericError', { error: getErrorMessage(err) }), 'error');
    }
  }, [boardData, showToast, t, setBoardData]);

  const handleCreateTaskFromAction = useCallback(async (title: string) => {
    try {
      await handleSaveItem({
        title,
        description: 'Acción derivada de retrospectiva de sprint.',
        type: 'feature',
        priority: 'p2',
        status: 'draft'
      });
      showToast(t('app.taskFromRetroCreated'), 'success');
    } catch (err: unknown) {
      showToast(t('app.taskFromRetroError', { error: getErrorMessage(err) }), 'error');
    }
  }, [handleSaveItem, showToast, t]);

  const handleRestoreFromTrash = useCallback(async (id: string) => {
    if (!boardData) return;
    try {
      await restoreItem(id);
      const item = boardData.items.find((it) => it.id === id);
      const prevStatus = item?.previousStatus || item?.status || ('draft' as ItemStatus);
      setBoardData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((it) =>
            it.id === id
              ? { ...it, status: prevStatus, isDeleted: undefined, deletedAt: undefined, previousStatus: undefined }
              : it
          ),
        };
      });
      showToast(t('app.itemRestored'), 'success');
    } catch (err: unknown) {
      showToast(t('app.itemRestoreError', { error: getErrorMessage(err) }), 'error');
    }
  }, [boardData, showToast, t, setBoardData]);

  const handlePurgeItem = useCallback(async (id: string) => {
    if (!boardData) return;
    try {
      await purgeItem(id);
      setBoardData((prev) => {
        if (!prev) return prev;
        return { ...prev, items: prev.items.filter((it) => it.id !== id) };
      });
      showToast(t('app.itemPurged'), 'success');
    } catch (err: unknown) {
      showToast(t('app.itemPurgeError', { error: getErrorMessage(err) }), 'error');
    }
  }, [boardData, showToast, t, setBoardData]);

  return {
    ...workspaceMutations,
    ...sprintMutations,
    handleUpdateStatus,
    handleConfirmStartWithPlan,
    handleUpdatePriority,
    handleReorderBacklogItem,
    handleAssignSprint,
    handleDeleteItem,
    handleSaveItem,
    handleUnlinkChildTask,
    handleCreateTaskFromAction,
    handleRestoreFromTrash,
    handlePurgeItem
  };
}
