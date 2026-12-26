export type StandardItemType = "bug" | "feature" | "tech_debt" | "ux" | "epic" | "initiative";
export type ItemType = StandardItemType | (string & {});

export interface CustomItemTypeConfig {
  key: string;
  label: string;
  color: string;
  badge?: string;
  dotColor?: string;
  iconName?: string;
  description?: string;
}
export type Priority = "p0" | "p1" | "p2" | "p3";
export type ItemStatus =
  | "draft"
  | "doing"
  | "blocked"
  | "review"
  | "ready"
  | "done"
  | "dismissed"
  | "cancelled"
  // Legacy aliases for backward compatibility
  | "ideas"
  | "backlog"
  | "in_progress"
  | "testing_qa"
  | "finish";

export type ViewMode = "simplificada" | "ampliada";

export type ActiveTab = 'kanban' | 'sprint' | 'release' | 'trash' | 'archive' | 'settings' | 'timeline' | 'metrics';

export type StorageType = "json" | "markdown";

export interface Project {
  id: string; // "project-1", "project-2"
  name: string; // "My App"
  codePrefix: string; // "APP"
  repoPath?: string; // "/path/to/repo"
  description?: string;
  isDemo?: boolean;
  storageType?: StorageType;
  backlogDir?: string;
  docsPath?: string;
  hasDocs?: boolean;
  createdAt: string;
  error?: string;
}

export interface AcceptanceCriterion {
  index: number;
  text: string;
  checked: boolean;
  check?: import('./types/evidence').AcCheckSpec;
}

export interface BacklogItem {
  id: string;
  code: string; // "APP-001", "TASK-010", etc.
  projectId: string; // "project-1"
  title: string;
  description: string;
  type: ItemType;
  priority: Priority;
  status: ItemStatus;
  module?: string;
  modules?: string[];
  impactedFile?: string;
  risk?: string;
  fix?: string;
  sprint?: string; // e.g. "Sprint 1", "Sprint 2"
  release?: string; // e.g. "0.3.0", "v1.0.0"
  targetSprint?: string; // Backward compatibility
  targetRelease?: string; // Backward compatibility
  milestone?: string;
  // DEV-048: Hierarchical and horizontal relations
  parentId?: string; // Strict 1-to-N parent (Epic, Story, Container)
  blocks?: string[]; // IDs/codes of tasks blocked by this task
  blockedBy?: string[]; // IDs/codes of tasks blocking this task
  blockedReason?: string; // Explicit impediment / reason why task is blocked (STATE_MACHINE)
  dismissedReason?: string; // Explicit reason why task was dismissed (STATE_MACHINE)
  relatedTo?: string[]; // IDs/codes of related tasks
  dependencies?: string[]; // Functional dependencies (alias or complement to blockedBy)
  // DEV-056: Multi-version releases & Jira-style sprints model
  sprints?: string[]; // All assigned sprints (active + historical closed sprints)
  releases?: string[]; // Multi-version releases
  sourceDoc?: string;
  acceptanceCriteriaList?: AcceptanceCriterion[];
  acProgress?: string; // Summary string e.g. "3/4 AC"
  epic?: string; // Epic / parent grouping label
  implementationPlan?: string;
  assignees?: string[];
  claimedBy?: string;
  reviewFeedback?: import('./types/evidence').ReviewFeedbackEntry[];
  labels?: string[];
  order: number;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  releasedAt?: string;
  mtime?: number; // File modification timestamp (ms) for optimistic concurrency locking
  estimate?: string | number;
  startDate?: string; // "YYYY-MM-DD"
  dueDate?: string; // "YYYY-MM-DD"
  // DEV-049: Soft delete / Trash fields
  isDeleted?: boolean;
  deletedAt?: string;
  previousStatus?: ItemStatus; // Status before soft-delete, for restore
  // DEV-422: Archived task metadata (backlog/archive/<version>/)
  archived?: boolean;
  archivePath?: string;
}

export type ReleaseStatus = 'unreleased' | 'released';

export interface Release {
  id: string;
  projectId: string;
  version: string; // "0.5.0", "0.6.0"
  date: string; // "2026-09-16"
  title: string;
  summary: string;
  itemCodes: string[];
  markdownContent: string;
  createdAt: string;
  status?: ReleaseStatus;
  targetDate?: string;
  scopeNotes?: string;
}

export type SprintStatus = 'planned' | 'active' | 'completed';

export interface Sprint {
  id: string;
  projectId: string;
  name: string;
  goal?: string;
  startDate?: string;
  endDate?: string;
  durationWeeks?: number;
  status: SprintStatus;
  createdAt: string;
  completedAt?: string;
}

export interface BoardData {
  projects: Project[];
  activeProjectId?: string;
  singleProject?: boolean;
  items: BacklogItem[];
  releases: Release[];
  sprints?: Sprint[];
  updateAvailable?: UpdateInfo | null;
  lastUpdated: string;
}

export interface ColumnConfig {
  id: string;
  title: string;
  subtitle?: string;
  color: string; // tailwind color class
  dotColor: string;
  statuses: ItemStatus[]; // Which statuses map into this column
  dropTargetStatus: ItemStatus; // Default status when dropped here
  wipLimit?: number; // Optional Work-In-Progress limit (DEV-009)
}

