import { useMemo } from 'react';
import {
  LayoutGrid,
  Target,
  Rocket,
  Trash2,
  Settings,
  Keyboard,
  Plus,
  Folder,
  FolderPlus,
  Sun,
  Moon,
  Globe,
  RefreshCw,
  Calendar,
  BarChart2,
  BookOpen,
  GitBranch,
} from 'lucide-react';
import { useTranslation } from '../../utils/i18n';
import { getStatusMeta } from '../../utils/statusMeta';
import type { BacklogItem, Project, GripmConfig, ActiveTab } from '../../types';
import {
  isSprintModuleActive,
  isReleaseModuleActive,
  isTimelineModuleActive,
  isMetricsModuleActive,
} from '../../types';
import type { PaletteCategory, PaletteItem, PaletteSection } from './types';

interface UsePaletteItemsParams {
  query: string;
  items: BacklogItem[];
  projects: Project[];
  activeProjectId: string;
  onSelectProject: (projectId: string) => void;
  onSelectItem: (item: BacklogItem) => void;
  onNewItem: () => void;
  onNewProject?: () => void;
  onSelectTab: (tab: ActiveTab) => void;
  config?: GripmConfig;
  isDarkMode: boolean;
  onToggleTheme: () => void;
  onResyncDocs: () => void;
  onOpenShortcuts: () => void;
  onOpenProductContext?: () => void;
  onOpenGithubImport?: () => void;
  language: string;
  onToggleLanguage: () => void;
}

