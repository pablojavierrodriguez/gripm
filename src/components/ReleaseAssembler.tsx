import { useState, useMemo, useEffect, type FC } from 'react';
import { Rocket } from 'lucide-react';
import type { BacklogItem, Release } from '../types';
import { syncLegacyReleases } from '../api';
import { ConfirmModal } from './ConfirmModal';
import { useTranslation } from '../utils/i18n';
import { getErrorMessage } from '../utils/errors';
import { ReleaseCard } from './release/ReleaseCard';
import { ReleaseDrawer } from './release/ReleaseDrawer';
import { NewReleaseModal } from './release/NewReleaseModal';
import { ReleaseHeaderBar, type ReleaseTabFilter } from './release/ReleaseHeaderBar';
import {
  resolveReleaseProjectId,
  generateChangelogForTasks
} from './release/releaseHelpers';

interface ReleaseAssemblerProps {
  items: BacklogItem[];
  releases: Release[];
  projectId: string;
  onArchiveRelease: (release: Partial<Release>, itemCodes: string[]) => Promise<void>;
  onDeleteRelease?: (id: string) => Promise<void>;
  onShowToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type DrawerTab = 'details' | 'tasks' | 'changelog';

export const ReleaseAssembler: FC<ReleaseAssemblerProps> = ({
  items,
  releases,
  projectId,
  onArchiveRelease,
  onDeleteRelease,
  onShowToast
}) => {
  const { t } = useTranslation();
  const todayStr = new Date().toISOString().split('T')[0];

  const defaultVersion = useMemo(() => {
    if (releases.length > 0) {
      const parts = releases[0].version.split('.').map(Number);
      if (parts.length === 3 && !parts.some(isNaN)) {
        return `${parts[0]}.${parts[1] + 1}.0`;
      }
    }
    return '0.4.0';
  }, [releases]);

  const [tabFilter, setTabFilter] = useState<ReleaseTabFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSyncingReleases, setIsSyncingReleases] = useState(false);

