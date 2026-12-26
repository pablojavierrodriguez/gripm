import type React from 'react';
import type { StatusMeta } from '../../utils/statusMeta';
import type { BacklogItem, Project, GripmConfig, ActiveTab } from '../../types';

export type PaletteCategory = 'tasks' | 'navigation' | 'actions' | 'projects';

export interface PaletteItem {
  id: string;
  type: 'command' | 'task';
  category: PaletteCategory;
  title: string;
  subtitle?: string;
  keywords?: string[];
  icon?: React.ComponentType<{ className?: string }>;
  badge?: string;
  statusMeta?: StatusMeta;
  task?: BacklogItem;
  onSelect: () => void;
}

export interface PaletteSection {
  category: PaletteCategory;
  title: string;
  items: PaletteItem[];
}

export interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: BacklogItem[];
  projects: Project[];
  activeProjectId: string;
  onSelectProject: (projectId: string) => void;
  onSelectItem: (item: BacklogItem) => void;
  onNewItem: () => void;
  onNewProject?: () => void;
  activeTab: ActiveTab;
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
