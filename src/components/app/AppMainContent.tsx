import { lazy, Suspense } from 'react';
import type {
  ActiveTab,
  BacklogItem,
  BoardData,
  FilterState,
  GripmConfig,
  ItemStatus,
  Priority,
  Project,
  Release,
  Sprint,
  ViewMode
} from '../../types';
import { KanbanBoard } from '../KanbanBoard';
import type { TranslationKey } from '../../utils/i18n';
import { getErrorMessage } from '../../utils/errors';

const SprintView = lazy(() => import('../SprintView').then((m) => ({ default: m.SprintView })));
const TimelineView = lazy(() => import('../TimelineView').then((m) => ({ default: m.TimelineView })));
const MetricsView = lazy(() => import('../MetricsView').then((m) => ({ default: m.MetricsView })));
const ReleaseAssembler = lazy(() => import('../ReleaseAssembler').then((m) => ({ default: m.ReleaseAssembler })));
const SettingsView = lazy(() => import('../SettingsView').then((m) => ({ default: m.SettingsView })));
const TrashView = lazy(() => import('../TrashView').then((m) => ({ default: m.TrashView })));

const ViewLoadingFallback = () => (
  <div className="flex-1 flex items-center justify-center min-h-[300px] text-slate-400 dark:text-slate-500 text-xs gap-2">
    <span className="w-4 h-4 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
  </div>
);

interface AppMainContentProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  config: GripmConfig;
  isDarkMode: boolean;
  boardData: BoardData | null;
  projects: Project[];
  selectedProjectId: string;
  visibleItems: BacklogItem[];
  allProjectItems: BacklogItem[];
  projectSprints: Sprint[];
  availableSprints: string[];
  availableModules: string[];
  projectReleases: Release[];
  releases: Release[];
  trashedItems: BacklogItem[];
  filters: FilterState;
  setFilters: React.Dispatch<React.SetStateAction<FilterState>>;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  onEditItem: (item: BacklogItem) => void;
  onQuickAddItem: (status: ItemStatus, defaultSprint?: string) => void;
  onUpdateColumnTitle: (colId: string, newTitle: string) => Promise<void>;
  onUpdateStatus: (
    id: string,
    newStatus: ItemStatus,
    bypassGuard?: boolean,
    targetColId?: string,
    targetIndex?: number,
    calculatedOrder?: number
  ) => Promise<void>;
  onUpdatePriority: (id: string, newPriority: Priority) => Promise<void>;
  onReorderBacklogItem: (draggedId: string, targetSprint: string, targetIndex: number) => Promise<void>;
  onAssignSprint: (item: BacklogItem, targetSprint: string) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onCreateSprint: (sprintData: Partial<Sprint>) => Promise<void>;
  onUpdateSprintMeta: (id: string, sprintData: Partial<Sprint>) => Promise<void>;
  onStartSprint: (sprint: Sprint) => Promise<void>;
  onCompleteSprint: (
    sprint: Sprint,
    destinationSprintName: string,
    retroData?: { whatWentWell: string; whatWentWrong: string; whatToImprove: string; actions: string[] }
  ) => Promise<void>;
  onCreateTaskFromAction: (title: string) => Promise<void>;
  onDeleteSprint: (id: string) => Promise<void>;
  onArchiveRelease: (releaseData: Partial<Release>, itemCodes: string[]) => Promise<void>;
  onDeleteRelease: (releaseId: string) => Promise<void>;
  onRestoreFromTrash: (id: string) => Promise<void>;
  onPurgeItem: (id: string) => Promise<void>;
  onSaveConfig: (newConfig: GripmConfig) => Promise<void>;
  onOpenImportWizard: () => void;
  onExportMonolithic: (projId: string) => Promise<void>;
  onExportJson: (projId: string) => Promise<void>;
  onSaveItem: (itemData: Partial<BacklogItem> & { expectedMtime?: number; force?: boolean }) => Promise<void>;
}

