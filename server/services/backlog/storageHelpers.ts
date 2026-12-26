/**
 * server/services/backlog/storageHelpers.ts
 *
 * Extracted helpers for backlogStorageEngine.ts:
 * - In-memory release/item bi-directional linking and unregistered sprint detection
 * - Releases.json sync on task save
 * - Classic JSON backlog read and task save
 */

import fs from 'node:fs';
import type { ProjectMeta, ProjectBacklog } from '../../types.ts';
import {
  normalizeStatus,
  normalizePriority,
  normalizeType,
  type BacklogMdTask
} from '../../../scripts/backlogMdParser.ts';
import { atomicWriteFileSync } from '../atomicWrite.ts';
import { withFileLockSync } from '../../utils/fs-lock.ts';
import {
  getProjectReleasesPath,
  resolveJsonBacklogPath
} from './backlogCycles.ts';

export function mapMarkdownTaskToCanonical(
  task: BacklogMdTask,
  project: ProjectMeta,
  filename: string,
  fileStat?: fs.Stats
): any {
  const rawFm = task.rawExtraFrontmatter || {};
  const isDeletedRaw = task.isDeleted !== undefined ? task.isDeleted : (rawFm.isdeleted !== undefined ? rawFm.isdeleted : rawFm.isDeleted);
  const isDeletedVal = isDeletedRaw === true || isDeletedRaw === 'true';
  const deletedAtVal = task.deletedAt || rawFm.deletedat || rawFm.deletedAt || undefined;
  const previousStatusVal = task.previousStatus || rawFm.previousstatus || rawFm.previousStatus || undefined;

  const sprintVal = task.sprint || task.targetSprint || rawFm.sprint || rawFm.targetSprint || undefined;
  const releaseVal = task.milestone || rawFm.release || rawFm.targetRelease || rawFm.releases || undefined;

  const id = task.id || filename.split('-')[0] || filename.replace(/\.md$/, '');
  const mtime = fileStat ? Math.round(fileStat.mtimeMs) : Date.now();

  const canonical: any = {
    id,
    code: id,
    projectId: project.id,
    title: task.title || 'Sin título',
    description: task.description || '',
    type: normalizeType(task.type || rawFm.type) || 'feature',
    priority: normalizePriority(task.priority || rawFm.priority) || 'p2',
    status: normalizeStatus(task.status),
    sprint: sprintVal,
    release: releaseVal,
    targetSprint: sprintVal,
    targetRelease: releaseVal,
    milestone: releaseVal,
    parentId: task.parentId || rawFm.parent || rawFm.parentId || undefined,
    blocks: task.blocks || (rawFm.blocks ? (Array.isArray(rawFm.blocks) ? rawFm.blocks : [rawFm.blocks]) : []),
    blockedBy: task.blockedBy || (rawFm.blocked_by ? (Array.isArray(rawFm.blocked_by) ? rawFm.blocked_by : [rawFm.blocked_by]) : []),
    blockedReason: task.blockedReason || rawFm.blocked_reason || rawFm.blockedReason || undefined,
    dismissedReason: task.dismissedReason || rawFm.dismissed_reason || rawFm.dismissedReason || undefined,
    relatedTo: task.relatedTo || (rawFm.related_to ? (Array.isArray(rawFm.related_to) ? rawFm.related_to : [rawFm.related_to]) : []),
    dependencies: task.dependencies || [],
    sprints: task.sprints && task.sprints.length > 0 ? task.sprints : (sprintVal ? [sprintVal] : []),
    releases: task.releases && task.releases.length > 0 ? task.releases.filter((r: string) => !r.toLowerCase().includes('sprint')) : (releaseVal ? [releaseVal] : []),
    module: task.module || rawFm.module || undefined,
    epic: task.epic || rawFm.epic || undefined,
    category: task.category || rawFm.category || undefined,
    impactedFile: task.impactedFile || rawFm.impactedfile || rawFm.impactedFile || undefined,
    risk: task.risk || rawFm.risk || undefined,
    fix: task.fix || rawFm.fix || undefined,
    acceptanceCriteriaList: task.acceptanceCriteria || [],
    acceptanceCriteria: task.acceptanceCriteria || [],
    implementationPlan: task.implementationPlan || '',
    notes: task.implementationNotes || task.fix || undefined,
    implementationNotes: task.implementationNotes || task.fix || undefined,
    finalSummary: task.finalSummary || rawFm.finalsummary || rawFm.finalSummary || undefined,
    assignees: task.assignees || [],
    claimedBy: task.claimedBy || rawFm.claimed_by || rawFm.claimedBy || undefined,
    reviewFeedback: task.reviewFeedback || [],
    labels: task.labels || [],
    estimate: task.estimate !== undefined ? task.estimate : rawFm.estimate,
    startDate: task.startDate || rawFm.start_date || rawFm.startDate || undefined,
    dueDate: task.dueDate || rawFm.due_date || rawFm.dueDate || rawFm.target_date || rawFm.targetDate || undefined,
    order: rawFm.order !== undefined ? Number(rawFm.order) : 0,
    isDeleted: isDeletedVal ? true : undefined,
    deletedAt: deletedAtVal,
    previousStatus: previousStatusVal,
    createdAt: task.createdDate ? (task.createdDate.includes('T') ? task.createdDate : `${task.createdDate}T00:00:00.000Z`) : new Date().toISOString(),
    updatedAt: task.updatedDate ? (task.updatedDate.includes('T') ? task.updatedDate : `${task.updatedDate}T00:00:00.000Z`) : new Date().toISOString(),
    mtime,
    _file: filename,
    _raw: task
  };

  return canonical;
}

