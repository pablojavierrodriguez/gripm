/**
 * server/routes/evidence.ts
 *
 * REST API routes for verifiable task evidence (DEV-401) and structured review actions (DEV-402):
 *  - GET  /api/tasks/:id/evidence     Returns live git/worktree/claimedBy + cached gate runs
 *  - POST /api/tasks/:id/evidence/run Runs a verifiable gate safely and persists result
 *  - POST /api/tasks/:id/review       Submits Approve (-> ready) or Request Changes (-> doing)
 */

import path from 'node:path';
import type { ProjectMeta } from '../types.ts';
import { getBody, sendJson } from '../middleware/security.ts';
import { BacklogService, ConflictError } from '../services/backlogService.ts';
import { broadcastSse } from '../sse/sseManager.ts';
import {
  EvidenceValidationError,
  getTaskEvidence,
  isEvidenceGateName,
  runEvidenceGate
} from '../services/evidenceService.ts';
import {
  ReviewValidationError,
  submitTaskReview
} from '../services/reviewService.ts';
import {
  AcCheckValidationError,
  runAcCheck
} from '../services/acCheckRunner.ts';

const GET_EVIDENCE_RE = /^\/api\/tasks\/([^/]+)\/evidence$/;
const RUN_EVIDENCE_RE = /^\/api\/tasks\/([^/]+)\/evidence\/run$/;
const RUN_AC_CHECK_RE = /^\/api\/tasks\/([^/]+)\/ac\/(\d+)\/run$/;
const REVIEW_TASK_RE = /^\/api\/tasks\/([^/]+)\/review$/;

interface ResolvedTaskContext {
  project: ProjectMeta;
  repoPath: string;
  claimedBy: string | null;
}

function resolveTaskContext(
  taskId: string,
  explicitProjectId: string | null,
  activeProject: ProjectMeta | null,
  registry: { projects?: ProjectMeta[]; activeProjectId?: string } | null
): ResolvedTaskContext | null {
  const projects = registry?.projects || [];
  const candidateProjects: ProjectMeta[] = explicitProjectId
    ? projects.filter((p) => p.id === explicitProjectId)
    : ([
        activeProject,
        ...projects.filter((p) => !activeProject || p.id !== activeProject.id)
      ].filter(Boolean) as ProjectMeta[]);

  for (const project of candidateProjects) {
    if (!project.repoPath) continue;
    try {
      const lookup = BacklogService.getTask(project, taskId);
      const task = lookup?.found ? lookup.task : null;
      if (task) {
        const claimedBy =
          typeof task.claimedBy === 'string' && task.claimedBy.trim()
            ? task.claimedBy.trim()
            : typeof task._raw?.claimedBy === 'string' && task._raw.claimedBy.trim()
              ? task._raw.claimedBy.trim()
              : null;
        return {
          project,
          repoPath: path.resolve(project.repoPath),
          claimedBy
        };
      }
    } catch {}
  }

  const fallbackProject = candidateProjects[0] || activeProject || projects[0] || null;
  if (fallbackProject?.repoPath) {
    return {
      project: fallbackProject,
      repoPath: path.resolve(fallbackProject.repoPath),
      claimedBy: null
    };
  }

  const envRepo = process.env.GRIPM_TARGET_REPO;
  if (envRepo) {
    return {
      project: {
        id: explicitProjectId || 'default',
        name: 'Default Project',
        codePrefix: 'DEV',
        repoPath: path.resolve(envRepo),
        storageType: 'markdown',
        backlogDir: 'backlog',
        createdAt: new Date().toISOString()
      },
      repoPath: path.resolve(envRepo),
      claimedBy: null
    };
  }

  return null;
}

