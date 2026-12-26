/**
 * server/services/backlog/backlogStorageEngine.ts
 *
 * Persistence operations: markdown task file resolution, reading full project backlogs,
 * writing updates, and saving individual tasks.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { ProjectMeta, ProjectBacklog } from '../../types.ts';
import {
  parseBacklogMd,
  serializeBacklogMd,
  normalizeStatus,
  normalizeType,
  generateTaskFilename,
  type BacklogMdTask
} from '../../../scripts/backlogMdParser.ts';
import { isBacklogMdProject } from '../registry.ts';
import { atomicWriteFileSync } from '../atomicWrite.ts';
import { withFileLockSync } from '../../utils/fs-lock.ts';
import {
  getTaskCacheEntry,
  setTaskCacheEntry,
  recordCacheHit,
  recordCacheMiss,
  invalidateTaskCache
} from '../taskCache.ts';
import {
  getProjectTasksDir,
  getProjectReleasesPath,
  getProjectSprintsPath,
  resolveJsonBacklogPath,
  resolveLegibleSprint,
  parseReleaseNotesMd
} from './backlogCycles.ts';
import {
  mapMarkdownTaskToCanonical,
  linkReleasesAndItemsInMemory,
  detectUnregisteredSprintsInMemory,
  syncTaskReleaseToReleasesJson,
  readJsonProjectBacklog,
  saveJsonTask
} from './storageHelpers.ts';

export { mapMarkdownTaskToCanonical } from './storageHelpers.ts';

export function findTaskFile(project: ProjectMeta, id: string): { filePath: string; filename: string; task: any } | null {
  if (!project.repoPath) return null;
  const tasksDir = getProjectTasksDir(project);
  if (!fs.existsSync(tasksDir)) return null;

  const cleanId = id.toLowerCase();
  const files = fs.readdirSync(tasksDir).filter((f: string) => f.endsWith('.md'));

  // 1. Coincidencia por convención de nombre de archivo (case-insensitive)
  let found = files.find((f: string) => {
    const fLower = f.toLowerCase();
    return fLower.startsWith(`${cleanId} `) || fLower.startsWith(`${cleanId}-`) || fLower === `${cleanId}.md`;
  });

  // 2. Reconciliación por frontmatter si fue renombrado manualmente (DEV-019)
  if (!found) {
    for (const f of files) {
      try {
        const fullPath = path.join(tasksDir, f);
        const stat = fs.statSync(fullPath);
        const cached = getTaskCacheEntry(fullPath);
        let parsed: BacklogMdTask;
        if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
          recordCacheHit();
          parsed = cached.parsed;
        } else {
          recordCacheMiss();
          const raw = fs.readFileSync(fullPath, 'utf8');
          const fallbackId = f.split('-')[0] || f.replace(/\.md$/, '');
          parsed = parseBacklogMd(raw, fallbackId);
          const canonical = mapMarkdownTaskToCanonical(parsed, project, f, stat);
          setTaskCacheEntry(fullPath, {
            mtimeMs: stat.mtimeMs,
            size: stat.size,
            parsed,
            canonical: { ...canonical }
          });
        }
        if (parsed.id && parsed.id.toLowerCase() === cleanId) {
          found = f;
          break;
        }
      } catch {}
    }
  }

  if (!found) return null;
  const filePath = path.join(tasksDir, found);
  try {
    const stat = fs.statSync(filePath);
    const cached = getTaskCacheEntry(filePath);
    if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
      recordCacheHit();
      return { filePath, filename: found, task: structuredClone(cached.parsed) };
    }
    recordCacheMiss();
    const raw = fs.readFileSync(filePath, 'utf8');
    const fallbackId = found.split('-')[0] || found.replace(/\.md$/, '');
    const task = parseBacklogMd(raw, fallbackId);
    const canonical = mapMarkdownTaskToCanonical(task, project, found, stat);
    setTaskCacheEntry(filePath, {
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      parsed: structuredClone(task),
      canonical: { ...canonical }
    });
    return { filePath, filename: found, task };
  } catch {
    return { filePath, filename: found, task: {} };
  }
}

export function readProjectBacklog(
  project: ProjectMeta,
  listTasksFn: (project: ProjectMeta, options?: any) => any[],
  options?: { includeArchived?: boolean }
): ProjectBacklog {
  if (isBacklogMdProject(project)) {
    const tasksDir = getProjectTasksDir(project);
    try {
      if (!fs.existsSync(tasksDir)) {
        return {
          project: { ...project, storageType: 'markdown' },
          items: [],
          releases: [],
          sprints: [],
          lastUpdated: new Date().toISOString()
        };
      }

      // 1. Read items
      const items = listTasksFn(project, {
        includeDeleted: true,
        includeArchived: options?.includeArchived === true
      });

      // 2. Read releases
      let releases: any[] = [];
      const releasesPath = getProjectReleasesPath(project);
      if (fs.existsSync(releasesPath)) {
        try {
          releases = JSON.parse(fs.readFileSync(releasesPath, 'utf8'));
        } catch {}
      }

      // Fallback: parse docs/RELEASE_NOTES.md in-memory WITHOUT writing to disk (AC 5)
      if (releases.length === 0 && project.repoPath) {
        const parsed = parseReleaseNotesMd(project.repoPath, project.codePrefix, items);
        if (parsed.length > 0) {
          releases = parsed;
        }
      }

      // Bi-directional link calculation in-memory
      linkReleasesAndItemsInMemory(releases, items);

      // 3. Read sprints WITHOUT disk mutation and WITHOUT auto-closing sprints (AC 5)
      let sprints: any[] = [];
      const sprintsPath = getProjectSprintsPath(project);
      if (fs.existsSync(sprintsPath)) {
        try {
          sprints = JSON.parse(fs.readFileSync(sprintsPath, 'utf8'));
        } catch {}
      }

      sprints = (sprints || []).map((s: any) => ({
        ...s,
        projectId: project.id
      }));

      // In-memory detection for unregistered sprints
      detectUnregisteredSprintsInMemory(project, sprints, items);

      return {
        project: { ...project, storageType: 'markdown' },
        items,
        releases,
        sprints,
        lastUpdated: new Date().toISOString()
      };
    } catch (err: any) {
      console.warn(`[gripm BacklogService] Error reading Backlog.md tasks for ${project.id}:`, err.message);
      return {
        project: { ...project, storageType: 'markdown', error: err.message },
        items: [],
        releases: [],
        sprints: [],
        lastUpdated: new Date().toISOString()
      };
    }
  }

  // Classic JSON mode: Operates directly on the project repository
  return readJsonProjectBacklog(project);
}

export function writeProjectBacklog(project: ProjectMeta, data: ProjectBacklog): void {
  if (isBacklogMdProject(project)) {
    if (project.repoPath) {
      try {
        const dir = path.join(project.repoPath, project.backlogDir || 'backlog');
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const releasesPath = path.join(dir, 'releases.json');
        withFileLockSync(releasesPath, () => {
          let releasesToWrite = data.releases || [];
          if (fs.existsSync(releasesPath)) {
            try {
              const diskReleases = JSON.parse(fs.readFileSync(releasesPath, 'utf8'));
              if (Array.isArray(diskReleases)) {
                releasesToWrite = releasesToWrite.map((rel: any) => {
                  const diskMatch = diskReleases.find((dr: any) => dr.id === rel.id || dr.version === rel.version);
                  if (diskMatch && Array.isArray(diskMatch.itemCodes) && diskMatch.itemCodes.length > 0) {
                    if (!rel.itemCodes || rel.itemCodes.length === 0) {
                      return { ...rel, itemCodes: diskMatch.itemCodes };
                    }
                  }
                  return rel;
                });
              }
            } catch {}
          }
          atomicWriteFileSync(releasesPath, JSON.stringify(releasesToWrite, null, 2), 'utf8');
        });
        if (data.sprints !== undefined) {
          atomicWriteFileSync(path.join(dir, 'sprints.json'), JSON.stringify(data.sprints || [], null, 2), 'utf8');
        }
      } catch (err: any) {
        console.warn(`[gripm BacklogService] Warning writing releases/sprints: ${err.message}`);
      }
    }
    return;
  }

  const filePath = resolveJsonBacklogPath(project);
  data.lastUpdated = new Date().toISOString();

  try {
    atomicWriteFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (err: any) {
    console.error(`[gripm BacklogService] Error writing project backlog to ${filePath}:`, err.message);
  }
}

export function saveTask(project: ProjectMeta, item: any): void {
  if (!project.repoPath && isBacklogMdProject(project)) return;

  if (isBacklogMdProject(project)) {
    const tasksDir = getProjectTasksDir(project);
    if (!fs.existsSync(tasksDir)) fs.mkdirSync(tasksDir, { recursive: true });

    const fileInfo = findTaskFile(project, item.code || item.id);
    let existingFile = fileInfo?.filename;
    let existingTask: Partial<BacklogMdTask> = fileInfo?.task || {};

    const taskData: BacklogMdTask = {
      id: item.code || item.id,
      title: item.title || existingTask.title || 'Sin título',
      status: normalizeStatus(item.status),
      type: normalizeType(item.type || existingTask.type) || 'feature',
      priority: item.priority || existingTask.priority || 'p2',
      assignees: item.assignees !== undefined ? item.assignees : (existingTask.assignees || []),
      labels: item.labels !== undefined ? item.labels : (existingTask.labels || []),
      dependencies: item.dependencies || existingTask.dependencies || [],
      parentId: item.parentId !== undefined ? item.parentId : existingTask.parentId,
      blocks: item.blocks !== undefined ? item.blocks : existingTask.blocks,
      blockedBy: item.blockedBy !== undefined ? item.blockedBy : existingTask.blockedBy,
      blockedReason: item.blockedReason !== undefined ? item.blockedReason : existingTask.blockedReason,
      dismissedReason: item.dismissedReason !== undefined ? item.dismissedReason : existingTask.dismissedReason,
      relatedTo: item.relatedTo !== undefined ? item.relatedTo : existingTask.relatedTo,
      sprints: item.sprints !== undefined ? item.sprints : existingTask.sprints,
      releases: (item.release !== undefined || item.targetRelease !== undefined || item.milestone !== undefined || item.releases !== undefined)
        ? (Array.isArray(item.releases) ? item.releases.filter(Boolean) : (item.release ? [item.release] : [])).filter((r: string) => !r.toLowerCase().includes('sprint'))
        : (existingTask.releases || []).filter((r: string) => !r.toLowerCase().includes('sprint')),
      milestone: (item.release !== undefined || item.targetRelease !== undefined || item.milestone !== undefined)
        ? ((item.release || item.targetRelease || item.milestone || '').toLowerCase().includes('sprint') ? undefined : (item.release || item.targetRelease || item.milestone || undefined))
        : (existingTask.milestone && !existingTask.milestone.toLowerCase().includes('sprint') ? existingTask.milestone : undefined),
      createdDate: item.createdAt || existingTask.createdDate,
      updatedDate: item.updatedAt || new Date().toISOString(),
      description: item.description !== undefined ? item.description : (existingTask.description || ''),
      acceptanceCriteria: item.acceptanceCriteriaList || existingTask.acceptanceCriteria || [],
      implementationPlan: item.implementationPlan !== undefined ? item.implementationPlan : (existingTask.implementationPlan || ''),
      implementationNotes: item.fix || item.implementationNotes || existingTask.implementationNotes,
      finalSummary: item.finalSummary || existingTask.finalSummary,
      reviewFeedback: item.reviewFeedback !== undefined ? item.reviewFeedback : existingTask.reviewFeedback,
      estimate: item.estimate !== undefined ? (item.estimate === '' ? undefined : item.estimate) : existingTask.estimate,
      startDate: item.startDate !== undefined ? item.startDate : existingTask.startDate,
      dueDate: item.dueDate !== undefined ? item.dueDate : existingTask.dueDate,
      rawExtraFrontmatter: {
        ...(existingTask.rawExtraFrontmatter || {})
      }
    };

    if (item.isDeleted) {
      taskData.isDeleted = true;
      taskData.deletedAt = item.deletedAt || new Date().toISOString();
      taskData.previousStatus = item.previousStatus || existingTask.previousStatus || existingTask.status || 'draft';
      if (taskData.rawExtraFrontmatter) {
        taskData.rawExtraFrontmatter.isDeleted = 'true';
        if (taskData.deletedAt) taskData.rawExtraFrontmatter.deletedAt = taskData.deletedAt;
        if (taskData.previousStatus) taskData.rawExtraFrontmatter.previousStatus = taskData.previousStatus;
      }
    } else {
      taskData.isDeleted = undefined;
      taskData.deletedAt = undefined;
      taskData.previousStatus = undefined;
      if (taskData.rawExtraFrontmatter) {
        delete taskData.rawExtraFrontmatter.isdeleted;
        delete taskData.rawExtraFrontmatter.isDeleted;
        delete taskData.rawExtraFrontmatter.deletedat;
        delete taskData.rawExtraFrontmatter.deletedAt;
        delete taskData.rawExtraFrontmatter.previousstatus;
        delete taskData.rawExtraFrontmatter.previousStatus;
      }
    }

    if (item.estimate !== undefined) {
      if (item.estimate === '' || item.estimate === null) {
        taskData.estimate = undefined;
        if (taskData.rawExtraFrontmatter) delete taskData.rawExtraFrontmatter.estimate;
      } else {
        taskData.estimate = item.estimate;
        if (taskData.rawExtraFrontmatter) taskData.rawExtraFrontmatter.estimate = String(item.estimate);
      }
    }

    if (item.impactedFile !== undefined) taskData.rawExtraFrontmatter!.impactedFile = item.impactedFile;
    if (item.risk !== undefined) taskData.rawExtraFrontmatter!.risk = item.risk;
    if (item.fix !== undefined) taskData.rawExtraFrontmatter!.fix = item.fix;
    if (item.module !== undefined) taskData.rawExtraFrontmatter!.module = item.module;
    if (item.epic !== undefined) taskData.rawExtraFrontmatter!.epic = item.epic;
    if (item.category !== undefined) taskData.rawExtraFrontmatter!.category = item.category;

    const isSprintProvided = item.sprint !== undefined || item.targetSprint !== undefined || item.sprints !== undefined;
    const rawSVal = isSprintProvided
      ? (item.sprint || item.targetSprint || (item.sprints && item.sprints.length > 0 ? item.sprints[item.sprints.length - 1] : '') || '')
      : (existingTask.sprint || existingTask.targetSprint || (existingTask.sprints && existingTask.sprints.length > 0 ? existingTask.sprints[existingTask.sprints.length - 1] : '') || '');

    const resolvedSprint = resolveLegibleSprint(project, rawSVal);
    if (resolvedSprint) {
      taskData.sprint = resolvedSprint;
      taskData.targetSprint = resolvedSprint;
      taskData.sprints = [resolvedSprint];
      taskData.rawExtraFrontmatter!.sprint = resolvedSprint;
      taskData.rawExtraFrontmatter!.targetSprint = resolvedSprint;
    } else {
      taskData.sprint = undefined;
      taskData.targetSprint = undefined;
      taskData.sprints = [];
      delete taskData.rawExtraFrontmatter!.sprint;
      delete taskData.rawExtraFrontmatter!.targetSprint;
    }

    // Releases sync
    const isReleaseProvided = item.release !== undefined || item.targetRelease !== undefined || item.milestone !== undefined || item.releases !== undefined;
    if (isReleaseProvided) {
      const rawRVal = (item.release || item.targetRelease || item.milestone || (item.releases && item.releases.length > 0 ? item.releases[0] : '') || '').trim();
      const rVal = rawRVal.toLowerCase().includes('sprint') ? '' : rawRVal;
      const relArray = (Array.isArray(item.releases) ? item.releases.filter(Boolean) : (rVal ? [rVal] : [])).filter((r: string) => !r.toLowerCase().includes('sprint'));

      if (rVal || relArray.length > 0) {
        taskData.rawExtraFrontmatter!.release = rVal || relArray[0];
        taskData.rawExtraFrontmatter!.targetRelease = rVal || relArray[0];
        taskData.milestone = rVal || relArray[0];
        taskData.releases = relArray;
      } else {
        delete taskData.rawExtraFrontmatter!.release;
        delete taskData.rawExtraFrontmatter!.targetRelease;
        delete taskData.rawExtraFrontmatter!.releases;
        taskData.milestone = undefined;
        taskData.releases = [];
      }

      syncTaskReleaseToReleasesJson(project, taskData.id, rVal, relArray);
    }

    if (item.order !== undefined) taskData.rawExtraFrontmatter!.order = item.order;

    const content = serializeBacklogMd(taskData);
    const targetFilename = existingFile || generateTaskFilename(taskData.id, taskData.title);
    const targetFilePath = path.join(tasksDir, targetFilename);

    atomicWriteFileSync(targetFilePath, content, 'utf8');
    invalidateTaskCache(targetFilePath);
    return;
  }

  // JSON storage
  saveJsonTask(project, item);
}