export function linkReleasesAndItemsInMemory(releases: any[], items: any[]): void {
  if (releases.length === 0) return;

  for (const rel of releases) {
    const vClean = (rel.version || '').replace(/^v/i, '');
    const existingCodes = new Set<string>((rel.itemCodes || []).map((c: string) => c.toUpperCase()));
    for (const it of items) {
      const itRel = (it.release || it.targetRelease || '').replace(/^v/i, '');
      const inReleases = (it.releases || []).some((r: string) => r.replace(/^v/i, '') === vClean);
      if (itRel === vClean || inReleases) {
        const codeUpper = (it.code || it.id).toUpperCase();
        if (!existingCodes.has(codeUpper)) {
          existingCodes.add(codeUpper);
          if (!rel.itemCodes) rel.itemCodes = [];
          rel.itemCodes.push(it.code || it.id);
        }
      }
    }
  }

  const releaseByCode = new Map<string, { version: string; date: string; isReleased: boolean }>();
  for (const rel of releases) {
    const isReleased = rel.status === 'released';
    for (const code of rel.itemCodes || []) {
      const key = code.toUpperCase();
      if (!releaseByCode.has(key) || (!releaseByCode.get(key)!.isReleased && isReleased)) {
        releaseByCode.set(key, { version: rel.version, date: rel.date, isReleased });
      }
    }
  }

  for (const it of items) {
    const key = (it.code || it.id).toUpperCase();
    if (releaseByCode.has(key)) {
      const rInfo = releaseByCode.get(key)!;
      it.targetRelease = it.targetRelease || rInfo.version;
      it.release = it.release || rInfo.version;
      if (rInfo.isReleased) {
        it.releasedAt = it.releasedAt || (rInfo.date ? new Date(rInfo.date).toISOString() : undefined);
      }
    }
  }
}

export function detectUnregisteredSprintsInMemory(
  project: ProjectMeta,
  sprints: any[],
  items: any[]
): any[] {
  if (!project.repoPath) return sprints;

  const detectedSprintNames = new Set<string>();
  for (const it of items) {
    const sp = it.sprint || it.targetSprint;
    if (
      sp &&
      typeof sp === 'string' &&
      sp.trim() &&
      sp.toLowerCase() !== 'backlog' &&
      !sp.toLowerCase().includes('sin sprint') &&
      sp !== '-'
    ) {
      detectedSprintNames.add(sp.trim());
    }
  }

  if (detectedSprintNames.size === 0) return sprints;

  const existingNames = new Set(sprints.map((s: any) => s.name?.toLowerCase().trim()));
  for (const name of detectedSprintNames) {
    if (!existingNames.has(name.toLowerCase())) {
      const sprintItems = items.filter(
        it => (it.sprint || it.targetSprint || '').trim().toLowerCase() === name.toLowerCase()
      );
      const allDone =
        sprintItems.length > 0 &&
        sprintItems.every(it => it.status === 'done' || it.status === 'ready' || it.status === 'finish');
      const hasDoing = sprintItems.some(it => it.status === 'doing' || it.status === 'review');

      sprints.push({
        id: `sprint-${name.toLowerCase().replace(/[^a-z0-9_-]/g, '-')}`,
        projectId: project.id,
        name,
        goal: '',
        status: allDone ? 'completed' : (hasDoing ? 'active' : 'planned'),
        createdAt: new Date().toISOString(),
        completedAt: allDone ? new Date().toISOString() : undefined
      });
    }
  }

  return sprints;
}

