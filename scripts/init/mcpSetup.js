/**
 * scripts/init/mcpSetup.js
 *
 * Non-destructive, idempotent multi-harness MCP auto-configuration (DEV-374).
 * Supports Claude Code (.mcp.json), Cursor (.cursor/mcp.json),
 * VS Code Copilot (.vscode/mcp.json), Windsurf (.windsurf/mcp.json),
 * and OpenCode (opencode.json), preserving all existing third-party MCP servers.
 */

import fs from 'node:fs';
import path from 'node:path';

export const MCP_HARNESS_SPECS = {
  claude: {
    id: 'claude',
    label: 'Claude Code',
    relPath: '.mcp.json',
    containerKey: 'mcpServers',
    serverName: 'gripm',
    buildEntry: () => ({
      command: 'npx',
      args: ['-y', '-p', '@gripm/board', 'gripm-mcp']
    }),
    detectPaths: ['.mcp.json', 'CLAUDE.md', '.claude']
  },
  cursor: {
    id: 'cursor',
    label: 'Cursor',
    relPath: '.cursor/mcp.json',
    containerKey: 'mcpServers',
    serverName: 'gripm',
    buildEntry: () => ({
      command: 'npx',
      args: ['-y', '-p', '@gripm/board', 'gripm-mcp']
    }),
    detectPaths: ['.cursor', '.cursorrules']
  },
  copilot: {
    id: 'copilot',
    label: 'VS Code Copilot',
    relPath: '.vscode/mcp.json',
    containerKey: 'servers',
    serverName: 'gripm',
    buildEntry: () => ({
      type: 'stdio',
      command: 'npx',
      args: ['-y', '-p', '@gripm/board', 'gripm-mcp']
    }),
    detectPaths: ['.vscode', '.github/copilot-instructions.md']
  },
  windsurf: {
    id: 'windsurf',
    label: 'Windsurf',
    relPath: '.windsurf/mcp.json',
    containerKey: 'mcpServers',
    serverName: 'gripm',
    buildEntry: () => ({
      command: 'npx',
      args: ['-y', '-p', '@gripm/board', 'gripm-mcp']
    }),
    detectPaths: ['.windsurf', '.windsurfrules']
  },
  opencode: {
    id: 'opencode',
    label: 'OpenCode',
    relPath: 'opencode.json',
    containerKey: 'mcp',
    serverName: 'gripm',
    buildEntry: () => ({
      type: 'local',
      command: ['npx', '-y', '-p', '@gripm/board', 'gripm-mcp'],
      enabled: true
    }),
    detectPaths: ['opencode.json']
  }
};

export const DEFAULT_MCP_HARNESSES = ['claude', 'cursor', 'copilot'];
export const ALL_MCP_HARNESSES = Object.keys(MCP_HARNESS_SPECS);

const HARNESS_ALIASES = {
  'claude': 'claude',
  'claude-code': 'claude',
  'cursor': 'cursor',
  'copilot': 'copilot',
  'vscode': 'copilot',
  'vs-code': 'copilot',
  'windsurf': 'windsurf',
  'opencode': 'opencode',
  'open-code': 'opencode'
};

export function normalizeMcpHarnessList(raw) {
  if (!raw) return null;
  const list = Array.isArray(raw) ? raw : String(raw).split(',');
  const result = [];
  for (const item of list) {
    const clean = String(item || '').trim().toLowerCase();
    if (!clean) continue;
    if (clean === 'all') return [...ALL_MCP_HARNESSES];
    const mapped = HARNESS_ALIASES[clean];
    if (!mapped) {
      throw new Error(`Unknown MCP harness "${item}". Supported: ${ALL_MCP_HARNESSES.join(', ')}, all`);
    }
    if (!result.includes(mapped)) result.push(mapped);
  }
  return result.length > 0 ? result : null;
}

/**
 * Detects installed/configured project-level harnesses in targetRepo.
 */
export function detectProjectHarnesses(targetRepo) {
  const detected = [];
  for (const [id, spec] of Object.entries(MCP_HARNESS_SPECS)) {
    const found = spec.detectPaths.some(rel => fs.existsSync(path.join(targetRepo, rel)));
    if (found) detected.push(id);
  }
  return detected;
}

function deepEqualJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function writeFileAtomically(filePath, content) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

/**
 * Non-destructively merges a gripm-mcp server entry into a single harness JSON config file.
 * Preserves all existing top-level keys and third-party MCP servers intact.
 */
export function mergeMcpConfigFile(targetRepo, harnessId, options = {}) {
  const spec = MCP_HARNESS_SPECS[harnessId];
  if (!spec) {
    throw new Error(`Unsupported MCP harness "${harnessId}".`);
  }

  const filePath = path.join(targetRepo, spec.relPath);
  const existed = fs.existsSync(filePath);
  let doc = {};

  if (existed) {
    const raw = fs.readFileSync(filePath, 'utf8');
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Root JSON value must be an object.');
      }
      doc = parsed;
    } catch (err) {
      throw new Error(`Cannot merge MCP config in ${spec.relPath}: invalid JSON (${err.message}). File was left untouched.`);
    }
  }

  const existingContainer = doc[spec.containerKey];
  const container = (existingContainer && typeof existingContainer === 'object' && !Array.isArray(existingContainer))
    ? { ...existingContainer }
    : {};

  const desiredEntry = spec.buildEntry();
  const prevEntry = container[spec.serverName];

  if (existed && prevEntry && deepEqualJson(prevEntry, desiredEntry)) {
    return {
      harness: harnessId,
      label: spec.label,
      relPath: spec.relPath,
      filePath,
      status: 'unchanged'
    };
  }

  container[spec.serverName] = desiredEntry;
  const mergedDoc = {
    ...doc,
    [spec.containerKey]: container
  };

  if (!options.dryRun) {
    writeFileAtomically(filePath, JSON.stringify(mergedDoc, null, 2) + '\n');
  }

  return {
    harness: harnessId,
    label: spec.label,
    relPath: spec.relPath,
    filePath,
    status: existed ? 'merged' : 'created'
  };
}

/**
 * Configures gripm-mcp across multiple harnesses in targetRepo.
 * If options.harnesses is omitted, uses detected harnesses + core defaults (claude, cursor, copilot).
 */
export function runMcpMultiHarnessSetup(targetRepo, options = {}) {
  const explicit = normalizeMcpHarnessList(options.harnesses);
  let targets;
  if (explicit) {
    targets = explicit;
  } else if (options.all) {
    targets = [...ALL_MCP_HARNESSES];
  } else {
    const detected = detectProjectHarnesses(targetRepo);
    targets = Array.from(new Set([...DEFAULT_MCP_HARNESSES, ...detected]));
  }

  const results = [];
  for (const harnessId of targets) {
    results.push(mergeMcpConfigFile(targetRepo, harnessId, { dryRun: Boolean(options.dryRun) }));
  }

  if (!options.silent) {
    const isEn = options.isEn !== false;
    const prefix = options.dryRun ? '[DRY-RUN] ' : '';
    for (const r of results) {
      const icon = r.status === 'unchanged' ? '•' : '✅';
      const actionLabel = r.status === 'created'
        ? (isEn ? 'created' : 'creado')
        : (r.status === 'merged' ? (isEn ? 'merged' : 'fusionado') : (isEn ? 'unchanged' : 'sin cambios'));
      console.log(`  ${icon} ${prefix}MCP (${r.label}): ${r.relPath} (${actionLabel})`);
    }
  }

  return {
    ok: true,
    harnesses: targets,
    results
  };
}
