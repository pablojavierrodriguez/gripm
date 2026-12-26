/**
 * server/services/backlogService.ts
 *
 * Core agile Backlog domain service.
 * Manages task queries and coordinates with specialized submodules:
 *  - ./backlog/gatekeeperSecurity.ts
 *  - ./backlog/backlogCycles.ts
 *  - ./backlog/backlogStats.ts
 *  - ./backlog/taskNormalizer.ts
 *  - ./backlog/backlogSyncEngine.ts
 *  - ./backlog/backlogStorageEngine.ts
 *  - ./backlog/taskMutations.ts
 */

import type { ProjectMeta, ProjectBacklog } from '../types.ts';
import { isBacklogMdProject } from './registry.ts';
import { withFileLockSync } from '../utils/fs-lock.ts';
import {
  invalidateTaskCache,
  clearTaskCache,
  getTaskCacheStats
} from './taskCache.ts';

// Re-export cache helpers
export {
  getTaskCacheStats,
  clearTaskCache,
  invalidateTaskCache
} from './taskCache.ts';

// Re-export gatekeeper security & lifecycle gates
export {
  validateVerifyCommand,
  getModifiedFiles,
  validateGatekeeperTransition,
  type TaskMutationOptions,
  type GatekeeperAudit,
  type VerifyCommandValidation,
  type GatekeeperTransitionResult
} from './backlog/gatekeeperSecurity.ts';

export {
  validateLifecycleTransition,
  isManualOverrideAutomation,
  findUnresolvedDependencies,
  type LifecycleGateResult,
  type LifecycleTransitionCode
} from './backlog/lifecycleGates.ts';

// Re-export cycles & path helpers
export {
  DEMO_FILE,
  resolveJsonBacklogPath,
  getProjectTasksDir,
  getProjectSprintsPath,
  getProjectReleasesPath,
  getProjectRetrospectivesPath,
  getProjectTaskAllocationLockPath,
  resolveLegibleSprint,
  parseReleaseNotesMd,
  readReleases,
  mutateReleases,
  readRetrospectives,
  mutateRetrospectives
} from './backlog/backlogCycles.ts';

// Re-export stats
export {
  computeBacklogStats,
  type BacklogStats
} from './backlog/backlogStats.ts';

// Re-export task normalizer & errors
export {
  ConflictError,
  normalizeTaskUpdates,
  type TaskFilterOptions,
  type NormalizedTaskUpdates
} from './backlog/taskNormalizer.ts';

// Re-export sync engine
export {
  exportBacklogMd,
  syncBacklog,
  type SyncBacklogResult
} from './backlog/backlogSyncEngine.ts';

// Re-export storage engine
export {
  findTaskFile,
  mapMarkdownTaskToCanonical,
  readProjectBacklog,
  writeProjectBacklog,
  saveTask
} from './backlog/backlogStorageEngine.ts';

// Re-export mutations
export {
  createTask,
  updateTask,
  bulkUpdateTasks,
  deleteTask,
  restoreTask
} from './backlog/taskMutations.ts';

import {
  getProjectTaskAllocationLockPath,
  readReleases,
  mutateReleases,
  readRetrospectives,
  mutateRetrospectives
} from './backlog/backlogCycles.ts';
import {
  computeBacklogStats,
  type BacklogStats
} from './backlog/backlogStats.ts';
import {
  type TaskFilterOptions
} from './backlog/taskNormalizer.ts';
import {
  exportBacklogMd,
  syncBacklog,
  type SyncBacklogResult
} from './backlog/backlogSyncEngine.ts';
import {
  readProjectBacklog,
  writeProjectBacklog,
  saveTask
} from './backlog/backlogStorageEngine.ts';
import {
  createTask,
  updateTask,
  bulkUpdateTasks,
  deleteTask,
  restoreTask
} from './backlog/taskMutations.ts';
import {
  loadMarkdownTasks,
  loadJsonTasks,
  filterAndPaginateTasks,
  computeNextCorrelativeTaskId
} from './backlog/backlogQueryHelpers.ts';
import {
  archiveTasks
} from './archiveService.ts';

export {
  archiveTasks,
  getProjectArchiveDir,
  listArchivedTaskFiles,
  normalizeReleaseFolderName,
  type ArchiveTasksOptions,
  type ArchiveTasksResult
} from './archiveService.ts';

export class BacklogService {
  /**
   * Reads all tasks for a project with optional filters.
   * By default, soft-deleted tasks (isDeleted: true) are EXCLUDED (AC 6).
   */
  static listTasks(project: ProjectMeta, options?: TaskFilterOptions): any[] {
    const items =
      isBacklogMdProject(project) && project.repoPath
        ? loadMarkdownTasks(project, options?.includeArchived === true)
        : loadJsonTasks(project);

    return filterAndPaginateTasks(items, options);
  }

