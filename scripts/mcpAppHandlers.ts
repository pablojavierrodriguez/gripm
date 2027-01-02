/**
 * scripts/mcpAppHandlers.ts
 *
 * MCP App (SEP-1865 + com.google.antigravity/ui) resource & tool handlers
 * for the embedded Gripm Mini-Board (DEV-382).
 */

import fs from 'node:fs';
import path from 'node:path';
import { BacklogService } from '../server/services/backlogService.ts';
import { getTaskEvidence } from '../server/services/evidenceService.ts';
import { ReviewValidationError, submitTaskReview } from '../server/services/reviewService.ts';
import {
  type ProjectMeta,
  type RegistryData,
  hasGripmBacklog,
  resolveTargetProject
} from './mcpWorkspaceResolver.ts';

export const GRIPM_BOARD_RESOURCE_URI = 'ui://gripm/board.html';
export const GRIPM_BOARD_MIME_TYPE = 'text/html;profile=mcp-app';
export const MAX_HTML_BYTES = 10 * 1024 * 1024;
export const MAX_TOOL_PAYLOAD_BYTES = 1024 * 1024;
const SAFE_TOOL_PAYLOAD_BUDGET = 900 * 1024;

export interface McpAppToolResult {
  __mcpAppResult: true;
  contentText: string;
  structuredContent: Record<string, any>;
}

const MCP_APP_TOOL_NAMES = new Set([
  'gripm_open_board',
  'gripm_app_list_tasks',
  'gripm_app_get_task',
  'gripm_app_update_task',
  'gripm_app_get_evidence',
  'gripm_app_review_task'
]);

export function isMcpAppTool(name: string): boolean {
  return MCP_APP_TOOL_NAMES.has(name);
}

export function listMcpResources() {
  return [
    {
      uri: GRIPM_BOARD_RESOURCE_URI,
      name: 'Gripm Mini-Board',
      description: 'Interactive Gripm Mini-Board for Antigravity Side Pane (aux_pane) and Sidebar (global).',
      mimeType: GRIPM_BOARD_MIME_TYPE,
      _meta: {
        ui: {
          prefersBorder: false
        }
      }
    }
  ];
}

export function readMcpAppBoardHtml(rootDir: string): string {
  const envOverride = process.env.GRIPM_MCP_APP_HTML;
  const htmlPath = envOverride && envOverride.trim()
    ? path.resolve(envOverride.trim())
    : path.join(rootDir, 'dist', 'mcp-app', 'board.html');

  if (!fs.existsSync(htmlPath)) {
    throw new Error(
      `MCP App bundle not found at ${htmlPath}. Run "npm run build:mcp-app" to generate dist/mcp-app/board.html.`
    );
  }

  const html = fs.readFileSync(htmlPath, 'utf8');
  if (!html.trim()) {
    throw new Error(`MCP App bundle at ${htmlPath} is empty.`);
  }

  const byteSize = Buffer.byteLength(html, 'utf8');
  if (byteSize >= MAX_HTML_BYTES) {
    throw new Error(
      `MCP App bundle exceeds 10 MiB limit (${byteSize} bytes >= ${MAX_HTML_BYTES} bytes).`
    );
  }

  return html;
}

export function readMcpResource(uri: string, rootDir: string) {
  if (uri !== GRIPM_BOARD_RESOURCE_URI) {
    const err = new Error(`Unknown MCP resource URI: ${uri}`);
    (err as any).code = -32602;
    throw err;
  }

  const html = readMcpAppBoardHtml(rootDir);
  return {
    contents: [
      {
        uri: GRIPM_BOARD_RESOURCE_URI,
        mimeType: GRIPM_BOARD_MIME_TYPE,
        text: html
      }
    ]
  };
}

