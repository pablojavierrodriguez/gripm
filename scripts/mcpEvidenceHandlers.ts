/**
 * scripts/mcpEvidenceHandlers.ts
 *
 * Phase 2 MCP tool handlers for verifiable evidence (DEV-401), structured review (DEV-402),
 * and executable acceptance criteria checks (DEV-403).
 */

import path from 'node:path';
import { BacklogService } from '../server/services/backlogService.ts';
import { getTaskEvidence } from '../server/services/evidenceService.ts';
import { ReviewValidationError, submitTaskReview } from '../server/services/reviewService.ts';
import { AcCheckValidationError, runAcCheck } from '../server/services/acCheckRunner.ts';
import {
  type ProjectMeta,
  type RegistryData,
  resolveTargetProject
} from './mcpWorkspaceResolver.ts';

const MCP_EVIDENCE_TOOL_NAMES = new Set([
  'gripm_get_task_evidence',
  'gripm_review_task',
  'gripm_run_ac_check'
]);

export function isMcpEvidenceTool(name: string): boolean {
  return MCP_EVIDENCE_TOOL_NAMES.has(name);
}

function resolveCandidateProjects(registry: RegistryData, args: any): ProjectMeta[] {
  if (args?.repoPath !== undefined) {
    return [resolveTargetProject(registry, args)].filter(Boolean) as ProjectMeta[];
  }
  if (args?.projectId) {
    return registry.projects.filter((p) => p.id === args.projectId);
  }
  return [
    registry.projects.find((p) => p.id === registry.activeProjectId),
    ...registry.projects.filter((p) => p.id !== registry.activeProjectId)
  ].filter(Boolean) as ProjectMeta[];
}

export async function handleMcpEvidenceToolCall(
  name: string,
  args: any,
  registry: RegistryData
): Promise<any> {
  if (name === 'gripm_get_task_evidence') {
    const taskId = typeof args?.taskId === 'string' ? args.taskId.trim() : '';
    if (!taskId) {
      throw new Error("[MCP Validation] Missing required parameter 'taskId'.");
    }

    const targetProject = resolveTargetProject(registry, args);
    const repoPath = args?.repoPath
      ? path.resolve(args.repoPath)
      : (targetProject?.repoPath ? path.resolve(targetProject.repoPath) : path.resolve(process.cwd()));

    let claimedBy: string | null = null;
    if (targetProject) {
      try {
        const lookup = BacklogService.getTask(targetProject as any, taskId);
        const task = lookup?.found ? lookup.task : null;
        if (task?.claimedBy && typeof task.claimedBy === 'string') {
          claimedBy = task.claimedBy;
        }
      } catch {}
    }

    return getTaskEvidence(repoPath, taskId, claimedBy);
  }

  if (name === 'gripm_review_task') {
    const taskId = typeof args?.taskId === 'string' ? args.taskId.trim() : '';
    if (!taskId) {
      throw new Error("[MCP Validation] Missing required parameter 'taskId'.");
    }

    const candidateProjects = resolveCandidateProjects(registry, args);
    for (const project of candidateProjects) {
      try {
        return submitTaskReview(project as any, taskId, {
          decision: args.decision,
          comment: args.comment,
          reviewer: args.reviewer,
          failedAcIndices: args.failedAcIndices,
          force: args.force
        });
      } catch (err: any) {
        if (err instanceof ReviewValidationError && err.statusCode === 404) {
          continue;
        }
        throw err;
      }
    }
    throw new Error(`Task ${taskId} not found.`);
  }

  if (name === 'gripm_run_ac_check') {
    const taskId = typeof args?.taskId === 'string' ? args.taskId.trim() : '';
    if (!taskId) {
      throw new Error("[MCP Validation] Missing required parameter 'taskId'.");
    }
    if (typeof args?.acIndex !== 'number' || !Number.isInteger(args.acIndex) || args.acIndex < 1) {
      throw new Error(`[MCP Validation] Invalid parameter 'acIndex': must be a positive integer (1-indexed), received '${args?.acIndex}'.`);
    }

    const candidateProjects = resolveCandidateProjects(registry, args);
    for (const project of candidateProjects) {
      try {
        const result = await runAcCheck(project as any, taskId, args.acIndex, {
          autoCheck: args.autoCheck === true
        });
        return { ok: true, data: result };
      } catch (err: any) {
        if (err instanceof AcCheckValidationError && err.statusCode === 404) {
          continue;
        }
        throw err;
      }
    }
    throw new Error(`Task ${taskId} not found.`);
  }

  throw new Error(`Unknown evidence tool: ${name}`);
}
