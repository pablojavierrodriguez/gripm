/**
 * scripts/mcpHandlers/taskToolHandlers.ts
 *
 * MCP tool handlers for project listing, task CRUD, bulk updates,
 * archiving, stats, backlog export, and backlog synchronization.
 */

import { BacklogService } from '../../server/services/backlogService.ts';
import {
  type ProjectMeta,
  type RegistryData,
  resolveTargetProject
} from '../mcpWorkspaceResolver.ts';

interface AcceptanceCriterionItem {
  checked?: boolean;
}

interface TaskSummaryRecord {
  id?: string;
  code?: string;
  title?: string;
  status?: string;
  priority?: string;
  type?: string;
  milestone?: string;
  targetSprint?: string;
  archived?: boolean;
  archivePath?: string;
  acceptanceCriteriaList?: AcceptanceCriterionItem[];
  acceptanceCriteria?: AcceptanceCriterionItem[];
}

const MCP_TASK_TOOL_NAMES = new Set([
  'gripm_list_projects',
  'gripm_list_tasks',
  'gripm_archive_tasks',
  'gripm_get_stats',
  'gripm_bulk_update_tasks',
  'gripm_get_task',
  'gripm_create_task',
  'gripm_update_task',
  'gripm_export_backlog',
  'gripm_sync_backlog'
]);

export function isMcpTaskTool(name: string): boolean {
  return MCP_TASK_TOOL_NAMES.has(name);
}

function resolveCandidateProjects(
  registry: RegistryData,
  args: Record<string, unknown>
): ProjectMeta[] {
  if (args.repoPath !== undefined) {
    const resolved = resolveTargetProject(registry, args);
    return resolved ? [resolved] : [];
  }
  if (args.projectId) {
    return registry.projects.filter(p => p.id === args.projectId);
  }
  const active = registry.projects.find(p => p.id === registry.activeProjectId);
  const others = registry.projects.filter(p => p.id !== registry.activeProjectId);
  return active ? [active, ...others] : others;
}

function formatAcProgress(task: TaskSummaryRecord): string {
  const acList = task.acceptanceCriteriaList || task.acceptanceCriteria || [];
  return acList.length > 0
    ? `${acList.filter(ac => ac.checked).length}/${acList.length} AC`
    : '0/0 AC';
}