  /**
   * Retrieves single task by ID.
   */
  static getTask(
    project: ProjectMeta | undefined,
    taskId: string,
    options?: { includeDeleted?: boolean }
  ): { found: boolean; project: any; task: any } {
    if (!taskId || typeof taskId !== 'string' || !taskId.trim()) {
      throw new Error(`[Validation] Parameter 'taskId' is required and must be a non-empty string.`);
    }

    const cleanId = taskId.toLowerCase();
    const includeDeleted = options?.includeDeleted !== false;

    if (project) {
      const activeTasks = BacklogService.listTasks(project, { includeDeleted: true, includeArchived: false });
      const activeMatch = activeTasks.find(t =>
        (t.id && t.id.toLowerCase() === cleanId) ||
        (t.code && t.code.toLowerCase() === cleanId)
      );
      if (activeMatch && (includeDeleted || !activeMatch.isDeleted)) {
        return {
          found: true,
          project: { id: project.id, name: project.name, storageType: project.storageType },
          task: activeMatch
        };
      }

      // Transparent fallback to backlog/archive/** when not found in active tasks (DEV-422)
      if (isBacklogMdProject(project) && project.repoPath) {
        const archivedTasks = BacklogService.listTasks(project, { includeDeleted: true, includeArchived: true });
        const archivedMatch = archivedTasks.find(t =>
          t.archived === true && (
            (t.id && t.id.toLowerCase() === cleanId) ||
            (t.code && t.code.toLowerCase() === cleanId)
          )
        );
        if (archivedMatch && (includeDeleted || !archivedMatch.isDeleted)) {
          return {
            found: true,
            project: { id: project.id, name: project.name, storageType: project.storageType },
            task: archivedMatch
          };
        }
      }
    }

    throw new Error(`Task ${taskId} not found.`);
  }

  /**
   * Calculates dashboard / metrics statistics over active tasks (excluding isDeleted).
   */
  static getStats(project: ProjectMeta): BacklogStats {
    const tasks = BacklogService.listTasks(project, { includeDeleted: false });
    return computeBacklogStats(tasks);
  }

  /**
   * Inspects existing tasks in memory and on disk to compute the next correlative task ID.
   */
  static getNextTaskId(project: ProjectMeta, options?: { withoutLock?: boolean }): string {
    if (options?.withoutLock) {
      return BacklogService.computeNextTaskId(project);
    }
    const lockPath = getProjectTaskAllocationLockPath(project);
    return withFileLockSync(lockPath, () => {
      return BacklogService.computeNextTaskId(project);
    });
  }

  static computeNextTaskId(project: ProjectMeta): string {
    const allTasks = BacklogService.listTasks(project, { includeDeleted: true });
    return computeNextCorrelativeTaskId(project, allTasks);
  }

  /**
   * Creates a new task in the project with correlative code generation under atomic lock.
   */
  static createTask = (project: ProjectMeta, data: any) =>
    createTask(project, data, BacklogService.listTasks, BacklogService.computeNextTaskId);

  /**
   * Updates an existing task by ID with Lifecycle & Gatekeeper validation.
   */
  static updateTask = (
    project: ProjectMeta,
    taskId: string,
    updates: any,
    options?: any
  ) => updateTask(project, taskId, updates, options, BacklogService.listTasks);

  /**
   * Bulk updates tasks with Gatekeeper validation applied to ALL matching tasks (AC 3).
   */
  static bulkUpdateTasks = (
    project: ProjectMeta,
    targetFilter: any,
    updates: any,
    options?: any
  ) => bulkUpdateTasks(project, targetFilter, updates, options, BacklogService.listTasks);

  /**
   * Soft deletes or purges a task. Protected done tasks cannot be soft-deleted.
   */
  static deleteTask = deleteTask;

  /**
   * Restores a soft-deleted task to active state.
   */
  static restoreTask = restoreTask;

  /**
   * Exports monolithic BACKLOG.md excluding soft-deleted items (AC 6).
   */
  static exportBacklogMd = (
    project: ProjectMeta,
    options?: { save?: boolean }
  ) => {
    const tasks = BacklogService.listTasks(project, { includeDeleted: false });
    return exportBacklogMd(project, tasks, options);
  };

  /**
   * Synchronizes backlog tasks and BACKLOG.md.
   * DEV-293 / AC 4: Does NOT auto-promote tasks to ready! Only emits quality warnings,
   * and writes BACKLOG.md strictly when real changes exist or autoFix is true.
   */
  static syncBacklog = (
    project: ProjectMeta,
    options?: { autoFix?: boolean }
  ): SyncBacklogResult => {
    const tasks = BacklogService.listTasks(project, { includeDeleted: false });
    return syncBacklog(project, tasks, options);
  };

  /**
   * Reads full project backlog (items, releases, sprints) with ZERO disk mutations (AC 5).
   * Does NOT auto-close sprints, does NOT auto-write releases.json or sprints.json.
   */
  static readProjectBacklog = (
    project: ProjectMeta,
    options?: { includeArchived?: boolean }
  ): ProjectBacklog => {
    return readProjectBacklog(project, BacklogService.listTasks, options);
  };

  /**
   * Archives closed tasks from backlog/tasks/ into backlog/archive/<version>/.
   */
  static archiveTasks = archiveTasks;

  /**
   * Reads releases from disk guarded by atomic file lock.
   */
  static readReleases = readReleases;

  /**
   * Mutates releases on disk guarded by atomic file lock.
   */
  static mutateReleases = mutateReleases;

  /**
   * Reads retrospectives from disk guarded by atomic file lock.
   */
  static readRetrospectives = readRetrospectives;

  /**
   * Mutates retrospectives on disk guarded by atomic file lock.
   */
  static mutateRetrospectives = mutateRetrospectives;

  /**
   * Writes releases and sprints to disk atomically (markdown) or updates backlog.json (JSON).
   */
  static writeProjectBacklog = writeProjectBacklog;

  /**
   * Saves or creates a single task item (used by legacy and HTTP adapters).
   */
  static saveTask = saveTask;

  static getTaskCacheStats = getTaskCacheStats;
  static clearTaskCache = clearTaskCache;
  static invalidateTaskCache = invalidateTaskCache;
  static loadProjectBacklog = (project: ProjectMeta) => BacklogService.readProjectBacklog(project);
}

export function getNextTaskId(project: ProjectMeta, options?: { withoutLock?: boolean }): string {
  return BacklogService.getNextTaskId(project, options);
}
