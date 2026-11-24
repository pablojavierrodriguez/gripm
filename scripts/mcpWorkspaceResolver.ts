import fs from 'node:fs';
import path from 'node:path';
import { loadRegistryFile, resolveProjectIdentity } from './registryConfig.js';
import { isAllowedBrowsePath, isSystemRootDir } from '../server/services/fsExplorer.ts';

export interface McpRoot {
  uri: string;
  name?: string;
}

export interface ProjectMeta {
  id: string;
  name: string;
  codePrefix: string;
  repoPath?: string;
  description?: string;
  isDemo?: boolean;
  storageType?: 'json' | 'markdown';
  backlogDir?: string;
  createdAt: string;
  error?: string;
}

export interface RegistryData {
  activeProjectId: string;
  projects: ProjectMeta[];
}

export interface ResolveWorkspaceOptions {
  rootDir: string;
  argv?: string[];
  mcpRoots?: McpRoot[];
  explicitRepoPath?: string;
}

/**
 * Converts a file:// URI into a local filesystem path across Windows and POSIX.
 * Returns null for non-file URIs, remote hostnames, or malformed URIs.
 */
export function parseFileUri(uri: string, targetPlatform: NodeJS.Platform = process.platform): string | null {
  if (!uri || typeof uri !== 'string') return null;
  let parsed: URL;
  try {
    parsed = new URL(uri.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== 'file:') return null;
  if (parsed.hostname && parsed.hostname.toLowerCase() !== 'localhost') {
    return null;
  }

  let pathname: string;
  try {
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    return null;
  }

  if (!pathname) return null;

  // Windows drive-letter URI: file:///C:/Users/... -> C:\Users\...
  if (/^\/[A-Za-z]:(?:\/|$)/.test(pathname)) {
    const winPath = pathname.slice(1);
    if (targetPlatform === 'win32') {
      return path.win32.normalize(winPath);
    }
    return path.posix.normalize(winPath);
  }

  // POSIX path URI: file:///home/user/repo -> /home/user/repo
  return path.posix.normalize(pathname);
}

/**
 * Enforces SEC-03 containment and directory existence checks on a workspace path.
 */
export function validateWorkspacePath(rawPath: string, knownRoots: string[] = [], label = 'repoPath'): string {
  if (!rawPath || typeof rawPath !== 'string' || !rawPath.trim()) {
    throw new Error(`[MCP Security] Error: '${label}' debe ser una ruta de directorio no vacia.`);
  }

  const resolved = path.resolve(rawPath.trim());

  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw new Error(`[MCP Security] Error: La ruta provista en ${label} '${resolved}' no existe o no es un directorio.`);
  }

  if (isSystemRootDir(resolved)) {
    throw new Error(`[MCP Security] Error: La ruta provista en ${label} '${resolved}' es una raiz o directorio protegido del sistema.`);
  }

  if (!isAllowedBrowsePath(resolved, knownRoots)) {
    throw new Error(`[MCP Security] Error: La ruta provista en ${label} '${resolved}' esta fuera de las rutas autorizadas de contencion.`);
  }

  return resolved;
}

export function hasGripmBacklog(repoPath: string): { hasBacklog: boolean; storageType: 'markdown' | 'json' } {
  const hasMd = fs.existsSync(path.join(repoPath, 'backlog/tasks'));
  const hasJson = fs.existsSync(path.join(repoPath, '.gripm/backlog.json'));
  return {
    hasBacklog: hasMd || hasJson,
    storageType: hasMd ? 'markdown' : 'json'
  };
}

export function getCliRepoArg(argv: string[] = process.argv.slice(2)): string | null {
  const repoIdx = argv.findIndex(a => a === '--repo' || a === '-r' || a === '-p');
  if (repoIdx !== -1 && argv[repoIdx + 1]) {
    return argv[repoIdx + 1];
  }
  return null;
}

