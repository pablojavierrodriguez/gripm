/**
 * server/routes/projectsImportBrowseRoutes.ts
 *
 * Extracted handlers for File System browsing and Project Importers:
 *  - POST /api/import/legacy-md
 *  - GET /api/fs/browse
 *  - POST /api/import
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  getProjectDocsPath,
  isBacklogMdProject
} from '../services/registry.ts';
import {
  readProjectBacklog,
  writeProjectBacklog
} from '../services/storage.ts';
import { BacklogService } from '../services/backlogService.ts';
import { isAllowedBrowsePath, getSafeInitialBrowseDir } from '../services/fsExplorer.ts';
import { atomicWriteFileSync } from '../services/atomicWrite.ts';
import { broadcastSse } from '../sse/sseManager.ts';
import { getBody, sendJson } from '../middleware/security.ts';
import { runMigration } from '../../scripts/import-docs.js';
import { normalizePriority } from '../../scripts/backlogMdParser.ts';
import { parseLegacyMarkdown, type ParsedLegacyItem } from '../../src/utils/legacyParser.ts';

export async function handleLegacyMdImport(req: any, res: any, registry: any): Promise<boolean> {
  const body = await getBody(req, res);
  const projectId = body.projectId || registry.projects[0]?.id;
  const project = registry.projects.find((p: any) => p.id === projectId);
  if (!project) {
    sendJson(res, 404, { error: 'Proyecto no encontrado' });
    return true;
  }

  let itemsToImport: ParsedLegacyItem[] = [];
  if (Array.isArray(body.items) && body.items.length > 0) {
    itemsToImport = body.items.filter((it: any) => it.selected !== false);
  } else if (body.content) {
    itemsToImport = parseLegacyMarkdown(body.content, body.defaultMilestone);
  }

  if (itemsToImport.length === 0) {
    sendJson(res, 400, { error: 'No se encontraron tareas seleccionadas para importar' });
    return true;
  }

  const currentBacklog = readProjectBacklog(project);
  const prefix = (project.codePrefix || 'ITEM').toUpperCase();

  let maxNum = 0;
  const prefixWithDash = `${prefix}-`;
  for (const item of currentBacklog.items) {
    const code = String(item.code || item.id || '');
    if (code.toUpperCase().startsWith(prefixWithDash)) {
      const match = /^(\d+)/.exec(code.slice(prefixWithDash.length));
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    }
  }

  const now = new Date().toISOString();
  const createdItems: any[] = [];
  let order = currentBacklog.items.length + 1;

  for (const it of itemsToImport) {
    maxNum++;
    const itemCode = `${prefix}-${String(maxNum).padStart(3, '0')}`;
    const newItem = {
      id: itemCode,
      code: itemCode,
      projectId: project.id,
      title: it.title || 'Sin título',
      description: it.description || '',
      status: it.status || 'draft',
      type: it.type || 'feature',
      priority: normalizePriority(it.priority || 'p2'),
      module: it.module || undefined,
      sprint: it.sprint || it.targetSprint || (it.milestone?.toLowerCase().includes('sprint') ? it.milestone : undefined),
      release: it.release || it.targetRelease || (it.milestone && !it.milestone.toLowerCase().includes('sprint') ? it.milestone : undefined),
      targetSprint: it.sprint || it.targetSprint || it.milestone || undefined,
      targetRelease: it.release || it.targetRelease || undefined,
      milestone: it.milestone || undefined,
      order: order++,
      createdAt: now,
      updatedAt: now,
      completedAt: it.status === 'done' ? now : undefined
    };

    if (isBacklogMdProject(project)) {
      BacklogService.saveTask(project, newItem);
    } else {
      currentBacklog.items.push(newItem);
    }
    createdItems.push(newItem);
  }

  if (!isBacklogMdProject(project)) {
    writeProjectBacklog(project, currentBacklog);
  }

  broadcastSse('backlog_changed', {
    projectId: project.id,
    action: 'imported',
    count: createdItems.length,
    timestamp: Date.now()
  });

  sendJson(res, 200, {
    ok: true,
    importedCount: createdItems.length,
    items: createdItems
  });
  return true;
}

export function handleFsBrowse(res: any, searchParams: URLSearchParams): boolean {
  const rawDir = searchParams.get('dir') || '';
  let targetDir = rawDir.trim();

  if (!targetDir) {
    targetDir = getSafeInitialBrowseDir();
  } else {
    targetDir = path.resolve(path.normalize(targetDir));
    if (!isAllowedBrowsePath(targetDir)) {
      sendJson(res, 403, { error: 'Forbidden: Path is outside allowed roots' });
      return true;
    }
  }

  try {
    if (!fs.existsSync(targetDir)) {
      targetDir = getSafeInitialBrowseDir();
    }

    const stat = fs.statSync(targetDir);
    if (!stat.isDirectory()) {
      targetDir = path.dirname(targetDir);
    }

    if (!isAllowedBrowsePath(targetDir)) {
      sendJson(res, 403, { error: 'Forbidden: Path is outside allowed roots' });
      return true;
    }

    const parent = path.dirname(targetDir);
    const parentPath = (parent !== targetDir && isAllowedBrowsePath(parent)) ? parent : null;

    let entries: fs.Dirent[] = [];
    let dirWarning: string | undefined = undefined;

    try {
      entries = fs.readdirSync(targetDir, { withFileTypes: true });
    } catch (readErr: any) {
      console.warn(`[gripm FS] Cannot scan ${targetDir}: ${readErr.message}`);
      dirWarning = readErr.code === 'EPERM' || readErr.code === 'EACCES'
        ? `Permiso restringido por el sistema al explorar esta carpeta (${readErr.message}). Puedes escribir o pegar la ruta exacta manualmente.`
        : `No se pudieron leer subcarpetas: ${readErr.message}`;
    }

    const folders: Array<{ name: string; path: string; isGit: boolean; hasBacklog: boolean }> = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('.') && entry.name !== '.backlog') continue;
      if (['node_modules', 'dist', 'build', '.git', '$RECYCLE.BIN', 'System Volume Information'].includes(entry.name)) continue;

      const fullPath = path.join(targetDir, entry.name);
      let isGit = false;
      let hasBacklog = false;
      try {
        isGit = fs.existsSync(path.join(fullPath, '.git'));
        hasBacklog = fs.existsSync(path.join(fullPath, 'backlog')) || fs.existsSync(path.join(fullPath, '.backlog'));
      } catch {}

      folders.push({
        name: entry.name,
        path: fullPath,
        isGit,
        hasBacklog
      });
    }

    folders.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

    let isCurrentGit = false;
    let hasCurrentBacklog = false;
    let hasCurrentGripm = false;
    try {
      isCurrentGit = fs.existsSync(path.join(targetDir, '.git'));
      hasCurrentBacklog = fs.existsSync(path.join(targetDir, 'backlog')) || fs.existsSync(path.join(targetDir, '.backlog'));
      hasCurrentGripm = fs.existsSync(path.join(targetDir, '.gripm'));
    } catch {}

    sendJson(res, 200, {
      ok: true,
      currentPath: targetDir,
      parentPath,
      folders,
      isGit: isCurrentGit,
      hasBacklog: hasCurrentBacklog,
      hasGripm: hasCurrentGripm,
      warning: dirWarning
    });
    return true;
  } catch (browseErr: any) {
    const safeDir = getSafeInitialBrowseDir();
    const parent = path.dirname(safeDir);
    const parentPath = (parent !== safeDir && isAllowedBrowsePath(parent)) ? parent : null;
    sendJson(res, 200, {
      ok: true,
      currentPath: safeDir,
      parentPath,
      folders: [],
      warning: `No se pudo acceder a la ruta solicitada (${browseErr.message}). Se cargó una ruta segura.`
    });
    return true;
  }
}

export async function handleDocsImport(req: any, res: any, registry: any): Promise<boolean> {
  try {
    const body = await getBody(req, res).catch(() => ({}));
    const projectId = body.projectId || registry.activeProjectId || registry.projects[0]?.id;
    const targetProject = registry.projects.find((p: any) => p.id === projectId) || registry.projects[0];
    if (!targetProject) {
      sendJson(res, 404, { ok: false, error: 'Proyecto no encontrado' });
      return true;
    }

    const docsDir = body.docsPath || getProjectDocsPath(targetProject);
    if (body.docsPath && !isAllowedBrowsePath(body.docsPath)) {
      sendJson(res, 403, { ok: false, error: 'Forbidden: docsPath is outside allowed roots' });
      return true;
    }
    if (!docsDir || !fs.existsSync(docsDir)) {
      sendJson(res, 400, {
        ok: false,
        error: `El proyecto "${targetProject.name}" no tiene una carpeta de documentación vinculada (/docs) válida o existente.`
      });
      return true;
    }

    if (isBacklogMdProject(targetProject)) {
      const boardData: any = runMigration(docsDir, null, targetProject as any);
      let updatedCount = 0;
      for (const item of (boardData.items || [])) {
        item.projectId = targetProject.id;
        BacklogService.saveTask(targetProject, item);
        updatedCount++;
      }

      if (boardData.releases && boardData.releases.length > 0 && targetProject.repoPath) {
        const releasesPath = path.join(targetProject.repoPath, targetProject.backlogDir || 'backlog', 'releases.json');
        try {
          if (!fs.existsSync(path.dirname(releasesPath))) fs.mkdirSync(path.dirname(releasesPath), { recursive: true });
          atomicWriteFileSync(releasesPath, JSON.stringify(boardData.releases, null, 2), 'utf8');
        } catch (relErr: any) {
          console.warn('[gripm] Error saving releases during import:', relErr.message);
        }
      }

      sendJson(res, 200, {
        ok: true,
        projectId: targetProject.id,
        projectName: targetProject.name,
        importedCount: updatedCount,
        releasesCount: boardData.releases?.length || 0,
        storageType: 'markdown'
      });
      return true;
    } else {
      const targetFile = (await import('../services/registry.ts')).getProjectBacklogPath(targetProject);
      const boardData: any = runMigration(docsDir, targetFile, targetProject as any);
      sendJson(res, 200, {
        ok: true,
        projectId: targetProject.id,
        projectName: targetProject.name,
        importedCount: boardData.items?.length || 0,
        releasesCount: boardData.releases?.length || 0,
        storageType: 'json'
      });
      return true;
    }
  } catch (importErr: any) {
    console.error('[gripm API] Error in /api/import:', importErr);
    sendJson(res, 500, { ok: false, error: importErr.message });
    return true;
  }
}
