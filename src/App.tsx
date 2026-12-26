import { useState, useCallback } from 'react';
import type {
  BacklogItem,
  ItemStatus,
  ActiveTab
} from './types';
import { isSprintModuleActive, isReleaseModuleActive, isTimelineModuleActive, isMetricsModuleActive } from './types';
import { isSandboxMode } from './data/detect';
import { SIMPLIFIED_COLUMNS, EXPANDED_COLUMNS } from './components/KanbanBoard';
import { Header } from './components/Header';
import { FilterBar } from './components/FilterBar';
import { ToastContainer } from './components/Toast';
import { VercelAnalytics } from './components/VercelAnalytics';
import { MobileBottomNav } from './components/MobileBottomNav';
import { AppModals } from './components/AppModals';
import { AppLoadingScreen, SandboxBanner, ProjectErrorBanner } from './components/app/AppBanners';
import { AppMainContent } from './components/app/AppMainContent';
import { useTranslation } from './utils/i18n';
import { getErrorMessage } from './utils/errors';
import { useRepoAudit } from './hooks/useRepoAudit';
import { useProductContext } from './hooks/useProductContext';
import { useAppState } from './hooks/useAppState';
import { useProjectMutations } from './hooks/useProjectMutations';
import { useProjectCollections } from './hooks/useProjectCollections';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';