export function syncTaskReleaseToReleasesJson(
  project: ProjectMeta,
  taskId: string,
  rVal: string,
  relArray: string[]
): void {
  if (!project.repoPath) return;
  const releasesPath = getProjectReleasesPath(project);
  if (!releasesPath) return;

  withFileLockSync(releasesPath, () => {
    if (!fs.existsSync(releasesPath)) return;
    try {
      const relsData = JSON.parse(fs.readFileSync(releasesPath, 'utf8'));
      const taskCode = (taskId || '').toUpperCase();
      let changed = false;
      const targetVersion = (rVal || (relArray[0] || '')).replace(/^v/i, '');

      let versionFound = false;
      for (const rel of relsData) {
        const vClean = (rel.version || '').replace(/^v/i, '');
        if (!rel.itemCodes) rel.itemCodes = [];
        const idx = rel.itemCodes.findIndex((c: string) => c.toUpperCase() === taskCode);

        if (targetVersion && vClean === targetVersion) {
          versionFound = true;
          if (idx < 0) {
            rel.itemCodes.push(taskId);
            changed = true;
          }
        } else if (idx >= 0 && !relArray.some((rv: string) => rv.replace(/^v/i, '') === vClean)) {
          rel.itemCodes.splice(idx, 1);
          changed = true;
        }
      }

      if (targetVersion && !versionFound) {
        const now = new Date();
        const todayStr = now.toISOString().slice(0, 10);
        const targetDate = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        relsData.unshift({
          id: `rel-${targetVersion.replace(/\./g, '-')}`,
          projectId: project.id,
          version: targetVersion,
          date: todayStr,
          targetDate: targetDate,
          status: 'unreleased',
          title: `v${targetVersion}`,
          summary: `Versión ${targetVersion} creada para planificación.`,
          itemCodes: [taskId],
          markdownContent: `## [${targetVersion}] - Unreleased\n\n### 🎯 Resumen\n*Versión ${targetVersion} en planificación.*`,
          createdAt: now.toISOString()
        });
        changed = true;
      }

      if (changed) {
        atomicWriteFileSync(releasesPath, JSON.stringify(relsData, null, 2), 'utf8');
      }
    } catch (syncErr: any) {
      console.warn('[gripm BacklogService] Error syncing releases.json when saving task:', syncErr.message);
    }
  });
}

export function readJsonProjectBacklog(project: ProjectMeta): ProjectBacklog {
  const filePath = resolveJsonBacklogPath(project);
  try {
    if (!fs.existsSync(filePath)) {
      const initial: ProjectBacklog = {
        project: { ...project, storageType: 'json' },
        items: [],
        releases: [],
        sprints: [],
        lastUpdated: new Date().toISOString()
      };
      try {
        atomicWriteFileSync(filePath, JSON.stringify(initial, null, 2), 'utf8');
      } catch (writeErr: any) {
        console.error(`[gripm BacklogService] Cannot initialize backlog at ${filePath}:`, writeErr.message);
      }
      return initial;
    }

    const jsonStat = fs.statSync(filePath);
    const jsonMtime = Math.round(jsonStat.mtimeMs);
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    let items = Array.isArray(parsed.items) ? parsed.items : [];
    items = items.map((it: any) => ({
      ...it,
      code: it.code || it.id,
      projectId: it.projectId || project.id,
      status: normalizeStatus(it.status),
      acceptanceCriteriaList: it.acceptanceCriteriaList || it.acceptanceCriteria || [],
      acceptanceCriteria: it.acceptanceCriteria || it.acceptanceCriteriaList || [],
      mtime: it.mtime || jsonMtime
    }));

    return {
      project: { ...project, storageType: 'json' },
      items,
      releases: Array.isArray(parsed.releases) ? parsed.releases : [],
      sprints: Array.isArray(parsed.sprints) ? parsed.sprints : [],
      lastUpdated: parsed.lastUpdated || new Date().toISOString()
    };
  } catch (err: any) {
    console.error(`[gripm BacklogService] Error reading backlog for project ${project.id}:`, err.message);
    return {
      project: { ...project, storageType: 'json', error: err.message },
      items: [],
      releases: [],
      sprints: [],
      lastUpdated: new Date().toISOString()
    };
  }
}

export function saveJsonTask(project: ProjectMeta, item: any): void {
  const jsonPath = resolveJsonBacklogPath(project);
  let currentBacklog: any = { project, items: [] };
  if (fs.existsSync(jsonPath)) {
    try {
      currentBacklog = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    } catch {}
  }
  const cleanId = String(item.code || item.id).toLowerCase();
  const idx = (currentBacklog.items || []).findIndex((i: any) =>
    (i.id && String(i.id).toLowerCase() === cleanId) ||
    (i.code && String(i.code).toLowerCase() === cleanId)
  );

  if (idx >= 0) {
    currentBacklog.items[idx] = { ...currentBacklog.items[idx], ...item, updatedAt: new Date().toISOString() };
  } else {
    currentBacklog.items.push({ ...item, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  }
  currentBacklog.lastUpdated = new Date().toISOString();
  atomicWriteFileSync(jsonPath, JSON.stringify(currentBacklog, null, 2), 'utf8');
}
