/**
 * server/services/backlog/backlogQueryHelpers.ts
 *
 * Extracted query, filtering, pagination, and correlative ID helpers for backlogService.ts.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { ProjectMeta } from '../../types.ts';
import {
  parseBacklogMd,
  normalizeStatus,
  normalizePriority
} from '../../../scripts/backlogMdParser.ts';
import { isBacklogMdProject } from '../registry.ts';
import {
  getTaskCacheEntry,
  setTaskCacheEntry,
  recordCacheHit,
  recordCacheMiss,
  pruneStaleCacheEntries
} from '../taskCache.ts';
import {
  getProjectTasksDir,
  resolveJsonBacklogPath
} from './backlogCycles.ts';
import type { TaskFilterOptions } from './taskNormalizer.ts';
import { mapMarkdownTaskToCanonical } from './backlogStorageEngine.ts';
import { listArchivedTaskFiles } from '../archiveService.ts';

export function loadMarkdownTasks(project: ProjectMeta, includeArchived: boolean): any[] {
  const items: any[] = [];
  const tasksDir = getProjectTasksDir(project);

  if (fs.existsSync(tasksDir)) {
    const files = fs.readdirSync(tasksDir).filter(f => f.endsWith('.md'));
    files.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    const activePaths = new Set<string>();
    let orderIdx = 1;
    for (const file of files) {
      try {
        const fullPath = path.join(tasksDir, file);
        activePaths.add(fullPath);
        const stat = fs.statSync(fullPath);
        const cached = getTaskCacheEntry(fullPath);

        let canonical: any;
        if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
          recordCacheHit();
          canonical = { ...cached.canonical };
        } else {
          recordCacheMiss();
          const raw = fs.readFileSync(fullPath, 'utf8');
          const fallbackId = file.split('-')[0] || file.replace(/\.md$/, '');
          const parsed = parseBacklogMd(raw, fallbackId);
          canonical = mapMarkdownTaskToCanonical(parsed, project, file, stat);
          setTaskCacheEntry(fullPath, {
            mtimeMs: stat.mtimeMs,
            size: stat.size,
            parsed,
            canonical: { ...canonical }
          });
        }

        if (canonical.order === 0) canonical.order = orderIdx++;
        items.push(canonical);
      } catch {}
    }

    pruneStaleCacheEntries(tasksDir, activePaths);
  }

  if (includeArchived) {
    const archivedRefs = listArchivedTaskFiles(project);
    const seenIds = new Set(items.map(it => String(it.code || it.id || '').toUpperCase()).filter(Boolean));
    let archiveOrderIdx = items.length + 1;

    for (const ref of archivedRefs) {
      try {
        const stat = fs.statSync(ref.filePath);
        const cached = getTaskCacheEntry(ref.filePath);

        let canonical: any;
        if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
          recordCacheHit();
          canonical = { ...cached.canonical };
        } else {
          recordCacheMiss();
          const raw = fs.readFileSync(ref.filePath, 'utf8');
          const fallbackId = ref.filename.split(' - ')[0] || ref.filename.replace(/\.md$/, '');
          const parsed = parseBacklogMd(raw, fallbackId);
          canonical = mapMarkdownTaskToCanonical(parsed, project, ref.filename, stat);
          setTaskCacheEntry(ref.filePath, {
            mtimeMs: stat.mtimeMs,
            size: stat.size,
            parsed,
            canonical: { ...canonical }
          });
        }

        const key = String(canonical.code || canonical.id || '').toUpperCase();
        if (key && seenIds.has(key)) continue;
        if (key) seenIds.add(key);

        canonical.archived = true;
        canonical.archivePath = ref.archiveRelPath;
        if (canonical.order === 0) canonical.order = archiveOrderIdx++;
        items.push(canonical);
      } catch {}
    }
  }

  return items;
}

export function loadJsonTasks(project: ProjectMeta): any[] {
  const jsonPath = resolveJsonBacklogPath(project);
  if (!fs.existsSync(jsonPath)) return [];

  try {
    const raw = fs.readFileSync(jsonPath, 'utf8');
    const data = JSON.parse(raw);
    const jsonStat = fs.statSync(jsonPath);
    const jsonMtime = Math.round(jsonStat.mtimeMs);
    return (data.items || []).map((it: any) => ({
      ...it,
      code: it.code || it.id,
      projectId: it.projectId || project.id,
      status: normalizeStatus(it.status),
      priority: normalizePriority(it.priority),
      acceptanceCriteriaList: it.acceptanceCriteriaList || it.acceptanceCriteria || [],
      acceptanceCriteria: it.acceptanceCriteria || it.acceptanceCriteriaList || [],
      sprint: it.sprint || it.targetSprint,
      targetSprint: it.targetSprint || it.sprint,
      mtime: it.mtime || jsonMtime
    }));
  } catch {
    return [];
  }
}

export function filterAndPaginateTasks(rawItems: any[], options?: TaskFilterOptions): any[] {
  let items = rawItems;

  // AC 6: Exclude isDeleted: true by default
  const includeDeleted = options?.includeDeleted === true;
  if (!includeDeleted) {
    items = items.filter(it => !it.isDeleted && it.isDeleted !== 'true');
  }

  if (options?.openOnly) {
    const closed = ['done', 'dismissed', 'cancelled', 'released'];
    items = items.filter(t => !closed.includes(normalizeStatus(t.status)));
  }
  if (options?.status) {
    const sNorm = normalizeStatus(options.status);
    items = items.filter(t => normalizeStatus(t.status) === sNorm);
  }
  if (options?.priority) {
    const pNorm = normalizePriority(options.priority);
    items = items.filter(t => normalizePriority(t.priority) === pNorm);
  }
  if (options?.sprint) {
    const sp = String(options.sprint).toLowerCase();
    items = items.filter(t =>
      (t.sprint && String(t.sprint).toLowerCase() === sp) ||
      (t.targetSprint && String(t.targetSprint).toLowerCase() === sp) ||
      (Array.isArray(t.sprints) && t.sprints.some((s: string) => String(s).toLowerCase() === sp))
    );
  }
  if (options?.milestone) {
    const mLower = String(options.milestone).toLowerCase();
    items = items.filter(t =>
      (t.milestone && String(t.milestone).toLowerCase() === mLower) ||
      (t.targetSprint && String(t.targetSprint).toLowerCase() === mLower) ||
      (t.release && String(t.release).toLowerCase() === mLower) ||
      (t.targetRelease && String(t.targetRelease).toLowerCase() === mLower)
    );
  }
  if (options?.prefix) {
    const pfx = String(options.prefix).toLowerCase();
    items = items.filter(t =>
      (t.id && t.id.toLowerCase().startsWith(pfx)) ||
      (t.code && t.code.toLowerCase().startsWith(pfx))
    );
  }
  if (Array.isArray(options?.taskIds) && options.taskIds.length > 0) {
    const idsSet = new Set(options.taskIds.map((id: any) => String(id).toLowerCase()));
    items = items.filter(t =>
      (t.id && idsSet.has(t.id.toLowerCase())) ||
      (t.code && idsSet.has(t.code.toLowerCase()))
    );
  }
  if (options?.search) {
    const q = String(options.search).toLowerCase();
    items = items.filter(t =>
      (t.title && t.title.toLowerCase().includes(q)) ||
      (t.id && t.id.toLowerCase().includes(q)) ||
      (t.code && t.code.toLowerCase().includes(q)) ||
      (t.labels && Array.isArray(t.labels) && t.labels.some((l: string) => l.toLowerCase().includes(q)))
    );
  }

  const offset = options?.offset !== undefined ? options.offset : 0;
  if (options?.limit !== undefined) {
    items = items.slice(offset, offset + options.limit);
  } else if (offset > 0) {
    items = items.slice(offset);
  }

  return items;
}

export function computeNextCorrelativeTaskId(project: ProjectMeta, allTasks: any[]): string {
  const cleanPrefix = (project.codePrefix || 'DEV').replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'DEV';

  let maxNum = 0;
  const regex = new RegExp(`^${cleanPrefix}-(\\d+)`, 'i');
  for (const t of allTasks) {
    const m = (t.code || t.id || '').match(regex);
    if (m) {
      const n = parseInt(m[1], 10);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    }
  }

  if (isBacklogMdProject(project) && project.repoPath) {
    const tasksDir = getProjectTasksDir(project);
    if (fs.existsSync(tasksDir)) {
      const diskFiles = fs.readdirSync(tasksDir).filter(f => f.endsWith('.md'));
      for (const f of diskFiles) {
        const m = f.match(regex);
        if (m) {
          const n = parseInt(m[1], 10);
          if (!isNaN(n) && n > maxNum) maxNum = n;
        }
      }
    }

    // DEV-422: Scan backlog/archive/** so archived task IDs are never reused
    const archivedFiles = listArchivedTaskFiles(project);
    for (const ref of archivedFiles) {
      const m = ref.filename.match(regex);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!isNaN(n) && n > maxNum) maxNum = n;
      } else {
        try {
          const raw = fs.readFileSync(ref.filePath, 'utf8');
          const idMatch = raw.match(/^id:\s*['"]?([A-Za-z0-9_-]+)['"]?/m);
          const fmMatch = idMatch ? idMatch[1].match(regex) : null;
          if (fmMatch) {
            const n = parseInt(fmMatch[1], 10);
            if (!isNaN(n) && n > maxNum) maxNum = n;
          }
        } catch {}
      }
    }
  }

  const nextNum = maxNum > 0 ? maxNum + 1 : (allTasks.length > 0 ? allTasks.length + 1 : 1);
  return `${cleanPrefix}-${String(nextNum).padStart(3, '0')}`;
}