export function App() {
  const { t, language, setLanguage } = useTranslation();

  // App core state
  const {
    boardData,
    setBoardData,
    loading,
    selectedProjectId,
    setSelectedProjectId,
    activeTab,
    setActiveTab,
    viewMode,
    setViewMode,
    isDarkMode,
    handleToggleTheme,
    config,
    handleSaveConfig,
    filters,
    setFilters,
    toasts,
    showToast,
    dismissToast,
    liveConnected,
    loadData
  } = useAppState(t, setLanguage);

  // Modals visibility state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<BacklogItem | null>(null);
  const [defaultNewStatus, setDefaultNewStatus] = useState<ItemStatus>('draft');
  const [defaultNewSprint, setDefaultNewSprint] = useState<string>('');
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [importWizardOpen, setImportWizardOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [auditModalOpen, setAuditModalOpen] = useState(false);

  // Plan guard state
  const [planGuardOpen, setPlanGuardOpen] = useState(false);
  const [planGuardItem, setPlanGuardItem] = useState<BacklogItem | null>(null);

  // Project mutations
  const {
    isResyncing,
    handleResyncDocs,
    handleUpdateStatus,
    handleConfirmStartWithPlan,
    handleUpdatePriority,
    handleReorderBacklogItem,
    handleAssignSprint,
    handleDeleteItem,
    handleCreateSprint,
    handleUpdateSprintMeta,
    handleStartSprint,
    handleCompleteSprint,
    handleDeleteSprint,
    handleSaveItem,
    handleUnlinkChildTask,
    handleCreateTaskFromAction,
    handleCreateProject,
    handleDeleteProject,
    handleRestoreDemo,
    handleConvertToMd,
    handleConvertToJson,
    handleExportMonolithic,
    handleExportJson,
    handleArchiveRelease,
    handleDeleteRelease,
    handleRestoreFromTrash,
    handlePurgeItem
  } = useProjectMutations({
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
  });

  // Computed tab visibility helpers
  const isSprintModule = isSprintModuleActive(config);
  const isReleaseModule = isReleaseModuleActive(config);
  const isKanbanTabEnabled = true;
  const isSprintTabEnabled = isSprintModule && (config?.enabledTabs?.sprint !== undefined
    ? config.enabledTabs.sprint
    : config?.methodology === 'scrum' || config?.methodology === 'scrumban');
  const isReleaseTabEnabled = isReleaseModule && (config?.enabledTabs?.release !== false);
  const isTimelineTabEnabled = isTimelineModuleActive(config) && (config?.enabledTabs?.timeline !== false);
  const isMetricsTabEnabled = isMetricsModuleActive(config) && (config?.enabledTabs?.metrics !== false);

  const {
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
    handleImportGithubIssue,
  } = useProductContext({
    projectId: selectedProjectId,
    onShowToast: showToast,
    onDataChanged: () => void loadData(true),
  });

  const hasOpenModal = Boolean(
    itemModalOpen ||
    projectModalOpen ||
    importWizardOpen ||
    shortcutsModalOpen ||
    commandPaletteOpen ||
    auditModalOpen ||
    contextModalOpen ||
    githubImportModalOpen ||
    planGuardOpen
  );

  useKeyboardShortcuts({
    config,
    isKanbanTabEnabled,
    isSprintTabEnabled,
    isReleaseTabEnabled,
    hasOpenModal,
    onOpenCommandPalette: () => setCommandPaletteOpen((prev) => !prev),
    onToggleSettingsTab: () => {
      setActiveTab((prev) => (prev === 'settings' ? (config?.defaultView === 'settings' ? 'kanban' : (config?.defaultView || 'kanban')) : 'settings'));
    },
    onOpenShortcuts: () => setShortcutsModalOpen((prev) => !prev),
    onNewItem: () => {
      setEditingItem(null);
      setDefaultNewStatus('draft');
      setItemModalOpen(true);
    },
    onSelectTab: (tab: ActiveTab) => setActiveTab(tab)
  });

  const {
    report: auditReport,
    isLoading: isAuditLoading,
    isRefreshing: isAuditRefreshing,
    isImporting: isAuditImporting,
    refresh: refreshAuditData,
    importTodos: importTodosAction,
  } = useRepoAudit({
    projectId: selectedProjectId,
    onTodosImported: (count) => {
      showToast(t('audit.importSuccessToast', { count }), 'success');
      loadData(true);
    },
  });

  const handleUpdateColumnTitle = useCallback(async (colId: string, newTitle: string) => {
    if (!config) return;
    const currentColumns = config.kanban?.columns || (viewMode === 'simplificada' ? SIMPLIFIED_COLUMNS : EXPANDED_COLUMNS);
    const updatedCols = currentColumns.map((col) => {
      if (col.id === colId) {
        return { ...col, title: newTitle };
      }
      return col;
    });

    const updatedConfig = {
      ...config,
      kanban: {
        ...config.kanban,
        columns: updatedCols
      }
    };

    try {
      await handleSaveConfig(updatedConfig);
      showToast(t('app.columnUpdated', { title: newTitle }), 'success');
    } catch (err: unknown) {
      showToast(t('app.columnUpdateError', { error: getErrorMessage(err) }), 'error');
    }
  }, [config, viewMode, handleSaveConfig, showToast, t]);

  const {
    allProjectItems,
    availableModules,
    projectSprints,
    availableSprints,
    sprintNamesForAutocomplete,
    projectReleases,
    availableReleases,
    stats,
    archivedCount,
    trashedItems,
    visibleItems
  } = useProjectCollections(boardData, selectedProjectId, config, filters);

  if (loading && !boardData) {
    return <AppLoadingScreen t={t} />;
  }

  const projects = boardData?.projects || [];
  const releases = (boardData?.releases || []).filter(
    (r) => selectedProjectId === 'all' || r.projectId === selectedProjectId
  );

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      <Header
        projects={projects}
        selectedProjectId={selectedProjectId}
        onSelectProject={setSelectedProjectId}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onNewItem={() => {
          setEditingItem(null);
          setDefaultNewStatus('draft');
          setItemModalOpen(true);
        }}
        onNewProject={() => setProjectModalOpen(true)}
        onResyncDocs={handleResyncDocs}
        isResyncing={isResyncing}
        trashedCount={trashedItems.length}
        archivedCount={archivedCount}
        isDarkMode={isDarkMode}
        onToggleTheme={handleToggleTheme}
        onOpenShortcuts={() => setShortcutsModalOpen(true)}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onDeleteProject={handleDeleteProject}
        onRestoreDemo={handleRestoreDemo}
        isSandbox={isSandboxMode()}
        onConvertToMd={handleConvertToMd}
        onConvertToJson={handleConvertToJson}
        onOpenImportWizard={() => setImportWizardOpen(true)}
        liveConnected={liveConnected}
        config={config}
        singleProject={boardData ? Boolean(boardData.singleProject) : (config?.mode === 'single')}
        updateAvailable={boardData?.updateAvailable}
        auditReport={auditReport}
        isAuditLoading={isAuditLoading}
        onOpenAudit={() => setAuditModalOpen(true)}
        onOpenProductContext={() => setContextModalOpen(true)}
        onOpenGithubImport={() => setGithubImportModalOpen(true)}
      />

      {isSandboxMode() && <SandboxBanner t={t} />}

      {activeTab !== 'release' && activeTab !== 'settings' && activeTab !== 'trash' && activeTab !== 'metrics' && (
        <FilterBar
          filters={filters}
          onChangeFilters={setFilters}
          availableModules={availableModules}
          availableSprints={availableSprints}
          availableReleases={availableReleases}
          stats={stats}
          customItemTypes={config?.customItemTypes}
          showSprint={isSprintTabEnabled}
          estimationConfig={config?.estimation}
          showStats={config?.showFilterBarStats !== false}
        />
      )}

      <ProjectErrorBanner
        project={projects.find((p) => p.id === selectedProjectId)}
        t={t}
      />

      <AppMainContent
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        viewMode={viewMode}
        setViewMode={setViewMode}
        config={config}
        isDarkMode={isDarkMode}
        boardData={boardData}
        projects={projects}
        selectedProjectId={selectedProjectId}
        visibleItems={visibleItems}
        allProjectItems={allProjectItems}
        projectSprints={projectSprints}
        availableSprints={availableSprints}
        availableModules={availableModules}
        projectReleases={projectReleases}
        releases={releases}
        trashedItems={trashedItems}
        filters={filters}
        setFilters={setFilters}
        showToast={showToast}
        t={t}
        onEditItem={(item) => {
          setEditingItem(item);
          setItemModalOpen(true);
        }}
        onQuickAddItem={(status, defaultSprint) => {
          setEditingItem(null);
          setDefaultNewStatus(status);
          setDefaultNewSprint(defaultSprint || '');
          setItemModalOpen(true);
        }}
        onUpdateColumnTitle={handleUpdateColumnTitle}
        onUpdateStatus={handleUpdateStatus}
        onUpdatePriority={handleUpdatePriority}
        onReorderBacklogItem={handleReorderBacklogItem}
        onAssignSprint={handleAssignSprint}
        onDeleteItem={handleDeleteItem}
        onCreateSprint={handleCreateSprint}
        onUpdateSprintMeta={handleUpdateSprintMeta}
        onStartSprint={handleStartSprint}
        onCompleteSprint={handleCompleteSprint}
        onCreateTaskFromAction={handleCreateTaskFromAction}
        onDeleteSprint={handleDeleteSprint}
        onArchiveRelease={handleArchiveRelease}
        onDeleteRelease={handleDeleteRelease}
        onRestoreFromTrash={handleRestoreFromTrash}
        onPurgeItem={handlePurgeItem}
        onSaveConfig={handleSaveConfig}
        onOpenImportWizard={() => setImportWizardOpen(true)}
        onExportMonolithic={handleExportMonolithic}
        onExportJson={handleExportJson}
        onSaveItem={handleSaveItem}
      />

      <AppModals
        itemModalOpen={itemModalOpen}
        onCloseItemModal={() => {
          setItemModalOpen(false);
          setEditingItem(null);
          setDefaultNewSprint('');
        }}
        editingItem={editingItem}
        defaultNewStatus={defaultNewStatus}
        defaultNewSprint={defaultNewSprint}
        projects={projects}
        availableModules={availableModules}
        sprintNamesForAutocomplete={sprintNamesForAutocomplete}
        availableReleases={availableReleases}
        projectSprints={projectSprints}
        projectReleases={projectReleases}
        onSaveItem={handleSaveItem}
        onDeleteItem={handleDeleteItem}
        onUnlinkChildTask={handleUnlinkChildTask}
        onItemReviewed={(updatedItem, decision) => {
          setEditingItem(updatedItem);
          loadData(true);
          const code = updatedItem.code || updatedItem.id;
          showToast(
            decision === 'approve'
              ? t('review.toastApproved', { code })
              : t('review.toastChangesRequested', { code }),
            decision === 'approve' ? 'success' : 'info'
          );
        }}
        selectedProjectId={selectedProjectId}
        config={config}
        allItems={boardData?.items || []}
        projectModalOpen={projectModalOpen}
        onCloseProjectModal={() => setProjectModalOpen(false)}
        onCreateProject={handleCreateProject}
        planGuardOpen={planGuardOpen}
        planGuardItem={planGuardItem}
        onClosePlanGuard={() => {
          setPlanGuardOpen(false);
          setPlanGuardItem(null);
        }}
        onConfirmStartWithPlan={handleConfirmStartWithPlan}
        onShowToast={showToast}
        importWizardOpen={importWizardOpen}
        onCloseImportWizard={() => setImportWizardOpen(false)}
        onImportComplete={() => {
          loadData(true);
          showToast(t('app.itemsImportedSuccess'), 'success');
        }}
        shortcutsModalOpen={shortcutsModalOpen}
        onCloseShortcutsModal={() => setShortcutsModalOpen(false)}
        updateAvailable={boardData?.updateAvailable}
        commandPaletteOpen={commandPaletteOpen}
        onCloseCommandPalette={() => setCommandPaletteOpen(false)}
        onSelectProject={setSelectedProjectId}
        onSelectItemFromPalette={(item) => {
          setEditingItem(item);
          setItemModalOpen(true);
        }}
        onNewItemFromPalette={() => {
          setEditingItem(null);
          setDefaultNewStatus('draft');
          setItemModalOpen(true);
        }}
        onNewProjectFromPalette={() => setProjectModalOpen(true)}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isDarkMode={isDarkMode}
        onToggleTheme={handleToggleTheme}
        onResyncDocs={handleResyncDocs}
        onOpenShortcutsFromPalette={() => setShortcutsModalOpen(true)}
        language={language}
        onToggleLanguage={() => setLanguage(language === 'es' ? 'en' : 'es')}
        auditModalOpen={auditModalOpen}
        onCloseAuditModal={() => setAuditModalOpen(false)}
        auditReport={auditReport}
        isAuditLoading={isAuditLoading}
        isAuditRefreshing={isAuditRefreshing}
        isAuditImporting={isAuditImporting}
        onRefreshAudit={refreshAuditData}
        onImportTodos={importTodosAction}
        contextModalOpen={contextModalOpen}
        onCloseContextModal={() => setContextModalOpen(false)}
        productContext={productContext}
        isContextLoading={isContextLoading}
        isContextScaffolding={isContextScaffolding}
        contextError={contextError}
        onRefreshProductContext={refreshProductContext}
        onScaffoldDomain={handleScaffoldDomain}
        onOpenProductContextFromPalette={() => setContextModalOpen(true)}
        githubImportModalOpen={githubImportModalOpen}
        onCloseGithubImportModal={() => setGithubImportModalOpen(false)}
        githubStatus={githubStatus}
        isGithubStatusLoading={isGithubStatusLoading}
        onImportGithubIssue={handleImportGithubIssue}
        onOpenGithubImportFromPalette={() => setGithubImportModalOpen(true)}
      />

      <MobileBottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isKanbanTabEnabled={isKanbanTabEnabled}
        isSprintTabEnabled={isSprintTabEnabled}
        isReleaseTabEnabled={isReleaseTabEnabled}
        isTimelineTabEnabled={isTimelineTabEnabled}
        isMetricsTabEnabled={isMetricsTabEnabled}
        trashedCount={trashedItems.length}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <VercelAnalytics />
    </div>
  );
}

export default App;
