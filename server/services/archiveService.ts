/**
 * server/services/archiveService.ts
 *
 * Deterministic archiving of closed tasks (`done` with release, and optionally
 * `dismissed`) from `backlog/tasks/` into `backlog/archive/<version>/` or
 * `backlog/archive/dismissed/` (DEV-422).
 *
 * Invariants:
 * - Never escapes `path.resolve(project.repoPath, backlogDir)`.
 * - Never overwrites an existing archived file silently.
 * - Repositories without `backlog/archive/` work with zero side effects.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { ProjectMeta } from '../types.ts';
import { parseBacklogMd, normalizeStatus } from '../../scripts/backlogMdParser.ts';
import { isBacklogMdProject } from './registry.ts';
import { invalidateTaskCache } from './taskCache.ts';
import { getProjectTasksDir, getProjectReleasesPath } from './backlog/backlogCycles.ts';

export interface ArchivedTaskFileRef {
  filePath: string;
  filename: string;
  archiveRelPath: string;
  archiveGroup: string;
}

export interface ArchiveTasksOptions {
  release?: string;
  includeDismissed?: boolean;
  dryRun?: boolean;
}

export interface ArchivedTaskEntry {
  id: string;
  status: string;
  release?: string;
  from: string;
  to: string;
}

export interface ArchiveSkippedEntry {
  id: string;
  reason: string;
}

export interface ArchiveTasksResult {
  ok: boolean;
  dryRun: boolean;
  archivedCount: number;
  dismissedCount: number;
  skippedCount: number;
  moved: ArchivedTaskEntry[];
  skipped: ArchiveSkippedEntry[];
}

const SEMVER_LIKE_RE = /^v?\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?$/;
const SAFE_FOLDER_RE = /^[A-Za-z0-9._-]+$/;

export function getProjectArchiveDir(project: ProjectMeta): string {
  if (!project.repoPath) return '';
  return path.join(project.repoPath, project.backlogDir || 'backlog', 'archive');
}

/**
 * Normalizes a release version into a safe folder name like `v1.15.0`.
 * Rejects path separators, traversal sequences, or empty strings.
 */
export function normalizeReleaseFolderName(version?: string | null): string | null {
  if (!version || typeof version !== 'string') return null;
  const trimmed = version.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.includes('/') || trimmed.includes('\\')) {
    return null;
  }
  const normalized = /^v/i.test(trimmed) ? `v${trimmed.slice(1)}` : `v${trimmed}`;
  if (!SAFE_FOLDER_RE.test(normalized)) return null;
  return normalized;
}

function assertWithinRoot(rootDir: string, candidatePath: string): string {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedCandidate = path.resolve(candidatePath);
  const rel = path.relative(resolvedRoot, resolvedCandidate);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`[Security] Archive path escapes repository backlog root: ${candidatePath}`);
  }
  return resolvedCandidate;
}

function moveFileSafe(srcPath: string, destPath: string): void {
  const destDir = path.dirname(destPath);
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }
  try {
    fs.renameSync(srcPath, destPath);
  } catch (err: any) {
    if (err?.code === 'EXDEV') {
      const tmpPath = `${destPath}.tmp-${process.pid}-${Date.now()}`;
      fs.copyFileSync(srcPath, tmpPath);
      fs.renameSync(tmpPath, destPath);
      fs.unlinkSync(srcPath);
    } else {
      throw err;
    }
  }
}

/**
 * Recursively lists all archived `.md` task files under `backlog/archive/**`.
 * Returns an empty array cleanly if `backlog/archive/` does not exist.
 */
export function listArchivedTaskFiles(project: ProjectMeta): ArchivedTaskFileRef[] {
  if (!isBacklogMdProject(project) || !project.repoPath) return [];
  const archiveDir = getProjectArchiveDir(project);
  if (!archiveDir || !fs.existsSync(archiveDir)) return [];

  const results: ArchivedTaskFileRef[] = [];
  const backlogRoot = path.resolve(project.repoPath, project.backlogDir || 'backlog');

  function walk(currentDir: string, groupName: string) {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, groupName || entry.name);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        const relFromBacklog = path.relative(backlogRoot, fullPath).replace(/\\/g, '/');
        results.push({
          filePath: fullPath,
          filename: entry.name,
          archiveRelPath: relFromBacklog,
          archiveGroup: groupName || 'archive',
        });
      }
    }
  }

  walk(archiveDir, '');
  return results;
}

function buildReleasedCodeMap(project: ProjectMeta): Map<string, string> {
  const map = new Map<string, string>();
  const releasesPath = getProjectReleasesPath(project);
  if (!releasesPath || !fs.existsSync(releasesPath)) return map;

  try {
    const releases = JSON.parse(fs.readFileSync(releasesPath, 'utf8'));
    if (!Array.isArray(releases)) return map;
    for (const rel of releases) {
      if (rel?.status !== 'released' || !rel.version) continue;
      const folder = normalizeReleaseFolderName(String(rel.version));
      if (!folder) continue;
      for (const code of rel.itemCodes || []) {
        const key = String(code || '').trim().toUpperCase();
        if (key && !map.has(key)) {
          map.set(key, folder);
        }
      }
    }
  } catch {}

  return map;
}