function upsertWorkspaceProject(reg: RegistryData, repoPath: string, setActive: boolean): ProjectMeta {
  const resolved = path.resolve(repoPath);
  const { storageType } = hasGripmBacklog(resolved);
  const existing = reg.projects.find(p => p.repoPath && path.resolve(p.repoPath) === resolved);
  const identity = resolveProjectIdentity(resolved);

  if (existing) {
    if (identity.id && identity.id !== existing.id) {
      existing.id = identity.id;
    }
    existing.name = identity.name || existing.name;
    existing.codePrefix = identity.codePrefix || existing.codePrefix;
    if (setActive) {
      reg.activeProjectId = existing.id;
    }
    return existing;
  }

  const synthProject: ProjectMeta = {
    id: identity.id,
    name: identity.name,
    codePrefix: identity.codePrefix,
    repoPath: resolved,
    storageType,
    backlogDir: 'backlog',
    createdAt: new Date().toISOString()
  };
  reg.projects.unshift(synthProject);
  if (setActive) {
    reg.activeProjectId = synthProject.id;
  }
  return synthProject;
}

/**
 * Resolves the active registry and workspace projects with deterministic precedence:
 *   repoPath arg -> (projectId lookup in caller) -> MCP roots -> --repo -> process.cwd()
 */
export function resolveWorkspaceRegistry(options: ResolveWorkspaceOptions): RegistryData {
  let reg: RegistryData = loadRegistryFile(options.rootDir);
  if (!reg || !Array.isArray(reg.projects)) {
    reg = { activeProjectId: '', projects: [] };
  }

  const knownRoots = (reg.projects || []).map(p => p.repoPath || '').filter(Boolean);

  // 1. Lowest dynamic fallback: process.cwd() if it contains a Gripm backlog
  const cwd = process.cwd();
  if (hasGripmBacklog(cwd).hasBacklog) {
    try {
      const validCwd = validateWorkspacePath(cwd, knownRoots, 'cwd');
      upsertWorkspaceProject(reg, validCwd, true);
    } catch {
      // Ignore invalid cwd silently
    }
  }

  // 2. Legacy --repo / -r / -p CLI flag (strictly validated with SEC-03)
  const cliRepoRaw = getCliRepoArg(options.argv ?? process.argv.slice(2));
  if (cliRepoRaw) {
    const cliRepo = validateWorkspacePath(cliRepoRaw, knownRoots, '--repo');
    upsertWorkspaceProject(reg, cliRepo, true);
  }

  // 3. Client-advertised MCP roots (auto-discover backlogs, skip invalid/out-of-bounds roots safely)
  if (Array.isArray(options.mcpRoots) && options.mcpRoots.length > 0) {
    let firstRootProjectId = '';
    for (const root of options.mcpRoots) {
      if (!root || typeof root.uri !== 'string') continue;
      const parsedPath = parseFileUri(root.uri);
      if (!parsedPath) continue;
      try {
        const validatedRoot = validateWorkspacePath(parsedPath, knownRoots, 'MCP root');
        if (hasGripmBacklog(validatedRoot).hasBacklog) {
          const proj = upsertWorkspaceProject(reg, validatedRoot, false);
          if (!firstRootProjectId) {
            firstRootProjectId = proj.id;
          }
        }
      } catch {
        // SEC-03: Silently skip out-of-bounds, non-existent, or protected MCP roots
      }
    }
    if (firstRootProjectId) {
      reg.activeProjectId = firstRootProjectId;
    }
  }

  // 4. Highest priority: explicit repoPath tool argument (strictly validated with SEC-03)
  if (options.explicitRepoPath !== undefined) {
    const validatedExplicit = validateWorkspacePath(options.explicitRepoPath, knownRoots, 'repoPath');
    upsertWorkspaceProject(reg, validatedExplicit, true);
  }

  return reg;
}

/**
 * Selects the target project from a resolved registry using precedence:
 *   explicit repoPath -> explicit projectId -> activeProjectId -> projects[0]
 */
export function resolveTargetProject(
  reg: RegistryData,
  args: { repoPath?: string; projectId?: string } = {}
): ProjectMeta | undefined {
  if (args.repoPath !== undefined) {
    const resolved = path.resolve(args.repoPath);
    return reg.projects.find(p => p.repoPath && path.resolve(p.repoPath) === resolved)
      || reg.projects.find(p => p.id === reg.activeProjectId);
  }

  if (args.projectId) {
    return reg.projects.find(p => p.id === args.projectId)
      || reg.projects.find(p => p.id === reg.activeProjectId)
      || reg.projects[0];
  }

  return reg.projects.find(p => p.id === reg.activeProjectId) || reg.projects[0];
}