  const [activeReleaseId, setActiveReleaseId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('details');

  const [newReleaseModalOpen, setNewReleaseModalOpen] = useState(false);
  const [newVersion, setNewVersion] = useState(defaultVersion);
  const [newTitle, setNewTitle] = useState('');
  const [newTargetDate, setNewTargetDate] = useState(todayStr);
  const [newSummary, setNewSummary] = useState('');

  const [promoteReleaseTarget, setPromoteReleaseTarget] = useState<Release | null>(null);
  const [deleteReleaseTarget, setDeleteReleaseTarget] = useState<Release | null>(null);

  const activeRelease = useMemo(() => {
    return releases.find((r) => r.id === activeReleaseId) || null;
  }, [releases, activeReleaseId]);

  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editTargetDate, setEditTargetDate] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editScopeNotes, setEditScopeNotes] = useState('');
  const [editMarkdown, setEditMarkdown] = useState('');
  const [editItemCodes, setEditItemCodes] = useState<string[]>([]);
  const [isSavingDrawer, setIsSavingDrawer] = useState(false);

  useEffect(() => {
    if (activeRelease) {
      setEditTitle(activeRelease.title || '');
      setEditDate(activeRelease.date || todayStr);
      setEditTargetDate(activeRelease.targetDate || activeRelease.date || todayStr);
      setEditSummary(activeRelease.summary || '');
      setEditScopeNotes(activeRelease.scopeNotes || '');
      setEditMarkdown(activeRelease.markdownContent || '');

      const relV = (activeRelease.version || '').replace(/^v/i, '');
      const codesFromTasks = items
        .filter((it) => {
          const itV = (it.release || it.targetRelease || '').replace(/^v/i, '');
          const inReleases = (it.releases || []).some((r) => r.replace(/^v/i, '') === relV);
          return itV === relV || inReleases;
        })
        .map((it) => it.code);

      const allCodes = Array.from(new Set([...(activeRelease.itemCodes || []), ...codesFromTasks]));
      setEditItemCodes(allCodes);
    }
  }, [activeRelease, todayStr, items]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeRelease) setActiveReleaseId(null);
        if (newReleaseModalOpen) setNewReleaseModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeRelease, newReleaseModalOpen]);

  const unreleasedReleases = useMemo(() => {
    return releases.filter((r) => r.status === 'unreleased' || (!r.status && r.version !== '0.2.0'));
  }, [releases]);

  const publishedReleases = useMemo(() => {
    return releases.filter((r) => r.status === 'released' || (!r.status && r.version === '0.2.0'));
  }, [releases]);

  const visibleReleases = useMemo(() => {
    let list = releases;
    if (tabFilter === 'unreleased') {
      list = unreleasedReleases;
    } else if (tabFilter === 'released') {
      list = publishedReleases;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (r) =>
          r.version.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          (r.summary && r.summary.toLowerCase().includes(q)) ||
          (r.itemCodes && r.itemCodes.some((code) => code.toLowerCase().includes(q)))
      );
    }

    return list;
  }, [releases, tabFilter, unreleasedReleases, publishedReleases, searchQuery]);

  const availableDoneTasks = useMemo(() => {
    const assignedCodes = new Set<string>();
    for (const r of releases) {
      if (r.id === activeRelease?.id || r.version === activeRelease?.version) continue;
      for (const c of r.itemCodes || []) {
        assignedCodes.add(c.toUpperCase());
      }
    }
    const currentDrawerCodes = new Set(editItemCodes.map((c) => c.toUpperCase()));
    return items.filter(
      (it) =>
        (it.status === 'done' || it.status === 'ready' || it.status === 'finish') &&
        !assignedCodes.has((it.code || '').toUpperCase()) &&
        !currentDrawerCodes.has((it.code || '').toUpperCase())
    );
  }, [items, releases, editItemCodes, activeRelease]);

  const handleOpenNewRelease = () => {
    setNewVersion(defaultVersion);
    setNewTitle('');
    setNewTargetDate(todayStr);
    setNewSummary('');
    setNewReleaseModalOpen(true);
  };

  const handleSyncReleases = async () => {
    setIsSyncingReleases(true);
    try {
      const res = await syncLegacyReleases(projectId);
      onShowToast(t('release.syncSuccess', { count: res.count }), 'success');
    } catch (err: unknown) {
      onShowToast(getErrorMessage(err, t('release.syncError')), 'error');
    } finally {
      setIsSyncingReleases(false);
    }
  };

  const handleCreateNewRelease = async () => {
    const v = newVersion.trim();
    if (!v) {
      onShowToast(t('release.validVersionRequired'), 'error');
      return;
    }

    const newRel: Partial<Release> = {
      projectId: resolveReleaseProjectId(undefined, projectId, items),
      version: v,
      title: newTitle.trim() || `En Preparación: v${v}`,
      targetDate: newTargetDate,
      date: newTargetDate,
      summary: newSummary.trim() || 'Versión en preparación',
      status: 'unreleased',
      itemCodes: [],
      markdownContent: `## [${v}] - Unreleased 🛠️ ${newTitle.trim() || 'Versión en desarrollo'}\n\n### 🎯 Resumen\n*${newSummary.trim() || 'En desarrollo.'}*`
    };

    try {
      await onArchiveRelease(newRel, []);
      onShowToast(t('release.createdUnreleased', { version: v }), 'success');
      setNewReleaseModalOpen(false);
      setTimeout(() => {
        const found = releases.find((r) => r.version === v);
        if (found) {
          setActiveReleaseId(found.id);
        }
      }, 300);
    } catch (err: unknown) {
      onShowToast(getErrorMessage(err, t('release.createError')), 'error');
    }
  };

  const handleSaveDrawer = async () => {
    if (!activeRelease) return;
    setIsSavingDrawer(true);
    try {
      await onArchiveRelease(
        {
          id: activeRelease.id,
          projectId: resolveReleaseProjectId(activeRelease.projectId, projectId, items),
          version: activeRelease.version,
          title: editTitle.trim(),
          date: editDate,
          targetDate: editTargetDate,
          summary: editSummary.trim(),
          scopeNotes: editScopeNotes.trim(),
          markdownContent: editMarkdown.trim(),
          status: activeRelease.status || 'unreleased'
        },
        editItemCodes
      );
      onShowToast(t('release.savedSuccess', { version: activeRelease.version }), 'success');
    } catch (err: unknown) {
      onShowToast(getErrorMessage(err, t('release.saveError')), 'error');
    } finally {
      setIsSavingDrawer(false);
    }
  };

  const handlePromoteToProduction = (rel: Release) => {
    setPromoteReleaseTarget(rel);
  };

  const executePromoteToProduction = async (rel: Release) => {
    try {
      await onArchiveRelease(
        {
          id: rel.id,
          projectId: resolveReleaseProjectId(rel.projectId, projectId, items),
          version: rel.version,
          title: rel.title.replace(/^En Preparación:\s*/i, ''),
          date: todayStr,
          targetDate: rel.targetDate || todayStr,
          summary: rel.summary,
          markdownContent: rel.markdownContent,
          status: 'released'
        },
        rel.itemCodes || []
      );
      onShowToast(t('release.releasedSuccess', { version: rel.version }), 'success');
      setActiveReleaseId(null);
    } catch (err: unknown) {
      onShowToast(getErrorMessage(err, t('release.releaseError')), 'error');
    }
  };

  const handleQuickCopyMarkdown = async (content: string, ver: string) => {
    try {
      await navigator.clipboard.writeText(content);
      onShowToast(t('release.copiedChangelog', { version: ver }), 'success');
    } catch {
      onShowToast(t('release.copyError'), 'error');
    }
  };

  const handleRegenerateMarkdown = () => {
    if (!activeRelease) return;
    const gen = generateChangelogForTasks(
      activeRelease.version,
      editTitle,
      editSummary,
      editItemCodes,
      items,
      todayStr,
      t
    );
    setEditMarkdown(gen);
    onShowToast(t('release.notesRegenerated'), 'info');
  };

  const handleToggleTaskInRelease = (code: string) => {
    setEditItemCodes((prev) => {
      if (prev.includes(code)) {
        return prev.filter((c) => c !== code);
      }
      return [...prev, code];
    });
  };

  return (
    <div className="w-full flex-1 p-3.5 sm:p-5 min-w-0 max-w-[1680px] mx-auto space-y-4 pb-8">
      <ReleaseHeaderBar
        totalCount={releases.length}
        unreleasedCount={unreleasedReleases.length}
        releasedCount={publishedReleases.length}
        tabFilter={tabFilter}
        onChangeTabFilter={setTabFilter}
        searchQuery={searchQuery}
        onChangeSearchQuery={setSearchQuery}
        isSyncingReleases={isSyncingReleases}
        onOpenNewRelease={handleOpenNewRelease}
        onSyncReleases={handleSyncReleases}
      />

      <div className="space-y-3 w-full">
        {visibleReleases.length === 0 ? (
          <div className="glass-panel py-12 text-center rounded-2xl border border-dashed border-slate-200 dark:border-white/[0.08] space-y-2 w-full">
            <Rocket className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
              {t('release.emptyFiltered')}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-500">
              {t('release.emptyCreateHint')}
            </p>
          </div>
        ) : (
          visibleReleases.map((rel) => (
            <ReleaseCard
              key={rel.id}
              release={rel}
              items={items}
              onSelect={setActiveReleaseId}
              onQuickCopy={handleQuickCopyMarkdown}
              onPromote={handlePromoteToProduction}
              onDelete={onDeleteRelease ? (r) => setDeleteReleaseTarget(r) : undefined}
            />
          ))
        )}
      </div>

      <ReleaseDrawer
        activeRelease={activeRelease}
        items={items}
        availableDoneTasks={availableDoneTasks}
        drawerTab={drawerTab}
        setDrawerTab={setDrawerTab}
        editTitle={editTitle}
        setEditTitle={setEditTitle}
        editDate={editDate}
        setEditDate={setEditDate}
        editTargetDate={editTargetDate}
        setEditTargetDate={setEditTargetDate}
        editSummary={editSummary}
        setEditSummary={setEditSummary}
        editScopeNotes={editScopeNotes}
        setEditScopeNotes={setEditScopeNotes}
        editMarkdown={editMarkdown}
        setEditMarkdown={setEditMarkdown}
        editItemCodes={editItemCodes}
        isSavingDrawer={isSavingDrawer}
        onSaveDrawer={handleSaveDrawer}
        onClose={() => setActiveReleaseId(null)}
        onToggleTaskInRelease={handleToggleTaskInRelease}
        onRegenerateMarkdown={handleRegenerateMarkdown}
        onQuickCopyMarkdown={handleQuickCopyMarkdown}
        onPromoteToProduction={handlePromoteToProduction}
      />

      <NewReleaseModal
        isOpen={newReleaseModalOpen}
        version={newVersion}
        title={newTitle}
        targetDate={newTargetDate}
        summary={newSummary}
        onChangeVersion={setNewVersion}
        onChangeTitle={setNewTitle}
        onChangeTargetDate={setNewTargetDate}
        onChangeSummary={setNewSummary}
        onSubmit={handleCreateNewRelease}
        onClose={() => setNewReleaseModalOpen(false)}
      />

      <ConfirmModal
        isOpen={Boolean(promoteReleaseTarget)}
        title={t('release.confirmPromoteTitle', { version: promoteReleaseTarget?.version || '' })}
        message={t('release.confirmPromoteMessage')}
        detail={t('release.confirmPromoteDetail')}
        confirmText={t('release.promoteBtn')}
        cancelText={t('common.back')}
        variant="success"
        onConfirm={async () => {
          if (promoteReleaseTarget) {
            await executePromoteToProduction(promoteReleaseTarget);
          }
        }}
        onClose={() => setPromoteReleaseTarget(null)}
      />

      <ConfirmModal
        isOpen={Boolean(deleteReleaseTarget)}
        title={t('release.confirmDeleteTitle', { version: deleteReleaseTarget?.version || '' })}
        message={t('release.confirmDeleteMessage')}
        detail={t('release.confirmDeleteDetail')}
        confirmText={t('common.delete')}
        cancelText={t('common.cancel')}
        variant="danger"
        onConfirm={async () => {
          if (deleteReleaseTarget && onDeleteRelease) {
            await onDeleteRelease(deleteReleaseTarget.id);
          }
        }}
        onClose={() => setDeleteReleaseTarget(null)}
      />
    </div>
  );
};
