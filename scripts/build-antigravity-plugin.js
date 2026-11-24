#!/usr/bin/env node
/**
 * scripts/build-antigravity-plugin.js
 * Deterministic builder & validator for the native Antigravity plugin.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '..');
export const MAX_RULES_BYTES = 2048;

export const ALLOWED_MANIFEST_FIELDS = new Set([
  'name', 'displayName', 'version', 'description', 'logo',
  'suggestedPrompts', 'author', 'homepage', 'repository', 'disabled',
]);

export const FORBIDDEN_PLAYBOOK_ITEMS = [
  'pm-orchestrator', 'principal-engineer', 'qa-auditor', 'product-designer',
  'code-level-ux-auditor', 'market-researcher', 'release-management',
  'TEAM_PLAYBOOK.md', 'STATE_MACHINE.md', 'git-workflow.md',
];

const EM_OR_EN_DASH_RE = /[\u2013\u2014]/;

export function renderPluginManifest(pkgVersion) {
  return {
    name: 'gripm',
    displayName: 'Gripm',
    version: pkgVersion,
    description:
      'Local-first Agile & Product Management cockpit with Markdown backlog, MCP server, and mechanical quality gates.',
    logo: 'assets/logo.svg',
    suggestedPrompts: [
      'List all open tasks in this repository Gripm backlog',
      'Show project health stats and current sprint progress',
      'Create a new backlog task with structured acceptance criteria',
    ],
    author: { name: 'gripm Contributors', url: 'https://github.com/pablojavierrodriguez/gripm' },
    homepage: 'https://github.com/pablojavierrodriguez/gripm#readme',
    repository: { type: 'git', url: 'https://github.com/pablojavierrodriguez/gripm' },
  };
}

export function renderMcpConfig() {
  return {
    mcpServers: {
      board: { command: 'node', args: ['${PLUGIN_ROOT}/bin/gripm-mcp.js'] },
    },
  };
}

export function renderHooksConfig() {
  return {
    'gripm-board-session': {
      enabled: false,
      SessionStart: [{ type: 'command', command: 'node ./scripts/hooks/session-start.mjs', timeout: 5 }],
    },
    'gripm-board-status-guard': {
      enabled: false,
      PreToolUse: [
        {
          matcher: '.*gripm_update_task|.*gripm_bulk_update_tasks',
          hooks: [{ type: 'command', command: 'node ./scripts/hooks/pre-tool-use.mjs', timeout: 5 }],
        },
      ],
    },
  };
}

export function renderPluginRules() {
  return [
    '# Gripm - Workspace Backlog Guidance',
    '',
    'Use the bundled `gripm` MCP server (`gripm_board_*`) and `gripm` skill **only** when the active workspace already contains a Gripm backlog (`backlog/tasks/` or `.gripm/`).',
    '',
    '- **Silent by default:** If the workspace has no `backlog/tasks/` or `.gripm/`, do not mention Gripm, do not suggest backlog scaffolding, and do not create task files unless the user explicitly asks.',
    '- **When a Gripm backlog is present:**',
    '  - Read `skills/gripm/SKILL.md` only when you need tool parameter details.',
    '  - Move a task to `doing` before editing code and tick acceptance criteria with `gripm_update_task` as they are verified.',
    '  - Never promote a task to `done` during development; `ready` is the terminal dev state.',
    '',
  ].join('\n');
}

function writeIfChanged(absPath, content) {
  const existing = fs.existsSync(absPath) ? fs.readFileSync(absPath, 'utf8') : null;
  if (existing === content) return false;
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, content, 'utf8');
  return true;
}

function cleanUnexpectedSkills(skillsRoot) {
  if (!fs.existsSync(skillsRoot)) return;
  for (const entry of fs.readdirSync(skillsRoot, { withFileTypes: true })) {
    if (entry.name !== 'gripm') fs.rmSync(path.join(skillsRoot, entry.name), { recursive: true, force: true });
  }
  const gripmDir = path.join(skillsRoot, 'gripm');
  if (fs.existsSync(gripmDir)) {
    for (const entry of fs.readdirSync(gripmDir, { withFileTypes: true })) {
      if (entry.name !== 'SKILL.md') fs.rmSync(path.join(gripmDir, entry.name), { recursive: true, force: true });
    }
  }
}

export function buildPluginBundle(root = REPO_ROOT) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const sourceSkillPath = path.join(root, '.agents/skills/gripm/SKILL.md');
  if (!fs.existsSync(sourceSkillPath)) {
    throw new Error('Missing canonical skill at .agents/skills/gripm/SKILL.md');
  }
  cleanUnexpectedSkills(path.join(root, 'skills'));
  const changed = [
    writeIfChanged(path.join(root, '.antigravity-plugin/plugin.json'), JSON.stringify(renderPluginManifest(pkg.version), null, 2) + '\n'),
    writeIfChanged(path.join(root, 'mcp_config.json'), JSON.stringify(renderMcpConfig(), null, 2) + '\n'),
    writeIfChanged(path.join(root, 'hooks.json'), JSON.stringify(renderHooksConfig(), null, 2) + '\n'),
    writeIfChanged(path.join(root, 'rules/AGENTS.md'), renderPluginRules()),
    writeIfChanged(path.join(root, 'skills/gripm/SKILL.md'), fs.readFileSync(sourceSkillPath, 'utf8')),
  ].filter(Boolean).length;
  return { changed, version: pkg.version };
}

function walkStrings(val, visitor) {
  if (typeof val === 'string') visitor(val);
  else if (Array.isArray(val)) val.forEach((v) => walkStrings(v, visitor));
  else if (val && typeof val === 'object') Object.values(val).forEach((v) => walkStrings(v, visitor));
}

function readJsonSafe(absPath, label, errors) {
  if (!fs.existsSync(absPath)) {
    errors.push(`${label} is missing`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(absPath, 'utf8'));
  } catch (err) {
    errors.push(`${label} invalid JSON: ${err.message}`);
    return null;
  }
}

export function validatePluginBundle(root = REPO_ROOT) {
  const errors = [];
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

  const m = readJsonSafe(path.join(root, '.antigravity-plugin/plugin.json'), '.antigravity-plugin/plugin.json', errors);
  if (m) {
    for (const k of Object.keys(m)) {
      if (!ALLOWED_MANIFEST_FIELDS.has(k)) errors.push(`plugin.json has unsupported field "${k}"`);
    }
    if (m.name !== 'gripm') errors.push(`plugin.json name must be "gripm", got "${m.name}"`);
    if (m.version !== pkg.version) errors.push(`plugin.json version (${m.version}) != package.json (${pkg.version})`);
    if (!Array.isArray(m.suggestedPrompts) || m.suggestedPrompts.length !== 3) {
      errors.push('plugin.json suggestedPrompts must have exactly 3 prompts');
    }
    if (!m.logo || path.isAbsolute(m.logo) || /^https?:\/\//i.test(m.logo)) {
      errors.push('plugin.json logo must be a relative path');
    } else if (!fs.existsSync(path.join(root, m.logo))) {
      errors.push(`plugin.json logo target missing: ${m.logo}`);
    }
    walkStrings(m, (s) => {
      if (EM_OR_EN_DASH_RE.test(s)) errors.push(`plugin.json contains em/en-dash in "${s}"`);
    });
  }

  const cfg = readJsonSafe(path.join(root, 'mcp_config.json'), 'mcp_config.json', errors);
  if (cfg) {
    const srv = cfg.mcpServers?.board;
    if (!srv || srv.command !== 'node' || !Array.isArray(srv.args) || !srv.args.includes('${PLUGIN_ROOT}/bin/gripm-mcp.js')) {
      errors.push('mcp_config.json must define mcpServers.board using node ${PLUGIN_ROOT}/bin/gripm-mcp.js');
    }
    if (cfg.mcpServers?.gripm) errors.push('mcp_config.json must not use redundant server key "gripm"');
  }

  const rulesPath = path.join(root, 'rules/AGENTS.md');
  if (!fs.existsSync(rulesPath)) {
    errors.push('rules/AGENTS.md is missing');
  } else {
    const rules = fs.readFileSync(rulesPath, 'utf8');
    if (rules.replace(/\r\n/g, '\n').startsWith('---\n')) errors.push('rules/AGENTS.md must not have YAML frontmatter');
    if (Buffer.byteLength(rules, 'utf8') >= MAX_RULES_BYTES) errors.push('rules/AGENTS.md exceeds 2048 bytes');
    if (EM_OR_EN_DASH_RE.test(rules)) errors.push('rules/AGENTS.md contains em/en-dash');
  }

  const pluginSkill = path.join(root, 'skills/gripm/SKILL.md');
  const canonicalSkill = path.join(root, '.agents/skills/gripm/SKILL.md');
  if (!fs.existsSync(pluginSkill)) {
    errors.push('skills/gripm/SKILL.md is missing');
  } else if (fs.existsSync(canonicalSkill) && fs.readFileSync(pluginSkill, 'utf8') !== fs.readFileSync(canonicalSkill, 'utf8')) {
    errors.push('skills/gripm/SKILL.md is out of sync with .agents/skills/gripm/SKILL.md');
  }

  for (const dir of ['skills', 'rules', 'agents', '.antigravity-plugin']) {
    const absDir = path.join(root, dir);
    if (!fs.existsSync(absDir)) continue;
    for (const entry of fs.readdirSync(absDir)) {
      if (FORBIDDEN_PLAYBOOK_ITEMS.includes(entry)) {
        errors.push(`Playbook dogfooding artifact leaked into plugin directory ${dir}/${entry}`);
      }
    }
  }

  if (!fs.existsSync(path.join(root, 'bin/gripm-mcp.js'))) errors.push('bin/gripm-mcp.js is missing');
  if (fs.existsSync(path.join(root, 'hooks/hooks.json'))) errors.push('hooks/hooks.json must not exist; use root hooks.json');
  const hooksCfg = readJsonSafe(path.join(root, 'hooks.json'), 'hooks.json', errors);
  if (hooksCfg) {
    for (const group of ['gripm-board-session', 'gripm-board-status-guard']) {
      if (!hooksCfg[group] || hooksCfg[group].enabled !== false) errors.push(`hooks.json "${group}" must have enabled: false`);
    }
    const ss = hooksCfg['gripm-board-session']?.SessionStart;
    const ptu = hooksCfg['gripm-board-status-guard']?.PreToolUse;
    const handlers = [
      ...(Array.isArray(ss) ? ss : (errors.push('hooks.json SessionStart must be an array'), [])),
      ...(Array.isArray(ptu) ? ptu.flatMap((g) => (g?.matcher && Array.isArray(g.hooks) ? g.hooks : (errors.push('hooks.json PreToolUse must use { matcher, hooks }'), []))) : (errors.push('hooks.json PreToolUse must be an array'), [])),
    ];
    for (const h of handlers) {
      const m = String(h?.command || '').match(/(\.\/scripts\/hooks\/[\w.-]+)/);
      const target = m ? path.join(root, m[1]) : null;
      if (!target || !fs.existsSync(target)) errors.push(`hooks.json handler missing on disk: ${h?.command}`);
      else if (EM_OR_EN_DASH_RE.test(fs.readFileSync(target, 'utf8'))) errors.push(`${m[1]} contains em/en-dash`);
    }
    walkStrings(hooksCfg, (s) => { if (EM_OR_EN_DASH_RE.test(s)) errors.push(`hooks.json contains em/en-dash in "${s}"`); });
  }
  return errors;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const res = process.argv.includes('--check') ? null : buildPluginBundle(REPO_ROOT);
  const errors = validatePluginBundle(REPO_ROOT);
  if (errors.length > 0) {
    errors.forEach((e) => console.error(`  ✖ ${e}`));
    process.exit(1);
  }
  console.log(
    res
      ? `  ✔ Antigravity plugin bundle synced (v${res.version}, ${res.changed} file(s) updated).`
      : '  ✔ Antigravity plugin bundle is valid and in sync.'
  );
}