function summarizeTask(t: any) {
  const acList = t.acceptanceCriteriaList || t.acceptanceCriteria || [];
  const acDone = acList.filter((ac: any) => Boolean(ac?.checked)).length;
  const sprintVal = t.sprint || t.targetSprint || t.milestone;
  return {
    id: String(t.code || t.id),
    title: String(t.title || ''),
    status: String(t.status || 'draft'),
    priority: String(t.priority || 'medium'),
    type: t.type ? String(t.type) : undefined,
    sprint: sprintVal ? String(sprintVal) : undefined,
    milestone: t.milestone || t.targetSprint ? String(t.milestone || t.targetSprint) : undefined,
    acDone,
    acTotal: acList.length
  };
}

function formatTaskDetail(t: any) {
  const acList = t.acceptanceCriteriaList || t.acceptanceCriteria || [];
  const summary = summarizeTask(t);
  return {
    ...summary,
    description: String(t.description || ''),
    implementationPlan: String(t.implementationPlan || ''),
    labels: Array.isArray(t.labels) ? t.labels.map(String) : [],
    claimedBy: typeof t.claimedBy === 'string' && t.claimedBy.trim() ? t.claimedBy.trim() : undefined,
    reviewFeedback: Array.isArray(t.reviewFeedback) ? t.reviewFeedback : [],
    acceptanceCriteria: acList.map((ac: any, idx: number) => ({
      index: ac?.index || idx + 1,
      text: String(ac?.text || ac?.title || ''),
      checked: Boolean(ac?.checked)
    }))
  };
}

function fitBoardPayloadWithinBudget(payload: Record<string, any>): Record<string, any> {
  const serialized = JSON.stringify(payload);
  if (Buffer.byteLength(serialized, 'utf8') <= SAFE_TOOL_PAYLOAD_BUDGET) {
    return payload;
  }

  const tasks = Array.isArray(payload.tasks) ? [...payload.tasks] : [];
  let truncated = false;
  while (
    tasks.length > 0 &&
    Buffer.byteLength(JSON.stringify({ ...payload, tasks, truncated: true }), 'utf8') > SAFE_TOOL_PAYLOAD_BUDGET
  ) {
    tasks.pop();
    truncated = true;
  }
  return { ...payload, tasks, truncated };
}

function fitDetailPayloadWithinBudget(detail: Record<string, any>): Record<string, any> {
  if (Buffer.byteLength(JSON.stringify(detail), 'utf8') <= SAFE_TOOL_PAYLOAD_BUDGET) {
    return detail;
  }
  const trimmed = { ...detail };
  if (typeof trimmed.description === 'string' && trimmed.description.length > 4000) {
    trimmed.description = trimmed.description.slice(0, 4000) + '\n... [truncated]';
  }
  if (typeof trimmed.implementationPlan === 'string' && trimmed.implementationPlan.length > 4000) {
    trimmed.implementationPlan = trimmed.implementationPlan.slice(0, 4000) + '\n... [truncated]';
  }
  return trimmed;
}

function resolveCandidateProjects(registry: RegistryData, args: any): ProjectMeta[] {
  if (args.repoPath !== undefined) {
    const resolved = resolveTargetProject(registry, args);
    return resolved ? [resolved] : [];
  }
  if (args.projectId) {
    return registry.projects.filter((p) => p.id === args.projectId);
  }
  return [
    registry.projects.find((p) => p.id === registry.activeProjectId),
    ...registry.projects.filter((p) => p.id !== registry.activeProjectId)
  ].filter(Boolean) as ProjectMeta[];
}

function collectSelectableProjects(registry: RegistryData, targetProject: ProjectMeta) {
  const seen = new Set<string>();
  const list: Array<{ id: string; name: string; repoPath: string }> = [];
  const candidates = [targetProject, ...(registry.projects || [])];
  for (const proj of candidates) {
    if (!proj || !proj.id || seen.has(proj.id)) continue;
    const isTarget = proj.id === targetProject.id;
    const hasBacklog = Boolean(proj.repoPath && hasGripmBacklog(proj.repoPath).hasBacklog);
    if (!isTarget && !hasBacklog) continue;
    seen.add(proj.id);
    list.push({
      id: proj.id,
      name: proj.name || proj.id,
      repoPath: proj.repoPath || ''
    });
  }
  return list;
}

