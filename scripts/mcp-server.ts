#!/usr/bin/env node
/**
 * gripm MCP Server (Model Context Protocol)
 * stdio-based JSON-RPC 2.0 server for AI Agents (Cursor, Claude Code, Antigravity, etc.)
 * Provides tools to read and mutate the gripm backlog without friction.
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { formatUpdateBanner, checkForUpdates, getCachedUpdateInfo, semverGreaterThan } from './updateChecker.js';
import { atomicWriteFileSync } from '../server/services/atomicWrite.ts';
import { BacklogService } from '../server/services/backlogService.ts';
import { scanCodebase } from '../server/services/auditService.ts';
import { CANONICAL_TOOLS } from './mcpToolSchemas.ts';
import {
  handleMcpAppToolCall,
  isMcpAppTool,
  listMcpResources,
  readMcpResource
} from './mcpAppHandlers.ts';
import {
  handleMcpEvidenceToolCall,
  isMcpEvidenceTool
} from './mcpEvidenceHandlers.ts';
import {
  handleMcpContextToolCall,
  isMcpContextTool
} from './mcpContextHandlers.ts';
import {
  handleMcpGithubToolCall,
  isMcpGithubTool
} from './mcpGithubHandlers.ts';
import {
  McpRoot,
  ProjectMeta,
  RegistryData,
  resolveWorkspaceRegistry,
  resolveTargetProject
} from './mcpWorkspaceResolver.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

let currentVersion = '0.5.0';
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  if (pkg.version) currentVersion = pkg.version;
} catch {}

const cliArgs = process.argv.slice(2);
const isHelp = cliArgs.some(a => ['--help', '-h', '--h', '-help'].includes(a)) || cliArgs[0] === 'help';
if (isHelp) {
  console.log(`
  🚀 gripm-mcp - Servidor Model Context Protocol (MCP) para agentes de IA

  Uso:
    gripm mcp [opciones]
    gripm-mcp [opciones]

  Descripción:
    Inicia el servidor MCP de Gripm sobre stdio (JSON-RPC 2.0).
    Permite a agentes de IA (Cursor, Antigravity, Claude Code) consultar,
    crear, actualizar y sincronizar tareas del backlog.

  Opciones:
    --repo, -r <ruta>     Ruta al repositorio del proyecto (por defecto: directorio actual)
    --version, -v         Muestra la versión instalada
    --help, -h            Muestra esta ayuda
`);
  process.exit(0);
}

if (cliArgs.includes('--version') || cliArgs.includes('-v')) {
  console.log(currentVersion);
  process.exit(0);
}

// Non-blocking update check for MCP server (outputs to stderr to keep stdout JSON-RPC clean)
try {
  const cached = getCachedUpdateInfo(currentVersion);
  if (cached && cached.hasUpdate) {
    process.stderr.write('\n' + formatUpdateBanner(currentVersion, cached.latestVersion) + '\n\n');
  }
  checkForUpdates(currentVersion).then((res) => {
    const isNewerThanCached = cached?.latestVersion && semverGreaterThan(res.latestVersion, cached.latestVersion);
    if (res.hasUpdate && (!cached?.hasUpdate || isNewerThanCached)) {
      process.stderr.write('\n' + formatUpdateBanner(currentVersion, res.latestVersion) + '\n\n');
    }
  }).catch(() => {});
} catch {}

function getRegistry(explicitRepoPath?: string): RegistryData {
  return resolveWorkspaceRegistry({
    rootDir: ROOT_DIR,
    argv: process.argv.slice(2),
    mcpRoots: cachedMcpRoots,
    explicitRepoPath
  });
}

let clientSupportsRoots = false;
let cachedMcpRoots: McpRoot[] = [];
let rootsFetched = false;
let rootsFetchPromise: Promise<void> | null = null;
let serverRequestSeq = 0;

interface PendingClientRequest {
  resolve: (result: any) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

const pendingClientRequests = new Map<string | number, PendingClientRequest>();

function sendClientRequest(method: string, params: Record<string, any> = {}, timeoutMs = 1500): Promise<any> {
  const reqId = `gripm-srv-${++serverRequestSeq}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingClientRequests.delete(reqId);
      reject(new Error(`Timeout waiting for client response to ${method}`));
    }, timeoutMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    pendingClientRequests.set(reqId, { resolve, reject, timer });
    sendJsonRpc({
      jsonrpc: '2.0',
      id: reqId,
      method,
      params
    });
  });
}

function requestMcpRoots(): Promise<void> {
  if (!clientSupportsRoots) {
    rootsFetched = true;
    return Promise.resolve();
  }
  const p = sendClientRequest('roots/list', {}, 1500)
    .then((result) => {
      if (result && Array.isArray(result.roots)) {
        cachedMcpRoots = result.roots;
      }
      rootsFetched = true;
    })
    .catch(() => {
      // Non-blocking fallback: if client does not respond or errors on roots/list, proceed with existing registry/cwd
      rootsFetched = true;
    })
    .finally(() => {
      if (rootsFetchPromise === p) {
        rootsFetchPromise = null;
      }
    });
  rootsFetchPromise = p;
  return p;
}

async function ensureMcpRoots(): Promise<void> {
  if (!clientSupportsRoots || rootsFetched) return;
  if (rootsFetchPromise) {
    await rootsFetchPromise;
    return;
  }
  await requestMcpRoots();
}

function readTasksForProject(project: ProjectMeta): any[] {
  return BacklogService.listTasks(project as any, { includeDeleted: true });
}

// Tool definitions for MCP tools/list
const TOOLS = CANONICAL_TOOLS;

// Tool execution handler
async function handleToolCall(rawName: string, args: any): Promise<any> {
  await ensureMcpRoots();
  const registry = getRegistry(args?.repoPath);
  const name = rawName;

  if (isMcpAppTool(name)) {
    return handleMcpAppToolCall(name, args, registry);
  }

  if (isMcpEvidenceTool(name)) {
    return handleMcpEvidenceToolCall(name, args, registry);
  }

  if (isMcpContextTool(name)) {
    return handleMcpContextToolCall(name, args, registry);
  }

  if (isMcpGithubTool(name)) {
    return handleMcpGithubToolCall(name, args, registry);
  }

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

    const allFiltered = BacklogService.listTasks(targetProject as any, {
      openOnly: args.openOnly,
      status: args.status,
      priority: args.priority,
      sprint: args.sprint,
      milestone: args.milestone,
      prefix: args.prefix,
      taskIds: args.taskIds,
      search: args.search,
      includeDeleted: false,
      includeArchived: args.includeArchived === true
    });

    const totalFiltered = allFiltered.length;
    const offset = args.offset !== undefined ? args.offset : 0;
    let tasks = allFiltered;
    if (args.limit !== undefined) {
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
          const acList = t.acceptanceCriteriaList || t.acceptanceCriteria || [];
          const acInfo = acList.length > 0 
            ? `${acList.filter((ac: any) => ac.checked).length}/${acList.length} AC` 
            : '0/0 AC';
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
      tasks: tasks.map(t => {
        const acList = t.acceptanceCriteriaList || t.acceptanceCriteria || [];
        return {
          id: t.code || t.id,
          title: t.title,
          status: t.status,
          priority: t.priority,
          type: t.type,
          milestone: t.milestone || t.targetSprint,
          ...(t.archived ? { archived: true, archivePath: t.archivePath } : {}),
          acProgress: acList.length > 0 
            ? `${acList.filter((ac: any) => ac.checked).length}/${acList.length} AC` 
            : '0/0 AC'
        };
      })
    };
  }

  if (name === 'gripm_archive_tasks') {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error('No hay proyectos registrados en gripm.');

    const archiveResult = BacklogService.archiveTasks(targetProject as any, {
      release: args.release,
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

    const stats = BacklogService.getStats(targetProject as any);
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

    const updates = args.updates || {};
    return BacklogService.bulkUpdateTasks(
      targetProject as any,
      {
        taskIds: args.taskIds,
        filterPrefix: args.filterPrefix,
        filterStatus: args.filterStatus
      },
      updates,
      { force: args.force, verifyCommand: args.verifyCommand }
    );
  }

  if (name === 'gripm_get_task') {
    if (!args.taskId || typeof args.taskId !== 'string' || !args.taskId.trim()) {
      throw new Error(`[MCP Validation] Parameter 'taskId' is required and must be a non-empty string.`);
    }
    const cleanId = String(args.taskId).toLowerCase();
    const candidateProjects = args.repoPath !== undefined
      ? [resolveTargetProject(registry, args)].filter(Boolean) as ProjectMeta[]
      : args.projectId
        ? registry.projects.filter(p => p.id === args.projectId)
        : [
            registry.projects.find(p => p.id === registry.activeProjectId),
            ...registry.projects.filter(p => p.id !== registry.activeProjectId)
          ].filter(Boolean) as ProjectMeta[];

    for (const p of candidateProjects) {
      try {
        const res = BacklogService.getTask(p as any, cleanId);
        if (res.found) return res;
      } catch {}
    }
    throw new Error(`Task ${args.taskId} not found.`);
  }

  if (name === 'gripm_create_task') {
    const project = resolveTargetProject(registry, args);
    if (!project) throw new Error('Project not found.');

    return BacklogService.createTask(project as any, args);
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

    const candidateProjects = args.repoPath !== undefined
      ? [resolveTargetProject(registry, args)].filter(Boolean) as ProjectMeta[]
      : args.projectId
        ? registry.projects.filter(p => p.id === args.projectId)
        : [
            registry.projects.find(p => p.id === registry.activeProjectId),
            ...registry.projects.filter(p => p.id !== registry.activeProjectId)
          ].filter(Boolean) as ProjectMeta[];

    for (const project of candidateProjects) {
      try {
        const res = BacklogService.updateTask(project as any, args.taskId, args, {
          force: args.force,
          verifyCommand: args.verifyCommand,
          actorId: args.actorId || args.actor_id
        });
        if (res.ok) return res;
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

  if (name === 'gripm_export_backlog') {
    const project = resolveTargetProject(registry, args);
    if (!project) throw new Error('Proyecto no encontrado.');

    const res = BacklogService.exportBacklogMd(project as any, { save: true });
    return {
      ok: true,
      savedPath: res.savedPath || null,
      taskCount: res.taskCount
    };
  }

  if (name === 'gripm_sync_backlog') {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error('Proyecto no encontrado.');

    const res = BacklogService.syncBacklog(targetProject as any, { autoFix: args.autoFix });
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

  if (name === 'gripm_list_releases') {
    const targetProject = resolveTargetProject(registry, args);

    if (!targetProject) throw new Error('No hay proyectos registrados en gripm.');

    let releases: any[] = [];
    const repoPath = targetProject.repoPath || ROOT_DIR;
    const releasesJsonPath = path.join(repoPath, targetProject.backlogDir || 'backlog', 'releases.json');
    const gripmReleasesPath = path.join(repoPath, '.gripm/releases.json');
    const dataReleasesPath = path.join(ROOT_DIR, 'data/releases.json');

    if (fs.existsSync(releasesJsonPath)) {
      try { releases = JSON.parse(fs.readFileSync(releasesJsonPath, 'utf8')); } catch {}
    } else if (fs.existsSync(gripmReleasesPath)) {
      try { releases = JSON.parse(fs.readFileSync(gripmReleasesPath, 'utf8')); } catch {}
    } else if (fs.existsSync(dataReleasesPath)) {
      try { releases = JSON.parse(fs.readFileSync(dataReleasesPath, 'utf8')); } catch {}
    }

    const allTasks = readTasksForProject(targetProject);
    const knownCodes = new Set(allTasks.map(t => (t.code || t.id || '').toUpperCase()).filter(Boolean));
    const codePrefix = (targetProject.codePrefix || '').toUpperCase().trim();

    // Fallback: parse docs/RELEASE_NOTES.md or RELEASE_NOTES.md
    if (releases.length === 0) {
      const notesPaths = [
        path.join(repoPath, 'docs/RELEASE_NOTES.md'),
        path.join(repoPath, 'docs/releasenotes.md'),
        path.join(repoPath, 'RELEASE_NOTES.md'),
        path.join(repoPath, 'releasenotes.md'),
        path.join(repoPath, 'CHANGELOG.md')
      ];
      for (const np of notesPaths) {
        if (fs.existsSync(np)) {
          try {
            const content = fs.readFileSync(np, 'utf8');
            const sections = content.split(/(?=^##\s+)/m);
            for (const section of sections) {
              const trimmed = section.trim();
              if (!trimmed.startsWith('##')) continue;
              const firstLineEnd = trimmed.indexOf('\n');
              const headerLine = firstLineEnd > 0 ? trimmed.substring(0, firstLineEnd) : trimmed;
              const vMatch = headerLine.match(/^##\s*\[?([vV]?\d+(?:\.\d+)*(?:-[a-zA-Z0-9.]+)?(?:[^\s\]\u2014\u2013-]+)?)\]?/);
              if (!vMatch) continue;

              const rawVersion = vMatch[1].trim();
              const version = rawVersion.replace(/^v(?=\d)/i, '');
              const dateMatch = headerLine.match(/\b(\d{4}-\d{2}-\d{2})\b/);
              const date = dateMatch ? dateMatch[1] : '';

              let title = headerLine.replace(/^##\s*\[?[^\]]+\]?/, '').trim();
              if (date) title = title.replace(date, '').trim();
              title = title.replace(/^[-:\u2014\u2013🚀 ]+/, '').trim();

              const itemCodesSet = new Set<string>();
              const candidates = trimmed.match(/\b([A-Za-z0-9]+(?:-[A-Za-z0-9]+)+)\b/g) || [];
              for (const c of candidates) {
                const upper = c.toUpperCase();
                if (knownCodes.has(upper) || (codePrefix && upper.startsWith(`${codePrefix}-`))) {
                  itemCodesSet.add(upper);
                }
              }
              for (const t of allTasks) {
                const m = (t.milestone || t.targetSprint || '').replace(/^v/i, '');
                if (m && m === version) itemCodesSet.add(t.code || t.id);
              }

              releases.push({
                version,
                date: date || '',
                title: title || `Release ${version}`,
                itemCodes: Array.from(itemCodesSet),
                itemCount: itemCodesSet.size
              });
            }
          } catch {}
          if (releases.length > 0) break;
        }
      }
    }

    if (args.version) {
      const vClean = String(args.version).trim().toLowerCase().replace(/^v/, '');
      const foundRelease = releases.find(r => String(r.version).toLowerCase().replace(/^v/, '') === vClean);
      if (!foundRelease) {
        return {
          project: targetProject.id,
          version: args.version,
          found: false,
          message: `No se encontró el release para la versión "${args.version}".`,
          availableVersions: releases.map(r => r.version)
        };
      }

      const relatedCodes = new Set((foundRelease.itemCodes || []).map((c: string) => c.toLowerCase()));
      const relatedTasks = allTasks.filter(t => {
        const idLower = String(t.id || t.code || '').toLowerCase();
        if (relatedCodes.has(idLower)) return true;
        const mLower = String(t.milestone || t.targetSprint || '').toLowerCase().replace(/^v/, '');
        return mLower === vClean;
      });

      return {
        project: targetProject.id,
        release: foundRelease,
        taskCount: relatedTasks.length,
        tasks: relatedTasks.map(t => ({
          id: t.id,
          title: t.title,
          status: t.status,
          priority: t.priority,
          type: t.type
        }))
      };
    }

    return {
      project: targetProject.id,
      totalReleases: releases.length,
      releases: releases.map(r => ({
        version: r.version,
        status: r.status || (r.version === '0.2.0' ? 'released' : 'unreleased'),
        date: r.date,
        title: r.title,
        itemCount: Array.isArray(r.itemCodes) ? r.itemCodes.length : 0,
        itemCodes: r.itemCodes || []
      }))
    };
  }

  if (name === 'gripm_create_retro') {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error('Proyecto no encontrado.');

    const sprintKey = String(args.sprintId || args.sprintName || 'sprint').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    const retrosDir = path.join(targetProject.repoPath || ROOT_DIR, targetProject.backlogDir || 'backlog', 'retros');
    if (!fs.existsSync(retrosDir)) {
      fs.mkdirSync(retrosDir, { recursive: true });
    }

    const today = new Date().toISOString().split('T')[0];
    const sprintTitle = args.sprintName || args.sprintId;
    const filePath = path.join(retrosDir, `${sprintKey}-retro.md`);

    const mdContent = `# Retrospectiva - ${sprintTitle}

**Fecha:** ${today}  
**Sprint:** ${sprintTitle}  
**Proyecto:** ${targetProject.name}

---

## 🟢 Fortalezas (¿Qué funcionó bien y debe repetirse?)
${args.whatWentWell ? args.whatWentWell.trim() : 'No se registraron comentarios específicos.'}

## 🔴 Problemas (¿Qué falló, se rompió o tomó más tiempo del esperado?)
${args.whatWentWrong ? args.whatWentWrong.trim() : 'No se registraron incidentes críticos.'}

## 🟡 Eficiencia (¿Qué podría haberse hecho en menos pasos o con menos tokens?)
${args.whatToImprove ? args.whatToImprove.trim() : 'Flujo eficiente y directo.'}

## 📌 Acciones Concretas (Compromisos y Mejoras)
${Array.isArray(args.actions) && args.actions.length > 0 
  ? args.actions.map((act: string) => `- [ ] ${act}`).join('\n') 
  : '- [ ] Continuar aplicando las buenas prácticas establecidas.'}
`;

    atomicWriteFileSync(filePath, mdContent, 'utf8');
    return {
      ok: true,
      sprint: sprintTitle,
      savedFile: filePath,
      actionsCount: Array.isArray(args.actions) ? args.actions.length : 0
    };
  }

  if (name === 'gripm_list_retros') {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error('Proyecto no encontrado.');

    const retrosDir = path.join(targetProject.repoPath || ROOT_DIR, targetProject.backlogDir || 'backlog', 'retros');
    if (!fs.existsSync(retrosDir)) {
      return { ok: true, retros: [] };
    }

    const files = fs.readdirSync(retrosDir).filter(f => f.endsWith('.md'));
    const retros: any[] = [];

    for (const f of files) {
      try {
        const full = path.join(retrosDir, f);
        const raw = fs.readFileSync(full, 'utf8');
        const titleMatch = raw.match(/^#\s+(.+)$/m);
        const dateMatch = raw.match(/\*\*Fecha:\*\*\s*([^\n]+)/);
        retros.push({
          file: f,
          path: full,
          title: titleMatch ? titleMatch[1].trim() : f.replace(/\.md$/, ''),
          date: dateMatch ? dateMatch[1].trim() : ''
        });
      } catch {}
    }

    return {
      ok: true,
      total: retros.length,
      retros
    };
  }

  if (name === 'gripm_get_repo_health') {
    if (args.limit !== undefined) {
      if (typeof args.limit !== 'number' || !Number.isInteger(args.limit) || args.limit <= 0) {
        throw new Error(`[MCP Validation] Invalid parameter 'limit': must be a positive integer, received '${args.limit}'.`);
      }
    }

    const validCategories = ['all', 'loc', 'quality', 'suppressions', 'tests', 'todos'];
    const category = args.category || 'all';
    if (!validCategories.includes(category)) {
      throw new Error(`[MCP Validation] Invalid parameter 'category': must be one of [${validCategories.join(', ')}], received '${category}'.`);
    }

    const targetProject = resolveTargetProject(registry, args);

    const repoPath = targetProject?.repoPath || ROOT_DIR;
    const report = await scanCodebase(repoPath);
    const limit = args.limit;

    if (category === 'loc') {
      return {
        projectId: targetProject?.id || null,
        score: report.score,
        summary: report.summary,
        loc: {
          maxLines: report.loc.maxLines,
          warnLines: report.loc.warnLines,
          violations: limit ? report.loc.violations.slice(0, limit) : report.loc.violations
        }
      };
    }

    if (category === 'quality' || category === 'suppressions') {
      return {
        projectId: targetProject?.id || null,
        score: report.score,
        summary: report.summary,
        quality: {
          suppressions: limit ? report.quality.suppressions.slice(0, limit) : report.quality.suppressions
        }
      };
    }

    if (category === 'tests') {
      return {
        projectId: targetProject?.id || null,
        score: report.score,
        summary: report.summary,
        tests: report.tests
      };
    }

    if (category === 'todos') {
      return {
        projectId: targetProject?.id || null,
        score: report.score,
        summary: report.summary,
        todos: limit ? report.todos.slice(0, limit) : report.todos
      };
    }

    return {
      projectId: targetProject?.id || null,
      score: report.score,
      summary: report.summary,
      loc: {
        maxLines: report.loc.maxLines,
        warnLines: report.loc.warnLines,
        violations: limit ? report.loc.violations.slice(0, limit) : report.loc.violations
      },
      quality: {
        suppressions: limit ? report.quality.suppressions.slice(0, limit) : report.quality.suppressions
      },
      todos: limit ? report.todos.slice(0, limit) : report.todos,
      tests: report.tests
    };
  }

  throw new Error(`Herramienta desconocida: ${name}`);
}

// SEC-03: Validate CLI flags and registry containment at startup
try {
  getRegistry();
} catch (startupErr: any) {
  console.error(startupErr.message);
  process.exit(1);
}

// JSON-RPC stdio event loop (AC #3: omit output: process.stdout to prevent escape sequences / terminal echo polluting JSON-RPC channel)
const rl = readline.createInterface({
  input: process.stdin,
  terminal: false
});

// AC #1: Clean termination handlers on stdin close/end, SIGINT, and SIGTERM to prevent zombie processes
const handleExit = () => {
  try { rl.close(); } catch {}
  process.exit(0);
};
process.stdin.on('close', handleExit);
process.stdin.on('end', handleExit);
process.on('SIGINT', handleExit);
process.on('SIGTERM', handleExit);

function sendJsonRpc(response: any) {
  process.stdout.write(JSON.stringify(response) + '\n');
}

rl.on('line', async (line) => {
  if (!line.trim()) return;
  try {
    const request = JSON.parse(line);
    const { id, method, params } = request;

    // Handle JSON-RPC responses from client to server-initiated requests (e.g. roots/list)
    if (id !== undefined && !method) {
      const pending = pendingClientRequests.get(id);
      if (pending) {
        clearTimeout(pending.timer);
        pendingClientRequests.delete(id);
        if (request.error) {
          pending.reject(new Error(request.error.message || 'Client request error'));
        } else {
          pending.resolve(request.result);
        }
      }
      return;
    }

    if (method === 'initialize') {
      clientSupportsRoots = Boolean(params?.capabilities?.roots);
      cachedMcpRoots = [];
      rootsFetched = !clientSupportsRoots;
      rootsFetchPromise = null;
      sendJsonRpc({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: {
            tools: {},
            resources: {}
          },
          serverInfo: {
            name: 'gripm-mcp',
            version: '1.0.0'
          }
        }
      });
      return;
    }

    if (method === 'notifications/initialized') {
      if (clientSupportsRoots && !rootsFetchPromise) {
        requestMcpRoots().catch(() => {});
      }
      return;
    }

    if (method === 'notifications/roots/list_changed') {
      if (clientSupportsRoots) {
        rootsFetched = false;
        requestMcpRoots().catch(() => {});
      }
      return;
    }

    if (method === 'resources/list') {
      sendJsonRpc({
        jsonrpc: '2.0',
        id,
        result: {
          resources: listMcpResources()
        }
      });
      return;
    }

    if (method === 'resources/read') {
      const uri = params?.uri;
      if (!uri || typeof uri !== 'string') {
        sendJsonRpc({
          jsonrpc: '2.0',
          id,
          error: {
            code: -32602,
            message: 'Missing or invalid resource uri'
          }
        });
        return;
      }
      try {
        const res = readMcpResource(uri, ROOT_DIR);
        sendJsonRpc({
          jsonrpc: '2.0',
          id,
          result: res
        });
      } catch (resErr: any) {
        sendJsonRpc({
          jsonrpc: '2.0',
          id,
          error: {
            code: resErr?.code || -32603,
            message: resErr?.message || `Failed to read resource: ${uri}`
          }
        });
      }
      return;
    }

    if (method === 'tools/list') {
      sendJsonRpc({
        jsonrpc: '2.0',
        id,
        result: {
          tools: TOOLS
        }
      });
      return;
    }

    if (method === 'tools/call') {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};

      try {
        const result = await handleToolCall(toolName, toolArgs);
        if (result && result.__mcpAppResult) {
          sendJsonRpc({
            jsonrpc: '2.0',
            id,
            result: {
              content: [
                {
                  type: 'text',
                  text: result.contentText
                }
              ],
              structuredContent: result.structuredContent
            }
          });
        } else {
          sendJsonRpc({
            jsonrpc: '2.0',
            id,
            result: {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(result, null, 2)
                }
              ]
            }
          });
        }
      } catch (toolErr: any) {
        sendJsonRpc({
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [
              {
                type: 'text',
                text: `Error ejecutando ${toolName}: ${toolErr.message}`
              }
            ]
          }
        });
      }
      return;
    }

    // Unknown method
    if (id !== undefined) {
      sendJsonRpc({
        jsonrpc: '2.0',
        id,
        error: {
          code: -32601,
          message: `Método desconocido: ${method}`
        }
      });
    }
  } catch (parseErr: any) {
    sendJsonRpc({
      jsonrpc: '2.0',
      id: null,
      error: {
        code: -32700,
        message: 'Parse error: invalid JSON'
      }
    });
  }
});
