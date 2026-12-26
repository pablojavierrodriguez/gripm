import { useCallback, useState } from 'react';
import type { BoardData, Project, Release } from '../types';
import {
  createProject,
  deleteProject,
  restoreDemoProject,
  setActiveProjectApi,
  triggerResync,
  fetchBoardData,
  convertProjectToMd,
  convertProjectToJson,
  exportMonolithicMd,
  exportProjectJson,
  createRelease,
  deleteReleaseApi
} from '../api';
import { setStoredItem, STORAGE_KEYS } from '../utils/storage';
import type { TranslationKey } from '../utils/i18n';
import { getErrorMessage } from '../utils/errors';

interface UseWorkspaceMutationsParams {
  setBoardData: React.Dispatch<React.SetStateAction<BoardData | null>>;
  selectedProjectId: string;
  setSelectedProjectId: (id: string) => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  loadData: (silent?: boolean) => Promise<void>;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

export function useWorkspaceMutations({
  setBoardData,
  selectedProjectId,
  setSelectedProjectId,
  showToast,
  loadData,
  t
}: UseWorkspaceMutationsParams) {
  const [isResyncing, setIsResyncing] = useState(false);

  const handleResyncDocs = useCallback(async () => {
    setIsResyncing(true);
    try {
      const result = await triggerResync(selectedProjectId);
      const refreshed = await fetchBoardData();
      setBoardData(refreshed);
      showToast(
        t('app.syncDocsSuccess', { project: result.projectName || 'Project', count: result.importedCount }),
        'success'
      );
    } catch (err: unknown) {
      showToast(t('app.syncDocsError', { error: getErrorMessage(err) }), 'error');
    } finally {
      setIsResyncing(false);
    }
  }, [selectedProjectId, showToast, t, setBoardData]);

  const handleCreateProject = useCallback(async (projectData: Partial<Project>) => {
    const created = await createProject(projectData);
    setBoardData((prev) =>
      prev
        ? {
            ...prev,
            projects: [...prev.projects, created]
          }
        : null
    );
    setSelectedProjectId(created.id);
    showToast(t('app.projectCreated', { name: created.name }), 'success');
  }, [showToast, t, setBoardData, setSelectedProjectId]);

  const handleDeleteProject = useCallback(async (id: string) => {
    try {
      await deleteProject(id);
      showToast(t('app.projectUnlinked'), 'info');
      const refreshed = await fetchBoardData();
      setBoardData(refreshed);
      if (selectedProjectId === id || refreshed.projects.length <= 1) {
        const remaining = refreshed.projects.filter((p) => p.id !== id);
        const fallbackId = refreshed.activeProjectId || remaining[0]?.id || '';
        setSelectedProjectId(fallbackId);
        if (fallbackId) {
          setStoredItem(STORAGE_KEYS.ACTIVE_PROJECT_ID, fallbackId);
        }
      }
    } catch (err: unknown) {
      showToast(t('app.projectUnlinkError', { error: getErrorMessage(err) }), 'error');
    }
  }, [selectedProjectId, showToast, t, setBoardData, setSelectedProjectId]);

  const handleRestoreDemo = useCallback(async () => {
    try {
      await restoreDemoProject();
      setSelectedProjectId('demo');
      setStoredItem(STORAGE_KEYS.ACTIVE_PROJECT_ID, 'demo');
      await setActiveProjectApi('demo');
      showToast(t('app.demoRestored'), 'success');
      const refreshed = await fetchBoardData();
      setBoardData(refreshed);
    } catch (err: unknown) {
      showToast(t('app.demoRestoreError', { error: getErrorMessage(err) }), 'error');
    }
  }, [showToast, t, setSelectedProjectId, setBoardData]);

  const handleConvertToMd = useCallback(async (projId: string) => {
    try {
      const res = await convertProjectToMd(projId);
      showToast(res.message, 'success');
      await loadData();
    } catch (err: unknown) {
      showToast(t('app.convertToMdError', { error: getErrorMessage(err) }), 'error');
    }
  }, [loadData, showToast, t]);

  const handleConvertToJson = useCallback(async (projId: string) => {
    try {
      const res = await convertProjectToJson(projId);
      showToast(res.message, 'success');
      await loadData();
    } catch (err: unknown) {
      showToast(t('app.convertToJsonError', { error: getErrorMessage(err) }), 'error');
    }
  }, [loadData, showToast, t]);

  const handleExportMonolithic = useCallback(async (projId: string) => {
    try {
      const res = await exportMonolithicMd(projId, false);
      const blob = new Blob([res.content], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'BACKLOG.md';
      a.click();
      URL.revokeObjectURL(url);
      showToast(t('app.reportDownloaded'), 'success');
    } catch (err: unknown) {
      showToast(t('app.reportError', { error: getErrorMessage(err) }), 'error');
    }
  }, [showToast, t]);

  const handleExportJson = useCallback(async (projId: string) => {
    try {
      const res = await exportProjectJson(projId);
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${res.project.codePrefix.toLowerCase()}-backlog.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(t('app.backupDownloaded'), 'success');
    } catch (err: unknown) {
      showToast(t('app.backupError', { error: getErrorMessage(err) }), 'error');
    }
  }, [showToast, t]);

  const handleArchiveRelease = useCallback(async (releaseData: Partial<Release>, itemCodes: string[]) => {
    const created = await createRelease(releaseData, itemCodes);
    await loadData();
    const actionMsg = releaseData.status === 'unreleased'
      ? t('app.releaseSavedPrep', { version: created.version })
      : t('app.releaseReleased', { version: created.version });
    showToast(actionMsg, 'success');
  }, [loadData, showToast, t]);

  const handleDeleteRelease = useCallback(async (releaseId: string) => {
    try {
      await deleteReleaseApi(releaseId);
      await loadData();
      showToast(t('app.releaseDeleted'), 'info');
    } catch (err: unknown) {
      showToast(t('app.releaseDeleteError', { error: getErrorMessage(err) }), 'error');
    }
  }, [loadData, showToast, t]);

  return {
    isResyncing,
    handleResyncDocs,
    handleCreateProject,
    handleDeleteProject,
    handleRestoreDemo,
    handleConvertToMd,
    handleConvertToJson,
    handleExportMonolithic,
    handleExportJson,
    handleArchiveRelease,
    handleDeleteRelease
  };
}