export function handleMcpTaskToolCall(
  name: string,
  args: Record<string, unknown>,
  registry: RegistryData
): unknown {
  if (name === 'gripm_list_projects') {
    return {
      activeProjectId: registry.activeProjectId,
      projects: registry.projects.map(p => ({
        id: p.id,
        name: p.name,
        codePrefix: p.codePrefix,
        repoPath: p.repoPath,
        storageType: p.storageType || 'json'
      }))
    };
  }

  if (name === 'gripm_list_tasks') {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error('No hay proyectos registrados en gripm.');

    if (args.limit !== undefined) {
      if (typeof args.limit !== 'number' || !Number.isInteger(args.limit) || args.limit <= 0) {
        throw new Error(`[MCP Validation] Invalid parameter 'limit': must be a positive integer, received '${args.limit}'.`);
      }
    }
    if (args.offset !== undefined) {
      if (typeof args.offset !== 'number' || !Number.isInteger(args.offset) || args.offset < 0) {
        throw new Error(`[MCP Validation] Invalid parameter 'offset': must be a non-negative integer, received '${args.offset}'.`);
      }
    }

    const allFiltered = BacklogService.listTasks(targetProject, {
      openOnly: typeof args.openOnly === 'boolean' ? args.openOnly : undefined,
      status: typeof args.status === 'string' ? args.status : undefined,
      priority: typeof args.priority === 'string' ? args.priority : undefined,
      sprint: typeof args.sprint === 'string' ? args.sprint : undefined,
      milestone: typeof args.milestone === 'string' ? args.milestone : undefined,
      prefix: typeof args.prefix === 'string' ? args.prefix : undefined,
      taskIds: Array.isArray(args.taskIds) ? args.taskIds.map(String) : undefined,
      search: typeof args.search === 'string' ? args.search : undefined,
      includeDeleted: false,
      includeArchived: args.includeArchived === true
    }) as TaskSummaryRecord[];

    const totalFiltered = allFiltered.length;
    const offset = typeof args.offset === 'number' ? args.offset : 0;
    let tasks = allFiltered;
    if (typeof args.limit === 'number') {
      tasks = tasks.slice(offset, offset + args.limit);
    } else if (offset > 0) {
      tasks = tasks.slice(offset);
    }

    if (args.format === 'compact') {
      return {
        projectId: targetProject.id,
        projectName: targetProject.name,
        storageType: targetProject.storageType,
        total: totalFiltered,
        showing: tasks.length,
        offset,
        items: tasks.map(t => {
          const acInfo = formatAcProgress(t);
          const m = t.milestone || t.targetSprint ? ` [${t.milestone || t.targetSprint}]` : '';
          return `[${t.code || t.id}] (${t.status}/${t.priority}) ${t.title}${m} (${acInfo})`;
        })
      };
    }

    return {
      projectId: targetProject.id,
      projectName: targetProject.name,
      storageType: targetProject.storageType,
      total: totalFiltered,
      showing: tasks.length,
      offset,
      tasks: tasks.map(t => ({
        id: t.code || t.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        type: t.type,
        milestone: t.milestone || t.targetSprint,
        ...(t.archived ? { archived: true, archivePath: t.archivePath } : {}),
        acProgress: formatAcProgress(t)
      }))
    };
  }

  if (name === 'gripm_archive_tasks') {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error('No hay proyectos registrados en gripm.');

    const archiveResult = BacklogService.archiveTasks(targetProject, {
      release: typeof args.release === 'string' ? args.release : undefined,
      includeDismissed: args.includeDismissed === true,
      dryRun: args.dryRun === true
    });
    return {
      projectId: targetProject.id,
      projectName: targetProject.name,
      ...archiveResult
    };
  }

  if (name === 'gripm_get_stats') {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error('No hay proyectos registrados en gripm.');

    const stats = BacklogService.getStats(targetProject);
    return {
      projectId: targetProject.id,
      projectName: targetProject.name,
      storageType: targetProject.storageType,
      summary: {
        total: stats.total,
        open: stats.open,
        done: stats.done,
        completionRate: stats.completionRate
      },
      ...stats
    };
  }

  if (name === 'gripm_bulk_update_tasks') {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error('No hay proyectos registrados en gripm.');

    const updates = (args.updates && typeof args.updates === 'object') ? args.updates : {};
    return BacklogService.bulkUpdateTasks(
      targetProject,
      {
        taskIds: Array.isArray(args.taskIds) ? args.taskIds.map(String) : undefined,
        filterPrefix: typeof args.filterPrefix === 'string' ? args.filterPrefix : undefined,
        filterStatus: typeof args.filterStatus === 'string' ? args.filterStatus : undefined
      },
      updates,
      {
        force: typeof args.force === 'boolean' ? args.force : undefined,
        verifyCommand: typeof args.verifyCommand === 'string' ? args.verifyCommand : undefined
      }
    );
  }

  if (name === 'gripm_get_task') {
    if (!args.taskId || typeof args.taskId !== 'string' || !args.taskId.trim()) {
      throw new Error(`[MCP Validation] Parameter 'taskId' is required and must be a non-empty string.`);
    }
    const cleanId = args.taskId.toLowerCase();
    const candidateProjects = resolveCandidateProjects(registry, args);

    for (const p of candidateProjects) {
      try {
        const res = BacklogService.getTask(p, cleanId);
        if (res.found) return res;
      } catch {}
    }
    throw new Error(`Task ${args.taskId} not found.`);
  }

  if (name === 'gripm_create_task') {
    const project = resolveTargetProject(registry, args);
    if (!project) throw new Error('Project not found.');

    return BacklogService.createTask(project, args);
  }

  if (name === 'gripm_update_task') {
    if (!args.taskId || typeof args.taskId !== 'string' || !args.taskId.trim()) {
      throw new Error(`[MCP Validation] Parameter 'taskId' is required and must be a non-empty string.`);
    }
    if (args.toggleAcIndex !== undefined) {
      if (typeof args.toggleAcIndex !== 'number' || !Number.isInteger(args.toggleAcIndex) || args.toggleAcIndex < 1) {
        throw new Error(`[MCP Validation] Invalid parameter 'toggleAcIndex': must be a positive integer (1-indexed), received '${args.toggleAcIndex}'.`);
      }
    }

    const candidateProjects = resolveCandidateProjects(registry, args);
    const actorId = typeof args.actorId === 'string'
      ? args.actorId
      : (typeof args.actor_id === 'string' ? args.actor_id : undefined);

    for (const project of candidateProjects) {
      try {
        const res = BacklogService.updateTask(project, args.taskId, args, {
          force: typeof args.force === 'boolean' ? args.force : undefined,
          verifyCommand: typeof args.verifyCommand === 'string' ? args.verifyCommand : undefined,
          actorId
        });
        if (res.ok) return res;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        if (message.includes('[MCP Gatekeeper')) {
          throw err;
        }
        if (message.includes('not found') || message.includes('no encontrada')) {
          continue;
        }
        throw err;
      }
    }
    throw new Error(`Task ${args.taskId} not found to update.`);
  }

  if (name === 'gripm_export_backlog') {
    const project = resolveTargetProject(registry, args);
    if (!project) throw new Error('Proyecto no encontrado.');

    const res = BacklogService.exportBacklogMd(project, { save: true });
    return {
      ok: true,
      savedPath: res.savedPath || null,
      taskCount: res.taskCount
    };
  }

  if (name === 'gripm_sync_backlog') {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error('Proyecto no encontrado.');

    const res = BacklogService.syncBacklog(targetProject, {
      autoFix: typeof args.autoFix === 'boolean' ? args.autoFix : undefined
    });
    return {
      ok: res.ok,
      autoFix: res.autoFix,
      fixedCount: res.fixedCount,
      errorsFound: res.errorsFound,
      errors: res.errors,
      warnings: res.warnings,
      taskCount: res.taskCount,
      backlogPath: res.backlogPath
    };
  }

  throw new Error(`Unknown task tool: ${name}`);
}
