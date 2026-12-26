import { useState, type FC } from 'react';
import {
  Plus,
  RefreshCw,
  Sun,
  Moon,
  Trash2,
  Settings,
  Menu,
  Sparkles,
  Globe,
  Keyboard,
  Command,
  BookOpen,
  GitBranch,
} from 'lucide-react';
import type { Project, GripmConfig, ActiveTab, UpdateInfo, RepoHealthReport } from '../types';
import { isSprintModuleActive, isReleaseModuleActive, isTimelineModuleActive, isMetricsModuleActive } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { AuditBadge } from './audit/AuditBadge';
import { useTranslation } from '../utils/i18n';
import { HeaderMobileMenu } from './header/HeaderMobileMenu';
import { HeaderProjectSelector } from './header/HeaderProjectSelector';
import { HeaderNavTabs } from './header/HeaderNavTabs';
import { HeaderOverflowMenu } from './header/HeaderOverflowMenu';

export type HeaderActiveTab = ActiveTab | 'metrics';

interface HeaderProps {
  projects: Project[];
  selectedProjectId: string;
  onSelectProject: (id: string) => void;
  activeTab: HeaderActiveTab;
  onSelectTab: (tab: HeaderActiveTab) => void;
  onNewItem: () => void;
  onNewProject: () => void;
  onDeleteProject?: (id: string) => void;
  onRestoreDemo?: () => void;
  onResyncDocs: () => void;
  isResyncing: boolean;
  trashedCount?: number;
  archivedCount?: number;
  isDarkMode: boolean;
  onToggleTheme: () => void;
  onOpenShortcuts?: () => void;
  onOpenCommandPalette?: () => void;
  onConvertToMd?: (projectId: string) => void;
  onConvertToJson?: (projectId: string) => void;
  onOpenImportWizard?: () => void;
  liveConnected?: boolean;
  config?: GripmConfig;
  singleProject?: boolean;
  updateAvailable?: UpdateInfo | null;
  /** DEV-222: no hay daemon; toda la app corre sobre el dataset en memoria. */
  isSandbox?: boolean;
  auditReport?: RepoHealthReport | null;
  isAuditLoading?: boolean;
  onOpenAudit?: () => void;
  onOpenProductContext?: () => void;
  onOpenGithubImport?: () => void;
}

