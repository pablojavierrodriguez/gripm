/**
 * server/routes/projectsRoutes.ts
 *
 * REST API routes for Project management, File System browsing, and Importers.
 * Handles:
 *  - /api/projects and /api/projects/*
 *  - /api/fs/browse
 *  - /api/import and /api/import/legacy-md
 */

import fs from 'node:fs';
import path from 'node:path';
import type { ProjectMeta } from '../types.ts';
import {
  saveRegistry,
  readProjectConfig,
  detectProjectStorage
} from '../services/registry.ts';
import {
  readProjectBacklog
} from '../services/storage.ts';
import { BacklogService } from '../services/backlogService.ts';
import { isAllowedBrowsePath } from '../services/fsExplorer.ts';
import { atomicWriteFileSync } from '../services/atomicWrite.ts';
import { getBody, sendJson } from '../middleware/security.ts';
import {
  handleLegacyMdImport,
  handleFsBrowse,
  handleDocsImport
} from './projectsImportBrowseRoutes.ts';

export function getVisibleProjects(projects: ProjectMeta[], activeProject?: ProjectMeta | null): ProjectMeta[] {
  return projects.filter(p => {
    if (p.isDemo || p.id === 'demo') return true;
    if (activeProject && (p.id === activeProject.id || (p.repoPath && activeProject.repoPath && path.resolve(p.repoPath) === path.resolve(activeProject.repoPath)))) {
      return true;
    }
    if (p.repoPath) {
      const cfg = readProjectConfig(p);
      if (cfg?.mode === 'single') return false;
    }
    return true;
  });
}

