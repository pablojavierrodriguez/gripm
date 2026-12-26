/**
 * scripts/mcpHandlers/projectHealthToolHandlers.ts
 *
 * MCP tool handlers for releases, retrospectives, and repository health diagnostics.
 */

import fs from 'node:fs';
import path from 'node:path';
import { atomicWriteFileSync } from '../../server/services/atomicWrite.ts';
import { BacklogService } from '../../server/services/backlogService.ts';
import { scanCodebase } from '../../server/services/auditService.ts';
import {
  type ProjectMeta,
  type RegistryData,
  resolveTargetProject
} from '../mcpWorkspaceResolver.ts';

interface ReleaseRecord {
  version: string;
  status?: string;
  date?: string;
  title?: string;
  itemCodes?: string[];
  itemCount?: number;
}

interface ReleaseTaskRecord {
  id?: string;
  code?: string;
  title?: string;
  status?: string;
  priority?: string;
  type?: string;
  milestone?: string;
  targetSprint?: string;
}

interface RetroSummary {
  file: string;
  path: string;
  title: string;
  date: string;
}

const MCP_PROJECT_HEALTH_TOOL_NAMES = new Set([
  'gripm_list_releases',
  'gripm_create_retro',
  'gripm_list_retros',
  'gripm_get_repo_health'
]);

export function isMcpProjectHealthTool(name: string): boolean {
  return MCP_PROJECT_HEALTH_TOOL_NAMES.has(name);
}

function readTasksForProject(project: ProjectMeta): ReleaseTaskRecord[] {
  return BacklogService.listTasks(project, { includeDeleted: true }) as ReleaseTaskRecord[];
}

function loadReleasesFromDisk(
  targetProject: ProjectMeta,
  rootDir: string,
  allTasks: ReleaseTaskRecord[]
): ReleaseRecord[] {
  let releases: ReleaseRecord[] = [];
  const repoPath = targetProject.repoPath || rootDir;
  const releasesJsonPath = path.join(repoPath, targetProject.backlogDir || 'backlog', 'releases.json');
  const gripmReleasesPath = path.join(repoPath, '.gripm/releases.json');
  const dataReleasesPath = path.join(rootDir, 'data/releases.json');

  if (fs.existsSync(releasesJsonPath)) {
    try { releases = JSON.parse(fs.readFileSync(releasesJsonPath, 'utf8')); } catch {}
  } else if (fs.existsSync(gripmReleasesPath)) {
    try { releases = JSON.parse(fs.readFileSync(gripmReleasesPath, 'utf8')); } catch {}
  } else if (fs.existsSync(dataReleasesPath)) {
    try { releases = JSON.parse(fs.readFileSync(dataReleasesPath, 'utf8')); } catch {}
  }

  if (releases.length > 0) return releases;

  const knownCodes = new Set(allTasks.map(t => (t.code || t.id || '').toUpperCase()).filter(Boolean));
  const codePrefix = (targetProject.codePrefix || '').toUpperCase().trim();
  const notesPaths = [
    path.join(repoPath, 'docs/RELEASE_NOTES.md'),
    path.join(repoPath, 'docs/releasenotes.md'),
    path.join(repoPath, 'RELEASE_NOTES.md'),
    path.join(repoPath, 'releasenotes.md'),
    path.join(repoPath, 'CHANGELOG.md')
  ];

  for (const np of notesPaths) {
    if (!fs.existsSync(np)) continue;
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
          const code = t.code || t.id;
          if (m && m === version && code) itemCodesSet.add(code);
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

  return releases;
}

export async function handleMcpProjectHealthToolCall(
  name: string,
  args: Record<string, unknown>,
  registry: RegistryData,
  rootDir: string
): Promise<unknown> {
  if (name === 'gripm_list_releases') {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error('No hay proyectos registrados en gripm.');

    const allTasks = readTasksForProject(targetProject);
    const releases = loadReleasesFromDisk(targetProject, rootDir, allTasks);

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

      const relatedCodes = new Set((foundRelease.itemCodes || []).map(c => c.toLowerCase()));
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

    const sprintKey = String(args.sprintId || args.sprintName || 'sprint')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-');
    const retrosDir = path.join(targetProject.repoPath || rootDir, targetProject.backlogDir || 'backlog', 'retros');
    if (!fs.existsSync(retrosDir)) {
      fs.mkdirSync(retrosDir, { recursive: true });
    }

    const today = new Date().toISOString().split('T')[0];
    const sprintTitle = args.sprintName || args.sprintId;
    const filePath = path.join(retrosDir, `${sprintKey}-retro.md`);
    const actions = Array.isArray(args.actions) ? args.actions.map(String) : [];

    const mdContent = `# Retrospectiva - ${sprintTitle}

**Fecha:** ${today}  
**Sprint:** ${sprintTitle}  
**Proyecto:** ${targetProject.name}

---

## 🟢 Fortalezas (¿Qué funcionó bien y debe repetirse?)
${typeof args.whatWentWell === 'string' && args.whatWentWell ? args.whatWentWell.trim() : 'No se registraron comentarios específicos.'}

## 🔴 Problemas (¿Qué falló, se rompió o tomó más tiempo del esperado?)
${typeof args.whatWentWrong === 'string' && args.whatWentWrong ? args.whatWentWrong.trim() : 'No se registraron incidentes críticos.'}

## 🟡 Eficiencia (¿Qué podría haberse hecho en menos pasos o con menos tokens?)
${typeof args.whatToImprove === 'string' && args.whatToImprove ? args.whatToImprove.trim() : 'Flujo eficiente y directo.'}

## 📌 Acciones Concretas (Compromisos y Mejoras)
${actions.length > 0
  ? actions.map(act => `- [ ] ${act}`).join('\n')
  : '- [ ] Continuar aplicando las buenas prácticas establecidas.'}
`;

    atomicWriteFileSync(filePath, mdContent, 'utf8');
    return {
      ok: true,
      sprint: sprintTitle,
      savedFile: filePath,
      actionsCount: actions.length
    };
  }

  if (name === 'gripm_list_retros') {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error('Proyecto no encontrado.');

    const retrosDir = path.join(targetProject.repoPath || rootDir, targetProject.backlogDir || 'backlog', 'retros');
    if (!fs.existsSync(retrosDir)) {
      return { ok: true, retros: [] };
    }

    const files = fs.readdirSync(retrosDir).filter(f => f.endsWith('.md'));
    const retros: RetroSummary[] = [];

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
    const category = typeof args.category === 'string' && args.category ? args.category : 'all';
    if (!validCategories.includes(category)) {
      throw new Error(`[MCP Validation] Invalid parameter 'category': must be one of [${validCategories.join(', ')}], received '${category}'.`);
    }

    const targetProject = resolveTargetProject(registry, args);
    const repoPath = targetProject?.repoPath || rootDir;
    const report = await scanCodebase(repoPath);
    const limit = typeof args.limit === 'number' ? args.limit : undefined;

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

  throw new Error(`Unknown project health tool: ${name}`);
}
