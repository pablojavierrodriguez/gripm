import { useCallback, useEffect, useState } from 'react';
import {
  fetchGithubBridgeStatus,
  fetchProductContext,
  importGithubIssue,
  scaffoldDomainMd
} from '../api';
import type { ProductContextPayload } from '../types/productContext';
import type { GithubBridgeStatus } from '../types/githubBridge';
import { getErrorMessage } from '../utils/errors';

interface UseProductContextOptions {
  projectId: string;
  onShowToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  onDataChanged: () => void;
}

export function useProductContext({
  projectId,
  onShowToast,
  onDataChanged
}: UseProductContextOptions) {
  const [contextModalOpen, setContextModalOpen] = useState(false);
  const [productContext, setProductContext] = useState<ProductContextPayload | null>(null);
  const [isContextLoading, setIsContextLoading] = useState(false);
  const [isContextScaffolding, setIsContextScaffolding] = useState(false);
  const [contextError, setContextError] = useState<string | null>(null);

  const [githubImportModalOpen, setGithubImportModalOpen] = useState(false);
  const [githubStatus, setGithubStatus] = useState<GithubBridgeStatus | null>(null);
  const [isGithubStatusLoading, setIsGithubStatusLoading] = useState(false);

  const refreshProductContext = useCallback(async () => {
    setIsContextLoading(true);
    setContextError(null);
    try {
      const data = await fetchProductContext(projectId);
      setProductContext(data);
    } catch (err: unknown) {
      setContextError(getErrorMessage(err, 'Failed to load product context.'));
    } finally {
      setIsContextLoading(false);
    }
  }, [projectId]);

  const handleScaffoldDomain = useCallback(async () => {
    setIsContextScaffolding(true);
    setContextError(null);
    try {
      await scaffoldDomainMd(projectId);
      await refreshProductContext();
      onShowToast('DOMAIN.md created from template.', 'success');
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Could not create DOMAIN.md.');
      setContextError(msg);
      onShowToast(msg, 'error');
    } finally {
      setIsContextScaffolding(false);
    }
  }, [projectId, refreshProductContext, onShowToast]);

  const refreshGithubStatus = useCallback(async () => {
    setIsGithubStatusLoading(true);
    try {
      const status = await fetchGithubBridgeStatus(projectId);
      setGithubStatus(status);
    } catch {
      setGithubStatus({
        transport: 'offline',
        canImport: false,
        canPublish: false,
        ghAvailable: false,
        ghAuthenticated: false,
        hasEnvToken: false,
        detectedRepo: null
      });
    } finally {
      setIsGithubStatusLoading(false);
    }
  }, [projectId]);

  const handleImportGithubIssue = useCallback(
    async (issueRef: string, priority?: 'low' | 'medium' | 'high') => {
      const result = await importGithubIssue(issueRef, { projectId, priority });
      onShowToast(`Imported ${result.task?.code || 'task'} from GitHub #${result.issue.number}.`, 'success');
      onDataChanged();
      return result;
    },
    [projectId, onShowToast, onDataChanged]
  );

  useEffect(() => {
    if (contextModalOpen) {
      void refreshProductContext();
    }
  }, [contextModalOpen, refreshProductContext]);

  useEffect(() => {
    if (githubImportModalOpen) {
      void refreshGithubStatus();
    }
  }, [githubImportModalOpen, refreshGithubStatus]);

  return {
    contextModalOpen,
    setContextModalOpen,
    productContext,
    isContextLoading,
    isContextScaffolding,
    contextError,
    refreshProductContext,
    handleScaffoldDomain,
    githubImportModalOpen,
    setGithubImportModalOpen,
    githubStatus,
    isGithubStatusLoading,
    handleImportGithubIssue
  };
}