export async function handleEvidenceRoutes(
  req: any,
  res: any,
  pathname: string,
  activeProject: ProjectMeta | null,
  registry: { projects?: ProjectMeta[]; activeProjectId?: string } | null
): Promise<boolean> {
  const method = (req.method || 'GET').toUpperCase();
  const urlObj = new URL(req.url || pathname, 'http://localhost');

  const getMatch = pathname.match(GET_EVIDENCE_RE);
  if (getMatch) {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      return true;
    }

    const taskId = decodeURIComponent(getMatch[1]);
    const projectId = urlObj.searchParams.get('projectId');
    const ctx = resolveTaskContext(taskId, projectId, activeProject, registry);
    if (!ctx) {
      sendJson(res, 404, { ok: false, error: 'No active project repository found' });
      return true;
    }

    try {
      const evidence = getTaskEvidence(ctx.repoPath, taskId, ctx.claimedBy);
      sendJson(res, 200, { ok: true, evidence });
      return true;
    } catch (err: unknown) {
      if (err instanceof EvidenceValidationError) {
        sendJson(res, err.statusCode, { ok: false, error: err.message });
        return true;
      }
      const message = err instanceof Error ? err.message : 'Failed to collect task evidence';
      sendJson(res, 500, { ok: false, error: message });
      return true;
    }
  }

  const runMatch = pathname.match(RUN_EVIDENCE_RE);
  if (runMatch) {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      return true;
    }

    const taskId = decodeURIComponent(runMatch[1]);
    let body: Record<string, unknown> = {};
    try {
      body = (await getBody(req, res)) || {};
    } catch (bodyErr: any) {
      if (bodyErr?.statusCode === 413) return true;
      sendJson(res, 400, { ok: false, error: 'Invalid JSON request body' });
      return true;
    }

    if (!isEvidenceGateName(body.gate)) {
      sendJson(res, 400, {
        ok: false,
        error: "Invalid or missing 'gate'. Expected one of: verifyCommand, gate-qa, audit-ux, check-loc."
      });
      return true;
    }

    const projectId =
      typeof body.projectId === 'string'
        ? body.projectId
        : urlObj.searchParams.get('projectId');
    const ctx = resolveTaskContext(taskId, projectId, activeProject, registry);
    if (!ctx) {
      sendJson(res, 404, { ok: false, error: 'No active project repository found' });
      return true;
    }

    try {
      const verifyCommand = typeof body.verifyCommand === 'string' ? body.verifyCommand : undefined;
      const result = await runEvidenceGate(ctx.repoPath, taskId, {
        gate: body.gate,
        verifyCommand,
        claimedBy: ctx.claimedBy
      });
      sendJson(res, 200, { ok: true, run: result.run, evidence: result.evidence });
      return true;
    } catch (err: unknown) {
      if (err instanceof EvidenceValidationError) {
        sendJson(res, err.statusCode, { ok: false, error: err.message });
        return true;
      }
      const message = err instanceof Error ? err.message : 'Failed to execute evidence gate';
      sendJson(res, 500, { ok: false, error: message });
      return true;
    }
  }

  const acCheckMatch = pathname.match(RUN_AC_CHECK_RE);
  if (acCheckMatch) {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      return true;
    }

    const taskId = decodeURIComponent(acCheckMatch[1]);
    const acIndex = Number.parseInt(acCheckMatch[2], 10);
    let body: Record<string, unknown> = {};
    try {
      body = (await getBody(req, res)) || {};
    } catch (bodyErr: any) {
      if (bodyErr?.statusCode === 413) return true;
      sendJson(res, 400, { ok: false, error: 'Invalid JSON request body' });
      return true;
    }

    const projectId =
      typeof body.projectId === 'string'
        ? body.projectId
        : urlObj.searchParams.get('projectId');
    const ctx = resolveTaskContext(taskId, projectId, activeProject, registry);
    if (!ctx) {
      sendJson(res, 404, { ok: false, error: 'No active project repository found' });
      return true;
    }

    try {
      const autoCheck = body.autoCheck === true;
      const result = await runAcCheck(ctx.project, taskId, acIndex, { autoCheck });
      if (autoCheck && result.acChecked) {
        broadcastSse('backlog_changed', {
          projectId: ctx.project.id,
          taskId,
          action: 'ac_check_passed',
          acIndex
        });
      }
      sendJson(res, 200, { ok: true, data: result });
      return true;
    } catch (err: unknown) {
      if (err instanceof AcCheckValidationError) {
        sendJson(res, err.statusCode, {
          ok: false,
          valid: false,
          rejected: err.rejected,
          error: err.message,
          ...(err.run ? { run: err.run } : {})
        });
        return true;
      }
      if (err instanceof EvidenceValidationError) {
        sendJson(res, err.statusCode, { ok: false, error: err.message });
        return true;
      }
      const message = err instanceof Error ? err.message : 'Failed to execute AC check';
      sendJson(res, 500, { ok: false, error: message });
      return true;
    }
  }

  const reviewMatch = pathname.match(REVIEW_TASK_RE);
  if (reviewMatch) {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      return true;
    }

    const taskId = decodeURIComponent(reviewMatch[1]);
    let body: Record<string, unknown> = {};
    try {
      body = (await getBody(req, res)) || {};
    } catch (bodyErr: any) {
      if (bodyErr?.statusCode === 413) return true;
      sendJson(res, 400, { ok: false, error: 'Invalid JSON request body' });
      return true;
    }

    const projectId =
      typeof body.projectId === 'string'
        ? body.projectId
        : urlObj.searchParams.get('projectId');
    const ctx = resolveTaskContext(taskId, projectId, activeProject, registry);
    if (!ctx) {
      sendJson(res, 404, { ok: false, error: 'No active project repository found' });
      return true;
    }

    try {
      const result = submitTaskReview(ctx.project, taskId, {
        decision: body.decision,
        comment: body.comment,
        reviewer: body.reviewer,
        failedAcIndices: body.failedAcIndices,
        expectedMtime: body.expectedMtime,
        force: body.force
      });
      broadcastSse('backlog_changed', {
        projectId: ctx.project.id,
        taskId,
        action: 'task_reviewed',
        decision: result.entry.decision,
        status: result.task?.status
      });
      sendJson(res, 200, result);
      return true;
    } catch (err: unknown) {
      if (err instanceof ReviewValidationError) {
        sendJson(res, err.statusCode, { ok: false, error: err.message });
        return true;
      }
      if (err instanceof ConflictError) {
        sendJson(res, 409, {
          ok: false,
          conflict: true,
          error: err.message,
          currentMtime: err.currentMtime,
          currentItem: err.currentItem
        });
        return true;
      }
      const message = err instanceof Error ? err.message : 'Failed to submit task review';
      if (message.includes('[MCP Gatekeeper')) {
        sendJson(res, 400, { ok: false, gatekeeperBlocked: true, error: message });
        return true;
      }
      sendJson(res, 500, { ok: false, error: message });
      return true;
    }
  }

  return false;
}