export async function handleProjectsRoutes(
  req: any,
  res: any,
  pathname: string,
  _url: string,
  searchParams: URLSearchParams,
  activeProject: ProjectMeta | undefined,
  registry: any,
  isSingleMode: boolean
): Promise<boolean> {
  // POST /api/import/legacy-md (DEV-018)
  if (req.method === 'POST' && pathname === '/api/import/legacy-md') {
    return handleLegacyMdImport(req, res, registry);
  }

  // POST /api/projects
  if (req.method === 'POST' && pathname === '/api/projects') {
    const body = await getBody(req, res);
    const now = new Date().toISOString();

    const id = (body.id || body.codePrefix || body.name || `proj-${Date.now()}`).toLowerCase().replace(/[^a-z0-9_-]/g, '-');

    let storageType = body.storageType;
    let backlogDir = body.backlogDir || 'backlog';

    if (body.backlogDir) {
      const normBacklog = path.normalize(body.backlogDir);
      if (path.isAbsolute(normBacklog) || normBacklog.startsWith('..') || normBacklog.includes(`..${path.sep}`)) {
        sendJson(res, 400, { ok: false, error: 'Invalid backlogDir: must be a relative directory inside the repository' });
        return true;
      }
    }

    const normalizedRepoPath = body.repoPath ? path.normalize(body.repoPath.trim()) : undefined;
    if (normalizedRepoPath && !isAllowedBrowsePath(normalizedRepoPath)) {
      sendJson(res, 403, { error: 'Forbidden: repoPath is outside allowed roots' });
      return true;
    }
    if (!storageType && normalizedRepoPath) {
      const detected = detectProjectStorage(normalizedRepoPath);
      storageType = detected.storageType;
      backlogDir = detected.backlogDir;
    }

    const newProject: ProjectMeta = {
      id,
      name: body.name || 'Nuevo Proyecto',
      codePrefix: (body.codePrefix || 'PRJ').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'PRJ',
      repoPath: normalizedRepoPath,
      ...(body.isDemo ? { isDemo: true } : {}),
      storageType: storageType || 'json',
      backlogDir,
      createdAt: now
    };

    registry.projects.push(newProject);
    saveRegistry(registry);

    if (newProject.repoPath) {
      readProjectBacklog(newProject);
    }

    sendJson(res, 201, { ok: true, project: newProject });
    return true;
  }

  // POST /api/projects/restore-demo
  if (req.method === 'POST' && pathname === '/api/projects/restore-demo') {
    const hasDemo = registry.projects.some((p: any) => p.id === 'demo');
    if (!hasDemo) {
      registry.projects.push({
        id: 'demo',
        name: 'Proyecto Demo (Tour)',
        codePrefix: 'DEMO',
        description: 'Proyecto de demostración de gripm. Puedes explorarlo o eliminarlo en cualquier momento.',
        isDemo: true,
        storageType: 'json',
        createdAt: new Date().toISOString()
      });
    }
    registry.activeProjectId = 'demo';
    saveRegistry(registry);
    const visible = isSingleMode ? (activeProject ? [activeProject] : []) : getVisibleProjects(registry.projects, activeProject);
    sendJson(res, 200, { ok: true, projects: visible, activeProjectId: 'demo' });
    return true;
  }

  // POST /api/projects/detect-path
  if (req.method === 'POST' && pathname === '/api/projects/detect-path') {
    const body = await getBody(req, res);
    const inputPath = body.repoPath ? path.normalize(body.repoPath.trim()) : '';
    if (!inputPath) {
      sendJson(res, 400, { error: 'repoPath required' });
      return true;
    }
    if (!isAllowedBrowsePath(inputPath)) {
      sendJson(res, 403, { error: 'Forbidden: repoPath is outside allowed roots' });
      return true;
    }
    const exists = fs.existsSync(inputPath);
    const isGit = exists && fs.existsSync(path.join(inputPath, '.git'));
    const detection = detectProjectStorage(inputPath);
    sendJson(res, 200, {
      ok: true,
      exists,
      isGit,
      normalizedPath: inputPath,
      ...detection
    });
    return true;
  }

  // DELETE /api/projects/:id (Unlink project from gripm)
  if (req.method === 'DELETE' && pathname.startsWith('/api/projects/')) {
    const id = decodeURIComponent(pathname.replace('/api/projects/', ''));
    const initialLen = registry.projects.length;
    registry.projects = registry.projects.filter((p: any) => p.id !== id);

    if (registry.projects.length === initialLen) {
      sendJson(res, 404, { error: 'Project not found in registry' });
      return true;
    }

    if (registry.activeProjectId === id) {
      registry.activeProjectId = registry.projects[0]?.id || '';
    }

    saveRegistry(registry);
    const visible = isSingleMode ? (activeProject ? [activeProject] : []) : getVisibleProjects(registry.projects, activeProject);
    sendJson(res, 200, { ok: true, id, remainingProjects: visible });
    return true;
  }

  // POST /api/projects/active
  if (req.method === 'POST' && pathname === '/api/projects/active') {
    const body = await getBody(req, res);
    const { projectId } = body || {};
    if (isSingleMode) {
      sendJson(res, 200, { ok: true, activeProjectId: activeProject?.id, singleProject: true });
      return true;
    }
    const visibleProjects = getVisibleProjects(registry.projects, activeProject);
    if (projectId && visibleProjects.some(p => p.id === projectId)) {
      registry.activeProjectId = projectId;
      saveRegistry(registry);
      sendJson(res, 200, { ok: true, activeProjectId: projectId });
      return true;
    }
    sendJson(res, 400, { error: 'Invalid or missing projectId' });
    return true;
  }

  // GET /api/fs/browse?dir=...
  if (req.method === 'GET' && (pathname === '/api/fs/browse' || pathname.startsWith('/api/fs/browse'))) {
    return handleFsBrowse(res, searchParams);
  }

  // POST /api/projects/:id/detect-storage
  if (req.method === 'POST' && /^\/api\/projects\/[^/]+\/detect-storage$/.test(pathname)) {
    const id = decodeURIComponent(pathname.match(/^\/api\/projects\/([^/]+)\/detect-storage$/)![1]);
    const p = registry.projects.find((proj: any) => proj.id === id);
    if (!p) {
      sendJson(res, 404, { error: 'Project not found' });
      return true;
    }
    const detection = detectProjectStorage(p.repoPath);
    sendJson(res, 200, { ok: true, ...detection });
    return true;
  }

  // POST /api/projects/:id/convert-to-md
  if (req.method === 'POST' && /^\/api\/projects\/[^/]+\/convert-to-md$/.test(pathname)) {
    const id = decodeURIComponent(pathname.match(/^\/api\/projects\/([^/]+)\/convert-to-md$/)![1]);
    const project = registry.projects.find((proj: any) => proj.id === id);
    if (!project || !project.repoPath) {
      sendJson(res, 400, { error: 'Project not found or lacks repoPath' });
      return true;
    }

    const currentBacklog = readProjectBacklog(project);
    const tasksDir = path.join(project.repoPath, 'backlog/tasks');
    if (!fs.existsSync(tasksDir)) {
      fs.mkdirSync(tasksDir, { recursive: true });
    }

    let converted = 0;
    for (const item of currentBacklog.items) {
      BacklogService.saveTask({ ...project, storageType: 'markdown', backlogDir: 'backlog' }, item);
      converted++;
    }

    project.storageType = 'markdown';
    project.backlogDir = 'backlog';
    saveRegistry(registry);

    sendJson(res, 200, {
      ok: true,
      message: `Convertidos ${converted} items a Backlog.md en ${tasksDir}`,
      convertedCount: converted,
      tasksDir
    });
    return true;
  }

  // POST /api/projects/:id/convert-to-json
  if (req.method === 'POST' && /^\/api\/projects\/[^/]+\/convert-to-json$/.test(pathname)) {
    const id = decodeURIComponent(pathname.match(/^\/api\/projects\/([^/]+)\/convert-to-json$/)![1]);
    const project = registry.projects.find((proj: any) => proj.id === id);
    if (!project || !project.repoPath) {
      sendJson(res, 400, { error: 'Project not found or lacks repoPath' });
      return true;
    }

    const currentBacklog = readProjectBacklog(project);
    const jsonPath = path.join(project.repoPath, '.gripm/backlog.json');
    const gripmDir = path.dirname(jsonPath);
    if (!fs.existsSync(gripmDir)) {
      fs.mkdirSync(gripmDir, { recursive: true });
    }

    atomicWriteFileSync(jsonPath, JSON.stringify(currentBacklog, null, 2), 'utf8');

    project.storageType = 'json';
    saveRegistry(registry);

    sendJson(res, 200, {
      ok: true,
      message: `Unificadas ${currentBacklog.items.length} tareas en ${jsonPath}`,
      savedPath: jsonPath
    });
    return true;
  }

  // GET /api/projects/:id/export-json
  if (req.method === 'GET' && /^\/api\/projects\/[^/]+\/export-json$/.test(pathname)) {
    const id = decodeURIComponent(pathname.match(/^\/api\/projects\/([^/]+)\/export-json$/)![1]);
    const project = registry.projects.find((proj: any) => proj.id === id);
    if (!project) {
      sendJson(res, 404, { error: 'Project not found' });
      return true;
    }

    const backlog = readProjectBacklog(project);
    sendJson(res, 200, {
      ok: true,
      project,
      data: backlog
    });
    return true;
  }

  // GET /api/projects/:id/export-monolithic-md
  if (req.method === 'GET' && /^\/api\/projects\/[^/]+\/export-monolithic-md$/.test(pathname)) {
    const id = decodeURIComponent(pathname.match(/^\/api\/projects\/([^/]+)\/export-monolithic-md$/)![1]);
    const project = registry.projects.find((proj: any) => proj.id === id);
    if (!project) {
      sendJson(res, 404, { error: 'Project not found' });
      return true;
    }

    const result = BacklogService.exportBacklogMd(project, { save: false });
    sendJson(res, 200, {
      ok: true,
      content: result.content
    });
    return true;
  }

  // POST /api/projects/:id/export-monolithic-md
  if (req.method === 'POST' && /^\/api\/projects\/[^/]+\/export-monolithic-md$/.test(pathname)) {
    const id = decodeURIComponent(pathname.match(/^\/api\/projects\/([^/]+)\/export-monolithic-md$/)![1]);
    const project = registry.projects.find((proj: any) => proj.id === id);
    if (!project) {
      sendJson(res, 404, { error: 'Project not found' });
      return true;
    }
    if (!project.repoPath) {
      sendJson(res, 400, { error: 'Project lacks repoPath' });
      return true;
    }

    await getBody(req, res).catch(() => ({}));
    const result = BacklogService.exportBacklogMd(project, { save: true });

    sendJson(res, 200, {
      ok: true,
      content: result.content,
      savedPath: result.savedPath
    });
    return true;
  }

  // POST /api/import (DEV-012)
  if (req.method === 'POST' && pathname === '/api/import') {
    return handleDocsImport(req, res, registry);
  }

  return false;
}
