/**
 * server/services/backlog/taskMutations.ts
 *
 * Task mutations: creation, atomic update with Gatekeeper validations,
 * bulk updates, soft-deletion, and restoration.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { ProjectMeta } from '../../types.ts';
import {
  serializeBacklogMd,
  normalizeStatus,
  generateTaskFilename
} from '../../../scripts/backlogMdParser.ts';
import { isBacklogMdProject } from '../registry.ts';
import { atomicWriteFileSync } from '../atomicWrite.ts';
import { withFileLockSync } from '../../utils/fs-lock.ts';
import { invalidateTaskCache } from '../taskCache.ts';
import {
  findTaskFile,
  mapMarkdownTaskToCanonical
} from './backlogStorageEngine.ts';
import {
  validateGatekeeperTransition,
  type TaskMutationOptions,
  type GatekeeperAudit
} from './gatekeeperSecurity.ts';
import {
  validateLifecycleTransition,
  type LifecycleGateResult
} from './lifecycleGates.ts';
import { exportBacklogMd } from './backlogSyncEngine.ts';
import {
  getProjectTasksDir,
  getProjectTaskAllocationLockPath,
  resolveJsonBacklogPath
} from './backlogCycles.ts';
import { normalizeTaskUpdates } from './taskNormalizer.ts';
import {
  buildInitialTaskData,
  assertNoOptimisticConflict,
  applyMarkdownTaskUpdates,
  applyJsonTaskUpdates,
  attachUpdateAuditMetadata,
  applyMarkdownSoftDelete,
  applyMarkdownRestore,
  applyLifecyclePostActions,
  buildBulkUpdateResponse,
  type TaskUpdateResponse
} from './taskMutationHelpers.ts';

export function createTask(
  project: ProjectMeta,
  data: any,
  listTasksFn: (project: ProjectMeta, options?: any) => any[],
  computeNextTaskIdFn: (project: ProjectMeta) => string
): { ok: boolean; task: any; savedFile?: string } {
  const lockPath = getProjectTaskAllocationLockPath(project);
  return withFileLockSync(lockPath, () => {
    const allTasks = listTasksFn(project, { includeDeleted: true });
    const code = (typeof data.code === 'string' && data.code.trim())
      ? data.code.trim()
      : computeNextTaskIdFn(project);
    const today = new Date().toISOString().split('T')[0];
    const now = new Date().toISOString();

    const { taskData, acList, normalizedSt } = buildInitialTaskData(project, data || {}, code, today);

    if (isBacklogMdProject(project) && project.repoPath) {
      const tasksDir = getProjectTasksDir(project);
      if (!fs.existsSync(tasksDir)) fs.mkdirSync(tasksDir, { recursive: true });
      const filename = generateTaskFilename(code, taskData.title);
      const filepath = path.join(tasksDir, filename);

      const serialized = serializeBacklogMd(taskData);
      atomicWriteFileSync(filepath, serialized, 'utf8');
      invalidateTaskCache(filepath);

      const fileStat = fs.existsSync(filepath) ? fs.statSync(filepath) : undefined;
      const canonical = mapMarkdownTaskToCanonical(taskData, project, filename, fileStat);
      return { ok: true, task: canonical, savedFile: filepath };
    }

    // JSON fallback
    const jsonPath = resolveJsonBacklogPath(project);
    const newItem = {
      ...taskData,
      code,
      projectId: project.id,
      acceptanceCriteriaList: acList,
      order: typeof data.order === 'number' ? data.order : allTasks.length + 1,
      createdAt: now,
      updatedAt: now,
      completedAt: normalizedSt === 'done' ? now : undefined
    };

    let existingData: any = { project: { ...project, storageType: 'json' }, items: [], releases: [], sprints: [] };
    if (fs.existsSync(jsonPath)) {
      try {
        existingData = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      } catch {}
    }
    if (!Array.isArray(existingData.items)) existingData.items = [];
    existingData.items.push(newItem);
    existingData.lastUpdated = now;

    atomicWriteFileSync(jsonPath, JSON.stringify(existingData, null, 2), 'utf8');
    const jsonStat = fs.existsSync(jsonPath) ? fs.statSync(jsonPath) : undefined;
    (newItem as any).mtime = jsonStat ? Math.round(jsonStat.mtimeMs) : Date.now();
    return { ok: true, task: newItem, savedFile: jsonPath };
  });
}

export function updateTask(
  project: ProjectMeta,
  taskId: string,
  updates: any,
  options?: TaskMutationOptions,
  listTasksFn?: (project: ProjectMeta, options?: any) => any[]
): { ok: boolean; updatedTask: any; filePath?: string; warning?: string; audit?: GatekeeperAudit; backlogSynced?: boolean; transition?: string } {
  if (!taskId || typeof taskId !== 'string' || !taskId.trim()) {
    throw new Error(`[Validation] Parameter 'taskId' is required and must be a non-empty string.`);
  }

  const today = new Date().toISOString().split('T')[0];
  const now = new Date().toISOString();
  const norm = normalizeTaskUpdates(project, updates);
  const resolvedActorId = options?.actorId || updates?.actorId || updates?.actor_id;
  const effectiveOptions: TaskMutationOptions = {
    ...(options || {}),
    ...(resolvedActorId ? { actorId: String(resolvedActorId).trim() } : {})
  };

  if (isBacklogMdProject(project) && project.repoPath) {
    const fileInfo = findTaskFile(project, taskId);
    if (!fileInfo) {
      throw new Error(`Task ${taskId} not found to update.`);
    }

    const { filePath, filename, task: current } = fileInfo;
    const previousStatus = normalizeStatus(current.status);
    const previousClaimedBy = current.claimedBy || current.rawExtraFrontmatter?.claimed_by;
    const fileStat = fs.existsSync(filePath) ? fs.statSync(filePath) : undefined;
    const currentMtime = fileStat ? Math.round(fileStat.mtimeMs) : Date.now();

    // DEV-017 & DEV-301: Optimistic Concurrency Check (expectedMtime / ETag)
    if (!options?.force && typeof options?.expectedMtime === 'number' && currentMtime > options.expectedMtime) {
      const canonicalCurrent = mapMarkdownTaskToCanonical(current, project, filename, fileStat);
      assertNoOptimisticConflict(current.id, currentMtime, canonicalCurrent, options);
    }

    // Apply normalized updates & ACs
    applyMarkdownTaskUpdates(current, norm, updates || {}, today);

    // Lifecycle & Gatekeeper validation (DEV-224 / DEV-244 / DEV-362 / SEC-01)
    const targetStatus = norm.status || current.status;
    const hasDeps = (Array.isArray(current.dependencies) && current.dependencies.length > 0) ||
      (Array.isArray(current.blockedBy) && current.blockedBy.length > 0);
    const allTasks = effectiveOptions.allTasks || (hasDeps && listTasksFn ? listTasksFn(project, { includeDeleted: false }) : []);
    const lifecycleResult: LifecycleGateResult = validateLifecycleTransition({
      task: current,
      previousStatus,
      targetStatus,
      previousClaimedBy,
      allTasks,
      options: effectiveOptions,
      repoPath: project.repoPath
    });
    const gateResult = validateGatekeeperTransition(current, targetStatus, effectiveOptions, project.repoPath);

    applyLifecyclePostActions(current, lifecycleResult);

    const serialized = serializeBacklogMd(current);
    atomicWriteFileSync(filePath, serialized, 'utf8');
    invalidateTaskCache(filePath);

    let backlogSynced = false;
    if (lifecycleResult.shouldAutoSyncBacklog && listTasksFn) {
      try {
        const freshTasks = listTasksFn(project, { includeDeleted: false });
        exportBacklogMd(project, freshTasks, { save: true });
        backlogSynced = true;
      } catch {}
    }

    const freshStat = fs.existsSync(filePath) ? fs.statSync(filePath) : undefined;
    const canonical = mapMarkdownTaskToCanonical(current, project, filename, freshStat);
    const resp: TaskUpdateResponse = {
      ok: true,
      updatedTask: canonical,
      filePath,
      ...(backlogSynced ? { backlogSynced: true } : {})
    };
    return attachUpdateAuditMetadata({
      resp,
      taskLabel: current.id,
      norm,
      effectiveOptions,
      lifecycleResult,
      gateResult,
      now
    });
  }

  // JSON Storage
  const jsonPath = resolveJsonBacklogPath(project);
  if (!fs.existsSync(jsonPath)) {
    throw new Error(`JSON backlog file not found at ${jsonPath}.`);
  }

  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const cleanId = String(taskId).toLowerCase();
  const idx = (data.items || []).findIndex((i: any) =>
    (i.id && String(i.id).toLowerCase() === cleanId) ||
    (i.code && String(i.code).toLowerCase() === cleanId)
  );

  if (idx < 0) {
    throw new Error(`Task ${taskId} not found to update.`);
  }

  const current = data.items[idx];
  const jsonStat = fs.existsSync(jsonPath) ? fs.statSync(jsonPath) : undefined;
  const currentMtime = typeof current.mtime === 'number'
    ? current.mtime
    : (jsonStat ? Math.round(jsonStat.mtimeMs) : Date.now());

  // DEV-017 & DEV-301: Optimistic Concurrency Check (expectedMtime / ETag)
  assertNoOptimisticConflict(String(current.code || current.id), currentMtime, current, options);

  const previousStatus = normalizeStatus(current.status);
  const previousClaimedBy = current.claimedBy || current.claimed_by;
  applyJsonTaskUpdates(current, norm, updates || {}, now);

  // Lifecycle & Gatekeeper validation
  const targetStatus = norm.status || current.status;
  const lifecycleResult = validateLifecycleTransition({
    task: current,
    previousStatus,
    targetStatus,
    previousClaimedBy,
    allTasks: effectiveOptions.allTasks || data.items || [],
    options: effectiveOptions,
    repoPath: project.repoPath
  });
  const gateResult = validateGatekeeperTransition(current, targetStatus, effectiveOptions, project.repoPath);

  if (lifecycleResult.stampedClaimedBy) {
    current.claimedBy = lifecycleResult.stampedClaimedBy;
  }
  if (lifecycleResult.clearedBlockedReason) {
    current.blockedReason = undefined;
  }

  // SEC-01: Eradicate persistence of verifyCommand
  delete current.verifyCommand;

  data.items[idx] = current;
  data.lastUpdated = now;
  atomicWriteFileSync(jsonPath, JSON.stringify(data, null, 2), 'utf8');

  const freshJsonStat = fs.existsSync(jsonPath) ? fs.statSync(jsonPath) : undefined;
  current.mtime = freshJsonStat ? Math.round(freshJsonStat.mtimeMs) : Date.now();

  const resp: TaskUpdateResponse = { ok: true, updatedTask: current, filePath: jsonPath };
  return attachUpdateAuditMetadata({
    resp,
    taskLabel: String(current.id || current.code),
    norm,
    effectiveOptions,
    lifecycleResult,
    gateResult,
    now
  });
}

export function bulkUpdateTasks(
  project: ProjectMeta,
  targetFilter: { taskIds?: string[]; filterPrefix?: string; filterStatus?: string; items?: any[] },
  updates: any,
  options?: TaskMutationOptions,
  listTasksFn?: (project: ProjectMeta, options?: any) => any[]
): {
  ok: boolean;
  projectId: string;
  storageType: string;
  updatedCount: number;
  updatedIds: string[];
  failedUpdates?: any[];
  error?: string;
  warning?: string;
  audit?: GatekeeperAudit;
} {
  if (Array.isArray(targetFilter.items)) {
    const updatedIds: string[] = [];
    const failedUpdates: any[] = [];
    let updatedCount = 0;

    for (const patch of targetFilter.items) {
      if (!patch || (!patch.id && !patch.code)) continue;
      const targetId = patch.code || patch.id;
      try {
        const res = updateTask(project, targetId, patch, options);
        if (res.ok) {
          updatedCount++;
          updatedIds.push(targetId);
        }
      } catch (err: any) {
        failedUpdates.push({ id: targetId, error: err.message });
      }
    }

    return buildBulkUpdateResponse({ project, updatedCount, updatedIds, failedUpdates, options });
  }

  const cleanIds = Array.isArray(targetFilter.taskIds)
    ? new Set(targetFilter.taskIds.map(id => String(id).toLowerCase()))
    : null;
  const pfxFilter = targetFilter.filterPrefix ? String(targetFilter.filterPrefix).toLowerCase() : null;
  const statusFilter = targetFilter.filterStatus ? normalizeStatus(targetFilter.filterStatus) : null;

  // Load active tasks (excluding isDeleted by default)
  const allTasks = listTasksFn ? listTasksFn(project, { includeDeleted: false }) : [];
  const matchedTasks = allTasks.filter(t => {
    const taskId = String(t.id || t.code || '').toLowerCase();
    if (cleanIds && !cleanIds.has(taskId)) return false;
    if (pfxFilter && !taskId.startsWith(pfxFilter)) return false;
    if (statusFilter && normalizeStatus(t.status) !== statusFilter) return false;
    return true;
  });

  if (matchedTasks.length === 0) {
    return {
      ok: true,
      projectId: project.id,
      storageType: project.storageType || 'markdown',
      updatedCount: 0,
      updatedIds: []
    };
  }

  // Gatekeeper pre-validation on ALL matched tasks (AC 3)
  const norm = normalizeTaskUpdates(project, updates);
  let bulkLocViolations: Array<{ file: string; lines: number }> = [];
  if (norm.status) {
    for (const t of matchedTasks) {
      const gRes = validateGatekeeperTransition(t, norm.status, options, project.repoPath);
      if (gRes && typeof gRes === 'object' && gRes.locViolations && gRes.locViolations.length > 0) {
        bulkLocViolations = gRes.locViolations;
      }
    }
  }

  const updatedIds: string[] = [];
  const failedUpdates: any[] = [];
  let updatedCount = 0;

  for (const t of matchedTasks) {
    try {
      const res = updateTask(project, t.id || t.code, updates, options);
      if (res.ok) {
        updatedCount++;
        updatedIds.push(t.code || t.id);
      }
    } catch (err: any) {
      failedUpdates.push({ id: t.id || t.code, error: err.message });
    }
  }

  return buildBulkUpdateResponse({
    project,
    updatedCount,
    updatedIds,
    failedUpdates,
    options,
    locViolations: bulkLocViolations
  });
}

export function deleteTask(
  project: ProjectMeta,
  taskId: string,
  options?: { purge?: boolean }
): { ok: boolean; id: string; softDeleted?: boolean; purged?: boolean } {
  const isPurge = options?.purge === true;

  if (isBacklogMdProject(project) && project.repoPath) {
    const fileInfo = findTaskFile(project, taskId);
    if (!fileInfo) return { ok: false, id: taskId };

    const { filePath, filename, task } = fileInfo;
    const currentStatus = (task.status || '').toLowerCase();

    if (!isPurge && currentStatus === 'done') {
      throw new Error('Cannot soft-delete a done item. Done items are protected historical records.');
    }

    if (isPurge) {
      const archiveDir = path.join(project.repoPath, project.backlogDir || 'backlog', 'archive');
      if (!fs.existsSync(archiveDir)) fs.mkdirSync(archiveDir, { recursive: true });
      fs.renameSync(filePath, path.join(archiveDir, filename));
      invalidateTaskCache(filePath);
      return { ok: true, id: taskId, purged: true };
    }

    // Soft delete
    const previousStatus = task.status || 'draft';
    const raw = fs.readFileSync(filePath, 'utf8');
    const updated = applyMarkdownSoftDelete(raw, previousStatus, new Date().toISOString());

    atomicWriteFileSync(filePath, updated, 'utf8');
    invalidateTaskCache(filePath);
    return { ok: true, id: taskId, softDeleted: true };
  }

  // JSON storage
  const jsonPath = resolveJsonBacklogPath(project);
  if (!fs.existsSync(jsonPath)) return { ok: false, id: taskId };

  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const cleanId = taskId.toLowerCase();
  const idx = (data.items || []).findIndex((i: any) =>
    (i.id && String(i.id).toLowerCase() === cleanId) ||
    (i.code && String(i.code).toLowerCase() === cleanId)
  );

  if (idx < 0) return { ok: false, id: taskId };

  const item = data.items[idx];
  if (!isPurge && item.status === 'done') {
    throw new Error('Cannot soft-delete a done item.');
  }

  if (isPurge) {
    data.items.splice(idx, 1);
  } else {
    item.previousStatus = item.status;
    item.isDeleted = true;
    item.deletedAt = new Date().toISOString();
    data.items[idx] = item;
  }

  data.lastUpdated = new Date().toISOString();
  atomicWriteFileSync(jsonPath, JSON.stringify(data, null, 2), 'utf8');
  return { ok: true, id: taskId, softDeleted: !isPurge, purged: isPurge };
}

export function restoreTask(project: ProjectMeta, taskId: string): boolean {
  if (isBacklogMdProject(project) && project.repoPath) {
    const fileInfo = findTaskFile(project, taskId);
    if (!fileInfo) return false;

    const { filePath } = fileInfo;
    const raw = applyMarkdownRestore(fs.readFileSync(filePath, 'utf8'));

    atomicWriteFileSync(filePath, raw, 'utf8');
    invalidateTaskCache(filePath);
    return true;
  }

  const jsonPath = resolveJsonBacklogPath(project);
  if (!fs.existsSync(jsonPath)) return false;

  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const cleanId = taskId.toLowerCase();
  const item = (data.items || []).find((i: any) =>
    (i.id && String(i.id).toLowerCase() === cleanId) ||
    (i.code && String(i.code).toLowerCase() === cleanId)
  );

  if (!item) return false;

  const restoreStatus = item.previousStatus || 'draft';
  item.status = restoreStatus;
  delete item.isDeleted;
  delete item.deletedAt;
  delete item.previousStatus;

  data.lastUpdated = new Date().toISOString();
  atomicWriteFileSync(jsonPath, JSON.stringify(data, null, 2), 'utf8');
  return true;
}