export const Header: FC<HeaderProps> = ({
  projects,
  selectedProjectId,
  onSelectProject,
  activeTab,
  onSelectTab,
  onNewItem,
  onNewProject,
  onResyncDocs,
  isResyncing,
  trashedCount,
  archivedCount = 0,
  isDarkMode,
  onToggleTheme,
  onOpenShortcuts,
  onOpenCommandPalette,
  onDeleteProject,
  onRestoreDemo,
  onConvertToMd,
  onConvertToJson,
  onOpenImportWizard,
  liveConnected = false,
  config,
  singleProject = false,
  updateAvailable,
  isSandbox = false,
  auditReport,
  isAuditLoading = false,
  onOpenAudit,
  onOpenProductContext,
  onOpenGithubImport,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [projectToConvertMd, setProjectToConvertMd] = useState<Project | null>(null);
  const [projectToConvertJson, setProjectToConvertJson] = useState<Project | null>(null);
  const { t, language, setLanguage } = useTranslation();

  const currentProject = projects.find((p) => p.id === selectedProjectId)
    || (singleProject ? projects[0] : (projects.length === 1 ? projects[0] : undefined));
  const currentProjectName = (selectedProjectId === 'all' && projects.length > 1)
    ? 'Todos los Proyectos'
    : (currentProject?.name || projects[0]?.name || 'Seleccionar Proyecto');

  const hasDemoProject = projects.some((p) => p.isDemo || p.id === 'demo');

  const isSprintModule = isSprintModuleActive(config);
  const isReleaseModule = isReleaseModuleActive(config);

  const isKanbanEnabled = true;
  const isSprintEnabled = isSprintModule && (config?.enabledTabs?.sprint !== false);
  const isReleaseEnabled = isReleaseModule && (config?.enabledTabs?.release !== false);
  const isTimelineEnabled = isTimelineModuleActive(config) && (config?.enabledTabs?.timeline !== false);
  const isMetricsEnabled = isMetricsModuleActive(config) && (config?.enabledTabs?.metrics !== false);

  const defaultHomeTab: ActiveTab = config?.defaultView || (config?.methodology === 'scrum' ? 'sprint' : 'kanban');

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-slate-200 dark:border-white/[0.08] bg-white/90 dark:bg-[#090d15]/85 backdrop-blur-md transition-colors pt-[env(safe-area-inset-top,0px)]">
        <div className="max-w-[1680px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">

          {/* Left: Brand + Project Selector */}
          <div className="flex items-center gap-2.5 sm:gap-4 shrink-0 min-w-0 max-w-xs xl:max-w-md">
            <button
              type="button"
              onClick={() => onSelectTab(defaultHomeTab)}
              title={`Ir al inicio (${defaultHomeTab === 'sprint' ? 'Sprint & Priorización' : 'Tablero'})`}
              className="flex items-center gap-2.5 group cursor-pointer text-left focus:outline-none"
            >
              <div className="w-7 h-7 rounded-lg overflow-hidden flex items-center justify-center shadow-md shadow-indigo-500/25 border border-indigo-400/30 group-hover:scale-105 transition-transform bg-[#080c14]">
                <img src="/logo.png" alt="gripm" className="w-full h-full object-cover" />
              </div>
              <span className="font-semibold text-sm tracking-tight text-slate-800 dark:text-white hidden sm:inline group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                gripm
              </span>
            </button>

            <div className="h-4 w-px bg-slate-200 dark:bg-white/10 hidden sm:block" />

            {/* Project Indicator (Single-Project Mode) or Dropdown (Multi-Project) */}
            <HeaderProjectSelector
              projects={projects}
              selectedProjectId={selectedProjectId}
              currentProject={currentProject}
              currentProjectName={currentProjectName}
              singleProject={singleProject}
              isSandbox={isSandbox}
              hasDemoProject={hasDemoProject}
              onSelectProject={onSelectProject}
              onNewProject={onNewProject}
              onRestoreDemo={onRestoreDemo}
              onRequestDeleteProject={onDeleteProject ? setProjectToDelete : undefined}
              onRequestConvertMd={onConvertToMd ? setProjectToConvertMd : undefined}
              onRequestConvertJson={onConvertToJson ? setProjectToConvertJson : undefined}
            />
          </div>

          {/* Center: Navigation Tabs */}
          <HeaderNavTabs
            activeTab={activeTab}
            onSelectTab={onSelectTab}
            isKanbanEnabled={isKanbanEnabled}
            isSprintEnabled={isSprintEnabled}
            isReleaseEnabled={isReleaseEnabled}
            isTimelineEnabled={isTimelineEnabled}
            isMetricsEnabled={isMetricsEnabled}
          />

          {/* Right: Actions, Live Sync, Archive, Theme Switcher & Settings */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 justify-end">
            {/* Update available badge (DEV-107) */}
            {updateAvailable?.hasUpdate && (
              <a
                href={updateAvailable.url || 'https://github.com/pablojavierrodriguez/gripm/releases'}
                target="_blank"
                rel="noreferrer"
                title={t('header.newVersionAvailable', { latest: updateAvailable.latestVersion, current: updateAvailable.currentVersion })}
                className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs font-medium transition-all group shadow-xs shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-500 animate-pulse group-hover:rotate-12 transition-transform shrink-0" />
                <span className="font-mono text-xs font-semibold whitespace-nowrap">v{updateAvailable.latestVersion}</span>
              </a>
            )}

            {/* Codebase Health Badge (DEV-356) */}
            {onOpenAudit && (
              <AuditBadge
                report={auditReport ?? null}
                isLoading={isAuditLoading}
                onClick={onOpenAudit}
                config={config}
                className="hidden sm:flex"
              />
            )}

            {/* Live Sync Status Indicator (DEV-014).
                DEV-222: en sandbox no hay daemon al que reconectarse, así que el ámbar
                "Reconectando" sería falso. Se muestra neutro y etiquetado como demo:
                la app funciona, no está degradada. */}
            <div
              title={isSandbox ? t('header.sandboxModeDesc') : (liveConnected ? t('header.liveConnectedDesc') : t('header.liveReconnectingDesc'))}
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors shrink-0 ${
                isSandbox
                  ? 'bg-indigo-500/10 border-indigo-500/20 text-indigo-600 dark:text-indigo-400'
                  : (liveConnected
                    ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400')
              }`}
            >
              <span className="relative flex h-2 w-2">
                {liveConnected && !isSandbox && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                )}
                <span className={`relative inline-flex rounded-full h-2 w-2 ${
                  isSandbox ? 'bg-indigo-500' : (liveConnected ? 'bg-emerald-500' : 'bg-amber-500')
                }`}></span>
              </span>
              <span className="hidden 2xl:inline">
                {isSandbox ? t('header.sandboxMode') : (liveConnected ? t('header.liveConnected') : t('header.liveReconnecting'))}
              </span>
            </div>

            {/* Theme Switcher Toggle Button (hidden on mobile, in drawer) */}
            <button
              onClick={onToggleTheme}
              title={isDarkMode ? t('header.themeLight') : t('header.themeDark')}
              aria-label={isDarkMode ? t('header.themeLight') : t('header.themeDark')}
              className="hidden 2xl:flex relative p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 transition-all duration-200 transform active:scale-90 hover:shadow-sm"
            >
              <div className="w-3.5 h-3.5 relative flex items-center justify-center">
                {isDarkMode ? (
                  <Sun className="w-3.5 h-3.5 text-amber-400 transform transition-transform duration-300 rotate-0 hover:rotate-45" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-slate-600 transform transition-transform duration-300 -rotate-12 hover:rotate-0" />
                )}
              </div>
            </button>

            {/* Language Switcher Button (DEV-114) */}
            <button
              onClick={() => setLanguage(language === 'es' ? 'en' : 'es')}
              title={t('header.switchLang')}
              aria-label={t('header.switchLang')}
              className="hidden 2xl:flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-all duration-200 transform active:scale-90 hover:shadow-sm"
            >
              <Globe className="w-3.5 h-3.5 text-indigo-500" />
              <span className="font-mono text-[10px] font-bold tracking-wider">{language.toUpperCase()}</span>
            </button>

            {/* Command Palette Button (DEV-255) */}
            <button
              onClick={onOpenCommandPalette}
              title={`${t('palette.title')} (⌘K)`}
              aria-label={t('palette.title')}
              className="hidden 2xl:flex relative p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-all duration-200 transform active:scale-90 hover:shadow-sm"
            >
              <Command className="w-3.5 h-3.5" />
            </button>

            {/* Keyboard Shortcuts Button */}
            <button
              onClick={onOpenShortcuts}
              title={`${t('shortcuts.title')} (?)`}
              aria-label={t('shortcuts.title')}
              className="hidden 2xl:flex relative p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-all duration-200 transform active:scale-90 hover:shadow-sm"
            >
              <Keyboard className="w-3.5 h-3.5" />
            </button>

            {/* Overflow menu: agrupa acciones secundarias entre md y 2xl (portatiles/tablets) */}
            <HeaderOverflowMenu
              activeTab={activeTab}
              defaultView={config?.defaultView}
              isDarkMode={isDarkMode}
              language={language}
              setLanguage={setLanguage}
              trashedCount={trashedCount}
              archivedCount={archivedCount}
              auditReport={auditReport}
              onSelectTab={onSelectTab}
              onToggleTheme={onToggleTheme}
              onOpenCommandPalette={onOpenCommandPalette}
              onOpenShortcuts={onOpenShortcuts}
              onOpenAudit={onOpenAudit}
            />

            {/* Product Context Button (DEV-404) */}
            {onOpenProductContext && (
              <button
                type="button"
                onClick={onOpenProductContext}
                title={t('context.title')}
                aria-label={t('context.title')}
                className="hidden sm:flex relative p-1.5 rounded-lg border text-xs font-medium transition-all duration-200 transform active:scale-90 bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:text-indigo-500 dark:hover:text-indigo-400"
              >
                <BookOpen className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Import GitHub Issue Button (DEV-405) */}
            {onOpenGithubImport && (
              <button
                type="button"
                onClick={onOpenGithubImport}
                title={t('github.importTitle')}
                aria-label={t('github.importTitle')}
                className="hidden xl:flex relative p-1.5 rounded-lg border text-xs font-medium transition-all duration-200 transform active:scale-90 bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:text-indigo-500 dark:hover:text-indigo-400"
              >
                <GitBranch className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Settings Button */}
            <button
              onClick={() => onSelectTab(activeTab === 'settings' ? (config?.defaultView || 'kanban') : 'settings')}
              title={activeTab === 'settings' ? t('header.backToBoard') : t('header.settingsTitle')}
              aria-label={t('header.settingsAria')}
              className={`hidden sm:flex relative p-1.5 rounded-lg border text-xs font-medium transition-all duration-200 transform active:scale-90 ${
                activeTab === 'settings'
                  ? 'bg-indigo-50 dark:bg-indigo-600/20 text-indigo-600 dark:text-indigo-400 border-indigo-500/30 ring-1 ring-indigo-500/20'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:text-indigo-500 dark:hover:text-indigo-400'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
            </button>

            {/* Papelera discrete icon button (DEV-097) */}
            <button
              onClick={() => onSelectTab(activeTab === 'trash' ? (config?.defaultView || 'kanban') : 'trash')}
              title={activeTab === 'trash' ? t('header.backToBoard') : `${t('header.trash')} (${trashedCount ?? archivedCount})`}
              aria-label={t('header.trash')}
              className={`hidden 2xl:flex relative p-1.5 rounded-lg border text-xs font-medium transition-all duration-200 transform active:scale-90 ${
                activeTab === 'trash'
                  ? 'bg-rose-50 dark:bg-rose-600/20 text-rose-600 dark:text-rose-400 border-rose-500/30'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border-slate-200 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              {(trashedCount ?? archivedCount) > 0 && (
                <span className="absolute -top-1 -right-1 px-1 min-w-[14px] h-3.5 text-[9px] font-mono font-bold rounded-full bg-rose-500 text-white flex items-center justify-center shadow-xs">
                  {trashedCount ?? archivedCount}
                </span>
              )}
            </button>

            {/* Resync button (DEV-012, hidden on mobile, in drawer) */}
            {currentProject?.hasDocs && (
              <button
                onClick={onResyncDocs}
                disabled={isResyncing}
                title={`Re-sincronizar /docs de ${currentProject.name}`}
                className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.03] dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors disabled:opacity-50 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 ${isResyncing ? 'animate-spin text-indigo-500' : ''}`} />
                <span className="hidden 2xl:inline">{isResyncing ? 'Sincronizando...' : 'Re-sync /docs'}</span>
              </button>
            )}

            {/* New item button */}
            <button
              onClick={onNewItem}
              aria-label={t('header.newItem')}
              className="min-h-[40px] sm:min-h-[36px] flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium shadow-md shadow-indigo-600/25 transition-all active:scale-[0.98] shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline whitespace-nowrap">{t('header.newItem')}</span>
              <kbd className="hidden sm:inline px-1.5 py-0.5 rounded bg-indigo-700/50 text-[10px] font-mono border border-indigo-400/30 ml-0.5">
                N
              </kbd>
            </button>

            {/* Mobile Hamburger Menu Trigger (DEV-007) */}
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú de opciones"
              title={t('header.mobileMenu')}
              className="md:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 active:scale-95 transition-all shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>

        </div>
      </header>

      {/* Mobile Drawer (DEV-007) */}
      <HeaderMobileMenu
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        onNewItem={onNewItem}
        onOpenAudit={onOpenAudit}
        onOpenProductContext={onOpenProductContext}
        onOpenGithubImport={onOpenGithubImport}
        auditReport={auditReport}
        singleProject={singleProject}
        onNewProject={onNewProject}
        currentProject={currentProject}
        onResyncDocs={onResyncDocs}
        isResyncing={isResyncing}
        onOpenImportWizard={onOpenImportWizard}
        isMetricsEnabled={isMetricsEnabled}
        activeTab={activeTab}
        onSelectTab={onSelectTab}
        onOpenCommandPalette={onOpenCommandPalette}
        onOpenShortcuts={onOpenShortcuts}
        language={language}
        setLanguage={setLanguage}
        isDarkMode={isDarkMode}
        onToggleTheme={onToggleTheme}
        isSandbox={isSandbox}
        liveConnected={liveConnected}
        onRestoreDemo={onRestoreDemo}
        updateAvailable={updateAvailable}
      />

      {/* Confirm Modal for Deleting/Unlinking Project */}
      <ConfirmModal
        isOpen={!!projectToDelete}
        title={projectToDelete?.isDemo ? t('header.deleteDemoTitle') : t('header.unlinkProjectTitle')}
        message={
          projectToDelete?.isDemo
            ? t('header.deleteDemoMessage')
            : t('header.unlinkProjectMessage')
        }
        detail={projectToDelete ? `${projectToDelete.name} (${projectToDelete.codePrefix})` : undefined}
        confirmText={projectToDelete?.isDemo ? t('header.deleteDemoConfirm') : t('header.unlinkProjectConfirm')}
        variant="danger"
        onConfirm={async () => {
          if (projectToDelete && onDeleteProject) {
            await onDeleteProject(projectToDelete.id);
          }
        }}
        onClose={() => setProjectToDelete(null)}
      />

      {/* Confirm Modal for Converting to Backlog.md */}
      <ConfirmModal
        isOpen={!!projectToConvertMd}
        title={t('header.switchToMd')}
        message="Esta acción tomará las tareas de tu archivo JSON y creará archivos individuales .md para cada una en la carpeta backlog/tasks/ de tu repositorio. Ideal para trabajar en ramas de Git concurrentes con agentes de IA sin merge conflicts."
        detail={projectToConvertMd ? `${projectToConvertMd.name} → ${projectToConvertMd.repoPath}/backlog/tasks/*.md` : undefined}
        confirmText="Convertir a Archivos .md"
        variant="info"
        onConfirm={async () => {
          if (projectToConvertMd && onConvertToMd) {
            await onConvertToMd(projectToConvertMd.id);
          }
        }}
        onClose={() => setProjectToConvertMd(null)}
      />

      {/* Confirm Modal for Converting to JSON */}
      <ConfirmModal
        isOpen={!!projectToConvertJson}
        title="Unificar en un Solo Archivo JSON"
        message="Esta acción unificará todas las tareas individuales en un único archivo .gripm/backlog.json dentro de tu repositorio. Podrás volver a dividirlas en archivos .md en cualquier momento."
        detail={projectToConvertJson ? `${projectToConvertJson.name} → ${projectToConvertJson.repoPath}/.gripm/backlog.json` : undefined}
        confirmText="Unificar en un Solo JSON"
        variant="warning"
        onConfirm={async () => {
          if (projectToConvertJson && onConvertToJson) {
            await onConvertToJson(projectToConvertJson.id);
          }
        }}
        onClose={() => setProjectToConvertJson(null)}
      />
    </>
  );
};