export interface KanbanSettings {
  columns?: ColumnConfig[];
  simplifiedColumns?: ColumnConfig[];
  expandedColumns?: ColumnConfig[];
  showIdeasByDefault?: boolean;
  showDoneHistoryByDefault?: boolean;
  doneHistoryLimit?: number;
  wipLimits?: Record<string, number>; // colId -> maxItems
}

export type ProjectMethodology = 'kanban' | 'scrum' | 'scrumban';

export type EstimationMethod = 'fibonacci' | 'tshirt';

export const DEFAULT_FIBONACCI: number[] = [0, 1, 2, 3, 5, 8, 13, 21];
export const DEFAULT_TSHIRT: string[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export interface EstimationConfig {
  enabled: boolean;
  method: EstimationMethod;
  customFibonacci?: number[];
  customTshirt?: string[];
}

export interface VisibleCardMetadata {
  module?: boolean;
  sprint?: boolean;
  release?: boolean;
  acProgress?: boolean;
  priority?: boolean;
  parent?: boolean;
  blocked?: boolean;
  estimate?: boolean;
}

export interface ModulesConfig {
  sprint?: boolean;
  release?: boolean;
  calendar?: boolean;
  timeline?: boolean;
  metrics?: boolean;
}

export interface ArchiveConfig {
  autoOnRelease?: boolean;
  includeDismissed?: boolean;
}

export interface GripmConfig {
  theme?: 'dark' | 'light' | 'system';
  density?: 'comfortable' | 'compact';
  methodology?: ProjectMethodology;
  defaultView?: 'kanban' | 'sprint' | 'release' | 'settings' | 'timeline' | 'metrics';
  mode?: 'single' | 'multi';
  modules?: ModulesConfig;
  modulesList?: string[];
  /** @deprecated Legacy alias normalized into `modules` on read (DEV-423). */
  enabledTabs?: {
    kanban?: boolean;
    sprint?: boolean;
    release?: boolean;
    timeline?: boolean;
    metrics?: boolean;
  };
  kanban?: KanbanSettings;
  estimation?: EstimationConfig;
  visibleCardMetadata?: VisibleCardMetadata;
  archive?: ArchiveConfig;
  rankingEnabled?: boolean;
  autoSave?: boolean;
  calendarExport?: boolean;
  customItemTypes?: CustomItemTypeConfig[];
  locale?: 'es' | 'en';
  version?: string;
  showFilterBarStats?: boolean;
  showAuditBadge?: boolean;
  auditBadgeStyle?: 'full' | 'compact';
  audit?: import('./types/audit').AuditConfig;
  guardrails?: {
    enforceLocCeiling?: boolean;
    [key: string]: unknown;
  };
}

export type DevBoardConfig = GripmConfig;

/**
 * Resolves whether the Sprints functional capability is active.
 * Decoupled from the visible tab state in UI views.
 */
export function isSprintModuleActive(config?: GripmConfig | null): boolean {
  if (config?.modules?.sprint !== undefined) return config.modules.sprint;
  return config?.enabledTabs?.sprint !== undefined
    ? config.enabledTabs.sprint
    : config?.methodology !== 'kanban';
}

/**
 * Resolves whether the Release management capability is active.
 * Decoupled from the visible tab state in UI views.
 */
export function isReleaseModuleActive(config?: GripmConfig | null): boolean {
  if (config?.modules?.release !== undefined) return config.modules.release;
  return config?.enabledTabs?.release !== false;
}

/**
 * Resolves whether the Calendar Export capability is active.
 */
export function isCalendarModuleActive(config?: GripmConfig | null): boolean {
  if (config?.calendarExport !== undefined) return config.calendarExport;
  if (config?.modules?.calendar !== undefined) return config.modules.calendar;
  return true;
}

/**
 * Resolves whether the Timeline / Roadmap functional capability is active.
 */
export function isTimelineModuleActive(config?: GripmConfig | null): boolean {
  if (config?.modules?.timeline !== undefined) return config.modules.timeline;
  if (config?.enabledTabs?.timeline !== undefined) return config.enabledTabs.timeline;
  return true;
}

/**
 * Resolves whether the Metrics / Analytics functional capability is active.
 */
export function isMetricsModuleActive(config?: GripmConfig | null): boolean {
  if (config?.modules?.metrics !== undefined) return config.modules.metrics;
  if (config?.enabledTabs?.metrics !== undefined) return config.enabledTabs.metrics;
  return true;
}



export interface FilterState {
  search: string;
  type: ItemType | "all";
  types?: ItemType[];
  priority: Priority | "all";
  priorities?: Priority[];
  statuses?: ItemStatus[];
  includeIdeas?: boolean;
  includePreviousDone?: boolean;
  includeDismissedCancelled?: boolean;
  module: string | "all";
  modules?: string[];
  sprint: string | "all";
  sprints?: string[];
  release?: string | "all";
  releases?: string[];
  estimates?: (string | number)[];
}

export interface UpdateInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  url?: string;
}

export * from './types/audit';
export * from './types/evidence';