export function AppMainContent({
  activeTab,
  setActiveTab,
  viewMode,
  setViewMode,
  config,
  isDarkMode,
  boardData,
  projects,
  selectedProjectId,
  visibleItems,
  allProjectItems,
  projectSprints,
  availableSprints,
  availableModules,
  projectReleases,
  releases,
  trashedItems,
  filters,
  setFilters,
  showToast,
  t,
  onEditItem,
  onQuickAddItem,
  onUpdateColumnTitle,
  onUpdateStatus,
  onUpdatePriority,
  onReorderBacklogItem,
  onAssignSprint,
  onDeleteItem,
  onCreateSprint,
  onUpdateSprintMeta,
  onStartSprint,
  onCompleteSprint,
  onCreateTaskFromAction,
  onDeleteSprint,
  onArchiveRelease,
  onDeleteRelease,
  onRestoreFromTrash,
  onPurgeItem,
  onSaveConfig,
  onOpenImportWizard,
  onExportMonolithic,
  onExportJson,
  onSaveItem
}: AppMainContentProps) {
  return (
    <main className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
      {activeTab === 'kanban' && (
        <KanbanBoard
          items={visibleItems}
          allItems={allProjectItems}
          viewMode={viewMode}
          onChangeViewMode={setViewMode}
          config={config}
          availableSprints={availableSprints}
          sprints={projectSprints}
          includePreviousDone={filters.includePreviousDone}
          onTogglePreviousDone={(val) => setFilters((prev) => ({ ...prev, includePreviousDone: val }))}
          includeDismissedCancelled={filters.includeDismissedCancelled}
          includeIdeas={filters.includeIdeas}
          onToggleIdeas={(val) => setFilters((prev) => ({ ...prev, includeIdeas: val }))}
          onNavigateToTab={setActiveTab}
          onUpdateColumnTitle={onUpdateColumnTitle}
          onUpdateStatus={(id, status, targetColId, targetIndex, calculatedOrder) => {
            onUpdateStatus(id, status, false, targetColId, targetIndex, calculatedOrder);
          }}
          onDeleteItem={onDeleteItem}
          onClickItem={onEditItem}
          onQuickAddItem={onQuickAddItem}
          onShowToast={showToast}
          onAssignSprint={onAssignSprint}
        />
      )}

      {activeTab === 'sprint' && (
        <Suspense fallback={<ViewLoadingFallback />}>
          <SprintView
            config={config}
            projectId={selectedProjectId !== 'all' ? selectedProjectId : projects[0]?.id}
            items={visibleItems}
            allItems={allProjectItems}
            sprints={projectSprints}
            onClickItem={onEditItem}
            onUpdateStatus={(id, s) => onUpdateStatus(id, s)}
            onUpdatePriority={onUpdatePriority}
            onReorderItem={onReorderBacklogItem}
            onUpdateSprint={async (id, newSprint) => {
              const existing = boardData?.items.find((it) => it.id === id);
              const curSprint = existing ? (existing.sprint || existing.targetSprint || '') : '';
              if (curSprint === newSprint) return;
              try {
                await onAssignSprint(existing || ({ id } as BacklogItem), newSprint);
                showToast(t('app.taskAssignedToSprint', { code: existing?.code || id, sprint: newSprint || t('filter.noSprint') }), 'info');
              } catch (err: unknown) {
                showToast(t('app.taskFromRetroError', { error: getErrorMessage(err) }), 'error');
              }
            }}
            onCreateSprint={onCreateSprint}
            onUpdateSprintMeta={onUpdateSprintMeta}
            onStartSprint={onStartSprint}
            onCompleteSprint={onCompleteSprint}
            onCreateTaskFromAction={onCreateTaskFromAction}
            onDeleteSprint={onDeleteSprint}
            onDeleteItem={onDeleteItem}
            availableSprints={availableSprints}
            rankingEnabled={config.rankingEnabled !== false}
          />
        </Suspense>
      )}

      {activeTab === 'release' && (
        <Suspense fallback={<ViewLoadingFallback />}>
          <ReleaseAssembler
            items={allProjectItems}
            releases={releases}
            projectId={selectedProjectId}
            onArchiveRelease={onArchiveRelease}
            onDeleteRelease={onDeleteRelease}
            onShowToast={showToast}
          />
        </Suspense>
      )}

      {activeTab === 'trash' && (
        <div className="flex-1 flex flex-col min-h-0">
          <Suspense fallback={<ViewLoadingFallback />}>
            <TrashView
              trashedItems={trashedItems}
              onRestore={onRestoreFromTrash}
              onPurge={onPurgeItem}
            />
          </Suspense>
        </div>
      )}

      {activeTab === 'settings' && (
        <Suspense fallback={<ViewLoadingFallback />}>
          <SettingsView
            config={config}
            isDarkMode={isDarkMode}
            onSaveConfig={onSaveConfig}
            currentProject={projects.find((p) => p.id === selectedProjectId) || null}
            onBack={() => setActiveTab(config?.defaultView === 'settings' ? 'kanban' : (config?.defaultView || 'kanban'))}
            onShowToast={(msg, type) => showToast(msg, type === 'warning' ? 'info' : type)}
            onOpenImportWizard={onOpenImportWizard}
            onExportMonolithic={onExportMonolithic}
            onExportJson={onExportJson}
            availableModules={availableModules}
          />
        </Suspense>
      )}

      {activeTab === 'timeline' && (
        <Suspense fallback={<ViewLoadingFallback />}>
          <TimelineView
            items={visibleItems}
            allItems={allProjectItems}
            sprints={projectSprints}
            releases={projectReleases}
            filters={filters}
            onClickItem={onEditItem}
            onUpdateItem={onSaveItem}
            config={config}
          />
        </Suspense>
      )}

      {activeTab === 'metrics' && (
        <Suspense fallback={<ViewLoadingFallback />}>
          <MetricsView
            items={allProjectItems}
            sprints={projectSprints}
            releases={projectReleases}
            config={config}
          />
        </Suspense>
      )}
    </main>
  );
}