export function usePaletteItems({
  query,
  items,
  projects,
  activeProjectId,
  onSelectProject,
  onSelectItem,
  onNewItem,
  onNewProject,
  onSelectTab,
  config,
  isDarkMode,
  onToggleTheme,
  onResyncDocs,
  onOpenShortcuts,
  onOpenProductContext,
  onOpenGithubImport,
  language,
  onToggleLanguage,
}: UsePaletteItemsParams) {
  const { t } = useTranslation();

  // Tab feature flags
  const isSprintTabEnabled = isSprintModuleActive(config) && (config?.enabledTabs?.sprint !== false);
  const isReleaseTabEnabled = isReleaseModuleActive(config) && (config?.enabledTabs?.release !== false);
  const isTimelineTabEnabled = isTimelineModuleActive(config) && (config?.enabledTabs?.timeline !== false);
  const isMetricsTabEnabled = isMetricsModuleActive(config) && (config?.enabledTabs?.metrics !== false);

  // Static commands catalog
  const staticCommands = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [];

    // Category: Navigation
    list.push({
      id: 'nav-kanban',
      type: 'command',
      category: 'navigation',
      title: t('palette.navKanban'),
      subtitle: t('palette.navKanbanDesc'),
      icon: LayoutGrid,
      badge: '1',
      keywords: ['kanban', 'tablero', 'board', 'cards', 'tarjetas', 'vista', 'view', 'navegacion', 'navigation'],
      onSelect: () => onSelectTab('kanban'),
    });

    if (isSprintTabEnabled) {
      list.push({
        id: 'nav-sprints',
        type: 'command',
        category: 'navigation',
        title: t('palette.navSprints'),
        subtitle: t('palette.navSprintsDesc'),
        icon: Target,
        badge: '2',
        keywords: ['sprints', 'sprint', 'backlog', 'plan', 'iteracion', 'iteration'],
        onSelect: () => onSelectTab('sprint'),
      });
    }

    if (isReleaseTabEnabled) {
      list.push({
        id: 'nav-releases',
        type: 'command',
        category: 'navigation',
        title: t('palette.navReleases'),
        subtitle: t('palette.navReleasesDesc'),
        icon: Rocket,
        badge: '3',
        keywords: ['releases', 'versiones', 'release', 'deploy', 'entregas', 'version'],
        onSelect: () => onSelectTab('release'),
      });
    }

    if (isTimelineTabEnabled) {
      list.push({
        id: 'nav-timeline',
        type: 'command',
        category: 'navigation',
        title: t('palette.navTimeline'),
        subtitle: t('palette.navTimelineDesc'),
        icon: Calendar,
        keywords: ['timeline', 'roadmap', 'cronograma', 'gantt', 'fechas', 'hitos'],
        onSelect: () => onSelectTab('timeline'),
      });
    }

    if (isMetricsTabEnabled) {
      list.push({
        id: 'nav-metrics',
        type: 'command',
        category: 'navigation',
        title: t('palette.navMetrics'),
        subtitle: t('palette.navMetricsDesc'),
        icon: BarChart2,
        keywords: ['metrics', 'metricas', 'analytics', 'throughput', 'velocity', 'graficos'],
        onSelect: () => onSelectTab('metrics'),
      });
    }

    list.push({
      id: 'nav-trash',
      type: 'command',
      category: 'navigation',
      title: t('palette.navTrash'),
      subtitle: t('palette.navTrashDesc'),
      icon: Trash2,
      badge: '4',
      keywords: ['trash', 'papelera', 'borrados', 'eliminados', 'archived', 'basura'],
      onSelect: () => onSelectTab('trash'),
    });

    list.push({
      id: 'nav-settings',
      type: 'command',
      category: 'navigation',
      title: t('palette.navSettings'),
      subtitle: t('palette.navSettingsDesc'),
      icon: Settings,
      badge: '⌘,',
      keywords: ['settings', 'configuracion', 'ajustes', 'preferencias', 'options'],
      onSelect: () => onSelectTab('settings'),
    });

    list.push({
      id: 'nav-shortcuts',
      type: 'command',
      category: 'navigation',
      title: t('palette.navShortcuts'),
      subtitle: t('palette.navShortcutsDesc'),
      icon: Keyboard,
      badge: '?',
      keywords: ['shortcuts', 'atajos', 'teclado', 'keyboard', 'help', 'ayuda'],
      onSelect: () => onOpenShortcuts(),
    });

    if (onOpenProductContext) {
      list.push({
        id: 'action-product-context',
        type: 'command',
        category: 'navigation',
        title: t('context.title'),
        subtitle: t('context.subtitle'),
        icon: BookOpen,
        keywords: ['domain', 'adr', 'invariants', 'rules', 'context', 'contexto', 'glosario'],
        onSelect: () => onOpenProductContext(),
      });
    }

    if (onOpenGithubImport) {
      list.push({
        id: 'action-import-github-issue',
        type: 'command',
        category: 'tasks',
        title: t('github.importTitle'),
        subtitle: t('github.importSubtitle'),
        icon: GitBranch,
        keywords: ['github', 'issue', 'import', 'importar', 'pr'],
        onSelect: () => onOpenGithubImport(),
      });
    }

    // Category: Tasks - Create action
    list.push({
      id: 'action-new-task',
      type: 'command',
      category: 'tasks',
      title: t('palette.actionNewTask'),
      subtitle: t('palette.actionNewTaskDesc'),
      icon: Plus,
      badge: 'N',
      keywords: ['nueva', 'new', 'tarea', 'task', 'crear', 'create', 'item', 'draft'],
      onSelect: () => onNewItem(),
    });

    // Category: Actions
    list.push({
      id: 'action-toggle-theme',
      type: 'command',
      category: 'actions',
      title: t('palette.actionToggleTheme'),
      subtitle: isDarkMode ? t('header.themeLight') : t('header.themeDark'),
      icon: isDarkMode ? Sun : Moon,
      keywords: ['tema', 'theme', 'dark', 'light', 'claro', 'oscuro', 'modo', 'apariencia'],
      onSelect: () => onToggleTheme(),
    });

    list.push({
      id: 'action-toggle-language',
      type: 'command',
      category: 'actions',
      title: t('palette.actionToggleLanguage'),
      subtitle: language === 'es' ? 'Switch to English' : 'Cambiar a Español',
      icon: Globe,
      keywords: ['idioma', 'language', 'ingles', 'english', 'español', 'spanish', 'locale'],
      onSelect: () => onToggleLanguage(),
    });

    list.push({
      id: 'action-sync-docs',
      type: 'command',
      category: 'actions',
      title: t('palette.actionSyncDocs'),
      subtitle: t('palette.actionSyncDocsDesc'),
      icon: RefreshCw,
      keywords: ['sync', 'sincronizar', 'docs', 'markdown', 'backlog', 'resync', 'archivos'],
      onSelect: () => onResyncDocs(),
    });

    // Category: Projects
    projects.forEach((proj) => {
      list.push({
        id: `project-${proj.id}`,
        type: 'command',
        category: 'projects',
        title: t('palette.actionSwitchProject', { name: proj.name }),
        subtitle: proj.repoPath || (proj.codePrefix ? t('palette.actionSwitchProjectDesc', { prefix: proj.codePrefix }) : undefined),
        icon: Folder,
        badge: proj.id === activeProjectId ? '✓' : undefined,
        keywords: ['proyecto', 'project', proj.name.toLowerCase(), (proj.codePrefix || '').toLowerCase()],
        onSelect: () => onSelectProject(proj.id),
      });
    });

    if (onNewProject) {
      list.push({
        id: 'action-new-project',
        type: 'command',
        category: 'projects',
        title: t('palette.actionNewProject'),
        subtitle: t('palette.actionNewProjectDesc'),
        icon: FolderPlus,
        keywords: ['proyecto', 'project', 'nuevo', 'new', 'crear'],
        onSelect: () => onNewProject(),
      });
    }

    return list;
  }, [
    t,
    isSprintTabEnabled,
    isReleaseTabEnabled,
    isTimelineTabEnabled,
    isMetricsTabEnabled,
    isDarkMode,
    language,
    projects,
    activeProjectId,
    onSelectTab,
    onOpenShortcuts,
    onOpenProductContext,
    onOpenGithubImport,
    onNewItem,
    onToggleTheme,
    onToggleLanguage,
    onResyncDocs,
    onSelectProject,
    onNewProject,
  ]);

  // Tasks items mapping
  const taskItems = useMemo<PaletteItem[]>(() => {
    return items.map((item) => {
      const meta = getStatusMeta(item.status, t);
      return {
        id: `task-${item.id}`,
        type: 'task',
        category: 'tasks',
        title: `${item.id} - ${item.title}`,
        subtitle: meta.label,
        statusMeta: meta,
        task: item,
        keywords: [
          item.id.toLowerCase(),
          item.title.toLowerCase(),
          ...(item.labels || []).map((l) => l.toLowerCase()),
          item.status.toLowerCase(),
          (item.priority || '').toLowerCase(),
        ],
        onSelect: () => onSelectItem(item),
      };
    });
  }, [items, t, onSelectItem]);

  // Filtered and categorized results
  const categorizedResults = useMemo<PaletteSection[]>(() => {
    const trimmed = query.trim().toLowerCase();

    if (!trimmed) {
      const activeTasks = taskItems
        .filter((tItem) => tItem.task && tItem.task.status !== 'done' && tItem.task.status !== 'cancelled' && tItem.task.status !== 'dismissed')
        .slice(0, 5);

      const navCommands = staticCommands.filter((c) => c.category === 'navigation');
      const taskCommands = staticCommands.filter((c) => c.category === 'tasks');
      const actionCommands = staticCommands.filter((c) => c.category === 'actions');
      const projectCommands = staticCommands.filter((c) => c.category === 'projects');

      return [
        {
          category: 'navigation' as PaletteCategory,
          title: t('palette.sectionNavigation'),
          items: navCommands,
        },
        {
          category: 'tasks' as PaletteCategory,
          title: t('palette.sectionTasks'),
          items: [...taskCommands, ...activeTasks],
        },
        {
          category: 'actions' as PaletteCategory,
          title: t('palette.sectionActions'),
          items: actionCommands,
        },
        {
          category: 'projects' as PaletteCategory,
          title: t('palette.sectionProjects'),
          items: projectCommands,
        },
      ].filter((section) => section.items.length > 0);
    }

    const terms = trimmed.split(/\s+/).filter(Boolean);

    const matchesQuery = (targetText: string, keywords?: string[]) => {
      const haystack = (targetText + ' ' + (keywords || []).join(' ')).toLowerCase();
      return terms.every((term) => haystack.includes(term));
    };

    const matchingCommands = staticCommands.filter((c) =>
      matchesQuery(c.title + ' ' + (c.subtitle || ''), c.keywords)
    );

    const matchingTasks = taskItems.filter((tItem) =>
      matchesQuery(tItem.title + ' ' + (tItem.subtitle || ''), tItem.keywords)
    );

    // Boost exact / prefix task code match (e.g. typing "255" or "DEV-255")
    matchingTasks.sort((a, b) => {
      const aId = a.task?.id.toLowerCase() || '';
      const bId = b.task?.id.toLowerCase() || '';
      const exactA = aId.includes(trimmed);
      const exactB = bId.includes(trimmed);
      if (exactA && !exactB) return -1;
      if (!exactA && exactB) return 1;
      return 0;
    });

    const groups: PaletteSection[] = [];

    if (matchingTasks.length > 0) {
      groups.push({
        category: 'tasks',
        title: t('palette.sectionTasks'),
        items: matchingTasks.slice(0, 20),
      });
    }

    const nav = matchingCommands.filter((c) => c.category === 'navigation');
    if (nav.length > 0) {
      groups.push({
        category: 'navigation',
        title: t('palette.sectionNavigation'),
        items: nav,
      });
    }

    const taskActions = matchingCommands.filter((c) => c.category === 'tasks');
    if (taskActions.length > 0) {
      if (groups.length > 0 && groups[0].category === 'tasks') {
        groups[0].items.unshift(...taskActions);
      } else {
        groups.push({
          category: 'tasks',
          title: t('palette.sectionTasks'),
          items: taskActions,
        });
      }
    }

    const actions = matchingCommands.filter((c) => c.category === 'actions');
    if (actions.length > 0) {
      groups.push({
        category: 'actions',
        title: t('palette.sectionActions'),
        items: actions,
      });
    }

    const projs = matchingCommands.filter((c) => c.category === 'projects');
    if (projs.length > 0) {
      groups.push({
        category: 'projects',
        title: t('palette.sectionProjects'),
        items: projs,
      });
    }

    return groups;
  }, [query, staticCommands, taskItems, t]);

  const flatResults = useMemo(
    () => categorizedResults.flatMap((group) => group.items),
    [categorizedResults]
  );

  return { categorizedResults, flatResults };
}
