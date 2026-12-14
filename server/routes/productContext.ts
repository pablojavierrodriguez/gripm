/**
 * server/routes/productContext.ts
 *
 * REST API routes for Living Product Context (DEV-404):
 *  - GET  /api/product-context                 Returns DOMAIN.md, invariants/rules, and ADRs
 *  - POST /api/product-context/scaffold-domain Creates DOMAIN.md from template if missing
 */

import path from 'node:path';
import type { ProjectMeta } from '../types.ts';
import { getBody, sendJson } from '../middleware/security.ts';
import {
  getProductContext,
  ProductContextError,
  scaffoldDomainMd
} from '../services/productContextService.ts';

function resolveContextProject(
  explicitProjectId: string | null,
  activeProject: ProjectMeta | null,
  registry: { projects?: ProjectMeta[]; activeProjectId?: string } | null
): { repoPath: string; projectName: string } | null {
  const projects = registry?.projects || [];
  const chosen = explicitProjectId
    ? projects.find((p) => p.id === explicitProjectId) || null
    : activeProject || projects.find((p) => p.id === registry?.activeProjectId) || projects[0] || null;

  if (chosen?.repoPath) {
    return {
      repoPath: path.resolve(chosen.repoPath),
      projectName: chosen.name || path.basename(chosen.repoPath)
    };
  }

  const envRepo = process.env.GRIPM_TARGET_REPO;
  if (envRepo) {
    const resolved = path.resolve(envRepo);
    return { repoPath: resolved, projectName: path.basename(resolved) };
  }

  return null;
}

export async function handleProductContextRoutes(
  req: any,
  res: any,
  pathname: string,
  activeProject: ProjectMeta | null,
  registry: { projects?: ProjectMeta[]; activeProjectId?: string } | null
): Promise<boolean> {
  const method = (req.method || 'GET').toUpperCase();
  const urlObj = new URL(req.url || pathname, 'http://localhost');

  if (pathname === '/api/product-context') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      return true;
    }

    const projectId = urlObj.searchParams.get('projectId');
    const resolved = resolveContextProject(projectId, activeProject, registry);
    if (!resolved) {
      sendJson(res, 404, { ok: false, error: 'Active project repository not found.' });
      return true;
    }

    const sectionParam = urlObj.searchParams.get('section');
    const section =
      sectionParam === 'domain' || sectionParam === 'invariants' || sectionParam === 'adrs'
        ? sectionParam
        : 'all';
    const query = urlObj.searchParams.get('query') || undefined;
    const includeContent = urlObj.searchParams.get('includeContent') !== 'false';

    try {
      const data = getProductContext(resolved.repoPath, {
        section,
        query,
        includeContent,
        projectName: resolved.projectName
      });
      sendJson(res, 200, { ok: true, data });
    } catch (err: any) {
      const status = err instanceof ProductContextError ? err.statusCode : 500;
      sendJson(res, status, { ok: false, error: err?.message || 'Failed to read product context.' });
    }
    return true;
  }

  if (pathname === '/api/product-context/scaffold-domain') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      return true;
    }

    let body: any = {};
    try {
      body = await getBody(req, res);
    } catch {
      return true;
    }

    const projectId = typeof body?.projectId === 'string' ? body.projectId : urlObj.searchParams.get('projectId');
    const resolved = resolveContextProject(projectId, activeProject, registry);
    if (!resolved) {
      sendJson(res, 404, { ok: false, error: 'Active project repository not found.' });
      return true;
    }

    try {
      const projectName = typeof body?.projectName === 'string' && body.projectName.trim()
        ? body.projectName.trim()
        : resolved.projectName;
      const result = scaffoldDomainMd(resolved.repoPath, projectName);
      sendJson(res, 201, result);
    } catch (err: any) {
      const status = err instanceof ProductContextError ? err.statusCode : 500;
      sendJson(res, status, { ok: false, error: err?.message || 'Failed to scaffold DOMAIN.md.' });
    }
    return true;
  }

  return false;
}