function buildBoardListPayload(targetProject: ProjectMeta, args: any, registry: RegistryData) {
  const openOnly = args.openOnly !== undefined ? Boolean(args.openOnly) : false;
  const tasks = BacklogService.listTasks(targetProject as any, {
    openOnly: args.status ? false : openOnly,
    status: args.status,
    priority: args.priority,
    search: args.search,
    includeDeleted: false
  });
  const stats = BacklogService.getStats(targetProject as any);

  const structuredContent = fitBoardPayloadWithinBudget({
    projectId: targetProject.id,
    projectName: targetProject.name,
    repoPath: targetProject.repoPath,
    projects: collectSelectableProjects(registry, targetProject),
    stats: {
      total: stats.total,
      open: stats.open,
      done: stats.done,
      completionRate: stats.completionRate,
      byStatus: stats.byStatus
    },
    tasks: tasks.map(summarizeTask)
  });

  return structuredContent;
}

export async function handleMcpAppToolCall(
  name: string,
  args: Record<string, any>,
  registry: RegistryData
): Promise<McpAppToolResult> {
  if (name === 'gripm_open_board' || name === 'gripm_app_list_tasks') {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) {
      throw new Error('No registered projects found in gripm.');
    }

    const structuredContent = buildBoardListPayload(targetProject, args, registry);
    const contentText =
      `Gripm Mini-Board for ${targetProject.name}: ` +
      `${structuredContent.stats.open} open / ${structuredContent.stats.total} total tasks ` +
      `(${structuredContent.tasks.length} shown).`;

    return {
      __mcpAppResult: true,
      contentText,
      structuredContent
    };
  }

  if (name === 'gripm_app_get_task') {
    if (!args.taskId || typeof args.taskId !== 'string' || !args.taskId.trim()) {
      throw new Error("[MCP Validation] Parameter 'taskId' is required and must be a non-empty string.");
    }
    const cleanId = String(args.taskId).toLowerCase();
    const candidateProjects = resolveCandidateProjects(registry, args);

    for (const project of candidateProjects) {
      try {
        const res = BacklogService.getTask(project as any, cleanId);
        if (res.found && res.task) {
          const detail = fitDetailPayloadWithinBudget(formatTaskDetail(res.task));
          return {
            __mcpAppResult: true,
            contentText: JSON.stringify(detail),
            structuredContent: detail
          };
        }
      } catch {}
    }
    throw new Error(`Task ${args.taskId} not found.`);
  }

  if (name === 'gripm_app_update_task') {
    if (!args.taskId || typeof args.taskId !== 'string' || !args.taskId.trim()) {
      throw new Error("[MCP Validation] Parameter 'taskId' is required and must be a non-empty string.");
    }
    if (args.toggleAcIndex !== undefined) {
      if (
        typeof args.toggleAcIndex !== 'number' ||
        !Number.isInteger(args.toggleAcIndex) ||
        args.toggleAcIndex < 1
      ) {
        throw new Error(
          `[MCP Validation] Invalid parameter 'toggleAcIndex': must be a positive integer, received '${args.toggleAcIndex}'.`
        );
      }
    }

    const candidateProjects = resolveCandidateProjects(registry, args);
    for (const project of candidateProjects) {
      try {
        const res = BacklogService.updateTask(project as any, args.taskId, args, {
          force: args.force,
          verifyCommand: args.verifyCommand
        });
        if (res.ok) {
          const refreshed = BacklogService.getTask(project as any, String(args.taskId).toLowerCase());
          const detail = refreshed.found && refreshed.task
            ? fitDetailPayloadWithinBudget(formatTaskDetail(refreshed.task))
            : { id: args.taskId, ok: true };
          return {
            __mcpAppResult: true,
            contentText: JSON.stringify(detail),
            structuredContent: detail
          };
        }
      } catch (err: any) {
        if (err.message && err.message.includes('[MCP Gatekeeper')) {
          throw err;
        }
        if (err.message && (err.message.includes('not found') || err.message.includes('no encontrada'))) {
          continue;
        }
        throw err;
      }
    }
    throw new Error(`Task ${args.taskId} not found to update.`);
  }

  if (name === 'gripm_app_get_evidence') {
    if (!args.taskId || typeof args.taskId !== 'string' || !args.taskId.trim()) {
      throw new Error("[MCP Validation] Parameter 'taskId' is required and must be a non-empty string.");
    }
    const taskId = args.taskId.trim();
    const candidateProjects = resolveCandidateProjects(registry, args);
    let targetProject = candidateProjects[0] || resolveTargetProject(registry, args);
    let claimedBy: string | null = null;

    for (const project of candidateProjects) {
      try {
        const lookup = BacklogService.getTask(project as any, taskId.toLowerCase());
        if (lookup?.found && lookup.task) {
          targetProject = project;
          if (typeof lookup.task.claimedBy === 'string' && lookup.task.claimedBy.trim()) {
            claimedBy = lookup.task.claimedBy.trim();
          }
          break;
        }
      } catch {}
    }

    const repoPath = args.repoPath
      ? path.resolve(args.repoPath)
      : (targetProject?.repoPath ? path.resolve(targetProject.repoPath) : path.resolve(process.cwd()));

    const full = getTaskEvidence(repoPath, taskId, claimedBy);
    const gatesSummary = Object.fromEntries(
      Object.entries(full.gates || {}).map(([gateName, run]) => [
        gateName,
        run
          ? {
              gate: run.gate,
              status: run.status,
              summary: run.summary,
              ranAt: run.ranAt,
              durationMs: run.durationMs
            }
          : null
      ])
    );

    const compactEvidence = {
      taskId: full.taskId,
      claimedBy: full.claimedBy,
      git: {
        available: full.git.available,
        branch: full.git.branch,
        isLinkedWorktree: full.git.isLinkedWorktree,
        totalFiles: full.git.totalFiles,
        insertions: full.git.insertions,
        deletions: full.git.deletions
      },
      gates: gatesSummary,
      collectedAt: full.collectedAt
    };

    return {
      __mcpAppResult: true,
      contentText: JSON.stringify(compactEvidence),
      structuredContent: compactEvidence
    };
  }

  if (name === 'gripm_app_review_task') {
    if (!args.taskId || typeof args.taskId !== 'string' || !args.taskId.trim()) {
      throw new Error("[MCP Validation] Parameter 'taskId' is required and must be a non-empty string.");
    }
    const taskId = args.taskId.trim();
    const candidateProjects = resolveCandidateProjects(registry, args);

    for (const project of candidateProjects) {
      try {
        const res = submitTaskReview(project as any, taskId, {
          decision: args.decision,
          comment: args.comment,
          reviewer: args.reviewer,
          failedAcIndices: args.failedAcIndices,
          force: args.force
        });
        const refreshed = BacklogService.getTask(project as any, taskId.toLowerCase());
        const detail = refreshed.found && refreshed.task
          ? fitDetailPayloadWithinBudget(formatTaskDetail(refreshed.task))
          : { id: taskId, ok: true };
        const structuredContent = {
          ...detail,
          reviewEntry: res.entry,
          ...(res.warning ? { warning: res.warning } : {})
        };
        return {
          __mcpAppResult: true,
          contentText: JSON.stringify(structuredContent),
          structuredContent
        };
      } catch (err: any) {
        if (err instanceof ReviewValidationError && err.statusCode === 404) {
          continue;
        }
        throw err;
      }
    }
    throw new Error(`Task ${taskId} not found.`);
  }

  throw new Error(`Unknown MCP App tool: ${name}`);
}