function resolveTaskReleaseFolder(
  task: any,
  taskId: string,
  releasedByCode: Map<string, string>,
  requestedReleaseFolder: string | null
): string | null {
  const rawFm = task?.rawExtraFrontmatter || {};
  const releasedAtRaw = task?.releasedAt ?? rawFm.releasedat ?? rawFm.releasedAt ?? rawFm.released_at;
  const releaseCandidate =
    task?.release ??
    task?.targetRelease ??
    task?.milestone ??
    rawFm.release ??
    rawFm.targetrelease ??
    rawFm.targetRelease ??
    rawFm.target_release ??
    rawFm.milestone;

  // 1. Direct version in releasedAt (e.g. releasedAt: "v1.15.0")
  if (typeof releasedAtRaw === 'string' && SEMVER_LIKE_RE.test(releasedAtRaw.trim())) {
    return normalizeReleaseFolderName(releasedAtRaw);
  }

  // 2. ISO/truthy releasedAt paired with release/targetRelease/milestone
  if (releasedAtRaw && typeof releaseCandidate === 'string' && releaseCandidate.trim()) {
    return normalizeReleaseFolderName(releaseCandidate);
  }

  // 3. Released item in backlog/releases.json
  const fromReleasesJson = releasedByCode.get(taskId.toUpperCase());
  if (fromReleasesJson) {
    return fromReleasesJson;
  }

  // 4. Explicit --release filter matching done task's release/milestone
  if (requestedReleaseFolder && typeof releaseCandidate === 'string' && releaseCandidate.trim()) {
    const candidateFolder = normalizeReleaseFolderName(releaseCandidate);
    if (candidateFolder === requestedReleaseFolder) {
      return candidateFolder;
    }
  }

  return null;
}

/**
 * Archives closed tasks from `backlog/tasks/` into `backlog/archive/<version>/`
 * (or `backlog/archive/dismissed/` when `includeDismissed: true`).
 */
export function archiveTasks(
  project: ProjectMeta,
  options: ArchiveTasksOptions = {}
): ArchiveTasksResult {
  const dryRun = options.dryRun === true;
  const includeDismissed = options.includeDismissed === true;

  const result: ArchiveTasksResult = {
    ok: true,
    dryRun,
    archivedCount: 0,
    dismissedCount: 0,
    skippedCount: 0,
    moved: [],
    skipped: [],
  };

  if (!isBacklogMdProject(project) || !project.repoPath) {
    return result;
  }

  let requestedReleaseFolder: string | null = null;
  if (options.release !== undefined && options.release !== '') {
    requestedReleaseFolder = normalizeReleaseFolderName(options.release);
    if (!requestedReleaseFolder) {
      throw new Error(`[Validation] Invalid release version for archive: "${options.release}"`);
    }
  }

  const backlogRoot = path.resolve(project.repoPath, project.backlogDir || 'backlog');
  const tasksDir = getProjectTasksDir(project);
  const archiveDir = getProjectArchiveDir(project);
  if (!fs.existsSync(tasksDir)) {
    return result;
  }

  const releasedByCode = buildReleasedCodeMap(project);
  const files = fs.readdirSync(tasksDir)
    .filter(f => f.endsWith('.md'))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  for (const file of files) {
    const srcPath = assertWithinRoot(backlogRoot, path.join(tasksDir, file));
    let raw: string;
    try {
      raw = fs.readFileSync(srcPath, 'utf8');
    } catch {
      continue;
    }

    const fallbackId = file.split(' - ')[0] || file.replace(/\.md$/, '');
    const parsed = parseBacklogMd(raw, fallbackId);
    const taskId = parsed.id || fallbackId;
    const rawFm = parsed.rawExtraFrontmatter || {};
    const isDeletedRaw = parsed.isDeleted !== undefined ? parsed.isDeleted : (rawFm.isdeleted ?? rawFm.isDeleted);
    if (isDeletedRaw === true || isDeletedRaw === 'true') {
      continue;
    }

    const status = normalizeStatus(parsed.status);
    let targetSubdir: string | null = null;
    let resolvedRelease: string | undefined;

    if (status === 'done') {
      const releaseFolder = resolveTaskReleaseFolder(parsed, taskId, releasedByCode, requestedReleaseFolder);
      if (!releaseFolder) continue;
      if (requestedReleaseFolder && releaseFolder !== requestedReleaseFolder) continue;
      targetSubdir = releaseFolder;
      resolvedRelease = releaseFolder;
    } else if (includeDismissed && (status === 'dismissed' || status === 'cancelled')) {
      targetSubdir = 'dismissed';
    } else {
      continue;
    }

    const destPath = assertWithinRoot(backlogRoot, path.join(archiveDir, targetSubdir, file));
    if (fs.existsSync(destPath)) {
      result.skippedCount++;
      result.skipped.push({ id: taskId, reason: 'destination_exists' });
      continue;
    }

    const relFrom = path.relative(project.repoPath, srcPath).replace(/\\/g, '/');
    const relTo = path.relative(project.repoPath, destPath).replace(/\\/g, '/');

    if (!dryRun) {
      moveFileSafe(srcPath, destPath);
      invalidateTaskCache(srcPath);
    }

    result.moved.push({
      id: taskId,
      status,
      ...(resolvedRelease ? { release: resolvedRelease } : {}),
      from: relFrom,
      to: relTo,
    });

    if (targetSubdir === 'dismissed') {
      result.dismissedCount++;
    } else {
      result.archivedCount++;
    }
  }

  return result;
}
