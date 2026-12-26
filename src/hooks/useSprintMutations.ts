import { useCallback } from 'react';
import type { BacklogItem, BoardData, Sprint } from '../types';
import {
  bulkUpdateItems,
  createSprint,
  updateSprint,
  deleteSprint
} from '../api';
import type { TranslationKey } from '../utils/i18n';
import { getErrorMessage } from '../utils/errors';

interface UseSprintMutationsParams {
  boardData: BoardData | null;
  setBoardData: React.Dispatch<React.SetStateAction<BoardData | null>>;
  selectedProjectId: string;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

export function useSprintMutations({
  boardData,
  setBoardData,
  selectedProjectId,
  showToast,
  t
}: UseSprintMutationsParams) {
  const handleCreateSprint = useCallback(async (sprintData: Partial<Sprint>) => {
    try {
      const created = await createSprint({
        ...sprintData,
        projectId: selectedProjectId !== 'all' ? selectedProjectId : undefined,
      });
      setBoardData((prev) => {
        if (!prev) return prev;
        const existingSprints = prev.sprints || [];
        return {
          ...prev,
          sprints: [...existingSprints, created],
        };
      });
      showToast(t('app.sprintCreated', { name: created.name }), 'success');
    } catch (err: unknown) {
      showToast(t('app.sprintCreateError', { error: getErrorMessage(err) }), 'error');
    }
  }, [selectedProjectId, showToast, t, setBoardData]);

  const handleUpdateSprintMeta = useCallback(async (id: string, sprintData: Partial<Sprint>) => {
    try {
      const existing = boardData?.sprints?.find((s) => s.id === id);
      const updated = await updateSprint(id, {
        ...sprintData,
        projectId: sprintData.projectId || existing?.projectId || (selectedProjectId !== 'all' ? selectedProjectId : undefined),
      });
      setBoardData((prev) => {
        if (!prev) return prev;
        const existingSprints = prev.sprints || [];
        return {
          ...prev,
          sprints: existingSprints.map((s) => (s.id === id ? updated : s)),
        };
      });
      showToast(t('app.sprintUpdated', { name: updated.name }), 'info');
    } catch (err: unknown) {
      showToast(t('app.sprintUpdateError', { error: getErrorMessage(err) }), 'error');
    }
  }, [boardData?.sprints, selectedProjectId, showToast, t, setBoardData]);

  const handleStartSprint = useCallback(async (sprint: Sprint) => {
    try {
      const updated = await updateSprint(sprint.id, {
        status: 'active',
        projectId: sprint.projectId || (selectedProjectId !== 'all' ? selectedProjectId : undefined),
      });
      setBoardData((prev) => {
        if (!prev) return prev;
        const existingSprints = prev.sprints || [];
        return {
          ...prev,
          sprints: existingSprints.map((s) => {
            if (s.id === sprint.id) return updated;
            if (s.status === 'active') return { ...s, status: 'completed' as const };
            return s;
          }),
        };
      });
      showToast(t('app.sprintStarted', { name: sprint.name }), 'success');
    } catch (err: unknown) {
      showToast(t('app.sprintStartError', { error: getErrorMessage(err) }), 'error');
    }
  }, [selectedProjectId, showToast, t, setBoardData]);

  const handleCompleteSprint = useCallback(async (
    sprint: Sprint,
    destinationSprintName: string,
    retroData?: { whatWentWell: string; whatWentWrong: string; whatToImprove: string; actions: string[] }
  ) => {
    try {
      const updatedSprint = await updateSprint(sprint.id, {
        status: 'completed',
        projectId: sprint.projectId || (selectedProjectId !== 'all' ? selectedProjectId : undefined),
        retro: retroData
      });

      const sprintPendingItems = (boardData?.items || []).filter(
        (i) => (i.sprint === sprint.name || i.targetSprint === sprint.name) &&
               !(i.status === 'done' || i.status === 'ready' || i.status === 'finish')
      );

      const sprintPatches: Array<{ id: string } & Partial<BacklogItem>> = [];
      for (const item of sprintPendingItems) {
        const existingSprints = item.sprints || [sprint.name];
        const updatedSprints = Array.from(new Set([...existingSprints, sprint.name, ...(destinationSprintName ? [destinationSprintName] : [])]));
        sprintPatches.push({
          id: item.id,
          sprint: destinationSprintName || '',
          targetSprint: destinationSprintName || '',
          sprints: updatedSprints
        });
      }

      const sprintDoneItems = (boardData?.items || []).filter(
        (i) => (i.sprint === sprint.name || i.targetSprint === sprint.name) &&
               (i.status === 'done' || i.status === 'ready' || i.status === 'finish')
      );

      for (const item of sprintDoneItems) {
        const existingSprints = item.sprints || [sprint.name];
        if (!existingSprints.includes(sprint.name)) {
          sprintPatches.push({
            id: item.id,
            sprints: [...existingSprints, sprint.name]
          });
        }
      }

      if (sprintPatches.length > 0) {
        await bulkUpdateItems(sprintPatches);
      }

      setBoardData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          sprints: (prev.sprints || []).map((s) => (s.id === sprint.id ? updatedSprint : s)),
          items: prev.items.map((i) => {
            const isPendingInThisSprint = (i.sprint === sprint.name || i.targetSprint === sprint.name) &&
              !(i.status === 'done' || i.status === 'ready' || i.status === 'finish');
            if (isPendingInThisSprint) {
              const prevSp = i.sprints || [sprint.name];
              const nextSp = Array.from(new Set([...prevSp, sprint.name, ...(destinationSprintName ? [destinationSprintName] : [])]));
              return {
                ...i,
                sprint: destinationSprintName || '',
                targetSprint: destinationSprintName || '',
                sprints: nextSp
              };
            }
            if (i.sprint === sprint.name || i.targetSprint === sprint.name) {
              const prevSp = i.sprints || [sprint.name];
              return { ...i, sprints: Array.from(new Set([...prevSp, sprint.name])) };
            }
            return i;
          }),
        };
      });

      const destMsg = destinationSprintName ? t('app.toSprint', { sprint: destinationSprintName }) : t('app.toBacklog');
      showToast(t('app.sprintCompleted', { name: sprint.name, count: sprintPendingItems.length, dest: destMsg }), 'success');
    } catch (err: unknown) {
      showToast(t('app.sprintCompleteError', { error: getErrorMessage(err) }), 'error');
    }
  }, [boardData?.items, selectedProjectId, showToast, t, setBoardData]);

  const handleDeleteSprint = useCallback(async (id: string) => {
    try {
      const sprintToDelete = boardData?.sprints?.find((s) => s.id === id);
      const targetProjectId = sprintToDelete?.projectId || (selectedProjectId !== 'all' ? selectedProjectId : undefined);
      await deleteSprint(id, targetProjectId);
      setBoardData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          sprints: (prev.sprints || []).filter((s) => s.id !== id),
          items: prev.items.map((i) => {
            if (sprintToDelete && (i.sprint === sprintToDelete.name || i.targetSprint === sprintToDelete.name)) {
              return { ...i, sprint: '', targetSprint: '' };
            }
            return i;
          }),
        };
      });
      showToast(t('app.sprintDeleted'), 'info');
    } catch (err: unknown) {
      showToast(t('app.sprintDeleteError', { error: getErrorMessage(err) }), 'error');
    }
  }, [boardData?.sprints, selectedProjectId, showToast, t, setBoardData]);

  return {
    handleCreateSprint,
    handleUpdateSprintMeta,
    handleStartSprint,
    handleCompleteSprint,
    handleDeleteSprint
  };
}
