/**
 * server/routes/githubBridge.ts
 *
 * REST API routes for lightweight local-first GitHub bridge (DEV-405):
 *  - GET  /api/github/status         Returns transport availability (gh | token | offline)
 *  - POST /api/github/import-issue   Imports a GitHub Issue into local draft task
 *  - GET  /api/tasks/:id/pr-summary  Builds verifiable Markdown PR evidence summary (works offline)
 *  - POST /api/tasks/:id/pr-comment  Publishes evidence summary comment to a GitHub PR
 */

import path from 'node:path';
import type { ProjectMeta } from '../types.ts';
import { getBody, sendJson } from '../middleware/security.ts';
import { broadcastSse } from '../sse/sseManager.ts';
import {
  detectGithubTransport,
  getPrEvidenceSummary,
  GithubBridgeError,
  importGithubIssueToTask,
  publishEvidenceToPr
} from '../services/githubBridgeService.ts';

const PR_SUMMARY_RE = /^\/api\/tasks\/([^/]+)\/pr-summary$/;
const PR_COMMENT_RE = /^\/api\/tasks\/([^/]+)\/pr-comment$/;

function resolveTargetProject(
  explicitProjectId: string | null,
  activeProject: ProjectMeta | null,
  registry: { projects?: ProjectMeta[]; activeProjectId?: string } | null
): ProjectMeta | null {
  const projects = registry?.projects || [];
  const chosen = explicitProjectId
    ? projects.find((p) => p.id === explicitProjectId) || null
    : activeProject || projects.find((p) => p.id === registry?.activeProjectId) || projects[0] || null;
  if (chosen?.repoPath) return chosen;

  const envRepo = process.env.GRIPM_TARGET_REPO;
  if (envRepo) {
    return {
      id: explicitProjectId || 'default',
      name: path.basename(envRepo),
      codePrefix: 'DEV',
      repoPath: path.resolve(envRepo),
      storageType: 'markdown',
      backlogDir: 'backlog',
      createdAt: new Date().toISOString()
    };
  }
  return null;
}

export async function handleGithubBridgeRoutes(
  req: any,
  res: any,
  pathname: string,
  activeProject: ProjectMeta | null,
  registry: { projects?: ProjectMeta[]; activeProjectId?: string } | null
): Promise<boolean> {
  const method = (req.method || 'GET').toUpperCase();
  const urlObj = new URL(req.url || pathname, 'http://localhost');

  if (pathname === '/api/github/status') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      return true;
    }
    const project = resolveTargetProject(urlObj.searchParams.get('projectId'), activeProject, registry);
    if (!project?.repoPath) {
      sendJson(res, 404, { ok: false, error: 'Active project repository not found.' });
      return true;
    }
    const status = detectGithubTransport(path.resolve(project.repoPath));
    sendJson(res, 200, { ok: true, data: status });
    return true;
  }

  if (pathname === '/api/github/import-issue') {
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
    const project = resolveTargetProject(
      typeof body?.projectId === 'string' ? body.projectId : urlObj.searchParams.get('projectId'),
      activeProject,
      registry
    );
    if (!project) {
      sendJson(res, 404, { ok: false, error: 'Active project repository not found.' });
      return true;
    }
    try {
      const result = await importGithubIssueToTask(project, String(body?.issueRef || ''), {
        repoOverride: typeof body?.repo === 'string' ? body.repo : undefined,
        priority: body?.priority
      });
      broadcastSse('backlog_changed', { projectId: project.id, timestamp: Date.now() });
      sendJson(res, 201, result);
    } catch (err: any) {
      const status = err instanceof GithubBridgeError ? err.statusCode : 500;
      sendJson(res, status, { ok: false, error: err?.message || 'Failed to import GitHub issue.' });
    }
    return true;
  }

  const summaryMatch = pathname.match(PR_SUMMARY_RE);
  if (summaryMatch) {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      return true;
    }
    const taskId = decodeURIComponent(summaryMatch[1]);
    const project = resolveTargetProject(urlObj.searchParams.get('projectId'), activeProject, registry);
    if (!project) {
      sendJson(res, 404, { ok: false, error: 'Active project repository not found.' });
      return true;
    }
    try {
      const data = getPrEvidenceSummary(project, taskId);
      sendJson(res, 200, { ok: true, data });
    } catch (err: any) {
      const status = err instanceof GithubBridgeError ? err.statusCode : 500;
      sendJson(res, status, { ok: false, error: err?.message || 'Failed to build PR evidence summary.' });
    }
    return true;
  }

  const commentMatch = pathname.match(PR_COMMENT_RE);
  if (commentMatch) {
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
    const taskId = decodeURIComponent(commentMatch[1]);
    const project = resolveTargetProject(
      typeof body?.projectId === 'string' ? body.projectId : urlObj.searchParams.get('projectId'),
      activeProject,
      registry
    );
    if (!project) {
      sendJson(res, 404, { ok: false, error: 'Active project repository not found.' });
      return true;
    }
    try {
      const result = await publishEvidenceToPr(project, taskId, String(body?.prRef || ''), {
        repoOverride: typeof body?.repo === 'string' ? body.repo : undefined
      });
      sendJson(res, 200, result);
    } catch (err: any) {
      const status = err instanceof GithubBridgeError ? err.statusCode : 500;
      sendJson(res, status, { ok: false, error: err?.message || 'Failed to publish PR evidence comment.' });
    }
    return true;
  }

  return false;
}
