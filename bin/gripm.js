#!/usr/bin/env node
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// scripts/registryConfig.js
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
function getGripmHomeDir() {
  if (process.env.GRIPM_HOME) {
    return path.resolve(process.env.GRIPM_HOME);
  }
  if (process.env.XDG_CONFIG_HOME) {
    return path.join(process.env.XDG_CONFIG_HOME, "gripm");
  }
  return path.join(os.homedir(), ".gripm");
}
function getRegistryPath(pkgRoot = DEFAULT_PKG_ROOT) {
  if (process.env.GRIPM_REGISTRY_PATH) {
    return path.resolve(process.env.GRIPM_REGISTRY_PATH);
  }
  return path.join(getGripmHomeDir(), "registry.json");
}
function loadRegistryFile(pkgRoot = DEFAULT_PKG_ROOT) {
  const primaryPath = getRegistryPath(pkgRoot);
  try {
    if (primaryPath && fs.existsSync(primaryPath)) {
      const content = fs.readFileSync(primaryPath, "utf8");
      const data = JSON.parse(content);
      if (data && Array.isArray(data.projects) && data.projects.length > 0) {
        return data;
      }
    }
  } catch {
  }
  return { activeProjectId: "", projects: [] };
}
function atomicWriteFileSync(filePath, content, encoding = "utf8") {
  const resolvedPath = path.resolve(filePath);
  const targetDir = path.dirname(resolvedPath);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  const tempPath = `${resolvedPath}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`;
  let fd;
  let renamed = false;
  try {
    fd = fs.openSync(tempPath, "w");
    if (typeof content === "string") {
      fs.writeFileSync(fd, content, encoding);
    } else {
      fs.writeFileSync(fd, content);
    }
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = void 0;
    let attempts = 0;
    while (!renamed) {
      try {
        fs.renameSync(tempPath, resolvedPath);
        renamed = true;
      } catch (renameErr) {
        attempts++;
        if ((renameErr.code === "EPERM" || renameErr.code === "EACCES" || renameErr.code === "EBUSY") && attempts <= 5) {
          const end = Date.now() + 10;
          while (Date.now() < end) {
          }
          continue;
        }
        throw renameErr;
      }
    }
  } finally {
    if (fd !== void 0) {
      try {
        fs.closeSync(fd);
      } catch {
      }
    }
    if (!renamed && fs.existsSync(tempPath)) {
      try {
        fs.unlinkSync(tempPath);
      } catch {
      }
    }
  }
}
function saveRegistryFile(registry, pkgRoot = DEFAULT_PKG_ROOT) {
  const targetPath = getRegistryPath(pkgRoot);
  try {
    atomicWriteFileSync(targetPath, JSON.stringify(registry, null, 2), "utf8");
  } catch {
  }
}
function resolveProjectIdentity(repoPath) {
  const normalized = path.resolve(repoPath);
  let name = "";
  let explicitId = null;
  let codePrefix = "";
  const gripmCfgPath = path.join(normalized, ".gripm", "config.json");
  if (fs.existsSync(gripmCfgPath)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(gripmCfgPath, "utf8"));
      if (cfg.projectName || cfg.name) {
        name = cfg.projectName || cfg.name;
      }
      if (cfg.projectId || cfg.id) {
        explicitId = cfg.projectId || cfg.id;
      }
      if (cfg.codePrefix) {
        codePrefix = cfg.codePrefix;
      }
    } catch {
    }
  }
  if (!name) {
    const pkgJsonPath = path.join(normalized, "package.json");
    if (fs.existsSync(pkgJsonPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
        const pkgName = pkg.productName || pkg.displayName || pkg.name;
        if (pkgName) {
          name = pkgName;
          if (!codePrefix) {
            codePrefix = (pkg.codePrefix || pkgName.replace(/^@[^/]+\//, "").replace(/[^a-zA-Z0-9]/g, "").substring(0, 4)).toUpperCase();
          }
        }
      } catch {
      }
    }
  }
  if (!name) {
    name = path.basename(normalized);
  }
  if (!codePrefix) {
    codePrefix = name.replace(/^@[^/]+\//, "").replace(/[^a-zA-Z0-9]/g, "").substring(0, 4).toUpperCase() || "PROJ";
  }
  const id = explicitId || name.toLowerCase().replace(/^@[^/]+\//, "").replace(/[^a-z0-9_-]/g, "-");
  return {
    id,
    name,
    codePrefix
  };
}
var __filename, __dirname, DEFAULT_PKG_ROOT;
var init_registryConfig = __esm({
  "scripts/registryConfig.js"() {
    "use strict";
    __filename = fileURLToPath(import.meta.url);
    __dirname = path.dirname(__filename);
    DEFAULT_PKG_ROOT = path.resolve(__dirname, "..");
  }
});

// scripts/updateChecker.js
import fs2 from "node:fs";
import path2 from "node:path";
function semverGreaterThan(target, current) {
  if (!target || !current) return false;
  const cleanT = target.replace(/^v/, "").trim().split(".").map((n) => parseInt(n, 10) || 0);
  const cleanC = current.replace(/^v/, "").trim().split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const partT = cleanT[i] || 0;
    const partC = cleanC[i] || 0;
    if (partT > partC) return true;
    if (partT < partC) return false;
  }
  return false;
}
function getUpdateCachePath() {
  if (process.env.GRIPM_UPDATE_CACHE_PATH) {
    return path2.resolve(process.env.GRIPM_UPDATE_CACHE_PATH);
  }
  return path2.join(getGripmHomeDir(), CACHE_FILE_NAME);
}
function readUpdateCache() {
  try {
    const cachePath = getUpdateCachePath();
    if (!fs2.existsSync(cachePath)) return null;
    const content = fs2.readFileSync(cachePath, "utf8");
    return JSON.parse(content);
  } catch {
    return null;
  }
}
function writeUpdateCache(data) {
  const cachePath = getUpdateCachePath();
  try {
    const dir = path2.dirname(cachePath);
    if (!fs2.existsSync(dir)) {
      fs2.mkdirSync(dir, { recursive: true });
    }
    atomicWriteFileSync(cachePath, JSON.stringify(data, null, 2), "utf8");
  } catch {
  }
}
function isUpdateCheckDisabled() {
  const env = process.env.GRIPM_NO_UPDATE_CHECK;
  return env === "1" || env === "true";
}
function formatUpdateBanner(currentVersion2, latestVersion) {
  const cleanCurrent = (currentVersion2 || "").replace(/^v/, "").trim();
  const cleanLatest = (latestVersion || "").replace(/^v/, "").trim();
  return `  \u25B2 Actualizaci\xF3n disponible: v${cleanCurrent} \u2192 v${cleanLatest} \xB7 npm i -g @gripm/board@latest`;
}
function getCachedUpdateInfo(currentVersion2) {
  if (isUpdateCheckDisabled()) return null;
  const cached = readUpdateCache();
  if (cached && cached.hasUpdate && cached.latestVersion) {
    if (semverGreaterThan(cached.latestVersion, currentVersion2)) {
      return {
        hasUpdate: true,
        currentVersion: currentVersion2,
        latestVersion: cached.latestVersion,
        url: cached.url || `https://github.com/${GITHUB_REPO}/releases/latest`
      };
    } else {
      writeUpdateCache({
        ...cached,
        currentVersion: currentVersion2,
        hasUpdate: false
      });
    }
  }
  return null;
}
async function checkForUpdates(currentVersion2, { force = false, timeoutMs = 2e3 } = {}) {
  if (isUpdateCheckDisabled()) {
    return { hasUpdate: false, currentVersion: currentVersion2, latestVersion: currentVersion2, disabled: true };
  }
  const cached = readUpdateCache();
  const now = Date.now();
  if (!force && cached && cached.lastCheck && now - cached.lastCheck < CACHE_TTL_MS) {
    const hasUpdate = semverGreaterThan(cached.latestVersion, currentVersion2);
    return {
      hasUpdate,
      currentVersion: currentVersion2,
      latestVersion: cached.latestVersion || currentVersion2,
      url: cached.url || `https://github.com/${GITHUB_REPO}/releases/latest`,
      fromCache: true
    };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let latestVersion = "";
    let releaseUrl = `https://github.com/${GITHUB_REPO}/releases/latest`;
    try {
      const npmRes = await fetch(`https://registry.npmjs.org/${NPM_PACKAGE}/latest`, {
        signal: controller.signal,
        headers: {
          "Accept": "application/vnd.npm.install-v1+json; q=1.0, application/json; q=0.8, */*",
          "User-Agent": "gripm-cli"
        }
      });
      if (npmRes.ok) {
        const npmData = await npmRes.json();
        if (npmData && typeof npmData.version === "string") {
          latestVersion = npmData.version.trim();
          releaseUrl = `https://github.com/${GITHUB_REPO}/releases/tag/v${latestVersion}`;
        }
      }
    } catch {
    }
    if (!latestVersion) {
      try {
        const ghRes = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
          signal: controller.signal,
          headers: {
            "User-Agent": "gripm-cli",
            "Accept": "application/vnd.github.v3+json"
          }
        });
        if (ghRes.ok) {
          const ghData = await ghRes.json();
          const rawTag = ghData.tag_name || ghData.name || "";
          latestVersion = rawTag.replace(/^v/, "").trim();
          if (ghData.html_url) releaseUrl = ghData.html_url;
        }
      } catch {
      }
    }
    clearTimeout(timer);
    if (latestVersion) {
      const cleanLatest = latestVersion.replace(/^v/, "").trim();
      const hasUpdate = semverGreaterThan(cleanLatest, currentVersion2);
      const url = releaseUrl || `https://github.com/${GITHUB_REPO}/releases/tag/v${cleanLatest}`;
      const cacheData = {
        lastCheck: now,
        currentVersion: currentVersion2,
        latestVersion: cleanLatest,
        hasUpdate,
        url
      };
      writeUpdateCache(cacheData);
      return {
        hasUpdate,
        currentVersion: currentVersion2,
        latestVersion: cleanLatest,
        url,
        fromCache: false
      };
    } else {
      if (cached) {
        writeUpdateCache({ ...cached, lastCheck: now });
      } else {
        writeUpdateCache({ lastCheck: now, currentVersion: currentVersion2, latestVersion: currentVersion2, hasUpdate: false });
      }
    }
  } catch {
    if (cached) {
      writeUpdateCache({ ...cached, lastCheck: now });
    } else {
      writeUpdateCache({ lastCheck: now, currentVersion: currentVersion2, latestVersion: currentVersion2, hasUpdate: false });
    }
  }
  return {
    hasUpdate: cached ? semverGreaterThan(cached.latestVersion, currentVersion2) : false,
    currentVersion: currentVersion2,
    latestVersion: cached?.latestVersion || currentVersion2,
    fromCache: true
  };
}
var CACHE_FILE_NAME, CACHE_TTL_MS, NPM_PACKAGE, GITHUB_REPO;
var init_updateChecker = __esm({
  "scripts/updateChecker.js"() {
    "use strict";
    init_registryConfig();
    CACHE_FILE_NAME = "update-cache.json";
    CACHE_TTL_MS = 4 * 60 * 60 * 1e3;
    NPM_PACKAGE = "@gripm/board";
    GITHUB_REPO = "pablojavierrodriguez/gripm";
  }
});

// scripts/configSchema.js
function normalizeLocale(rawLocale, rawLanguage) {
  const candidate = rawLocale ?? rawLanguage ?? "en";
  const lowered = String(candidate || "en").trim().toLowerCase();
  return lowered.startsWith("es") ? "es" : "en";
}
function buildDefaultVisibleCardMetadata(methodology = "kanban") {
  return {
    module: true,
    sprint: methodology !== "kanban",
    release: true,
    acProgress: true,
    priority: true,
    parent: true,
    blocked: true,
    estimate: true
  };
}
function normalizeModules(rawModules, rawEnabledTabs, methodology = "kanban", calendarExport) {
  const m = rawModules && typeof rawModules === "object" ? rawModules : {};
  const t = rawEnabledTabs && typeof rawEnabledTabs === "object" ? rawEnabledTabs : {};
  const sprintDefault = methodology !== "kanban";
  const sprint = m.sprint !== void 0 ? Boolean(m.sprint) : t.sprint !== void 0 ? Boolean(t.sprint) : sprintDefault;
  const release = m.release !== void 0 ? Boolean(m.release) : t.release !== void 0 ? Boolean(t.release) : true;
  const timeline = m.timeline !== void 0 ? Boolean(m.timeline) : t.timeline !== void 0 ? Boolean(t.timeline) : false;
  const metrics = m.metrics !== void 0 ? Boolean(m.metrics) : t.metrics !== void 0 ? Boolean(t.metrics) : false;
  const calendar = m.calendar !== void 0 ? Boolean(m.calendar) : calendarExport !== void 0 ? Boolean(calendarExport) : false;
  return {
    sprint,
    release,
    calendar,
    timeline,
    metrics
  };
}
function normalizeArchiveConfig(rawArchive) {
  const a = rawArchive && typeof rawArchive === "object" ? rawArchive : {};
  return {
    autoOnRelease: a.autoOnRelease !== void 0 ? Boolean(a.autoOnRelease) : DEFAULT_ARCHIVE_CONFIG.autoOnRelease,
    includeDismissed: a.includeDismissed !== void 0 ? Boolean(a.includeDismissed) : DEFAULT_ARCHIVE_CONFIG.includeDismissed
  };
}
function normalizeGripmConfig(raw = {}) {
  const source = raw && typeof raw === "object" ? raw : {};
  const methodology = source.methodology || "kanban";
  const locale = normalizeLocale(source.locale, source.language);
  const modules = normalizeModules(source.modules, source.enabledTabs, methodology, source.calendarExport);
  const defaultMeta = buildDefaultVisibleCardMetadata(methodology);
  const rawMeta = source.visibleCardMetadata && typeof source.visibleCardMetadata === "object" ? source.visibleCardMetadata : {};
  const visibleCardMetadata = {
    ...defaultMeta,
    ...rawMeta
  };
  const archive = normalizeArchiveConfig(source.archive);
  const normalized = {
    ...source,
    locale,
    methodology,
    modules,
    visibleCardMetadata,
    archive
  };
  delete normalized.language;
  delete normalized.enabledTabs;
  return normalized;
}
function buildCanonicalConfigForWrite(configData = {}, existing = {}) {
  const base = normalizeGripmConfig(existing);
  const incoming = configData && typeof configData === "object" ? configData : {};
  const methodology = incoming.methodology || base.methodology || "kanban";
  const locale = normalizeLocale(
    incoming.locale ?? incoming.language,
    base.locale
  );
  const mergedModules = normalizeModules(
    incoming.modules ? { ...base.modules, ...incoming.modules } : base.modules,
    incoming.enabledTabs,
    methodology,
    incoming.calendarExport ?? base.calendarExport
  );
  const defaultMeta = buildDefaultVisibleCardMetadata(methodology);
  const mergedMeta = {
    ...defaultMeta,
    ...existing?.visibleCardMetadata || {},
    ...incoming.visibleCardMetadata || {}
  };
  if (methodology === "kanban" && incoming.visibleCardMetadata?.sprint === void 0 && existing?.visibleCardMetadata?.sprint === void 0) {
    mergedMeta.sprint = false;
  }
  const mergedArchive = normalizeArchiveConfig({
    ...base.archive,
    ...incoming.archive || {}
  });
  const merged = {
    ...base,
    ...incoming,
    locale,
    methodology,
    modules: mergedModules,
    visibleCardMetadata: mergedMeta,
    archive: mergedArchive
  };
  delete merged.language;
  delete merged.enabledTabs;
  delete merged._filepath;
  return merged;
}
var DEFAULT_ARCHIVE_CONFIG;
var init_configSchema = __esm({
  "scripts/configSchema.js"() {
    "use strict";
    DEFAULT_ARCHIVE_CONFIG = Object.freeze({
      autoOnRelease: true,
      includeDismissed: false
    });
  }
});

// node_modules/@gripm/playbook/scripts/lib/tier-templates.mjs
var init_tier_templates = __esm({
  "node_modules/@gripm/playbook/scripts/lib/tier-templates.mjs"() {
  }
});

// node_modules/@gripm/playbook/scripts/lib/antigravity-agents.mjs
var init_antigravity_agents = __esm({
  "node_modules/@gripm/playbook/scripts/lib/antigravity-agents.mjs"() {
    init_tier_templates();
  }
});

// node_modules/@gripm/playbook/scripts/lib/harness-templates.mjs
var init_harness_templates = __esm({
  "node_modules/@gripm/playbook/scripts/lib/harness-templates.mjs"() {
    init_tier_templates();
    init_antigravity_agents();
  }
});

// node_modules/@gripm/playbook/scripts/lib/selection.mjs
import fs5 from "node:fs";
import path5 from "node:path";
import { fileURLToPath as fileURLToPath4 } from "node:url";
function loadCatalogFromManifest(manifestOrRoot = null) {
  let manifest = null;
  if (typeof manifestOrRoot === "object" && manifestOrRoot !== null && !Array.isArray(manifestOrRoot)) {
    manifest = manifestOrRoot;
  } else {
    const root = typeof manifestOrRoot === "string" ? manifestOrRoot : PACKAGE_ROOT;
    const manifestPath = path5.join(root, ".playbook-manifest.json");
    if (fs5.existsSync(manifestPath)) {
      try {
        manifest = JSON.parse(fs5.readFileSync(manifestPath, "utf8"));
      } catch {
      }
    }
  }
  const skills = Array.isArray(manifest?.coreSkills) ? manifest.coreSkills : DEFAULT_CORE_SKILLS;
  return {
    skills,
    scripts: VALID_SCRIPTS,
    docs: VALID_DOCS,
    rules: VALID_RULES
  };
}
function parseSelectionList(input, validItems, itemType = "item") {
  if (input === null || input === void 0) return null;
  if (Array.isArray(input)) {
    const trimmed = input.map((s) => String(s).trim()).filter(Boolean);
    validateListItems(trimmed, validItems, itemType);
    return trimmed;
  }
  const str = String(input).trim();
  if (str === "all") return [...validItems];
  if (str === "none" || str === "") return [];
  const items = str.split(",").map((s) => s.trim()).filter(Boolean);
  validateListItems(items, validItems, itemType);
  return items;
}
function validateListItems(items, validItems, itemType) {
  for (const item of items) {
    if (!validItems.includes(item)) {
      const err = new Error(`Unknown ${itemType} "${item}". Available: ${validItems.join(", ")}`);
      err.code = "INVALID_SELECTION";
      throw err;
    }
  }
}
function getSkillChoices(availableSkills = DEFAULT_CORE_SKILLS) {
  return availableSkills.map((value) => ({
    value,
    label: SKILL_LABELS[value] || value
  }));
}
function getScriptChoices() {
  return VALID_SCRIPTS.map((value) => ({
    value,
    label: SCRIPT_LABELS[value] || value
  }));
}
function getDocChoices() {
  return VALID_DOCS.map((value) => ({
    value,
    label: DOC_LABELS[value] || value
  }));
}
function getRuleChoices() {
  return VALID_RULES.map((value) => ({
    value,
    label: RULE_LABELS[value] || value
  }));
}
var __filename4, PACKAGE_ROOT, DEFAULT_CORE_SKILLS, VALID_SCRIPTS, VALID_DOCS, VALID_RULES, PRESET_CHOICES, AUTOMATION_CHOICES, HARNESS_CHOICES, VALID_HARNESSES, SKILL_LABELS, SCRIPT_LABELS, DOC_LABELS, RULE_LABELS;
var init_selection = __esm({
  "node_modules/@gripm/playbook/scripts/lib/selection.mjs"() {
    init_tier_templates();
    __filename4 = fileURLToPath4(import.meta.url);
    PACKAGE_ROOT = path5.resolve(path5.dirname(__filename4), "..", "..");
    DEFAULT_CORE_SKILLS = [
      "pm-orchestrator",
      "market-researcher",
      "product-designer",
      "principal-engineer",
      "qa-auditor",
      "code-level-ux-auditor",
      "release-management"
    ];
    VALID_SCRIPTS = [
      "gate:qa",
      "gate:review",
      "audit:ux",
      "audit:ux:strict",
      "audit:repo",
      "audit:repo:strict",
      "check:loc",
      "validate:commit",
      "verify"
    ];
    VALID_DOCS = [
      "domain",
      "sprint-spec"
    ];
    VALID_RULES = [
      "team-playbook",
      "state-machine",
      "git-workflow"
    ];
    PRESET_CHOICES = [
      { value: "pragmatic", label: "Pragmatic - Critical engineering & a11y checks (ignores cosmetic style warnings)" },
      { value: "strict", label: "Strict    - Full catalog enforcement (touch ergonomics, anti-slop, typography)" }
    ];
    AUTOMATION_CHOICES = [
      { value: "automated", label: "Automated - Delivery state flow (draft -> doing -> review -> ready -> done) managed by sub-agents" },
      { value: "manual", label: "Manual    - Human-driven state transitions with agent assistance" }
    ];
    HARNESS_CHOICES = [
      { value: "antigravity", label: "Antigravity     - AGENTS.md + .agents/agents/*.md + .agents/ skills" },
      { value: "cursor", label: "Cursor          - .cursor/rules/*.mdc" },
      { value: "claude", label: "Claude Code     - CLAUDE.md + .claude/agents/*.md + .claude/commands/*.md" },
      { value: "copilot", label: "VS Code Copilot - .github/copilot-instructions.md" },
      { value: "windsurf", label: "Windsurf        - .windsurf/rules/playbook.md" },
      { value: "opencode", label: "OpenCode        - opencode.json (AGENTS.md is already canonical)" }
    ];
    VALID_HARNESSES = HARNESS_CHOICES.map((choice) => choice.value);
    SKILL_LABELS = {
      "pm-orchestrator": "pm-orchestrator      - Orchestration, Refinement Interview, Modes",
      "principal-engineer": "principal-engineer   - Architecture, typed implementation, blast radius",
      "qa-auditor": "qa-auditor           - Quality assurance, Verification Pyramid",
      "product-designer": "product-designer     - UI/UX design, design system, tokens, touch",
      "market-researcher": "market-researcher    - Market benchmarks, competitive analysis",
      "code-level-ux-auditor": "code-level-ux-auditor- Static UX auditing, a11y, layout collision",
      "release-management": "release-management   - 6-phase release protocol, SemVer, deploy, ready -> done"
    };
    SCRIPT_LABELS = {
      verify: "verify            - playbook verify (headless diff & pyramid verification)",
      "gate:qa": "gate:qa           - playbook gate (QA gatekeeper)",
      "gate:review": "gate:review       - playbook review (review items check)",
      "audit:ux": "audit:ux          - playbook audit (static UX auditor)",
      "audit:ux:strict": "audit:ux:strict   - playbook audit --strict",
      "audit:repo": "audit:repo        - playbook audit-repo (codebase health & anti-slop)",
      "audit:repo:strict": "audit:repo:strict - playbook audit-repo --strict",
      "check:loc": "check:loc         - playbook check-loc (file budget & modularity)",
      "validate:commit": "validate:commit   - playbook validate-commit (Conventional Commits)"
    };
    DOC_LABELS = {
      domain: "domain      - docs/DOMAIN_TEMPLATE.md (domain glossary template)",
      "sprint-spec": "sprint-spec - docs/sprints/SPRINT_SPEC_TEMPLATE.md (sprint spec template)"
    };
    RULE_LABELS = {
      "team-playbook": "team-playbook - .agents/TEAM_PLAYBOOK.md (roles and sub-agent contracts)",
      "state-machine": "state-machine - .agents/STATE_MACHINE.md (delivery status lifecycle: draft -> done)",
      "git-workflow": "git-workflow  - .agents/rules/git-workflow.md (Git discipline, worktrees, commits)"
    };
  }
});

// node_modules/@gripm/playbook/scripts/lib/adapters.mjs
var init_adapters = __esm({
  "node_modules/@gripm/playbook/scripts/lib/adapters.mjs"() {
    init_tier_templates();
    init_harness_templates();
    init_selection();
  }
});

// node_modules/@gripm/playbook/scripts/lib/terminal.mjs
var isColorSupported;
var init_terminal = __esm({
  "node_modules/@gripm/playbook/scripts/lib/terminal.mjs"() {
    isColorSupported = Boolean(
      !("NO_COLOR" in process.env) && process.env.FORCE_COLOR !== "0" && (Boolean(process.env.FORCE_COLOR) || process.stdout?.isTTY && process.env.TERM !== "dumb")
    );
  }
});

// node_modules/@gripm/playbook/scripts/lib/cli-router.mjs
import fs8 from "node:fs";
import path8 from "node:path";
import { fileURLToPath as fileURLToPath5 } from "node:url";
function isDirectEntrypoint(argv1, moduleUrlOrPath) {
  if (!argv1) return false;
  const targetPath = moduleUrlOrPath.startsWith("file://") ? fileURLToPath5(moduleUrlOrPath) : path8.resolve(moduleUrlOrPath);
  const entryPath = path8.resolve(argv1);
  if (entryPath === targetPath) return true;
  try {
    return fs8.realpathSync(entryPath) === fs8.realpathSync(targetPath);
  } catch {
    return false;
  }
}
var SCRIPT_DIR;
var init_cli_router = __esm({
  "node_modules/@gripm/playbook/scripts/lib/cli-router.mjs"() {
    init_terminal();
    SCRIPT_DIR = path8.resolve(path8.dirname(fileURLToPath5(import.meta.url)), "..");
  }
});

// node_modules/@gripm/playbook/scripts/lib/frontmatter.mjs
function collectList(body, key) {
  const lines = body.split("\n");
  const pattern = new RegExp(`^${key}\\s*:`, "i");
  const matches = [];
  lines.forEach((line, index) => {
    if (pattern.test(line)) matches.push(index);
  });
  if (matches.length !== 1) return [];
  const start = matches[0];
  const colonAt = lines[start].indexOf(":");
  const inline = lines[start].slice(colonAt + 1).trim();
  if (inline.startsWith("[")) {
    return inline.replace(/^\[|\]$/g, "").split(",").map((entry) => entry.trim().replace(/^['"]|['"]$/g, "")).filter(Boolean);
  }
  if (inline) return [inline];
  const items = [];
  for (let i = start + 1; i < lines.length; i++) {
    const item = lines[i].match(/^\s*-\s*(.+)$/);
    if (!item) break;
    items.push(item[1].trim().replace(/^['"]|['"]$/g, ""));
  }
  return items;
}
function readFrontmatter(content) {
  if (typeof content !== "string") return null;
  const text = content.replace(/\r\n/g, "\n");
  if (!text.startsWith("---\n")) return null;
  const end = text.indexOf("\n---", 4);
  if (end === -1) return null;
  const body = text.slice(4, end);
  const data = {};
  const seen = /* @__PURE__ */ new Set();
  for (const line of body.split("\n")) {
    const match = line.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/);
    if (!match) continue;
    const key = match[1].toLowerCase();
    if (seen.has(key)) data.__duplicateKeys = [...data.__duplicateKeys || [], key];
    else seen.add(key);
    data[key] = match[2].trim().replace(/^['"]|['"]$/g, "");
  }
  data.dependencies = collectList(body, "dependencies");
  if (seen.has("files")) data.files = collectList(body, "files");
  if (seen.has("scope")) data.scope = collectList(body, "scope");
  if (/^[\t ]+dependencies\s*:/im.test(body)) data.__nestedDependencies = true;
  return data;
}
var init_frontmatter = __esm({
  "node_modules/@gripm/playbook/scripts/lib/frontmatter.mjs"() {
  }
});

// node_modules/@gripm/playbook/scripts/lib/error-catalog.mjs
function getErrorCode(code) {
  if (!code || typeof code !== "string") return null;
  return BY_CODE.get(code.trim().toUpperCase()) || null;
}
function createDiagnostic(code, message, extra = {}) {
  const meta = getErrorCode(code);
  return {
    code: meta ? meta.code : String(code || "GATE-001"),
    severity: extra.severity || meta?.severity || "error",
    message: String(message || meta?.title || ""),
    file: extra.file || null,
    line: Number.isInteger(extra.line) && extra.line > 0 ? extra.line : null,
    hint: extra.hint || (meta?.remediation?.[0] ?? null)
  };
}
function toSarifLog(toolName, diagnostics = [], version = "3.0.0") {
  const usedCodes = new Set(diagnostics.map((d) => d.code).filter(Boolean));
  const rules = [...usedCodes].map((code) => {
    const meta = getErrorCode(code);
    return {
      id: code,
      name: meta ? meta.title : code,
      shortDescription: { text: meta ? meta.title : code },
      fullDescription: { text: meta ? meta.summary : code },
      help: {
        text: meta ? meta.remediation.join(" ") : `Run \`playbook explain ${code}\` for remediation.`
      },
      defaultConfiguration: {
        level: meta?.severity === "warning" ? "warning" : "error"
      }
    };
  });
  const results = diagnostics.map((d) => {
    const result = {
      ruleId: d.code || "GATE-001",
      level: d.severity === "warning" ? "warning" : "error",
      message: { text: d.message }
    };
    if (d.file) {
      result.locations = [
        {
          physicalLocation: {
            artifactLocation: { uri: String(d.file).replace(/\\/g, "/") },
            ...d.line ? { region: { startLine: d.line } } : {}
          }
        }
      ];
    }
    return result;
  });
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: toolName || "@gripm/playbook",
            version,
            informationUri: "https://github.com/pablojavierrodriguez/gripm-playbook",
            rules
          }
        },
        results
      }
    ]
  };
}
function buildAuditSarif(report, resolvedMax) {
  const criticalLoc = (report?.loc?.violations || []).filter((v) => v.status === "error" || v.lines >= resolvedMax);
  const suppressions = report?.quality?.suppressions || [];
  const diags = [
    ...criticalLoc.map((v) => createDiagnostic("SLOP-003", `File has ${v.lines} LOC (>= ${resolvedMax})`, { file: v.file })),
    ...suppressions.map((s) => createDiagnostic("SLOP-002", `Quality suppression "${s.type}"`, { file: s.file, line: s.line })),
    ...report?.drift?.diagnostics || []
  ];
  return toSarifLog("@gripm/playbook audit-repo", diags);
}
var ERROR_CATALOG, BY_CODE;
var init_error_catalog = __esm({
  "node_modules/@gripm/playbook/scripts/lib/error-catalog.mjs"() {
    ERROR_CATALOG = [
      {
        code: "GATE-001",
        category: "gate",
        severity: "error",
        title: "Invalid state for requested transition",
        invariant: "STATE_MACHINE \xA7 Transitions (T0 draft -> doing, T1 doing -> review, T2 review -> ready)",
        summary: "The task status does not match the required source state for the requested gate transition.",
        example: "Running `playbook gate PLAY-098` while task status is `doing` instead of `review`.",
        remediation: [
          "Check the task frontmatter `status:` field.",
          "Advance through the canonical sequence: `draft -> doing -> review -> ready`.",
          "Run `playbook gate submit <ID>` before `playbook gate <ID>`."
        ]
      },
      {
        code: "GATE-002",
        category: "gate",
        severity: "error",
        title: "Anti-self-certification violation",
        invariant: "TEAM_PLAYBOOK \xA7 Context Isolation Contract (claimed_by != certifying actor)",
        summary: "The actor running T2 certification matches `claimed_by` in the task frontmatter.",
        example: "Task has `claimed_by: antigravity:abc` and the same session invokes `gate-qa`.",
        remediation: [
          "Dispatch certification to an isolated clean-context QA sub-agent or peer session.",
          "Pass the independent actor identity via `--by <provider:id>` or fresh session env."
        ]
      },
      {
        code: "GATE-003",
        category: "gate",
        severity: "error",
        title: "Unchecked or malformed acceptance criteria",
        invariant: "STATE_MACHINE \xA7 Gate R1 & T2 AC Verification",
        summary: "Acceptance criteria block is missing, empty, or still has unchecked (`- [ ]`) items.",
        example: "`- [ ] #2 Add unit tests` remains unchecked when running `playbook gate <ID>`.",
        remediation: [
          "Ensure `<!-- AC:BEGIN -->` and `<!-- AC:END -->` wrap non-empty checklist items.",
          "Verify every criterion with executable evidence and mark each `- [x]` before certification."
        ]
      },
      {
        code: "GATE-004",
        category: "gate",
        severity: "error",
        title: "Unresolved or missing task dependency",
        invariant: "STATE_MACHINE \xA7 Dependency Integrity",
        summary: "A declared dependency in `dependencies:` does not exist or is not in `ready`/`done`.",
        example: "`dependencies: [PLAY-010]` where `PLAY-010` is still in `doing` or missing.",
        remediation: [
          "Complete and certify blocking dependencies to `ready` or `done` first.",
          "Or remove obsolete IDs from the `dependencies:` array if no longer required."
        ]
      },
      {
        code: "GATE-005",
        category: "gate",
        severity: "error",
        title: "Release or terminal reason metadata mismatch",
        invariant: "STATE_MACHINE \xA7 Anti-State-Lie (done <-> releasedAt, blocked/dismissed reason)",
        summary: "Task declares `done` without `releasedAt`, `releasedAt` on a non-`done` task, or missing `blocked_reason`/`dismissed_reason`.",
        example: 'Task is `status: review` with `releasedAt: "v3.0.0"`, or `status: blocked` without `blocked_reason`.',
        remediation: [
          "Only set `releasedAt` when a release is deployed and the task moves `ready -> done`.",
          "Always provide `blocked_reason` for `blocked` and `dismissed_reason` for `dismissed` (and remove when leaving those states)."
        ]
      },
      {
        code: "GATE-006",
        category: "gate",
        severity: "error",
        title: "Malformed or ambiguous task frontmatter",
        invariant: "STATE_MACHINE \xA7 Task Schema Integrity",
        summary: "YAML frontmatter is missing/unclosed, lacks `id`, has duplicate keys, or nests `dependencies`.",
        example: "Two `status:` lines in the same frontmatter or missing closing `---`.",
        remediation: [
          "Ensure valid top-level YAML frontmatter delimited by `---` with a unique `id`.",
          "Remove duplicate keys and keep `dependencies:` at top level."
        ]
      },
      {
        code: "GATE-007",
        category: "gate",
        severity: "error",
        title: "Duplicate task ID collision",
        invariant: "STATE_MACHINE \xA7 Unique Task Identity",
        summary: "Two or more files in `backlog/tasks/` declare the exact same `id`.",
        example: "`PLAY-050 - A.md` and `PLAY-050 - B.md` both declare `id: PLAY-050`.",
        remediation: [
          "Assign a unique ID to one of the files or remove the duplicate task file.",
          "Re-run `playbook gate` after resolving the collision."
        ]
      },
      {
        code: "GATE-008",
        category: "gate",
        severity: "error",
        title: "Invalid task priority value",
        invariant: "STATE_MACHINE \xA7 Priority Vocabulary (high | medium | low)",
        summary: "Frontmatter `priority` is outside the allowed canonical set.",
        example: "`priority: urgent` instead of `high`, `medium`, or `low`.",
        remediation: [
          "Set `priority` in YAML frontmatter to `high`, `medium`, or `low`."
        ]
      },
      {
        code: "GATE-009",
        category: "gate",
        severity: "error",
        title: "Task file not found",
        invariant: "STATE_MACHINE \xA7 Tracked Task Resolution",
        summary: "The requested task ID or path could not be resolved in `backlog/tasks/`.",
        example: "Running `playbook gate PLAY-999` when no matching file exists.",
        remediation: [
          "Verify the task ID or pass the explicit path to the task Markdown file.",
          "Use `playbook verify` / `gate --diff` for taskless standalone verification."
        ]
      },
      {
        code: "GATE-010",
        category: "gate",
        severity: "error",
        title: "Verification pyramid failed or empty",
        invariant: "QA_AUDITOR \xA7 Verification Pyramid",
        summary: "One or more blocking pyramid steps failed, or zero verification scripts ran.",
        example: "Headless tests or static UX audit exited non-zero during `playbook gate`.",
        remediation: [
          "Inspect the failing step output and fix the underlying defect.",
          "Ensure `package.json` defines executable verification scripts (`test`, `validate`, etc.)."
        ]
      },
      {
        code: "SLOP-001",
        category: "slop",
        severity: "error",
        title: "Type evasion via chained cast (as unknown as / as any as)",
        invariant: "PRINCIPAL_ENGINEER \xA7 Strict Typing & Anti-Slop",
        summary: "Production code diff introduces a double cast bypassing the TypeScript type checker.",
        example: "`const user = payload as unknown as User;` in `src/auth.ts`.",
        remediation: [
          "Replace chained casts with a runtime type guard, schema parser (e.g. Zod), or proper generic."
        ]
      },
      {
        code: "SLOP-002",
        category: "slop",
        severity: "error",
        title: "Quality suppression added in production code",
        invariant: "PRINCIPAL_ENGINEER \xA7 Zero-Suppression Hygiene",
        summary: "Production code introduces TypeScript or ESLint suppression directives.",
        example: "Adding a suppression directive (`@ts-ignore` or `eslint-disable`) to silence an error.",
        remediation: [
          "Fix the root type or lint violation instead of suppressing the checker.",
          "If genuinely unavoidable, use `@ts-expect-error` with an explicit justification or narrow scope."
        ]
      },
      {
        code: "SLOP-003",
        category: "slop",
        severity: "error",
        title: "File line-count ceiling exceeded (>= 1000 LOC)",
        invariant: "AGENTS.md \xA7 Modularity Ceiling (< 1000 LOC)",
        summary: "A source file meets or exceeds the 1000-line ceiling under `--strict` enforcement.",
        example: "`src/Dashboard.tsx` grew to 1,042 lines.",
        remediation: [
          "Decompose the file along layer boundaries (UI, pure domain logic, persistence, hooks) into modules of 150 - 500 LOC.",
          "Or run without `--strict` if the PO explicitly deferred the refactor to a backlog item."
        ]
      },
      {
        code: "SLOP-004",
        category: "slop",
        severity: "error",
        title: "Test skip or focus directive introduced in diff",
        invariant: "QA_AUDITOR \xA7 Anti-Gaming Test Integrity",
        summary: "A test file diff introduces .skip, .only, xit, xdescribe, xtest, fit, fdescribe, or .todo directives that bypass test execution.",
        example: 'Adding `test.skip("auth flow", ...)` or `it.only(...)` in `tests/auth.test.mjs`.',
        remediation: [
          "Remove the skip, focus, or todo directive and fix the underlying test or production defect.",
          "Never bypass failing tests to force a green verification gate."
        ]
      },
      {
        code: "SLOP-005",
        category: "slop",
        severity: "error",
        title: "Net test assertion removal detected in diff",
        invariant: "QA_AUDITOR \xA7 Anti-Gaming Test Integrity",
        summary: "A modified test file removes more assertions (`assert.*`, `expect(...)`) than it adds, weakening verification coverage.",
        example: "Deleting `assert.equal(res.status, 200)` in `tests/api.test.mjs` without replacing it.",
        remediation: [
          "Restore or replace the removed assertions so behavioral coverage is preserved.",
          "If a deprecated behavior is intentionally removed, align with the PO and update the test specification explicitly."
        ]
      },
      {
        code: "DRIFT-001",
        category: "drift",
        severity: "warning",
        title: "Spec-to-Code Drift: missing referenced file or directory",
        invariant: "PLAY-099 \xA7 Living Documentation Accuracy",
        summary: "A living doc (ADR, ARCHITECTURE.md, rule, DOMAIN.md, or active task) cites a repo path that does not exist on disk.",
        example: "`docs/ARCHITECTURE.md` references `scripts/old-runner.mjs` after it was renamed.",
        remediation: [
          "Update the document to point to the current path, or mark an obsolete ADR as Superseded / Deprecated."
        ]
      },
      {
        code: "DRIFT-002",
        category: "drift",
        severity: "warning",
        title: "Spec-to-Code Drift: missing npm script reference",
        invariant: "PLAY-099 \xA7 Living Documentation Accuracy",
        summary: "A living doc invokes `npm run <script>` that is not defined in `package.json`.",
        example: "`.agents/rules/workflow.md` instructs `npm run check:legacy` which was removed.",
        remediation: [
          "Update the documented command to an existing `package.json` script or restore the script."
        ]
      },
      {
        code: "DRIFT-003",
        category: "drift",
        severity: "warning",
        title: "Task scope drift: declared file untouched by git diff",
        invariant: "PLAY-099 \xA7 Task Scope Alignment",
        summary: "A path listed in task frontmatter `scope`/`files` was not modified in the current git diff.",
        example: "Task declares `files: [src/auth.ts]` but git diff never touched `src/auth.ts`.",
        remediation: [
          "Verify whether part of the task was missed, or update the task `scope`/`files` frontmatter to reflect reality."
        ]
      },
      {
        code: "DRIFT-004",
        category: "drift",
        severity: "warning",
        title: "Task scope drift: git diff modified files outside declared scope",
        invariant: "PLAY-099 \xA7 Task Scope Alignment",
        summary: "The current git diff modified code files outside the task frontmatter `scope`/`files` list.",
        example: "Task declares `files: [src/auth.ts]` but diff also edited `src/billing.ts`.",
        remediation: [
          "Update the task `scope`/`files` frontmatter if the extra change is intentional, or revert out-of-scope edits."
        ]
      }
    ];
    BY_CODE = new Map(ERROR_CATALOG.map((entry) => [entry.code.toUpperCase(), entry]));
  }
});

// node_modules/@gripm/playbook/scripts/lib/drift-detector.mjs
import fs9 from "node:fs";
import path9 from "node:path";
function isObsoleteAdr(content) {
  return OBSOLETE_ADR_RE.test(content.slice(0, 1200));
}
function normalizeRelPath(raw) {
  return String(raw || "").trim().replace(/\\/g, "/").replace(/^\.\//, "").replace(/#.*$/, "").replace(/\?.*$/, "").replace(/:\d+(?::\d+)?$/, "");
}
function collectLivingDocs(projectRoot) {
  const docs = [];
  const pushIfExists = (rel, kind) => {
    const full = path9.join(projectRoot, rel);
    if (fs9.existsSync(full) && fs9.statSync(full).isFile()) {
      docs.push({ rel: rel.replace(/\\/g, "/"), full, kind });
    }
  };
  pushIfExists("docs/ARCHITECTURE.md", "architecture");
  pushIfExists("DOMAIN.md", "domain");
  const adrDir = path9.join(projectRoot, "docs", "adr");
  if (fs9.existsSync(adrDir) && fs9.statSync(adrDir).isDirectory()) {
    for (const entry of fs9.readdirSync(adrDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
      if (entry.name.toLowerCase() === "readme.md") continue;
      const full = path9.join(adrDir, entry.name);
      const content = fs9.readFileSync(full, "utf8");
      if (isObsoleteAdr(content)) continue;
      docs.push({ rel: `docs/adr/${entry.name}`, full, kind: "adr" });
    }
  }
  const rulesDir = path9.join(projectRoot, ".agents", "rules");
  if (fs9.existsSync(rulesDir) && fs9.statSync(rulesDir).isDirectory()) {
    for (const entry of fs9.readdirSync(rulesDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
      docs.push({ rel: `.agents/rules/${entry.name}`, full: path9.join(rulesDir, entry.name), kind: "rule" });
    }
  }
  const tasksDir = path9.join(projectRoot, "backlog", "tasks");
  if (fs9.existsSync(tasksDir) && fs9.statSync(tasksDir).isDirectory()) {
    for (const entry of fs9.readdirSync(tasksDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
      const full = path9.join(tasksDir, entry.name);
      const content = fs9.readFileSync(full, "utf8");
      const fm = readFrontmatter(content);
      const st = String(fm?.status || "").toLowerCase();
      if (st === "doing" || st === "review") {
        docs.push({ rel: `backlog/tasks/${entry.name}`, full, kind: "task" });
      }
    }
  }
  return docs;
}
function loadPackageScripts(projectRoot) {
  const pkgPath = path9.join(projectRoot, "package.json");
  if (!fs9.existsSync(pkgPath)) return null;
  try {
    const pkg = JSON.parse(fs9.readFileSync(pkgPath, "utf8"));
    return pkg && typeof pkg.scripts === "object" ? pkg.scripts : {};
  } catch {
    return null;
  }
}
function getExistingTopLevelDirs(projectRoot) {
  const dirs = /* @__PURE__ */ new Set();
  try {
    for (const entry of fs9.readdirSync(projectRoot, { withFileTypes: true })) {
      if (entry.isDirectory()) dirs.add(entry.name);
    }
  } catch {
  }
  return dirs;
}
function isCandidateRepoPath(raw, existingTopDirs) {
  if (!raw || raw.length > 160) return false;
  if (/^(?:https?:|mailto:|file:|#|\/|~\/|\.\.\/)/.test(raw)) return false;
  if (PLACEHOLDER_RE.test(raw)) return false;
  if (/\s/.test(raw)) return false;
  const cleaned = normalizeRelPath(raw);
  if (!cleaned || !cleaned.includes("/")) return false;
  const firstSeg = cleaned.split("/")[0];
  if (!KNOWN_ROOT_DIRS.has(firstSeg) && !existingTopDirs.has(firstSeg)) return false;
  return TRACKED_EXT_RE.test(cleaned) || cleaned.endsWith("/");
}
function detectSpecToCodeDrift(projectRoot, options = {}) {
  const root = path9.resolve(projectRoot || process.cwd());
  const docs = collectLivingDocs(root);
  const pkgScripts = loadPackageScripts(root);
  const existingTopDirs = getExistingTopLevelDirs(root);
  const diagnostics = [];
  const seen = /* @__PURE__ */ new Set();
  const record = (code, message, file, line) => {
    const key = `${code}|${file}|${line}|${message}`;
    if (seen.has(key)) return;
    seen.add(key);
    diagnostics.push(createDiagnostic(code, message, { severity: "warning", file, line }));
  };
  for (const doc of docs) {
    let content = "";
    try {
      content = fs9.readFileSync(doc.full, "utf8");
    } catch {
      continue;
    }
    const lines = content.replace(/\r\n/g, "\n").split("\n");
    let inFence = false;
    let inFrontmatter = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineNum = i + 1;
      const trimmed = line.trim();
      if (i === 0 && trimmed === "---") {
        inFrontmatter = true;
        continue;
      }
      if (inFrontmatter) {
        if (trimmed === "---") inFrontmatter = false;
        continue;
      }
      if (/^```/.test(trimmed)) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;
      const linkRe = /\[[^\]]*\]\(([^)]+)\)/g;
      let linkMatch;
      while ((linkMatch = linkRe.exec(line)) !== null) {
        const rawTarget = linkMatch[1].trim().split(/\s+/)[0];
        if (!rawTarget || /^(?:https?:|mailto:|file:|#|conversation:)/i.test(rawTarget)) continue;
        if (PLACEHOLDER_RE.test(rawTarget)) continue;
        const cleanTarget = normalizeRelPath(rawTarget);
        if (!cleanTarget) continue;
        const fromDoc = path9.resolve(path9.dirname(doc.full), cleanTarget);
        const fromRoot = path9.resolve(root, cleanTarget);
        if (!fs9.existsSync(fromDoc) && !fs9.existsSync(fromRoot)) {
          record("DRIFT-001", `Broken path reference "${cleanTarget}" in ${doc.rel}`, doc.rel, lineNum);
        }
      }
      const codeRe = /`([^`]+)`/g;
      let codeMatch;
      while ((codeMatch = codeRe.exec(line)) !== null) {
        const span = codeMatch[1].trim();
        if (!span || PLACEHOLDER_RE.test(span)) continue;
        if (pkgScripts) {
          const npmMatch = span.match(/^npm\s+run\s+([A-Za-z0-9:_-]+)(?:\s|$)/);
          if (npmMatch) {
            const scriptName = npmMatch[1];
            if (!Object.prototype.hasOwnProperty.call(pkgScripts, scriptName)) {
              record("DRIFT-002", `Referenced script "npm run ${scriptName}" does not exist in package.json`, doc.rel, lineNum);
            }
            continue;
          }
        }
        if (isCandidateRepoPath(span, existingTopDirs)) {
          const cleanTarget = normalizeRelPath(span).replace(/\/$/, "");
          const fromRoot = path9.resolve(root, cleanTarget);
          const fromDoc = path9.resolve(path9.dirname(doc.full), cleanTarget);
          if (!fs9.existsSync(fromRoot) && !fs9.existsSync(fromDoc)) {
            record("DRIFT-001", `Referenced path "${cleanTarget}" does not exist on disk`, doc.rel, lineNum);
          }
        }
      }
    }
  }
  return {
    scannedDocs: docs.length,
    diagnostics,
    driftCount: diagnostics.length,
    passed: diagnostics.length === 0
  };
}
var OBSOLETE_ADR_RE, PLACEHOLDER_RE, TRACKED_EXT_RE, KNOWN_ROOT_DIRS;
var init_drift_detector = __esm({
  "node_modules/@gripm/playbook/scripts/lib/drift-detector.mjs"() {
    init_frontmatter();
    init_error_catalog();
    OBSOLETE_ADR_RE = /^\s*(?:#+\s*)?(?:status|estado)\s*[:\-]\s*(?:superseded|deprecated|obsolete|rejected|reemplazado|obsoleto|rechazado)\b/im;
    PLACEHOLDER_RE = /[<>*{}$]|v?X\.Y\.Z|XXX|TASK-ID|example|foo\/bar|path\/to|your-|my-app|my-project|consumer-|\.\.\./i;
    TRACKED_EXT_RE = /\.(?:ts|tsx|js|jsx|mjs|cjs|json|md|yml|yaml|sh|css|html)$/i;
    KNOWN_ROOT_DIRS = /* @__PURE__ */ new Set([
      "src",
      "scripts",
      "docs",
      "tests",
      "test",
      ".agents",
      "backlog",
      "server",
      "bin",
      "skills",
      "public",
      "lib",
      "app",
      "packages"
    ]);
  }
});

// node_modules/@gripm/playbook/scripts/check-loc.mjs
import fs10 from "node:fs";
import path10 from "node:path";
function parseIgnoreLines(lines) {
  return lines.map((line) => line.trim()).filter((line) => line && !line.startsWith("#")).map((pattern) => {
    const isDirOnly = pattern.endsWith("/");
    const clean = pattern.replace(/\/$/, "");
    const escaped = clean.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
    return { pattern: clean, isDirOnly, regex: new RegExp(`(?:^|/)${escaped}(?:/|$)`) };
  });
}
function parseIgnoreFile(filePath) {
  if (!fs10.existsSync(filePath)) return [];
  try {
    const content = fs10.readFileSync(filePath, "utf8");
    return parseIgnoreLines(content.split(/\r?\n/));
  } catch {
    return [];
  }
}
function isIgnored(relPath, isDir, ignoreRules, ignoredDirs = DEFAULT_IGNORED_DIRS) {
  const norm = relPath.replace(/\\/g, "/");
  const parts = norm.split("/");
  for (const part of parts) {
    if (ignoredDirs.has(part)) return true;
  }
  const dirPart = isDir ? norm : parts.slice(0, -1).join("/");
  for (const rule of ignoreRules) {
    if (rule.isDirOnly) {
      if (isDir && rule.regex.test(norm)) return true;
      if (!isDir && dirPart && (rule.regex.test(dirPart) || parts.slice(0, -1).some((p) => rule.regex.test(p)))) {
        return true;
      }
    } else {
      if (rule.regex.test(norm)) return true;
    }
  }
  return false;
}
function countFileLines(filePath) {
  try {
    const content = fs10.readFileSync(filePath, "utf8");
    if (!content) return 0;
    const lines = content.replace(/\r\n/g, "\n").split("\n");
    if (lines.length > 0 && lines[lines.length - 1] === "") {
      return lines.length - 1;
    }
    return lines.length;
  } catch {
    return 0;
  }
}
function checkFileBudget(options = {}) {
  const explicitRoot = options.root || options.cwd || null;
  let root = path10.resolve(explicitRoot || options.path || process.cwd());
  let srcTarget = options.src || null;
  if (!srcTarget && options.path) {
    const candidatePath = path10.resolve(explicitRoot || process.cwd(), options.path);
    if (fs10.existsSync(candidatePath) && fs10.statSync(candidatePath).isFile()) {
      root = explicitRoot ? path10.resolve(explicitRoot) : path10.dirname(candidatePath);
      srcTarget = candidatePath;
    }
  } else if (srcTarget && !explicitRoot) {
    const candidateSrc = path10.resolve(process.cwd(), srcTarget);
    if (path10.isAbsolute(srcTarget) && fs10.existsSync(candidateSrc) && fs10.statSync(candidateSrc).isFile()) {
      root = path10.dirname(candidateSrc);
    }
  }
  const maxLines = Number(options.maxLines ?? options.max ?? DEFAULT_MAX_LINES);
  const warnLines = Number(options.warnLines ?? options.warn ?? DEFAULT_WARN_LINES);
  const customExts = options.extensions ? new Set(options.extensions) : DEFAULT_EXTENSIONS;
  const customIgnoredDirs = options.ignoredDirs ? new Set(options.ignoredDirs) : DEFAULT_IGNORED_DIRS;
  const gitignoreRules = parseIgnoreFile(path10.join(root, ".gitignore"));
  const gripmLocignoreNoDot = path10.join(root, ".gripm", "locignore");
  const gripmLocignoreDot = path10.join(root, ".gripm", ".locignore");
  const rootLocignore = path10.join(root, ".locignore");
  const locignorePath = fs10.existsSync(gripmLocignoreNoDot) ? gripmLocignoreNoDot : fs10.existsSync(gripmLocignoreDot) ? gripmLocignoreDot : rootLocignore;
  const locignoreRules = parseIgnoreFile(locignorePath);
  const extraExcludes = Array.isArray(options.exclude) ? parseIgnoreLines(options.exclude) : options.exclude ? parseIgnoreLines([options.exclude]) : [];
  const combinedRules = [...gitignoreRules, ...locignoreRules, ...extraExcludes];
  const violations = [];
  const warnings = [];
  let scanned = 0;
  function walk(currentDir) {
    let entries = [];
    try {
      entries = fs10.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path10.join(currentDir, entry.name);
      const rel = path10.relative(root, full);
      if (entry.isDirectory()) {
        if (!isIgnored(rel, true, combinedRules, customIgnoredDirs)) {
          walk(full);
        }
      } else if (entry.isFile()) {
        const ext = path10.extname(entry.name).toLowerCase();
        if (customExts.has(ext) && !isIgnored(rel, false, combinedRules, customIgnoredDirs)) {
          scanned++;
          const lines = countFileLines(full);
          const item = {
            file: rel.replace(/\\/g, "/"),
            lines,
            maxLines,
            warnLines
          };
          if (lines >= maxLines) {
            violations.push(item);
          } else if (lines >= warnLines) {
            warnings.push(item);
          }
        }
      }
    }
  }
  if (srcTarget) {
    const target = path10.resolve(root, srcTarget);
    if (fs10.existsSync(target)) {
      const stat = fs10.statSync(target);
      if (stat.isDirectory()) {
        walk(target);
      } else if (stat.isFile()) {
        const lines = countFileLines(target);
        scanned = 1;
        const rel = path10.relative(root, target).replace(/\\/g, "/");
        const item = { file: rel, lines, maxLines, warnLines };
        if (lines >= maxLines) violations.push(item);
        else if (lines >= warnLines) warnings.push(item);
      }
    }
  } else {
    const detectedSrcDirs = CANDIDATE_SRC_DIRS.map((dir) => path10.join(root, dir)).filter((dir) => fs10.existsSync(dir) && fs10.statSync(dir).isDirectory());
    if (detectedSrcDirs.length > 0) {
      for (const dir of detectedSrcDirs) {
        walk(dir);
      }
    } else {
      walk(root);
    }
  }
  violations.sort((a, b) => b.lines - a.lines);
  warnings.sort((a, b) => b.lines - a.lines);
  const strict = Boolean(options.strict);
  return {
    root,
    scanned,
    maxLines,
    warnLines,
    violations,
    warnings,
    hasDebt: violations.length > 0,
    passed: strict ? violations.length === 0 : true,
    strict
  };
}
function runCli(argv = process.argv.slice(2)) {
  let rootPath = null;
  let srcPath = null;
  let targetPath = null;
  let maxLines = DEFAULT_MAX_LINES;
  let warnLines = DEFAULT_WARN_LINES;
  let formatJson = false;
  let strict = false;
  let updateBaseline = false;
  let ratchet = false;
  const excludes = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--max" || arg === "--max-lines") {
      maxLines = parseInt(argv[++i], 10);
    } else if (arg === "--warn" || arg === "--warn-lines") {
      warnLines = parseInt(argv[++i], 10);
    } else if (arg === "--root" || arg === "--cwd" || arg === "--repo" || arg === "-r") {
      rootPath = argv[++i];
    } else if (arg.startsWith("--root=") || arg.startsWith("--cwd=") || arg.startsWith("--repo=")) {
      rootPath = arg.slice(arg.indexOf("=") + 1);
    } else if (arg === "--src") {
      srcPath = argv[++i];
    } else if (arg.startsWith("--src=")) {
      srcPath = arg.slice(arg.indexOf("=") + 1);
    } else if (arg === "--path") {
      targetPath = argv[++i];
    } else if (arg.startsWith("--path=")) {
      targetPath = arg.slice(arg.indexOf("=") + 1);
    } else if (arg === "--exclude") {
      excludes.push(argv[++i]);
    } else if (arg === "--strict") {
      strict = true;
    } else if (arg === "--update-baseline") {
      updateBaseline = true;
    } else if (arg === "--ratchet") {
      ratchet = true;
    } else if (arg === "--json" || arg === "--format=json" || arg === "--format" && argv[i + 1] === "json") {
      if (arg === "--format") i += 1;
      formatJson = true;
    } else if (arg === "--help" || arg === "-h") {
      console.log(`
Usage: node scripts/check-loc.mjs [options] [path]

Options:
  --max, --max-lines <n>      Ceiling lines limit (default: ${DEFAULT_MAX_LINES})
  --warn, --warn-lines <n>    Soft warning threshold (default: ${DEFAULT_WARN_LINES})
  --root, --cwd, --repo <dir> Workspace root directory (default: cwd)
  --src, --path <target>      File or directory to scan (single file or subdirectory)
  --exclude <pattern>         Exclude file or directory pattern (repeatable)
  --strict                    Exit 1 if any file reaches or exceeds limit (default: advisory exit 0)
  --update-baseline           Record current >= warnLines files into .gripm/loc-baseline.json
  --ratchet                   Fail (exit 1) if any baselined file grew or any new file crossed warnLines
  --json                      Output results as JSON
  --help, -h                  Show this help message
`);
      process.exit(0);
    } else if (!arg.startsWith("--")) {
      targetPath = arg;
    }
  }
  const result = checkFileBudget({
    root: rootPath,
    src: srcPath,
    path: targetPath,
    maxLines,
    warnLines,
    exclude: excludes,
    strict
  });
  const baselinePath = path10.join(result.root, ".gripm", "loc-baseline.json");
  const trackedEntries = [...result.violations, ...result.warnings];
  if (updateBaseline) {
    const filesMap = {};
    for (const entry of trackedEntries) {
      filesMap[entry.file] = entry.lines;
    }
    fs10.mkdirSync(path10.dirname(baselinePath), { recursive: true });
    fs10.writeFileSync(
      baselinePath,
      `${JSON.stringify({ warnLines: result.warnLines, maxLines: result.maxLines, files: filesMap }, null, 2)}
`,
      "utf8"
    );
    console.log(`
  ${c2.green("\u2714")} Updated LOC baseline at ${c2.cyan(".gripm/loc-baseline.json")} (${Object.keys(filesMap).length} tracked file(s)).
`);
    process.exit(0);
  }
  if (ratchet) {
    if (!fs10.existsSync(baselinePath)) {
      console.error(`
  ${c2.red("\u2716")} LOC ratchet failed: missing .gripm/loc-baseline.json (run with --update-baseline first).
`);
      process.exit(1);
    }
    const baseline = JSON.parse(fs10.readFileSync(baselinePath, "utf8"));
    const baseFiles = baseline?.files || {};
    const regressions = [];
    for (const entry of trackedEntries) {
      const prev = baseFiles[entry.file];
      if (prev === void 0) {
        regressions.push({ file: entry.file, lines: entry.lines, reason: `new file >= ${result.warnLines} LOC` });
      } else if (entry.lines > prev) {
        regressions.push({ file: entry.file, lines: entry.lines, reason: `grew +${entry.lines - prev} LOC (${prev} -> ${entry.lines})` });
      }
    }
    if (regressions.length > 0) {
      console.error(`
  ${c2.red("\u2716 LOC RATCHET FAILED")} - modular debt increased in ${regressions.length} file(s):`);
      for (const r of regressions) {
        console.error(`    ${c2.red("\u2716")} ${r.file.padEnd(55)} ${r.lines} LOC (${r.reason})`);
      }
      console.error("");
      process.exit(1);
    }
    console.log(`
  ${c2.green("\u2714 LOC Ratchet passed")} - zero modular debt regressions against .gripm/loc-baseline.json.
`);
    process.exit(0);
  }
  if (formatJson) {
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.passed ? 0 : 1);
  }
  console.log(`
  ${c2.bold("gripm")} ${c2.dim("\xB7")} File Budget & Modularity Checker
`);
  console.log(`  Target:    ${c2.cyan(result.root)}`);
  console.log(`  Scanned:   ${result.scanned} source files`);
  console.log(`  Limits:    Ceiling < ${result.maxLines} LOC \xB7 Warning >= ${result.warnLines} LOC`);
  console.log(`  Mode:      ${result.strict ? c2.red("Strict (blocking gate)") : c2.dim("Advisory (PO sovereignty - non-blocking)")}
`);
  if (result.warnings.length > 0) {
    console.log(`  ${c2.yellow("\u25B2 Warnings (modular refactoring recommended):")}`);
    for (const w of result.warnings) {
      console.log(`    ${c2.yellow("\u26A0")} ${w.file.padEnd(55)} ${c2.bold(w.lines)} LOC`);
    }
    console.log("");
  }
  if (result.violations.length > 0) {
    if (result.strict) {
      console.log(`  ${c2.red("\u2716 Violations (strict mode enabled - hard ceiling breached):")}`);
      for (const v of result.violations) {
        console.log(`    ${c2.red("\u2716")} ${v.file.padEnd(55)} ${c2.bold(v.lines)} LOC (exceeds ${result.maxLines})`);
      }
      console.log(`
  ${c2.red("\u2716 FILE BUDGET FAILED")} - ${result.violations.length} file(s) exceed ${result.maxLines} LOC.
`);
      process.exit(1);
    } else {
      console.log(`  ${c2.yellow("\u25B2 Technical Debt Notice (files exceeding " + result.maxLines + " LOC):")}`);
      for (const v of result.violations) {
        console.log(`    ${c2.yellow("\u26A0")} ${v.file.padEnd(55)} ${c2.bold(v.lines)} LOC (exceeds ${result.maxLines})`);
      }
      console.log(`
  ${c2.dim("\u2139 PO Advisory: Large files increase maintenance risk and single points of failure.")}`);
      console.log(`  ${c2.dim("  Ensure a refactoring task is tracked and prioritized in the backlog (`backlog/tasks/`).")}`);
      console.log(`  ${c2.dim("  The final release decision belongs to the PO.")}
`);
      process.exit(0);
    }
  }
  console.log(`  ${c2.green("\u2714 All files within modular limits (< " + result.maxLines + " LOC).")}
`);
  process.exit(0);
}
function isSameEntryFile(argv1, selfPath) {
  if (!argv1) return false;
  if (path10.resolve(argv1) === selfPath) return true;
  try {
    return fs10.realpathSync(path10.resolve(argv1)) === fs10.realpathSync(selfPath);
  } catch {
    return false;
  }
}
var __filename5, __dirname4, DEFAULT_MAX_LINES, DEFAULT_WARN_LINES, DEFAULT_EXTENSIONS, DEFAULT_IGNORED_DIRS, CANDIDATE_SRC_DIRS, isColorSupported2, c2, isDirectEntry;
var init_check_loc = __esm({
  "node_modules/@gripm/playbook/scripts/check-loc.mjs"() {
    __filename5 = "__bundled_playbook_lib__";
    __dirname4 = path10.dirname(__filename5);
    DEFAULT_MAX_LINES = 1e3;
    DEFAULT_WARN_LINES = 500;
    DEFAULT_EXTENSIONS = /* @__PURE__ */ new Set([
      ".js",
      ".mjs",
      ".cjs",
      ".ts",
      ".tsx",
      ".jsx",
      ".py",
      ".go",
      ".rs",
      ".rb",
      ".php",
      ".java",
      ".c",
      ".cpp",
      ".h",
      ".hpp",
      ".cs",
      ".swift",
      ".kt",
      ".sh",
      ".bash",
      ".ps1",
      ".sql",
      ".graphql",
      ".proto"
    ]);
    DEFAULT_IGNORED_DIRS = /* @__PURE__ */ new Set([
      "node_modules",
      "dist",
      "build",
      "out",
      "bin",
      ".next",
      ".nuxt",
      ".turbo",
      ".svelte-kit",
      "coverage",
      ".git",
      ".vscode",
      ".idea",
      ".playbook-backups",
      ".gripm",
      ".agents",
      "docs",
      "tests",
      "__tests__",
      "fixtures"
    ]);
    CANDIDATE_SRC_DIRS = [
      "src",
      "app",
      "lib",
      "domain",
      "packages",
      "client",
      "frontend"
    ];
    isColorSupported2 = !("NO_COLOR" in process.env) && (process.env.FORCE_COLOR === "1" || process.stdout?.isTTY && process.env.TERM !== "dumb");
    c2 = {
      bold: (s) => isColorSupported2 ? `\x1B[1m${s}\x1B[22m` : s,
      dim: (s) => isColorSupported2 ? `\x1B[2m${s}\x1B[22m` : s,
      green: (s) => isColorSupported2 ? `\x1B[32m${s}\x1B[39m` : s,
      yellow: (s) => isColorSupported2 ? `\x1B[33m${s}\x1B[39m` : s,
      red: (s) => isColorSupported2 ? `\x1B[31m${s}\x1B[39m` : s,
      cyan: (s) => isColorSupported2 ? `\x1B[36m${s}\x1B[39m` : s
    };
    isDirectEntry = isSameEntryFile(process.argv[1], __filename5);
    if (isDirectEntry) {
      runCli();
    }
  }
});

// node_modules/@gripm/playbook/scripts/audit-engine.mjs
import fs11 from "node:fs";
import path11 from "node:path";
function detectStack(rootPath) {
  const root = path11.resolve(rootPath || process.cwd());
  const detected = /* @__PURE__ */ new Set();
  const candidateDirs = [root];
  const parent = path11.dirname(root);
  if (parent && parent !== root) candidateDirs.push(parent);
  for (const dir of candidateDirs) {
    const pkgPath = path11.join(dir, "package.json");
    if (fs11.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs11.readFileSync(pkgPath, "utf8"));
        const deps = { ...pkg.dependencies, ...pkg.devDependencies };
        detected.add("Node");
        if (deps.react || deps["react-dom"] || deps.next) detected.add("React");
        if (deps.vue || deps.nuxt) detected.add("Vue");
        if (deps.typescript) detected.add("TypeScript");
        break;
      } catch {
      }
    }
  }
  const exists = (file) => fs11.existsSync(path11.join(root, file));
  if (exists("tsconfig.json")) detected.add("TypeScript");
  if (["pyproject.toml", "requirements.txt", "setup.py", "Pipfile", "environment.yml"].some(exists)) detected.add("Python");
  if (exists("Cargo.toml")) detected.add("Rust");
  if (exists("go.mod")) detected.add("Go");
  if (fs11.existsSync(root) && fs11.statSync(root).isDirectory()) {
    try {
      const files = fs11.readdirSync(root);
      if (files.some((f) => f.endsWith(".py"))) detected.add("Python");
      if (files.some((f) => f.endsWith(".ts") || f.endsWith(".tsx"))) detected.add("TypeScript");
      if (files.some((f) => f.endsWith(".rs"))) detected.add("Rust");
      if (files.some((f) => f.endsWith(".go"))) detected.add("Go");
    } catch {
    }
  }
  return [...detected];
}
function detectTests(rootPath) {
  const root = path11.resolve(rootPath || process.cwd());
  let framework = null, verifyCommand = null, hasTests = false;
  const candidateDirs = [root];
  const parent = path11.dirname(root);
  if (parent && parent !== root) candidateDirs.push(parent);
  for (const dir of candidateDirs) {
    const pkgPath = path11.join(dir, "package.json");
    if (fs11.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs11.readFileSync(pkgPath, "utf8"));
        const testScript = pkg.scripts?.test;
        if (testScript && !/no test specified/i.test(testScript)) {
          hasTests = true;
          if (!verifyCommand) verifyCommand = "npm test";
          if (/vitest/i.test(testScript)) framework ??= "vitest";
          else if (/jest/i.test(testScript)) framework ??= "jest";
          else if (/node\s+(?:--test|scripts\/run-tests|scripts\/test)|node:test/i.test(testScript)) framework ??= "node:test";
          else if (/mocha/i.test(testScript)) framework ??= "mocha";
          else if (/playwright/i.test(testScript)) framework ??= "playwright";
        }
        const deps = { ...pkg.dependencies, ...pkg.devDependencies };
        if (!framework) {
          framework = deps.vitest ? "vitest" : deps.jest ? "jest" : deps.mocha ? "mocha" : deps["@playwright/test"] ? "playwright" : null;
        }
        if (deps.vitest || deps.jest || deps.mocha || deps["@playwright/test"]) hasTests = true;
      } catch {
      }
    }
    for (const cfg of TEST_CONFIG_MAP) {
      if (fs11.existsSync(path11.join(dir, cfg.file))) {
        if (!framework) framework = cfg.fw;
        if (!verifyCommand && cfg.cmd) verifyCommand = cfg.cmd;
        hasTests = true;
      }
    }
    const pyprojectPath = path11.join(dir, "pyproject.toml");
    if (fs11.existsSync(pyprojectPath)) {
      try {
        const content = fs11.readFileSync(pyprojectPath, "utf8");
        if (/tool\.pytest|pytest/i.test(content)) {
          if (!framework) framework = "pytest";
          if (!verifyCommand) verifyCommand = "pytest";
          hasTests = true;
        }
      } catch {
      }
    }
    for (const folder of ["test", "tests", "__tests__", "spec", "specs"]) {
      const p = path11.join(dir, folder);
      if (fs11.existsSync(p) && fs11.readdirSync(p).length > 0) hasTests = true;
    }
    if (framework && hasTests) break;
  }
  if (framework && !verifyCommand) verifyCommand = VERIFY_COMMAND_FALLBACKS[framework] || null;
  return { detected: Boolean(hasTests || framework), framework: framework || null, verifyCommand: verifyCommand || null, hasTests };
}
function computeHealthScore(params = {}) {
  const { totalFilesScanned = 0, locViolations = [], suppressions = [], todos = [], driftCount = 0, tests = { detected: false, hasTests: false }, rules = {} } = params;
  if (!totalFilesScanned || totalFilesScanned <= 0) return 100;
  let score = 100;
  if (rules.loc !== false) {
    const errorCount = locViolations.filter((v) => v.status === "error").length;
    const warnCount = locViolations.filter((v) => v.status === "warning").length;
    const nearCeilingCount = locViolations.filter((v) => v.status === "warning" && Number(v.lines) >= 800).length;
    score -= Math.min(40, errorCount * 10) + Math.min(15, warnCount * 3) + Math.min(10, nearCeilingCount * 2);
  }
  if (rules.suppressions !== false) score -= Math.min(25, suppressions.length * 5);
  if (rules.debtMarkers !== false) {
    let todoPenalty = 0;
    for (const item of todos) todoPenalty += item.type === "BUG" || item.type === "FIXME" ? 3 : item.type === "HACK" || item.type === "XXX" ? 2 : 1;
    score -= Math.min(15, todoPenalty);
  }
  if (rules.drift !== false && driftCount > 0) score -= Math.min(10, driftCount * 2);
  if (rules.testRunner !== false && !tests.detected && !tests.hasTests) score -= 15;
  if (Number.isNaN(score) || !Number.isFinite(score)) return 100;
  return Math.max(0, Math.min(100, Math.round(score)));
}
function createEmptyReport(maxLines = DEFAULT_MAX_LINES, warnLines = DEFAULT_WARN_LINES, rules = {}) {
  return {
    score: 100,
    stack: [],
    summary: { totalFilesScanned: 0, locViolationsCount: 0, suppressionsCount: 0, todosCount: 0, driftCount: 0, testFramework: null, verifyCommand: null, stack: null },
    rules,
    loc: { maxLines, warnLines, violations: [] },
    quality: { suppressions: [] },
    drift: { scannedDocs: 0, driftCount: 0, diagnostics: [] },
    todos: [],
    tests: { detected: false, framework: null, verifyCommand: null, hasTests: false }
  };
}
async function scanCodebase(targetPath, options = {}) {
  const root = path11.resolve(targetPath || options.cwd || options.root || process.cwd());
  let auditConfig = {};
  try {
    const parentDir = path11.dirname(root);
    const configCandidates = [path11.join(root, ".gripm", "config.json"), path11.join(root, ".devboard", "config.json")];
    if (parentDir && parentDir !== root) {
      configCandidates.push(path11.join(parentDir, ".gripm", "config.json"), path11.join(parentDir, ".devboard", "config.json"));
    }
    const configPath = configCandidates.find((p) => fs11.existsSync(p));
    if (configPath) {
      const parsed = JSON.parse(fs11.readFileSync(configPath, "utf8"));
      if (parsed?.audit && typeof parsed.audit === "object") auditConfig = parsed.audit;
    }
  } catch {
  }
  const rules = {
    loc: options.rules?.loc ?? auditConfig.rules?.loc ?? true,
    suppressions: options.rules?.suppressions ?? auditConfig.rules?.suppressions ?? true,
    debtMarkers: options.rules?.debtMarkers ?? auditConfig.rules?.debtMarkers ?? true,
    consoleLog: options.rules?.consoleLog ?? auditConfig.rules?.consoleLog ?? options.includeConsoleLog ?? auditConfig.includeConsoleLog ?? false,
    testRunner: options.rules?.testRunner ?? auditConfig.rules?.testRunner ?? true,
    drift: options.rules?.drift ?? auditConfig.rules?.drift ?? true
  };
  const maxLines = Number(options.thresholds?.maxLines ?? options.maxLines ?? options.max ?? auditConfig.thresholds?.maxLines ?? auditConfig.maxLines ?? DEFAULT_MAX_LINES);
  const warnLines = Number(options.thresholds?.warnLines ?? options.warnLines ?? options.warn ?? auditConfig.thresholds?.warnLines ?? auditConfig.warnLines ?? DEFAULT_WARN_LINES);
  const customExts = options.extensions ? new Set(options.extensions) : DEFAULT_EXTENSIONS;
  const customIgnoredDirs = options.ignoredDirs ? new Set(options.ignoredDirs) : DEFAULT_IGNORED_DIRS;
  if (!fs11.existsSync(root)) return createEmptyReport(maxLines, warnLines, rules);
  const stat = fs11.statSync(root);
  const gitignoreRules = parseIgnoreFile(path11.join(root, ".gitignore"));
  const locignorePath = [
    path11.join(root, ".gripm", "locignore"),
    path11.join(root, ".gripm", ".locignore"),
    path11.join(root, ".locignore")
  ].find((p) => fs11.existsSync(p)) || path11.join(root, ".locignore");
  const locignoreRules = parseIgnoreFile(locignorePath);
  const configExcludes = Array.isArray(auditConfig.exclude) ? auditConfig.exclude : auditConfig.exclude ? [auditConfig.exclude] : [];
  const optExcludes = Array.isArray(options.exclude) ? options.exclude : options.exclude ? [options.exclude] : [];
  const extraExcludes = parseIgnoreLines([...configExcludes, ...optExcludes]);
  const combinedRules = [...gitignoreRules, ...locignoreRules, ...extraExcludes];
  const locViolations = [], suppressions = [], todos = [];
  let totalFilesScanned = 0;
  function scanSingleFile(filePath, relPath) {
    totalFilesScanned++;
    let content = "";
    try {
      content = fs11.readFileSync(filePath, "utf8");
    } catch {
      return;
    }
    const normRel = relPath.replace(/\\/g, "/");
    const lines = content.replace(/\r\n/g, "\n").split("\n");
    const lineCount = lines.length > 0 && lines[lines.length - 1] === "" ? lines.length - 1 : lines.length;
    if (rules.loc) {
      if (lineCount >= maxLines) locViolations.push({ file: normRel, lines: lineCount, status: "error" });
      else if (lineCount >= warnLines) locViolations.push({ file: normRel, lines: lineCount, status: "warning" });
    }
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i], lineNum = i + 1, trimmed = line.trim();
      if (!trimmed) continue;
      if (rules.suppressions) {
        if (ANTI_SLOP_PATTERNS.tsIgnore.test(line)) {
          suppressions.push({ file: normRel, line: lineNum, type: "@ts-ignore", snippet: trimmed });
        } else if (ANTI_SLOP_PATTERNS.tsNocheck.test(line)) {
          suppressions.push({ file: normRel, line: lineNum, type: "@ts-nocheck", snippet: trimmed });
        } else if (ANTI_SLOP_PATTERNS.eslintDisable.test(line)) {
          suppressions.push({ file: normRel, line: lineNum, type: "eslint-disable", snippet: trimmed });
        } else if (rules.consoleLog && ANTI_SLOP_PATTERNS.consoleLog.test(line)) {
          suppressions.push({ file: normRel, line: lineNum, type: "console.log", snippet: trimmed });
        }
      }
      if (rules.debtMarkers) {
        const todoMatch = line.match(TODO_RE);
        if (todoMatch) {
          const type = (todoMatch[1] || todoMatch[2]).toUpperCase();
          const text = (todoMatch[3] || todoMatch[4] || "").replace(/\*\/$/, "").trim();
          todos.push({
            id: `${normRel}:${lineNum}`,
            file: normRel,
            line: lineNum,
            type,
            text,
            snippet: trimmed
          });
        }
      }
    }
  }
  function walk(currentDir) {
    let entries = [];
    try {
      entries = fs11.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path11.join(currentDir, entry.name);
      const rel = path11.relative(root, full);
      if (entry.isDirectory()) {
        if (!isIgnored(rel, true, combinedRules, customIgnoredDirs)) walk(full);
      } else if (entry.isFile()) {
        const ext = path11.extname(entry.name).toLowerCase();
        if (customExts.has(ext) && !isIgnored(rel, false, combinedRules, customIgnoredDirs)) scanSingleFile(full, rel);
      }
    }
  }
  if (stat.isFile()) {
    if (customExts.has(path11.extname(root).toLowerCase())) scanSingleFile(root, path11.basename(root));
  } else if (stat.isDirectory()) {
    walk(root);
  }
  locViolations.sort((a, b) => b.lines - a.lines);
  const targetDir = stat.isDirectory() ? root : path11.dirname(root);
  const tests = rules.testRunner !== false ? detectTests(targetDir) : { detected: false, framework: null, verifyCommand: null, hasTests: false };
  const stack = detectStack(targetDir);
  const drift = rules.drift !== false ? detectSpecToCodeDrift(targetDir) : { scannedDocs: 0, driftCount: 0, diagnostics: [], passed: true };
  const score = computeHealthScore({ totalFilesScanned, locViolations, suppressions, todos, driftCount: drift.driftCount, tests, rules });
  return {
    score,
    stack,
    summary: {
      totalFilesScanned,
      locViolationsCount: locViolations.length,
      suppressionsCount: suppressions.length,
      todosCount: todos.length,
      driftCount: drift.driftCount,
      testFramework: tests.framework,
      verifyCommand: tests.verifyCommand,
      stack: stack.join(", ") || null
    },
    rules,
    loc: { maxLines, warnLines, violations: locViolations },
    quality: { suppressions },
    drift: { scannedDocs: drift.scannedDocs, driftCount: drift.driftCount, diagnostics: drift.diagnostics },
    todos,
    tests
  };
}
async function runCli2(argv = process.argv.slice(2)) {
  if (Array.isArray(argv) && argv[0] === "audit") argv = argv.slice(1);
  let targetPath = null, maxLines = null, warnLines = null;
  let format = "text", isStrict = false, isQuiet = false;
  const excludes = [];
  const rules = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--max" || arg === "--max-lines") maxLines = parseInt(argv[++i], 10);
    else if (arg === "--warn" || arg === "--warn-lines") warnLines = parseInt(argv[++i], 10);
    else if (arg === "--path" || arg === "--src" || arg === "--root" || arg === "--cwd" || arg === "--repo" || arg === "-r") targetPath = argv[++i];
    else if (arg.startsWith("--root=") || arg.startsWith("--cwd=") || arg.startsWith("--path=") || arg.startsWith("--repo=")) targetPath = arg.split("=")[1];
    else if (arg === "--exclude") excludes.push(argv[++i]);
    else if (arg === "--no-loc") rules.loc = false;
    else if (arg === "--no-suppressions" || arg === "--no-slop") rules.suppressions = false;
    else if (arg === "--no-todos" || arg === "--no-debt") rules.debtMarkers = false;
    else if (arg === "--no-tests") rules.testRunner = false;
    else if (arg === "--no-drift") rules.drift = false;
    else if (arg === "--console-log") rules.consoleLog = true;
    else if (arg === "--json" || arg === "--format=json") format = "json";
    else if (arg === "--sarif" || arg === "--format=sarif") format = "sarif";
    else if (arg === "--format" && argv[i + 1]) format = argv[++i].toLowerCase();
    else if (arg === "--strict") isStrict = true;
    else if (arg === "--quiet" || arg === "-q") isQuiet = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(`
Usage: gripm audit [options] [path]
       node scripts/audit-engine.mjs [options] [path]

Options:
  --format json, --json      Output results strictly as structured JSON
  --format sarif, --sarif    Output results in SARIF v2.1.0 format
  --strict                   Exit code 1 if critical violations (>= 1000 LOC or suppressions) exist
  --quiet, -q                Minimal one-line summary output
  --repo, -r <dir>           Directory to scan (default: current directory)
  --max, --max-lines <n>     Ceiling lines limit (default: ${DEFAULT_MAX_LINES})
  --warn, --warn-lines <n>   Soft warning threshold (default: ${DEFAULT_WARN_LINES})
  --exclude <pattern>        Exclude pattern (repeatable)
  --no-loc                   Disable LOC modularity budget checks
  --no-suppressions          Disable anti-slop suppression checks
  --no-todos                 Disable TODO and hidden debt checks
  --no-tests                 Disable test runner check
  --no-drift                 Disable Spec-to-Code Drift checks
  --console-log              Enable console.log suppression check
  --help, -h                 Show this help message
`);
      process.exit(0);
    } else if (!arg.startsWith("-")) targetPath = arg;
  }
  const scanOptions = { exclude: excludes };
  if (maxLines !== null) scanOptions.maxLines = maxLines;
  if (warnLines !== null) scanOptions.warnLines = warnLines;
  if (Object.keys(rules).length > 0) scanOptions.rules = rules;
  const report = await scanCodebase(targetPath, scanOptions);
  const resolvedMax = report.loc.maxLines || DEFAULT_MAX_LINES;
  const criticalLocViolations = report.loc.violations.filter((v) => v.status === "error" || v.lines >= resolvedMax);
  const criticalSuppressions = report.quality.suppressions;
  const hasCriticalViolations = criticalLocViolations.length > 0 || criticalSuppressions.length > 0;
  if (format === "sarif") {
    console.log(JSON.stringify(buildAuditSarif(report, resolvedMax), null, 2));
    process.exit(isStrict && hasCriticalViolations ? 1 : 0);
  }
  if (format === "json") {
    console.log(JSON.stringify(report, null, 2));
    process.exit(isStrict && hasCriticalViolations ? 1 : 0);
  }
  if (isQuiet) {
    const statusTag = hasCriticalViolations ? "FAIL" : "PASS";
    console.log(`gripm audit: Health Score ${report.score}/100 - ${report.summary.totalFilesScanned} files - ${report.summary.locViolationsCount} LOC issues (${criticalLocViolations.length} critical) - ${criticalSuppressions.length} suppressions - ${report.summary.todosCount} TODOs [${statusTag}]`);
    process.exit(isStrict && hasCriticalViolations ? 1 : 0);
  }
  const scoreText = report.score >= 80 ? c3.green(report.score + "/100") : report.score >= 50 ? c3.yellow(report.score + "/100") : c3.red(report.score + "/100");
  const runnerText = report.summary.testFramework ? `${report.summary.testFramework} (verify: ${report.summary.verifyCommand || "npm test"})` : c3.dim("None detected");
  const locDetail = `${report.summary.locViolationsCount} (${criticalLocViolations.length} critical >= ${resolvedMax} LOC)`;
  const stackText = report.summary.stack ? report.summary.stack : c3.dim("Not detected");
  const disabledRules = [
    report.rules?.loc === false && "loc: off",
    report.rules?.suppressions === false && "suppressions: off",
    report.rules?.debtMarkers === false && "todos: off",
    report.rules?.testRunner === false && "tests: off",
    report.rules?.consoleLog && "console.log: on"
  ].filter(Boolean);
  console.log([
    "\n  \u250C\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
    makeBoxLine(`${c3.bold("gripm")} ${c3.dim("\xB7")} Static Codebase Health Audit`, ""),
    "  \u251C\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2524",
    makeBoxLine("Health Score:", scoreText),
    makeBoxLine("Files Scanned:", `${report.summary.totalFilesScanned} files`),
    makeBoxLine("Stack:", stackText),
    makeBoxLine("Test Runner:", runnerText),
    makeBoxLine("LOC Issues:", locDetail),
    makeBoxLine("Suppressions:", String(criticalSuppressions.length)),
    makeBoxLine("Spec Drift:", `${report.drift?.driftCount ?? 0} issue(s) across ${report.drift?.scannedDocs ?? 0} doc(s)`),
    makeBoxLine("TODO / Debt:", `${report.summary.todosCount} markers`),
    makeBoxLine("Active Rules:", disabledRules.length ? disabledRules.join(", ") : "Standard (all active)"),
    "  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518\n"
  ].join("\n"));
  if (report.loc.violations.length > 0) {
    console.log(`  ${c3.yellow("\u25B2 LOC Violations & Warnings:")}`);
    for (const v of report.loc.violations) console.log(`    ${(v.status === "error" ? c3.red : c3.yellow)(v.status.padEnd(8))} ${v.file.padEnd(52)} ${c3.bold(v.lines)} LOC`);
    console.log("");
  }
  if (report.quality.suppressions.length > 0) {
    console.log(`  ${c3.yellow("\u25B2 Quality Suppressions:")}`);
    for (const s of report.quality.suppressions) console.log(`    ${c3.yellow(s.type.padEnd(16))} ${s.file}:${s.line} - ${c3.dim(s.snippet)}`);
    console.log("");
  }
  if (report.drift?.diagnostics?.length > 0) {
    console.log(`  ${c3.yellow("\u25B2 Spec-to-Code Drift:")}`);
    for (const d of report.drift.diagnostics.slice(0, 15)) console.log(`    ${c3.yellow(d.code.padEnd(10))} ${d.file}${d.line ? `:${d.line}` : ""} - ${d.message}`);
    if (report.drift.diagnostics.length > 15) console.log(`    ${c3.dim(`... and ${report.drift.diagnostics.length - 15} more`)}`);
    console.log("");
  }
  if (report.todos.length > 0) {
    console.log(`  ${c3.dim("\u2139 Hidden Debt & Notes:")}`);
    for (const t of report.todos.slice(0, 10)) console.log(`    ${c3.cyan(t.type.padEnd(8))} ${t.file}:${t.line} - ${t.text}`);
    if (report.todos.length > 10) console.log(`    ${c3.dim(`... and ${report.todos.length - 10} more`)}`);
    console.log("");
  }
  if (isStrict && hasCriticalViolations) {
    console.error(`  ${c3.red("\u2716 Strict audit failed:")} ${criticalLocViolations.length} critical LOC violation(s) (>= ${resolvedMax} lines) and ${criticalSuppressions.length} suppression(s) detected.
`);
    process.exit(1);
  }
  process.exit(0);
}
var __filename6, COMMENT_PREFIX, TODO_RE, ANTI_SLOP_PATTERNS, TS_IGNORE_RE, TS_NOCHECK_RE, ESLINT_DISABLE_RE, CONSOLE_LOG_RE, TEST_CONFIG_MAP, VERIFY_COMMAND_FALLBACKS, isColorSupported3, c3, stripAnsi, makeBoxLine, entryBase;
var init_audit_engine = __esm({
  "node_modules/@gripm/playbook/scripts/audit-engine.mjs"() {
    init_cli_router();
    init_drift_detector();
    init_error_catalog();
    init_check_loc();
    __filename6 = "__bundled_playbook_lib__";
    COMMENT_PREFIX = "(?:\\/\\/|#|\\/\\*+|\\*)\\s*";
    TODO_RE = /(?:\/\/|#|\/\*+|\*)\s*(?:(TODO|FIXME|HACK|BUG|XXX)(?:(?:\([^)]*\))?[:\-]|(?!\s+(?:el|la|los|las|un|una|este|esta|ese|esa|del|al)\b)\s+|$)|(todo|fixme|hack|bug|xxx)(?:\([^)]*\))?[:\-])\s*(.*?)(?:\*\/|$)/;
    ANTI_SLOP_PATTERNS = {
      tsIgnore: new RegExp(COMMENT_PREFIX + "@ts-ignore\\b"),
      tsNocheck: new RegExp(COMMENT_PREFIX + "@ts-nocheck\\b"),
      eslintDisable: new RegExp(COMMENT_PREFIX + "eslint-disable(?:-next-line|-line)?\\b"),
      consoleLog: new RegExp("\\bconsole\\.log\\s*\\(")
    };
    TS_IGNORE_RE = ANTI_SLOP_PATTERNS.tsIgnore;
    TS_NOCHECK_RE = ANTI_SLOP_PATTERNS.tsNocheck;
    ESLINT_DISABLE_RE = ANTI_SLOP_PATTERNS.eslintDisable;
    CONSOLE_LOG_RE = ANTI_SLOP_PATTERNS.consoleLog;
    TEST_CONFIG_MAP = [
      { file: "vitest.config.ts", fw: "vitest" },
      { file: "vitest.config.js", fw: "vitest" },
      { file: "vitest.config.mjs", fw: "vitest" },
      { file: "vitest.workspace.ts", fw: "vitest" },
      { file: "jest.config.ts", fw: "jest" },
      { file: "jest.config.js", fw: "jest" },
      { file: "jest.config.mjs", fw: "jest" },
      { file: "jest.config.json", fw: "jest" },
      { file: "pytest.ini", fw: "pytest", cmd: "pytest" },
      { file: "conftest.py", fw: "pytest", cmd: "pytest" },
      { file: "Cargo.toml", fw: "cargo", cmd: "cargo test" },
      { file: "go.mod", fw: "go", cmd: "go test ./..." }
    ];
    VERIFY_COMMAND_FALLBACKS = {
      vitest: "npx vitest run",
      jest: "npx jest",
      "node:test": "node --test",
      pytest: "pytest",
      cargo: "cargo test",
      go: "go test ./..."
    };
    isColorSupported3 = !("NO_COLOR" in process.env) && (process.env.FORCE_COLOR === "1" || process.stdout?.isTTY && process.env.TERM !== "dumb");
    c3 = {
      bold: (s) => isColorSupported3 ? `\x1B[1m${s}\x1B[22m` : s,
      dim: (s) => isColorSupported3 ? `\x1B[2m${s}\x1B[22m` : s,
      green: (s) => isColorSupported3 ? `\x1B[32m${s}\x1B[39m` : s,
      yellow: (s) => isColorSupported3 ? `\x1B[33m${s}\x1B[39m` : s,
      red: (s) => isColorSupported3 ? `\x1B[31m${s}\x1B[39m` : s,
      cyan: (s) => isColorSupported3 ? `\x1B[36m${s}\x1B[39m` : s
    };
    stripAnsi = (str) => String(str).replace(/\x1b\[[0-9;]*m/g, "");
    makeBoxLine = (label, value = "", width = 68) => `  \u2502 ${label}${" ".repeat(Math.max(1, width - 4 - (stripAnsi(label).length + stripAnsi(value).length)))}${value} \u2502`;
    entryBase = process.argv[1] ? path11.basename(process.argv[1]).replace(/\.[cm]?js$/, "") : "";
    if (process.argv[1] && (entryBase === "audit-repo" || entryBase === "audit-engine" || isDirectEntrypoint(process.argv[1], __filename6))) {
      runCli2();
    }
  }
});

// server/services/atomicWrite.ts
import fs14 from "node:fs";
import path15 from "node:path";
function parseOptions(options) {
  let encoding = "utf8";
  let mode = void 0;
  if (typeof options === "string") {
    encoding = options;
  } else if (options && typeof options === "object") {
    if ("encoding" in options && options.encoding) {
      encoding = options.encoding;
    }
    if ("mode" in options && typeof options.mode === "number") {
      mode = options.mode;
    }
  }
  return { encoding, mode };
}
function atomicWriteFileSync2(filePath, content, options) {
  const resolvedPath = path15.resolve(filePath);
  const dir = path15.dirname(resolvedPath);
  if (!fs14.existsSync(dir)) {
    fs14.mkdirSync(dir, { recursive: true });
  }
  const { encoding, mode } = parseOptions(options);
  const tempPath = `${resolvedPath}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`;
  let fd;
  let renamed = false;
  try {
    fd = fs14.openSync(tempPath, "w", mode);
    if (typeof content === "string") {
      fs14.writeFileSync(fd, content, { encoding });
    } else {
      fs14.writeFileSync(fd, content);
    }
    fs14.fsyncSync(fd);
    fs14.closeSync(fd);
    fd = void 0;
    let attempts = 0;
    while (!renamed) {
      try {
        fs14.renameSync(tempPath, resolvedPath);
        renamed = true;
      } catch (renameErr) {
        attempts++;
        if ((renameErr.code === "EPERM" || renameErr.code === "EACCES" || renameErr.code === "EBUSY") && attempts <= 5) {
          const end = Date.now() + 10;
          while (Date.now() < end) {
          }
          continue;
        }
        throw renameErr;
      }
    }
  } finally {
    if (fd !== void 0) {
      try {
        fs14.closeSync(fd);
      } catch {
      }
    }
    if (!renamed && fs14.existsSync(tempPath)) {
      try {
        fs14.unlinkSync(tempPath);
      } catch {
      }
    }
  }
}
var init_atomicWrite = __esm({
  "server/services/atomicWrite.ts"() {
    "use strict";
  }
});

// server/services/registry.ts
var registry_exports = {};
__export(registry_exports, {
  DEFAULT_CONFIG: () => DEFAULT_CONFIG,
  DEMO_FILE: () => DEMO_FILE,
  PKG_ROOT: () => PKG_ROOT3,
  detectProjectStorage: () => detectProjectStorage,
  getBacklogTasksDir: () => getBacklogTasksDir,
  getConfigFilepath: () => getConfigFilepath,
  getProjectBacklogPath: () => getProjectBacklogPath,
  getProjectDocsPath: () => getProjectDocsPath,
  getRegistry: () => getRegistry,
  isBacklogMdProject: () => isBacklogMdProject,
  readProjectConfig: () => readProjectConfig,
  saveRegistry: () => saveRegistry,
  writeProjectConfig: () => writeProjectConfig
});
import fs15 from "node:fs";
import path16 from "node:path";
import { fileURLToPath as fileURLToPath6 } from "node:url";
function findPackageRoot3(startDir) {
  let curr = startDir;
  while (curr && curr !== path16.dirname(curr)) {
    const pkgPath = path16.join(curr, "package.json");
    if (fs15.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs15.readFileSync(pkgPath, "utf8"));
        if (pkg.name === "@gripm/board" || pkg.name === "gripm") {
          return curr;
        }
      } catch {
      }
    }
    curr = path16.dirname(curr);
  }
  return fs15.existsSync(path16.resolve(startDir, "../package.json")) ? path16.resolve(startDir, "..") : path16.resolve(startDir, "../../");
}
function detectProjectStorage(repoPath) {
  if (!repoPath) return { storageType: "json", backlogDir: "backlog" };
  const normalized = path16.normalize(repoPath.trim());
  try {
    if (fs15.existsSync(path16.join(normalized, "backlog", "tasks"))) {
      return { storageType: "markdown", backlogDir: "backlog" };
    }
    if (fs15.existsSync(path16.join(normalized, ".backlog", "tasks"))) {
      return { storageType: "markdown", backlogDir: ".backlog" };
    }
    if (fs15.existsSync(path16.join(normalized, "backlog"))) {
      return { storageType: "markdown", backlogDir: "backlog" };
    }
    if (fs15.existsSync(path16.join(normalized, ".backlog"))) {
      return { storageType: "markdown", backlogDir: ".backlog" };
    }
  } catch {
  }
  return { storageType: "json", backlogDir: "backlog" };
}
function isBacklogMdProject(project) {
  if (project.isDemo) return false;
  if (project.storageType === "markdown") return true;
  if (project.storageType === "json") return false;
  if (project.repoPath) {
    return detectProjectStorage(project.repoPath).storageType === "markdown";
  }
  return false;
}
function getBacklogTasksDir(project) {
  const dir = project.backlogDir || "backlog";
  return path16.join(project.repoPath || "", dir, "tasks");
}
function getProjectDocsPath(project) {
  if (project.docsPath && fs15.existsSync(project.docsPath)) {
    return project.docsPath;
  }
  if (project.repoPath) {
    const defaultDocs = path16.join(project.repoPath, "docs");
    if (fs15.existsSync(defaultDocs)) {
      try {
        const files = fs15.readdirSync(defaultDocs);
        const hasDocFiles = files.some(
          (f) => ["quality_log.md", "backlog.md", "release_notes.md"].includes(f.toLowerCase()) || f.toLowerCase() === "specs"
        );
        if (hasDocFiles) return defaultDocs;
      } catch {
      }
    }
  }
  return null;
}
function getRegistry() {
  let reg = loadRegistryFile(PKG_ROOT3);
  if (!reg || !Array.isArray(reg.projects)) {
    reg = { activeProjectId: "", projects: [] };
  }
  const cwd = process.cwd();
  const hasLocalGripm = fs15.existsSync(path16.join(cwd, ".gripm")) || fs15.existsSync(path16.join(cwd, "backlog"));
  if (hasLocalGripm) {
    const cwdResolved = path16.resolve(cwd);
    const existingLocal = reg.projects.find((p) => p.repoPath && path16.resolve(p.repoPath) === cwdResolved);
    if (!existingLocal) {
      const detected = detectProjectStorage(cwdResolved);
      const identity = resolveProjectIdentity(cwdResolved);
      const localProject = {
        id: identity.id,
        name: identity.name,
        codePrefix: identity.codePrefix,
        repoPath: cwdResolved,
        storageType: detected.storageType,
        backlogDir: detected.backlogDir || "backlog",
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      reg.projects.unshift(localProject);
      if (!reg.activeProjectId || reg.projects.length === 1) {
        reg.activeProjectId = identity.id;
      }
    } else {
      const identity = resolveProjectIdentity(cwdResolved);
      if (identity.id && identity.id !== existingLocal.id) {
        existingLocal.id = identity.id;
      }
      existingLocal.name = identity.name || existingLocal.name;
      existingLocal.codePrefix = identity.codePrefix || existingLocal.codePrefix;
      if (!reg.activeProjectId) {
        reg.activeProjectId = existingLocal.id;
      }
    }
  }
  reg.projects = reg.projects.filter((p) => {
    if (p.isDemo || p.id === "demo") return true;
    if (p.repoPath && !fs15.existsSync(p.repoPath)) return false;
    return true;
  });
  if (reg.projects.length === 0) {
    reg = {
      activeProjectId: "demo",
      projects: [
        {
          id: "demo",
          name: "Proyecto Demo (Tour)",
          codePrefix: "DEMO",
          description: "Proyecto de demostraci\xF3n de gripm. Puedes explorarlo o eliminarlo en cualquier momento.",
          isDemo: true,
          storageType: "json",
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        }
      ]
    };
  }
  reg.projects = reg.projects.map((p) => {
    if (!p.storageType && p.repoPath) {
      const detected = detectProjectStorage(p.repoPath);
      return { ...p, storageType: detected.storageType, backlogDir: detected.backlogDir };
    }
    return { ...p, storageType: p.storageType || "json" };
  });
  return reg;
}
function saveRegistry(registry) {
  const sanitized = {
    ...registry,
    projects: registry.projects.map((p) => {
      const clean = { ...p };
      if (!clean.isDemo) {
        delete clean.isDemo;
      }
      return clean;
    })
  };
  saveRegistryFile(sanitized, PKG_ROOT3);
}
function getProjectBacklogPath(project) {
  if (project.isDemo) {
    return DEMO_FILE;
  }
  if (project.repoPath) {
    return path16.join(project.repoPath, ".gripm/backlog.json");
  }
  return path16.resolve(PKG_ROOT3, `data/${project.id}-backlog.json`);
}
function getConfigFilepath(project) {
  const repo = project?.repoPath || process.cwd();
  return path16.join(repo, ".gripm/config.json");
}
function readProjectConfig(project) {
  if (project?.isDemo || project?.id === "demo") {
    return normalizeGripmConfig({ ...DEFAULT_CONFIG });
  }
  const configFile = getConfigFilepath(project);
  try {
    if (fs15.existsSync(configFile)) {
      const raw = fs15.readFileSync(configFile, "utf8");
      const parsed = JSON.parse(raw);
      const normalized = normalizeGripmConfig(parsed);
      return {
        ...DEFAULT_CONFIG,
        ...normalized,
        kanban: { ...DEFAULT_CONFIG.kanban, ...normalized.kanban || {} },
        _filepath: configFile
      };
    }
  } catch (err) {
    console.warn(`[gripm Config] Failed to read ${configFile}:`, err.message);
  }
  return { ...normalizeGripmConfig({ ...DEFAULT_CONFIG }), _filepath: configFile };
}
function writeProjectConfig(config, project) {
  const repo = project?.repoPath || process.cwd();
  const configFile = path16.join(repo, ".gripm/config.json");
  const dir = path16.dirname(configFile);
  if (!fs15.existsSync(dir)) {
    fs15.mkdirSync(dir, { recursive: true });
  }
  let existing = {};
  if (fs15.existsSync(configFile)) {
    try {
      existing = JSON.parse(fs15.readFileSync(configFile, "utf8"));
    } catch {
    }
  }
  const toSave = buildCanonicalConfigForWrite(config, existing);
  atomicWriteFileSync2(configFile, JSON.stringify(toSave, null, 2) + "\n", "utf8");
  return configFile;
}
var __filename7, __dirname5, PKG_ROOT3, DEMO_FILE, DEFAULT_CONFIG;
var init_registry = __esm({
  "server/services/registry.ts"() {
    "use strict";
    init_registryConfig();
    init_configSchema();
    init_atomicWrite();
    __filename7 = fileURLToPath6(import.meta.url);
    __dirname5 = path16.dirname(__filename7);
    PKG_ROOT3 = findPackageRoot3(__dirname5);
    DEMO_FILE = fs15.existsSync(path16.resolve(PKG_ROOT3, "data/demo-backlog.json")) ? path16.resolve(PKG_ROOT3, "data/demo-backlog.json") : path16.resolve(PKG_ROOT3, "src/data/demo-backlog.json");
    DEFAULT_CONFIG = {
      locale: "en",
      theme: "dark",
      density: "comfortable",
      autoSave: true,
      methodology: "kanban",
      modules: {
        sprint: false,
        release: true,
        calendar: false,
        timeline: false,
        metrics: false
      },
      visibleCardMetadata: {
        module: true,
        sprint: false,
        release: true,
        acProgress: true,
        priority: true,
        parent: true,
        blocked: true,
        estimate: true
      },
      archive: { ...DEFAULT_ARCHIVE_CONFIG },
      kanban: {
        showIdeasByDefault: false,
        showDoneHistoryByDefault: false,
        wipLimits: {
          "col-doing": 0,
          "col-review": 0,
          "col-ready": 0
        }
      },
      version: "1.0.0"
    };
  }
});

// server/utils/fs-lock.ts
import fs16 from "node:fs";
import path17 from "node:path";
function getLockFilePath(targetPath) {
  const resolved = path17.resolve(targetPath);
  return resolved.endsWith(".lock") ? resolved : `${resolved}.lock`;
}
function sleepSync(ms) {
  if (ms <= 0) return;
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch {
    const until = Date.now() + ms;
    while (Date.now() < until) {
    }
  }
}
function calculateNextDelay(currentDelay, maxDelay) {
  const jitter = 0.8 + Math.random() * 0.4;
  const next = Math.min(Math.round(currentDelay * 1.5 * jitter), maxDelay);
  return Math.max(10, next);
}
function checkAndCleanStaleLock(lockFilePath, staleTimeoutMs) {
  try {
    const stat = fs16.statSync(lockFilePath);
    const age = Date.now() - stat.mtimeMs;
    let isStale = age > staleTimeoutMs;
    if (!isStale) {
      try {
        const content = fs16.readFileSync(lockFilePath, "utf8");
        const payload = JSON.parse(content);
        if (typeof payload.expiresAt === "number" && Date.now() > payload.expiresAt) {
          isStale = true;
        }
      } catch {
      }
    }
    if (isStale) {
      try {
        fs16.unlinkSync(lockFilePath);
        return true;
      } catch {
      }
    }
  } catch (statErr) {
    const err = statErr;
    if (err && err.code === "ENOENT") {
      return true;
    }
  }
  return false;
}
function acquireLockSync(targetPath, options) {
  const lockFilePath = getLockFilePath(targetPath);
  const timeoutMs = options?.timeoutMs ?? 1e4;
  const minDelay = options?.minRetryDelayMs ?? 25;
  const maxDelay = options?.maxRetryDelayMs ?? 250;
  const staleTimeoutMs = options?.staleTimeoutMs ?? 5e3;
  const dir = path17.dirname(lockFilePath);
  if (!fs16.existsSync(dir)) {
    fs16.mkdirSync(dir, { recursive: true });
  }
  const startTime = Date.now();
  let currentDelay = minDelay;
  while (true) {
    try {
      const fd = fs16.openSync(lockFilePath, "wx");
      const payload = {
        pid: process.pid,
        createdAt: Date.now(),
        expiresAt: Date.now() + staleTimeoutMs,
        metadata: options?.metadata
      };
      try {
        fs16.writeFileSync(fd, JSON.stringify(payload), "utf8");
      } finally {
        try {
          fs16.closeSync(fd);
        } catch {
        }
      }
      return {
        lockPath: lockFilePath,
        targetPath: path17.resolve(targetPath),
        acquiredAt: Date.now(),
        release: () => releaseLockSync(lockFilePath)
      };
    } catch (openErr) {
      const err = openErr;
      if (err && err.code === "EEXIST") {
        const cleaned = checkAndCleanStaleLock(lockFilePath, staleTimeoutMs);
        if (cleaned) {
          continue;
        }
        if (Date.now() - startTime >= timeoutMs) {
          throw new Error(`[fs-lock] Excedido timeout de ${timeoutMs}ms intentando adquirir lock: ${lockFilePath}`);
        }
        sleepSync(currentDelay);
        currentDelay = calculateNextDelay(currentDelay, maxDelay);
        continue;
      }
      throw openErr;
    }
  }
}
function releaseLockSync(targetPath) {
  const lockFilePath = getLockFilePath(targetPath);
  try {
    if (fs16.existsSync(lockFilePath)) {
      fs16.unlinkSync(lockFilePath);
    }
  } catch (unlinkErr) {
    const err = unlinkErr;
    if (err && err.code !== "ENOENT") {
    }
  }
}
function withFileLockSync(targetPath, fn, options) {
  const handle = acquireLockSync(targetPath, options);
  try {
    return fn();
  } finally {
    handle.release();
  }
}
var init_fs_lock = __esm({
  "server/utils/fs-lock.ts"() {
    "use strict";
  }
});

// server/services/taskCache.ts
import path18 from "node:path";
function getTaskCacheEntry(filePath) {
  return taskCache.get(filePath);
}
function setTaskCacheEntry(filePath, entry) {
  taskCache.set(filePath, entry);
}
function recordCacheHit() {
  cacheHits++;
}
function recordCacheMiss() {
  cacheMisses++;
}
function invalidateTaskCache(filePath) {
  if (filePath) {
    taskCache.delete(filePath);
  } else {
    taskCache.clear();
  }
}
function clearTaskCache() {
  taskCache.clear();
  cacheHits = 0;
  cacheMisses = 0;
}
function getTaskCacheStats() {
  return {
    size: taskCache.size,
    hits: cacheHits,
    misses: cacheMisses
  };
}
function pruneStaleCacheEntries(tasksDir, activeFilePaths) {
  const normalizedDir = path18.resolve(tasksDir);
  for (const cachedPath of taskCache.keys()) {
    if (path18.dirname(path18.resolve(cachedPath)) === normalizedDir && !activeFilePaths.has(cachedPath)) {
      taskCache.delete(cachedPath);
    }
  }
}
var taskCache, cacheHits, cacheMisses;
var init_taskCache = __esm({
  "server/services/taskCache.ts"() {
    "use strict";
    taskCache = /* @__PURE__ */ new Map();
    cacheHits = 0;
    cacheMisses = 0;
  }
});

// scripts/backlogMdTypes.ts
function parseAcCheckFromText(rawText) {
  if (!rawText) return { text: "" };
  const match = rawText.match(AC_CHECK_TAG_RE);
  if (!match) {
    return { text: rawText.trim() };
  }
  const kind = match[1].toLowerCase();
  const target = match[2].trim();
  const raw = match[0];
  if (!target) {
    return { text: rawText.trim() };
  }
  const before = rawText.slice(0, match.index ?? 0);
  const after = rawText.slice((match.index ?? 0) + raw.length);
  const cleanText = `${before} ${after}`.replace(/\s{2,}/g, " ").trim();
  return {
    text: cleanText,
    check: { kind, target, raw }
  };
}
function formatAcCheckTag(check) {
  if (!check || !check.kind || !check.target || !check.target.trim()) {
    return "";
  }
  const canonical = `[check: ${check.kind}:${check.target.trim()}]`;
  const raw = typeof check.raw === "string" ? check.raw.trim() : "";
  if (raw && AC_CHECK_TAG_RE.test(raw)) {
    const parsed = raw.match(AC_CHECK_TAG_RE);
    if (parsed && parsed[1].toLowerCase() === check.kind && parsed[2].trim() === check.target.trim()) {
      return raw;
    }
  }
  return canonical;
}
function normalizeStatus(raw) {
  if (!raw) return "draft";
  const clean = raw.trim().toLowerCase().replace(/[\s_-]+/g, "");
  switch (clean) {
    case "ideas":
    case "idea":
    case "discovery":
      return "ideas";
    case "draft":
    case "drafts":
    case "backlog":
    case "todo":
    case "open":
      return "draft";
    case "doing":
    case "inprogress":
    case "wip":
    case "inprog":
    case "active":
    case "started":
      return "doing";
    case "blocked":
    case "impediment":
    case "block":
    case "hold":
    case "onhold":
      return "blocked";
    case "review":
    case "testing":
    case "testingqa":
    case "qa":
    case "test":
    case "inreview":
      return "review";
    case "ready":
    case "finish":
    case "readyfordeploy":
    case "staged":
    case "resolved":
      return "ready";
    case "done":
    case "deployed":
    case "closed":
    case "completed":
    case "shipped":
      return "done";
    case "dismissed":
    case "cancelled":
    case "canceled":
    case "abandoned":
    case "archived":
    case "archive":
      return "dismissed";
    default:
      return "draft";
  }
}
function formatStatusForMd(status) {
  const norm = normalizeStatus(status);
  switch (norm) {
    case "ideas":
      return "ideas";
    case "draft":
      return "draft";
    case "doing":
      return "doing";
    case "blocked":
      return "blocked";
    case "review":
      return "review";
    case "ready":
      return "ready";
    case "done":
      return "done";
    case "dismissed":
      return "dismissed";
    default:
      return "draft";
  }
}
function normalizePriority(raw) {
  if (!raw) return "p2";
  const clean = raw.trim().toLowerCase();
  if (clean === "p0" || clean === "urgent" || clean === "critical") return "p0";
  if (clean === "p1" || clean === "high") return "p1";
  if (clean === "p2" || clean === "medium" || clean === "med") return "p2";
  if (clean === "p3" || clean === "low") return "p3";
  return "p2";
}
function formatPriorityForMd(p) {
  if (p === "p0") return "urgent";
  if (p === "p1") return "high";
  if (p === "p2") return "medium";
  if (p === "p3") return "low";
  return p || "medium";
}
function normalizeType(raw) {
  if (!raw) return "feature";
  const clean = raw.trim().toLowerCase();
  if (clean === "bugfix" || clean === "defect" || clean === "fix") return "bug";
  return clean;
}
var AC_CHECK_TAG_RE;
var init_backlogMdTypes = __esm({
  "scripts/backlogMdTypes.ts"() {
    "use strict";
    AC_CHECK_TAG_RE = /\[check:\s*(script|rule|gate|test):([^\]]+)\]/i;
  }
});

// scripts/backlogMdSections.ts
function escapeSectionMarkers(text) {
  if (!text) return text;
  return text.replace(/<!--\s*(\/?(?:AC|SECTION:[A-Za-z0-9_-]+):(BEGIN|END))\s*-->/gi, "<!\\-- $1 -->");
}
function unescapeSectionMarkers(text) {
  if (!text) return text;
  return text.replace(/<!\\--\s*(\/?(?:AC|SECTION:[A-Za-z0-9_-]+):(BEGIN|END))\s*-->/gi, "<!-- $1 -->");
}
function getCodeFenceRanges(text) {
  const ranges = [];
  if (!text) return ranges;
  const lineRegex = /([^\r\n]*)(\r?\n|$)/g;
  let match;
  let inFence = false;
  let fenceChar = "";
  let fenceLength = 0;
  let fenceStart = -1;
  while ((match = lineRegex.exec(text)) !== null) {
    const line = match[1];
    const lineStart = match.index;
    const lineEnd = match.index + match[0].length;
    if (match[0].length === 0 && lineStart >= text.length) {
      break;
    }
    if (!inFence) {
      const openMatch = line.match(/^[ ]{0,3}(`{3,}|~{3,})/);
      if (openMatch) {
        const char = openMatch[1][0];
        const restOfLine = line.slice(openMatch.index + openMatch[0].length);
        if (char === "`" && restOfLine.includes("`")) {
          continue;
        }
        inFence = true;
        fenceChar = char;
        fenceLength = openMatch[1].length;
        fenceStart = lineStart;
      }
    } else {
      const closeMatch = line.match(/^[ ]{0,3}(`{3,}|~{3,})\s*$/);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLength) {
        ranges.push({ start: fenceStart, end: lineEnd });
        inFence = false;
        fenceChar = "";
        fenceLength = 0;
        fenceStart = -1;
      }
    }
  }
  if (inFence && fenceStart !== -1) {
    ranges.push({ start: fenceStart, end: text.length });
  }
  return ranges;
}
function isOffsetInFence(offset, fenceRanges) {
  for (const range of fenceRanges) {
    if (offset >= range.start && offset < range.end) {
      return true;
    }
  }
  return false;
}
function extractMarkerContent(text, beginMarkerName, endMarkerName) {
  if (!text) return null;
  const fenceRanges = getCodeFenceRanges(text);
  const escapedBeginMarker = beginMarkerName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedEndMarker = endMarkerName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const beginRegex = new RegExp(`<!--\\s*${escapedBeginMarker}\\s*-->`, "gi");
  const endRegex = new RegExp(`<!--\\s*${escapedEndMarker}\\s*-->`, "gi");
  let beginMatch = null;
  while ((beginMatch = beginRegex.exec(text)) !== null) {
    if (!isOffsetInFence(beginMatch.index, fenceRanges)) {
      break;
    }
  }
  if (!beginMatch) {
    return null;
  }
  const payloadStart = beginMatch.index + beginMatch[0].length;
  endRegex.lastIndex = payloadStart;
  let endMatch = null;
  while ((endMatch = endRegex.exec(text)) !== null) {
    if (!isOffsetInFence(endMatch.index, fenceRanges)) {
      break;
    }
  }
  if (!endMatch) {
    return text.slice(payloadStart);
  }
  return text.slice(payloadStart, endMatch.index);
}
function extractSectionBlock(body, headerName) {
  if (!body) return "";
  const fenceRanges = getCodeFenceRanges(body);
  const escapedHeader = headerName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const targetHeaderRegex = new RegExp(`^[ ]{0,3}##\\s+${escapedHeader}\\b[^\r
]*`, "i");
  const lineRegex = /([^\r\n]*)(\r?\n|$)/g;
  let match;
  let sectionFound = false;
  let startIndex = -1;
  let endIndex = body.length;
  while ((match = lineRegex.exec(body)) !== null) {
    const line = match[1];
    const lineStart = match.index;
    const lineEnd = match.index + match[0].length;
    if (match[0].length === 0 && lineStart >= body.length) {
      break;
    }
    if (!isOffsetInFence(lineStart, fenceRanges)) {
      const isH2 = /^[ ]{0,3}##\s+[^\r\n]*/.test(line);
      if (isH2) {
        if (!sectionFound) {
          if (targetHeaderRegex.test(line)) {
            sectionFound = true;
            startIndex = lineEnd;
          }
        } else {
          endIndex = lineStart;
          break;
        }
      }
    }
  }
  if (!sectionFound || startIndex === -1) {
    return "";
  }
  return body.slice(startIndex, endIndex);
}
function unquoteYamlScalar(raw) {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      const escapeMap = {
        '"': '"',
        "\\": "\\",
        n: "\n",
        r: "\r",
        t: "	"
      };
      return trimmed.slice(1, -1).replace(/\\(["\\nrt])/g, (_, ch) => escapeMap[ch] ?? ch);
    }
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  return trimmed;
}
function cleanItem(val) {
  return unquoteYamlScalar(val);
}
function parseInlineList(raw) {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed.startsWith("[") || !trimmed.endsWith("]")) return [];
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => String(item).trim()).filter(Boolean);
    }
  } catch {
  }
  const inner = trimmed.slice(1, -1).trim();
  if (!inner) return [];
  const items = [];
  let currentToken = "";
  let inQuote = null;
  let escaped = false;
  for (let i = 0; i < inner.length; i++) {
    const char = inner[i];
    if (escaped) {
      currentToken += char;
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      currentToken += char;
      continue;
    }
    if (inQuote) {
      currentToken += char;
      if (char === inQuote) {
        inQuote = null;
      }
    } else {
      if (char === '"' || char === "'") {
        inQuote = char;
        currentToken += char;
      } else if (char === ",") {
        const item = cleanItem(currentToken);
        if (item) items.push(item);
        currentToken = "";
      } else {
        currentToken += char;
      }
    }
  }
  const lastItem = cleanItem(currentToken);
  if (lastItem) items.push(lastItem);
  return items;
}
function formatReviewFeedbackEntry(entry) {
  const ts = String(entry.timestamp || (/* @__PURE__ */ new Date()).toISOString()).replace(/[\r\n\]]+/g, "").trim();
  const badge = entry.decision === "approve" ? "APPROVED" : "CHANGES_REQUESTED";
  const parts = [`- [${ts}] **${badge}**`];
  if (entry.reviewer && entry.reviewer.trim()) {
    const cleanReviewer = escapeSectionMarkers(
      entry.reviewer.replace(/[\r\n()]+/g, " ").replace(/\s+/g, " ").trim()
    );
    if (cleanReviewer) {
      parts.push(`(reviewer: ${cleanReviewer})`);
    }
  }
  if (Array.isArray(entry.failedAcIndices) && entry.failedAcIndices.length > 0) {
    const normalized = Array.from(
      new Set(
        entry.failedAcIndices.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 1)
      )
    ).sort((a, b) => a - b);
    if (normalized.length > 0) {
      parts.push(`[ACs: ${normalized.map((n) => `#${n}`).join(", ")}]`);
    }
  }
  const cleanComment = typeof entry.comment === "string" ? escapeSectionMarkers(entry.comment.replace(/\r?\n+/g, " ").trim()) : "";
  return cleanComment ? `${parts.join(" ")}: ${cleanComment}` : parts.join(" ");
}
function parseReviewFeedbackText(text) {
  if (!text) return [];
  const fenceRanges = getCodeFenceRanges(text);
  const lineRegex = /([^\r\n]*)(\r?\n|$)/g;
  const entries = [];
  let match;
  while ((match = lineRegex.exec(text)) !== null) {
    const line = match[1];
    const lineStart = match.index;
    if (match[0].length === 0 && lineStart >= text.length) break;
    if (isOffsetInFence(lineStart, fenceRanges)) continue;
    const trimmed = line.trim();
    if (!trimmed) continue;
    const lineMatch = trimmed.match(REVIEW_FEEDBACK_LINE_RE);
    if (!lineMatch) continue;
    const timestamp = lineMatch[1].trim();
    const decision = lineMatch[2] === "APPROVED" ? "approve" : "request_changes";
    const reviewer = lineMatch[3] ? unescapeSectionMarkers(lineMatch[3].trim()) : void 0;
    const rawAcs = lineMatch[4];
    const failedAcIndices = rawAcs ? Array.from(
      new Set(
        rawAcs.split(",").map((token) => parseInt(token.replace(/[^0-9]/g, ""), 10)).filter((n) => Number.isInteger(n) && n >= 1)
      )
    ).sort((a, b) => a - b) : void 0;
    const comment = lineMatch[5] !== void 0 ? unescapeSectionMarkers(lineMatch[5].trim()) : "";
    const entry = {
      timestamp,
      decision,
      comment,
      ...reviewer ? { reviewer } : {},
      ...failedAcIndices && failedAcIndices.length > 0 ? { failedAcIndices } : {}
    };
    entries.push(entry);
  }
  return entries;
}
var REVIEW_FEEDBACK_LINE_RE;
var init_backlogMdSections = __esm({
  "scripts/backlogMdSections.ts"() {
    "use strict";
    init_backlogMdTypes();
    REVIEW_FEEDBACK_LINE_RE = /^-\s+\[([^\]]+)\]\s+\*\*(APPROVED|CHANGES_REQUESTED)\*\*(?:\s+\(reviewer:\s*([^)]+)\))?(?:\s+\[ACs:\s*([^\]]+)\])?(?::\s*(.*))?$/;
  }
});

// scripts/backlogMdSerializer.ts
function serializeBacklogMd(task) {
  const frontmatterLines = ["---"];
  const cleanId = (task.id || "").replace(/[\r\n]+/g, "").trim();
  frontmatterLines.push(`id: ${cleanId}`);
  frontmatterLines.push(`title: ${JSON.stringify(task.title || "Sin t\xEDtulo")}`);
  frontmatterLines.push(`status: ${formatStatusForMd(task.status)}`);
  if (task.assignees && task.assignees.length > 0) {
    frontmatterLines.push("assignee:");
    task.assignees.forEach((a) => frontmatterLines.push(`  - ${JSON.stringify(a)}`));
  }
  const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 16);
  const cleanCreated = (task.createdDate || nowStr).replace(/[\r\n']+/g, "").trim();
  const cleanUpdated = (task.updatedDate || nowStr).replace(/[\r\n']+/g, "").trim();
  frontmatterLines.push(`created_date: '${cleanCreated}'`);
  frontmatterLines.push(`updated_date: '${cleanUpdated}'`);
  if (task.labels && task.labels.length > 0) {
    frontmatterLines.push("labels:");
    task.labels.forEach((l) => frontmatterLines.push(`  - ${JSON.stringify(l)}`));
  } else {
    frontmatterLines.push("labels: []");
  }
  if (task.dependencies && task.dependencies.length > 0) {
    frontmatterLines.push("dependencies:");
    task.dependencies.forEach((d) => frontmatterLines.push(`  - ${JSON.stringify(d)}`));
  } else {
    frontmatterLines.push("dependencies: []");
  }
  frontmatterLines.push(`priority: ${formatPriorityForMd(task.priority || "p2")}`);
  if (task.type) {
    const cleanType = String(task.type).replace(/[\r\n]+/g, "").trim();
    if (/^[a-zA-Z0-9_-]+$/.test(cleanType)) {
      frontmatterLines.push(`type: ${cleanType}`);
    } else {
      frontmatterLines.push(`type: ${JSON.stringify(cleanType)}`);
    }
  }
  if (task.milestone) {
    frontmatterLines.push(`milestone: ${JSON.stringify(task.milestone)}`);
  }
  if (task.targetSprint) {
    frontmatterLines.push(`target_sprint: ${JSON.stringify(task.targetSprint)}`);
  } else if (task.sprint) {
    frontmatterLines.push(`sprint: ${JSON.stringify(task.sprint)}`);
  }
  if (task.estimate !== void 0 && task.estimate !== null && task.estimate !== "") {
    if (typeof task.estimate === "number") {
      frontmatterLines.push(`estimate: ${task.estimate}`);
    } else {
      const cleanEst = String(task.estimate).replace(/[\r\n]+/g, "").trim();
      if (!isNaN(Number(cleanEst))) {
        frontmatterLines.push(`estimate: ${Number(cleanEst)}`);
      } else {
        frontmatterLines.push(`estimate: ${JSON.stringify(cleanEst)}`);
      }
    }
  }
  if (task.parentId) {
    frontmatterLines.push(`parent: ${JSON.stringify(task.parentId)}`);
  }
  if (task.blocks && task.blocks.length > 0) {
    frontmatterLines.push("blocks:");
    task.blocks.forEach((b) => frontmatterLines.push(`  - ${JSON.stringify(b)}`));
  }
  if (task.blockedBy && task.blockedBy.length > 0) {
    frontmatterLines.push("blocked_by:");
    task.blockedBy.forEach((b) => frontmatterLines.push(`  - ${JSON.stringify(b)}`));
  }
  if (task.blockedReason) {
    frontmatterLines.push(`blocked_reason: ${JSON.stringify(task.blockedReason)}`);
  }
  if (task.dismissedReason) {
    frontmatterLines.push(`dismissed_reason: ${JSON.stringify(task.dismissedReason)}`);
  }
  if (task.relatedTo && task.relatedTo.length > 0) {
    frontmatterLines.push("related_to:");
    task.relatedTo.forEach((r) => frontmatterLines.push(`  - ${JSON.stringify(r)}`));
  }
  const isInvalidSprint = (s) => {
    if (!s) return true;
    const clean = s.trim().toLowerCase();
    return clean === "backlog-futuro" || clean === "sin-sprint" || clean === "sin sprint" || clean === "backlog" || clean === "none" || clean === "null";
  };
  if (task.sprints && task.sprints.length > 0) {
    const validSprints = task.sprints.filter((s) => !isInvalidSprint(s));
    if (validSprints.length > 0) {
      frontmatterLines.push("sprints:");
      validSprints.forEach((s) => frontmatterLines.push(`  - ${JSON.stringify(s)}`));
    }
  }
  if (task.releases && task.releases.length > 0) {
    frontmatterLines.push("releases:");
    task.releases.forEach((r) => frontmatterLines.push(`  - ${JSON.stringify(r)}`));
  }
  if (task.sprint && !isInvalidSprint(task.sprint)) {
    frontmatterLines.push(`sprint: ${JSON.stringify(task.sprint)}`);
  }
  if (task.targetSprint && task.targetSprint !== task.sprint && !isInvalidSprint(task.targetSprint)) {
    frontmatterLines.push(`targetSprint: ${JSON.stringify(task.targetSprint)}`);
  }
  if (task.isDeleted) {
    frontmatterLines.push("isDeleted: true");
    if (task.deletedAt) {
      frontmatterLines.push(`deletedAt: ${JSON.stringify(task.deletedAt)}`);
    }
    if (task.previousStatus) {
      frontmatterLines.push(`previousStatus: ${JSON.stringify(task.previousStatus)}`);
    }
  }
  if (task.estimate !== void 0 && task.estimate !== null && task.estimate !== "") {
    if (typeof task.estimate === "number") {
      frontmatterLines.push(`estimate: ${task.estimate}`);
    } else {
      frontmatterLines.push(`estimate: ${JSON.stringify(task.estimate)}`);
    }
  }
  if (task.startDate) {
    frontmatterLines.push(`start_date: ${JSON.stringify(task.startDate)}`);
  }
  if (task.dueDate) {
    frontmatterLines.push(`due_date: ${JSON.stringify(task.dueDate)}`);
  }
  if (task.module) frontmatterLines.push(`module: ${JSON.stringify(task.module)}`);
  if (task.epic) frontmatterLines.push(`epic: ${JSON.stringify(task.epic)}`);
  if (task.category) frontmatterLines.push(`category: ${JSON.stringify(task.category)}`);
  if (task.impactedFile) frontmatterLines.push(`impacted_file: ${JSON.stringify(task.impactedFile)}`);
  if (task.risk) frontmatterLines.push(`risk: ${JSON.stringify(task.risk)}`);
  if (task.fix) frontmatterLines.push(`fix: ${JSON.stringify(task.fix)}`);
  if (task.rawStatus) frontmatterLines.push(`raw_status: ${JSON.stringify(task.rawStatus)}`);
  if (task.previousStatus && !task.isDeleted) frontmatterLines.push(`previous_status: ${JSON.stringify(task.previousStatus)}`);
  if (task.rawExtraFrontmatter) {
    for (const [k, v] of Object.entries(task.rawExtraFrontmatter)) {
      if (!/^[a-zA-Z0-9_-]+$/.test(k)) {
        continue;
      }
      if (!["id", "title", "status", "assignee", "assignees", "created_date", "updated_date", "labels", "dependencies", "priority", "type", "milestone", "parent", "parentid", "blocks", "blocked_by", "blockedby", "blocked_reason", "blockedreason", "dismissed_reason", "dismissedreason", "related_to", "relatedto", "sprints", "releases", "sprint", "targetsprint", "isdeleted", "deletedat", "previousstatus", "estimate", "estimation", "points", "story_points", "storypoints", "start_date", "startdate", "due_date", "duedate", "target_date", "targetdate"].includes(k.toLowerCase())) {
        if (v === void 0 || v === null) {
          continue;
        }
        if (Array.isArray(v)) {
          if (v.length === 0) {
            frontmatterLines.push(`${k}: []`);
          } else {
            frontmatterLines.push(`${k}:`);
            v.forEach((item) => frontmatterLines.push(`  - ${JSON.stringify(item)}`));
          }
        } else if (typeof v === "number" || typeof v === "boolean") {
          frontmatterLines.push(`${k}: ${v}`);
        } else {
          frontmatterLines.push(`${k}: ${JSON.stringify(v)}`);
        }
      }
    }
  }
  frontmatterLines.push("---");
  frontmatterLines.push("");
  const bodySections = [];
  bodySections.push("## Description\n");
  bodySections.push("<!-- SECTION:DESCRIPTION:BEGIN -->");
  bodySections.push(escapeSectionMarkers(task.description || ""));
  bodySections.push("<!-- SECTION:DESCRIPTION:END -->\n");
  bodySections.push("## Acceptance Criteria\n");
  bodySections.push("<!-- AC:BEGIN -->");
  if (task.acceptanceCriteria && task.acceptanceCriteria.length > 0) {
    task.acceptanceCriteria.forEach((ac, i) => {
      const idx = ac.index || i + 1;
      const mark = ac.checked ? "x" : " ";
      const cleanText = escapeSectionMarkers(ac.text);
      const checkTag = formatAcCheckTag(ac.check);
      const lineBody = checkTag && !cleanText.includes(checkTag) ? `${cleanText} ${checkTag}`.trim() : cleanText;
      bodySections.push(`- [${mark}] #${idx} ${lineBody}`);
    });
  }
  bodySections.push("<!-- AC:END -->\n");
  bodySections.push("## Implementation Plan\n");
  bodySections.push("<!-- SECTION:PLAN:BEGIN -->");
  if (task.implementationPlan) {
    bodySections.push(escapeSectionMarkers(task.implementationPlan));
  }
  bodySections.push("<!-- SECTION:PLAN:END -->\n");
  if (task.implementationNotes) {
    bodySections.push("## Implementation Notes\n");
    bodySections.push("<!-- SECTION:NOTES:BEGIN -->");
    bodySections.push(escapeSectionMarkers(task.implementationNotes));
    bodySections.push("<!-- SECTION:NOTES:END -->\n");
  }
  if (task.finalSummary) {
    bodySections.push("## Final Summary\n");
    bodySections.push("<!-- SECTION:FINAL_SUMMARY:BEGIN -->");
    bodySections.push(escapeSectionMarkers(task.finalSummary));
    bodySections.push("<!-- SECTION:FINAL_SUMMARY:END -->\n");
  }
  if (Array.isArray(task.reviewFeedback) && task.reviewFeedback.length > 0) {
    bodySections.push("## Review Feedback\n");
    bodySections.push("<!-- SECTION:REVIEW_FEEDBACK:BEGIN -->");
    for (const entry of task.reviewFeedback) {
      bodySections.push(formatReviewFeedbackEntry(entry));
    }
    bodySections.push("<!-- SECTION:REVIEW_FEEDBACK:END -->\n");
  }
  return `${frontmatterLines.join("\n")}
${bodySections.join("\n")}`;
}
function generateTaskFilename(id, title) {
  const sanitizedId = (id || "").replace(/[^a-zA-Z0-9_-]/g, "").replace(/--+/g, "-").trim().toUpperCase();
  const cleanId = sanitizedId || "TASK";
  let cleanTitle = (title || "Task").replace(/[/\\:*?"<>|]/g, "").replace(/\.\.+/g, "").replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  if (cleanTitle.length > 200) {
    cleanTitle = cleanTitle.slice(0, 200).trim();
  }
  return `${cleanId} - ${cleanTitle || "Task"}.md`;
}
function generateMonolithicBacklogMd(projectName, items) {
  const now = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const lines = [
    `# Backlog: ${projectName}`,
    `> Consolidado generado el ${now} por gripm`,
    "",
    "## Resumen de Estados",
    ""
  ];
  const statuses = ["ideas", "doing", "blocked", "review", "ready", "draft", "done", "dismissed", "cancelled"];
  const grouped = {
    ideas: [],
    doing: [],
    blocked: [],
    review: [],
    ready: [],
    draft: [],
    done: [],
    dismissed: [],
    cancelled: []
  };
  for (const item of items) {
    const s = item.status || "draft";
    if (grouped[s]) grouped[s].push(item);
    else grouped.draft.push(item);
  }
  for (const s of statuses) {
    const list = grouped[s];
    if (list.length === 0) continue;
    const titleMap = {
      ideas: "\u{1F4A1} Ideas / Discovery",
      doing: "\u26A1 In Progress / Doing",
      review: "\u{1F50D} Review & QA",
      ready: "\u{1F680} Ready for Deploy",
      draft: "\u{1F4CB} Backlog / Draft",
      done: "\u2705 Done / Deployed",
      dismissed: "\u{1F4E6} Archivadas / Descartadas",
      cancelled: "\u{1F6AB} Canceladas / Cancelled"
    };
    lines.push(`### ${titleMap[s] || s.toUpperCase()} (${list.length})`);
    lines.push("");
    for (const item of list) {
      lines.push(`#### [${item.id}] ${item.title}`);
      lines.push(`- **Prioridad**: \`${item.priority || "p2"}\` | **Tipo**: \`${item.type || "feature"}\``);
      if (item.milestone) lines.push(`- **Sprint / Milestone**: ${item.milestone}`);
      if (item.description) lines.push(`
${item.description}
`);
      if (item.acceptanceCriteria && item.acceptanceCriteria.length > 0) {
        lines.push("**Criterios de Aceptaci\xF3n:**");
        item.acceptanceCriteria.forEach((ac) => {
          const checkTag = formatAcCheckTag(ac.check);
          const lineBody = checkTag && !ac.text.includes(checkTag) ? `${ac.text} ${checkTag}`.trim() : ac.text;
          lines.push(`- [${ac.checked ? "x" : " "}] #${ac.index} ${lineBody}`);
        });
        lines.push("");
      }
      lines.push("---");
      lines.push("");
    }
  }
  return lines.join("\n");
}
var init_backlogMdSerializer = __esm({
  "scripts/backlogMdSerializer.ts"() {
    "use strict";
    init_backlogMdSections();
  }
});

// scripts/backlogMdParser.ts
function parseBacklogMd(content, defaultId = "") {
  const result = {
    id: defaultId,
    title: "Sin t\xEDtulo",
    status: "draft",
    type: "feature",
    priority: "p2",
    assignees: [],
    labels: [],
    dependencies: [],
    acceptanceCriteria: [],
    rawExtraFrontmatter: {}
  };
  if (!content) return result;
  let cleanContent = content;
  if (cleanContent.charCodeAt(0) === 65279) {
    cleanContent = cleanContent.slice(1);
  }
  let bodyContent = cleanContent;
  const frontmatterMatch = cleanContent.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n([\s\S]*))?$/);
  if (frontmatterMatch) {
    const rawFm = frontmatterMatch[1];
    bodyContent = frontmatterMatch[2] || "";
    const lines = rawFm.split(/\r?\n/);
    let currentKey = "";
    let currentList = [];
    let inList = false;
    const finalizeList = () => {
      if (inList && currentKey) {
        if (currentKey === "labels") result.labels = currentList;
        else if (currentKey === "assignee" || currentKey === "assignees") result.assignees = currentList;
        else if (currentKey === "dependencies") result.dependencies = currentList;
        else if (currentKey === "blocks") result.blocks = currentList;
        else if (currentKey === "blocked_by" || currentKey === "blockedby") result.blockedBy = currentList;
        else if (currentKey === "related_to" || currentKey === "relatedto") result.relatedTo = currentList;
        else if (currentKey === "sprints") {
          result.sprints = currentList;
          if (currentList.length > 0 && !result.sprint) {
            result.sprint = currentList[currentList.length - 1];
            result.targetSprint = currentList[currentList.length - 1];
          }
        } else if (currentKey === "releases" || currentKey === "release") result.releases = currentList;
        else {
          if (!result.rawExtraFrontmatter) result.rawExtraFrontmatter = {};
          result.rawExtraFrontmatter[currentKey] = currentList;
        }
      }
      inList = false;
      currentList = [];
    };
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      if (trimmed.startsWith("- ")) {
        const itemVal = unquoteYamlScalar(trimmed.replace(/^- /, ""));
        currentList.push(itemVal);
        continue;
      }
      if (inList && !line.startsWith(" ") && !line.startsWith("	")) {
        finalizeList();
      }
      const colonIdx = line.indexOf(":");
      if (colonIdx !== -1) {
        const rawKey = line.slice(0, colonIdx).trim();
        if (!/^[a-zA-Z0-9_-]+$/.test(rawKey)) {
          continue;
        }
        const key = rawKey.toLowerCase();
        const rawVal = line.slice(colonIdx + 1).trim();
        const cleanVal = unquoteYamlScalar(rawVal);
        currentKey = key;
        if (!rawVal) {
          inList = true;
          currentList = [];
          continue;
        }
        if (rawVal.startsWith("[") && rawVal.endsWith("]")) {
          const items = parseInlineList(rawVal);
          if (key === "labels") result.labels = items;
          else if (key === "assignee" || key === "assignees") result.assignees = items;
          else if (key === "dependencies") result.dependencies = items;
          else if (key === "blocks") result.blocks = items;
          else if (key === "blocked_by" || key === "blockedby") result.blockedBy = items;
          else if (key === "related_to" || key === "relatedto") result.relatedTo = items;
          else if (key === "sprints") {
            result.sprints = items;
            if (items.length > 0 && !result.sprint) {
              result.sprint = items[items.length - 1];
              result.targetSprint = items[items.length - 1];
            }
          } else if (key === "releases" || key === "release") result.releases = items;
          else {
            if (!result.rawExtraFrontmatter) result.rawExtraFrontmatter = {};
            result.rawExtraFrontmatter[key] = items;
          }
          continue;
        }
        switch (key) {
          case "id":
            result.id = cleanVal;
            break;
          case "title":
            result.title = cleanVal;
            break;
          case "status":
            result.rawStatus = cleanVal;
            result.status = normalizeStatus(cleanVal);
            break;
          case "type":
            result.type = normalizeType(cleanVal);
            break;
          case "priority":
            result.priority = cleanVal;
            break;
          case "milestone":
            result.milestone = cleanVal;
            break;
          case "module":
            result.module = cleanVal;
            if (result.rawExtraFrontmatter) result.rawExtraFrontmatter.module = cleanVal;
            break;
          case "epic":
            result.epic = cleanVal;
            if (result.rawExtraFrontmatter) result.rawExtraFrontmatter.epic = cleanVal;
            break;
          case "category":
            result.category = cleanVal;
            if (result.rawExtraFrontmatter) result.rawExtraFrontmatter.category = cleanVal;
            break;
          case "impactedfile":
            result.impactedFile = cleanVal;
            if (result.rawExtraFrontmatter) result.rawExtraFrontmatter.impactedFile = cleanVal;
            break;
          case "risk":
            result.risk = cleanVal;
            if (result.rawExtraFrontmatter) result.rawExtraFrontmatter.risk = cleanVal;
            break;
          case "fix":
            result.fix = cleanVal;
            if (result.rawExtraFrontmatter) result.rawExtraFrontmatter.fix = cleanVal;
            break;
          case "parent":
          case "parentid":
            result.parentId = cleanVal;
            break;
          case "blocks":
            result.blocks = [cleanVal];
            break;
          case "blocked_by":
          case "blockedby":
            result.blockedBy = [cleanVal];
            break;
          case "blocked_reason":
          case "blockedreason":
            result.blockedReason = cleanVal;
            if (result.rawExtraFrontmatter) result.rawExtraFrontmatter.blocked_reason = cleanVal;
            break;
          case "dismissed_reason":
          case "dismissedreason":
            result.dismissedReason = cleanVal;
            if (result.rawExtraFrontmatter) result.rawExtraFrontmatter.dismissed_reason = cleanVal;
            break;
          case "related_to":
          case "relatedto":
            result.relatedTo = [cleanVal];
            break;
          case "sprints":
            result.sprints = [cleanVal];
            break;
          case "releases":
            result.releases = [cleanVal];
            break;
          case "sprint":
          case "targetsprint":
            result.sprint = cleanVal;
            result.targetSprint = cleanVal;
            if (!result.sprints || result.sprints.length === 0) {
              result.sprints = [cleanVal];
            }
            if (result.rawExtraFrontmatter) {
              result.rawExtraFrontmatter.sprint = cleanVal;
              result.rawExtraFrontmatter.targetSprint = cleanVal;
            }
            break;
          case "release":
          case "targetrelease":
            if (result.rawExtraFrontmatter) {
              result.rawExtraFrontmatter.release = cleanVal;
              result.rawExtraFrontmatter.targetRelease = cleanVal;
            }
            break;
          case "created_date":
          case "createdat":
            result.createdDate = cleanVal;
            break;
          case "updated_date":
          case "updatedat":
            result.updatedDate = cleanVal;
            break;
          case "start_date":
          case "startdate":
            result.startDate = cleanVal;
            break;
          case "due_date":
          case "duedate":
          case "target_date":
          case "targetdate":
            result.dueDate = cleanVal;
            break;
          case "assignee":
            result.assignees = [cleanVal];
            break;
          case "claimed_by":
          case "claimedby":
            result.claimedBy = cleanVal;
            if (result.rawExtraFrontmatter) {
              result.rawExtraFrontmatter.claimed_by = cleanVal;
            }
            break;
          case "isdeleted":
            result.isDeleted = cleanVal.toLowerCase() === "true";
            if (result.rawExtraFrontmatter) {
              result.rawExtraFrontmatter[key] = cleanVal;
            }
            break;
          case "deletedat":
            result.deletedAt = cleanVal;
            if (result.rawExtraFrontmatter) {
              result.rawExtraFrontmatter[key] = cleanVal;
            }
            break;
          case "previousstatus":
            result.previousStatus = cleanVal;
            if (result.rawExtraFrontmatter) {
              result.rawExtraFrontmatter[key] = cleanVal;
            }
            break;
          case "estimate":
          case "estimation":
          case "points":
          case "story_points":
          case "storypoints": {
            const num = Number(cleanVal);
            result.estimate = !isNaN(num) && cleanVal !== "" && !cleanVal.includes(" ") ? num : cleanVal;
            if (result.rawExtraFrontmatter) {
              result.rawExtraFrontmatter.estimate = cleanVal;
            }
            break;
          }
          default:
            if (result.rawExtraFrontmatter) {
              if (rawVal === "true") {
                result.rawExtraFrontmatter[key] = true;
              } else if (rawVal === "false") {
                result.rawExtraFrontmatter[key] = false;
              } else if (/^-?\d+(?:\.\d+)?$/.test(rawVal)) {
                result.rawExtraFrontmatter[key] = Number(rawVal);
              } else {
                result.rawExtraFrontmatter[key] = cleanVal;
              }
            }
            break;
        }
      }
    }
    finalizeList();
    if (result.sprints && result.sprints.length > 0 && !result.sprint) {
      result.sprint = result.sprints[result.sprints.length - 1];
      result.targetSprint = result.sprint;
    }
  }
  const descBlock = extractSectionBlock(bodyContent, "Description");
  const descMarker = extractMarkerContent(descBlock || bodyContent, "SECTION:DESCRIPTION:BEGIN", "SECTION:DESCRIPTION:END");
  if (descMarker !== null) {
    result.description = unescapeSectionMarkers(descMarker.trim());
  } else if (descBlock) {
    result.description = unescapeSectionMarkers(descBlock.trim());
  }
  const acBlock = extractSectionBlock(bodyContent, "Acceptance Criteria");
  const acMarker = extractMarkerContent(acBlock || bodyContent, "AC:BEGIN", "AC:END");
  let acText = "";
  if (acMarker !== null) {
    acText = acMarker;
  } else if (acBlock) {
    acText = acBlock;
  }
  if (acText) {
    const acFenceRanges = getCodeFenceRanges(acText);
    const lineRegex = /([^\r\n]*)(\r?\n|$)/g;
    let match;
    const parsedAC = [];
    let autoIndex = 1;
    while ((match = lineRegex.exec(acText)) !== null) {
      const line = match[1];
      const lineStart = match.index;
      if (match[0].length === 0 && lineStart >= acText.length) break;
      if (!isOffsetInFence(lineStart, acFenceRanges)) {
        const itemMatch = line.match(/^-\s*\[([ xX])\]\s*(?:#(\d+)\s+)?(.*)$/);
        if (itemMatch) {
          const checked = itemMatch[1].toLowerCase() === "x";
          const num = itemMatch[2] ? parseInt(itemMatch[2], 10) : autoIndex++;
          const unescaped = unescapeSectionMarkers(itemMatch[3].trim());
          const { text, check } = parseAcCheckFromText(unescaped);
          parsedAC.push(check ? { index: num, text, checked, check } : { index: num, text, checked });
        }
      }
    }
    result.acceptanceCriteria = parsedAC;
  }
  const planBlock = extractSectionBlock(bodyContent, "Implementation Plan");
  const planMarker = extractMarkerContent(planBlock || bodyContent, "SECTION:PLAN:BEGIN", "SECTION:PLAN:END");
  if (planMarker !== null) {
    result.implementationPlan = unescapeSectionMarkers(planMarker.trim());
  } else if (planBlock) {
    result.implementationPlan = unescapeSectionMarkers(planBlock.trim());
  }
  const notesBlock = extractSectionBlock(bodyContent, "Implementation Notes");
  const notesMarker = extractMarkerContent(notesBlock || bodyContent, "SECTION:NOTES:BEGIN", "SECTION:NOTES:END");
  if (notesMarker !== null) {
    result.implementationNotes = unescapeSectionMarkers(notesMarker.trim());
  } else if (notesBlock) {
    result.implementationNotes = unescapeSectionMarkers(notesBlock.trim());
  }
  const summaryBlock = extractSectionBlock(bodyContent, "Final Summary");
  const summaryMarker = extractMarkerContent(summaryBlock || bodyContent, "SECTION:FINAL_SUMMARY:BEGIN", "SECTION:FINAL_SUMMARY:END");
  if (summaryMarker !== null) {
    result.finalSummary = unescapeSectionMarkers(summaryMarker.trim());
  } else if (summaryBlock) {
    result.finalSummary = unescapeSectionMarkers(summaryBlock.trim());
  }
  const reviewBlock = extractSectionBlock(bodyContent, "Review Feedback");
  const reviewMarker = extractMarkerContent(reviewBlock || bodyContent, "SECTION:REVIEW_FEEDBACK:BEGIN", "SECTION:REVIEW_FEEDBACK:END");
  const reviewText = reviewMarker !== null ? reviewMarker : reviewBlock;
  if (reviewText) {
    const parsedFeedback = parseReviewFeedbackText(reviewText);
    if (parsedFeedback.length > 0) {
      result.reviewFeedback = parsedFeedback;
    }
  }
  return result;
}
var init_backlogMdParser = __esm({
  "scripts/backlogMdParser.ts"() {
    "use strict";
    init_backlogMdSections();
    init_backlogMdSerializer();
    init_backlogMdSections();
  }
});

// node_modules/@gripm/playbook/scripts/lib/anti-slop.mjs
import path19 from "node:path";
import { spawnSync as spawnSync3 } from "node:child_process";
function isTestOrFixturePath(filePath) {
  if (!filePath) return false;
  const norm = `/${filePath.replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase()}`;
  return norm.includes("/tests/") || norm.includes("/test/") || norm.includes("/__tests__/") || norm.includes("/fixtures/") || norm.includes(".test.") || norm.includes(".spec.");
}
function isTestFilePath(filePath) {
  if (!filePath) return false;
  const ext = path19.extname(filePath).toLowerCase();
  if (!CODE_EXTENSIONS.has(ext)) return false;
  const norm = `/${filePath.replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase()}`;
  if (norm.includes("/fixtures/")) return false;
  return norm.includes("/tests/") || norm.includes("/test/") || norm.includes("/__tests__/") || norm.includes(".test.") || norm.includes(".spec.") || /\/scripts\/(?:test|verify)-[^/]+$/.test(norm);
}
function isInspectableCodePath(filePath) {
  if (!filePath) return false;
  const ext = path19.extname(filePath).toLowerCase();
  return CODE_EXTENSIONS.has(ext) && !isTestOrFixturePath(filePath);
}
function stripStringsAndComments(line) {
  const trimmed = line.trimStart();
  if (trimmed.startsWith("//") || trimmed.startsWith("/*") || trimmed.startsWith("*")) {
    return "";
  }
  let out = "";
  let quote = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    const next = line[i + 1];
    if (quote) {
      if (ch === "\\") {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "/" && next === "/") break;
    if (ch === "/" && next === "*") {
      const end = line.indexOf("*/", i + 2);
      if (end === -1) break;
      i = end + 1;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
      out += '""';
      continue;
    }
    out += ch;
  }
  return out;
}
function countAssertions(codeLine) {
  const matches = codeLine.match(TEST_ASSERTION_REGEX);
  return matches ? matches.length : 0;
}
function parseDiffHeaderPath(line) {
  const rest = line.slice("diff --git ".length);
  const quoted = rest.match(/^"a\/((?:[^"\\]|\\.)+)"\s+"b\/((?:[^"\\]|\\.)+)"$/);
  if (quoted) return quoted[2];
  const sepIdx = rest.lastIndexOf(" b/");
  if (sepIdx !== -1) return rest.slice(sepIdx + 3);
  const parts = line.split(" ");
  return parts[3] ? parts[3].replace(/^b\//, "") : null;
}
function parsePlusHeaderPath(line) {
  if (line === "+++ /dev/null") return null;
  if (line.startsWith('+++ "b/') && line.endsWith('"')) {
    return line.slice('+++ "b/'.length, -1);
  }
  if (line.startsWith("+++ b/")) {
    return line.slice("+++ b/".length).replace(/\t.*$/, "");
  }
  return void 0;
}
function inspectDiffStructured(diffText) {
  const diagnostics = [];
  if (!diffText || !diffText.trim()) return diagnostics;
  let currentFile = null;
  let currentLine = 0;
  let oldLine = 0;
  let testRemoved = 0;
  let testAdded = 0;
  let firstRemovedLine = null;
  const flushTestAssertions = () => {
    if (currentFile && isTestFilePath(currentFile) && testRemoved > testAdded) {
      diagnostics.push(
        createDiagnostic(
          "SLOP-005",
          `anti-slop: net test assertion removal in ${currentFile} (removed ${testRemoved}, added ${testAdded}). Deleting assertions to force a green build is prohibited.`,
          { file: currentFile, line: firstRemovedLine }
        )
      );
    }
    testRemoved = 0;
    testAdded = 0;
    firstRemovedLine = null;
  };
  for (const rawLine of diffText.split("\n")) {
    const line = rawLine.replace(/\r$/, "");
    if (line.startsWith("diff --git ")) {
      flushTestAssertions();
      currentFile = parseDiffHeaderPath(line);
      currentLine = 0;
      oldLine = 0;
      continue;
    }
    if (line.startsWith("+++ ")) {
      const parsed = parsePlusHeaderPath(line);
      if (parsed !== void 0) currentFile = parsed;
      continue;
    }
    const hunk = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      oldLine = Number(hunk[1]);
      currentLine = Number(hunk[2]);
      continue;
    }
    if (!currentFile) continue;
    if (isInspectableCodePath(currentFile)) {
      if (line.startsWith("+") && !line.startsWith("+++")) {
        const match = line.slice(1).match(TYPE_EVASION_REGEX);
        if (match) {
          diagnostics.push(
            createDiagnostic(
              "SLOP-001",
              `anti-slop: type evasion "${match[0]}" detected in ${currentFile}. Chained casts through unknown/any violate type safety invariants.`,
              { file: currentFile, line: currentLine > 0 ? currentLine : null }
            )
          );
        }
        if (currentLine > 0) currentLine += 1;
      } else if (line.startsWith(" ") && currentLine > 0) {
        currentLine += 1;
      }
      continue;
    }
    if (!isTestFilePath(currentFile)) continue;
    if (line.startsWith("+") && !line.startsWith("+++")) {
      const code = stripStringsAndComments(line.slice(1));
      const skipMatch = code.match(TEST_SKIP_OR_ONLY_REGEX);
      if (skipMatch) {
        diagnostics.push(
          createDiagnostic(
            "SLOP-004",
            `anti-slop: test skip/focus directive "${skipMatch[0].trim()}" introduced in ${currentFile}.`,
            { file: currentFile, line: currentLine > 0 ? currentLine : null }
          )
        );
      }
      testAdded += countAssertions(code);
      if (currentLine > 0) currentLine += 1;
    } else if (line.startsWith("-") && !line.startsWith("---")) {
      const removedHere = countAssertions(stripStringsAndComments(line.slice(1)));
      if (removedHere > 0) {
        testRemoved += removedHere;
        if (firstRemovedLine === null && oldLine > 0) firstRemovedLine = oldLine;
      }
      if (oldLine > 0) oldLine += 1;
    } else if (line.startsWith(" ")) {
      if (currentLine > 0) currentLine += 1;
      if (oldLine > 0) oldLine += 1;
    }
  }
  flushTestAssertions();
  return diagnostics;
}
function checkDiffAntiSlop(projectRoot) {
  const failures = [];
  const diagnostics = [];
  const warnings = [];
  try {
    const gitRes = spawnSync3("git", ["diff", "HEAD"], {
      cwd: projectRoot,
      encoding: "utf8",
      timeout: 15e3
    });
    if (gitRes.error || gitRes.status !== 0) {
      return { passed: true, failures, diagnostics, warnings };
    }
    const found = inspectDiffStructured(gitRes.stdout || "");
    diagnostics.push(...found);
    failures.push(...found.map((d) => `[${d.code}] ${d.message}`));
  } catch (err) {
    warnings.push(`anti-slop: git diff inspection skipped (${err.message})`);
  }
  return {
    passed: failures.length === 0,
    failures,
    diagnostics,
    warnings
  };
}
var TYPE_EVASION_REGEX, TEST_SKIP_OR_ONLY_REGEX, TEST_ASSERTION_REGEX, CODE_EXTENSIONS;
var init_anti_slop = __esm({
  "node_modules/@gripm/playbook/scripts/lib/anti-slop.mjs"() {
    init_error_catalog();
    TYPE_EVASION_REGEX = /\bas\s+(?:unknown|any)\s+as\b/;
    TEST_SKIP_OR_ONLY_REGEX = /\.(?:skip|only)\s*\(|\b(?:xit|xdescribe|xtest|fit|fdescribe)\s*\(|\b(?:test|it)\.todo\s*\(/;
    TEST_ASSERTION_REGEX = /\b(?:assert(?:\.[a-zA-Z_$][\w$]*)?|expect)\s*\(/g;
    CODE_EXTENSIONS = /* @__PURE__ */ new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
  }
});

// server/services/backlog/lifecycleGates.ts
import fs17 from "node:fs";
import path20 from "node:path";
function readGripmConfig(repoPath) {
  if (!repoPath) return null;
  try {
    const configPath = path20.join(repoPath, ".gripm", "config.json");
    if (!fs17.existsSync(configPath)) return null;
    const parsed = JSON.parse(fs17.readFileSync(configPath, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}
function isManualOverrideAutomation(repoPath) {
  const cfg = readGripmConfig(repoPath);
  return cfg?.automation === "manual-override";
}
function getConfiguredVerifyCommand(repoPath) {
  const cfg = readGripmConfig(repoPath);
  const cmd = cfg?.verification?.command || cfg?.guardrails?.verifyCommand;
  return typeof cmd === "string" && cmd.trim() ? cmd.trim() : void 0;
}
function findUnresolvedDependencies(task, allTasks = []) {
  const rawDeps = [];
  if (Array.isArray(task?.dependencies)) {
    for (const d of task.dependencies) {
      if (typeof d === "string" && d.trim()) rawDeps.push(d.trim());
    }
  }
  if (Array.isArray(task?.blockedBy)) {
    for (const d of task.blockedBy) {
      if (typeof d === "string" && d.trim()) rawDeps.push(d.trim());
    }
  }
  if (rawDeps.length === 0) return [];
  const uniqueDeps = Array.from(new Set(rawDeps.map((d) => d.toUpperCase())));
  const statusById = /* @__PURE__ */ new Map();
  for (const t of allTasks) {
    const idKey = String(t?.code || t?.id || "").trim().toUpperCase();
    if (idKey) {
      statusById.set(idKey, normalizeStatus(t.status));
    }
  }
  const unresolved = [];
  for (const depId of uniqueDeps) {
    const depStatus = statusById.get(depId);
    if (!depStatus || !RESOLVED_DEP_STATUSES.has(depStatus)) {
      unresolved.push({ id: depId, status: depStatus || "missing" });
    }
  }
  return unresolved;
}
function formatUnresolvedDeps(deps) {
  return deps.map((d) => ` - ${d.id} (status: ${d.status})`).join("\n");
}
function getTaskAcs(task) {
  const list = task?.acceptanceCriteriaList || task?.acceptanceCriteria || [];
  return Array.isArray(list) ? list : [];
}
function resolveTransitionCode(prev, next) {
  if (prev === next) return void 0;
  if ((prev === "draft" || prev === "ideas") && next === "doing") return "T0";
  if (prev === "doing" && next === "review") return "T1";
  if (prev === "review" && next === "ready") return "T2";
  if (prev === "blocked" && (next === "doing" || next === "draft")) return "T_unblock";
  return void 0;
}
function validateLifecycleTransition(params) {
  const { task, options, repoPath } = params;
  const prev = normalizeStatus(params.previousStatus || "draft");
  const next = normalizeStatus(params.targetStatus || prev);
  const transition = resolveTransitionCode(prev, next);
  const manualOverride = isManualOverrideAutomation(repoPath);
  const isBypass = Boolean(options?.force || manualOverride);
  const bypassReason = options?.force ? "force" : manualOverride ? "manual-override" : void 0;
  if (!transition) {
    return { bypassed: isBypass, bypassReason };
  }
  const taskId = task?.code || task?.id || "unknown";
  const actorId = typeof options?.actorId === "string" && options.actorId.trim() ? options.actorId.trim() : void 0;
  const existingClaimedBy = (params.previousClaimedBy || task?.claimedBy || task?.rawExtraFrontmatter?.claimed_by || "").trim() || void 0;
  const result = {
    transition,
    bypassed: isBypass,
    bypassReason
  };
  if (transition === "T0") {
    result.stampedClaimedBy = actorId || existingClaimedBy || "mcp:agent";
  }
  if (transition === "T_unblock") {
    result.clearedBlockedReason = true;
    if (next === "doing") {
      result.stampedClaimedBy = actorId || existingClaimedBy || "mcp:agent";
    }
  }
  if (transition === "T2") {
    result.shouldAutoSyncBacklog = true;
  }
  if (isBypass) {
    return result;
  }
  const acs = getTaskAcs(task);
  if (transition === "T0") {
    if (acs.length === 0) {
      throw new Error(
        `[MCP Gatekeeper] Transition rejected (T0 / Gate R1): Cannot move task '${taskId}' from '${prev}' to 'doing' because it has no Acceptance Criteria.

Corrective action: Define at least one testable Acceptance Criterion before starting work, or pass 'force: true' if explicitly authorized by the Product Owner.`
      );
    }
    const unresolved = findUnresolvedDependencies(task, params.allTasks);
    if (unresolved.length > 0) {
      throw new Error(
        `[MCP Gatekeeper] Transition rejected (T0 / Gate R1): Cannot move task '${taskId}' to 'doing' because ${unresolved.length} dependency(ies) are not resolved (must be 'ready' or 'done'):
${formatUnresolvedDeps(unresolved)}

Corrective action: Complete blocking dependencies first, or pass 'force: true' if explicitly authorized by the Product Owner.`
      );
    }
    return result;
  }
  if (transition === "T1") {
    const unchecked = acs.filter((ac) => !ac.checked);
    if (unchecked.length > 0) {
      const uncheckedList = unchecked.map((ac) => ` - [ ] #${ac.index} ${ac.text}`).join("\n");
      throw new Error(
        `[MCP Gatekeeper] Transition rejected (T1): Cannot move task '${taskId}' from 'doing' to 'review' because it has ${unchecked.length} uncompleted acceptance criteria:
${uncheckedList}

Corrective action: Complete and check (- [x]) every pending criterion before submitting to review.`
      );
    }
    const unresolved = findUnresolvedDependencies(task, params.allTasks);
    if (unresolved.length > 0) {
      throw new Error(
        `[MCP Gatekeeper] Transition rejected (T1): Cannot move task '${taskId}' from 'doing' to 'review' because ${unresolved.length} dependency(ies) are not resolved:
${formatUnresolvedDeps(unresolved)}

Corrective action: Ensure all declared dependencies are in 'ready' or 'done' before submitting to review.`
      );
    }
    return result;
  }
  if (transition === "T2") {
    if (existingClaimedBy) {
      if (!actorId) {
        throw new Error(
          `[MCP Gatekeeper] Transition rejected (T2 / Anti-Self-Certification): Task '${taskId}' is claimed by '${existingClaimedBy}' and requires a distinct 'actorId' to certify to 'ready'.

Corrective action: Certify from an isolated QA actor passing 'actorId' different from '${existingClaimedBy}', or pass 'force: true' if explicitly authorized by the Product Owner.`
        );
      }
      if (actorId.toLowerCase() === existingClaimedBy.toLowerCase()) {
        throw new Error(
          `[MCP Gatekeeper] Transition rejected (T2 / Anti-Self-Certification): Actor '${actorId}' cannot self-certify task '${taskId}' claimed by '${existingClaimedBy}'.

Corrective action: Hand off QA certification to an independent clean-context QA actor with a distinct 'actorId'.`
        );
      }
    }
    if (repoPath) {
      const slopRes = checkDiffAntiSlop(repoPath);
      if (!slopRes.passed && slopRes.failures.length > 0) {
        throw new Error(
          `[MCP Gatekeeper] Transition rejected (T2 / Anti-Slop): Cannot certify task '${taskId}' to 'ready' due to anti-slop violations in git diff:
${slopRes.failures.map((f) => ` - ${f}`).join("\n")}

Corrective action: Remove chained type casts (SLOP-001) from production code and retry certification.`
        );
      }
    }
    return result;
  }
  if (transition === "T_unblock") {
    const unresolved = findUnresolvedDependencies(task, params.allTasks);
    if (unresolved.length > 0) {
      throw new Error(
        `[MCP Gatekeeper] Transition rejected (T_unblock): Cannot unblock task '${taskId}' to '${next}' because ${unresolved.length} dependency(ies) are still unresolved:
${formatUnresolvedDeps(unresolved)}

Corrective action: Wait until all blocking dependencies reach 'ready' or 'done', or pass 'force: true' if explicitly authorized by the Product Owner.`
      );
    }
    if (next === "doing" && acs.length === 0) {
      throw new Error(
        `[MCP Gatekeeper] Transition rejected (T_unblock / Gate R1): Cannot unblock task '${taskId}' directly to 'doing' because it has no Acceptance Criteria.

Corrective action: Define testable Acceptance Criteria or unblock to 'draft' first.`
      );
    }
    return result;
  }
  return result;
}
var RESOLVED_DEP_STATUSES;
var init_lifecycleGates = __esm({
  "server/services/backlog/lifecycleGates.ts"() {
    "use strict";
    init_backlogMdParser();
    init_anti_slop();
    RESOLVED_DEP_STATUSES = /* @__PURE__ */ new Set(["ready", "done"]);
  }
});

// server/services/backlog/gatekeeperSecurity.ts
import fs18 from "node:fs";
import path21 from "node:path";
import { execSync } from "node:child_process";
function validateVerifyCommand(cmd, repoPath) {
  if (!cmd || typeof cmd !== "string") {
    return { valid: false, reason: "El comando de verificaci\xF3n debe ser un texto no vac\xEDo." };
  }
  const trimmed = cmd.trim();
  if (!trimmed) {
    return { valid: false, reason: "El comando de verificaci\xF3n no puede estar vac\xEDo." };
  }
  const forbiddenChars = /[|&;`$()<>\n\r'"]/;
  if (forbiddenChars.test(trimmed)) {
    return {
      valid: false,
      reason: "Contiene metacaracteres o secuencias de encadenamiento de shell no permitidas ('|', '&', ';', '`', '$()', '<', '>', comillas)."
    };
  }
  const tokens = trimmed.split(/\s+/);
  const runner = tokens[0].toLowerCase();
  const tokenPattern = /^[a-zA-Z0-9_\-.:/\\=]+$/;
  for (const token of tokens) {
    if (!tokenPattern.test(token)) {
      return {
        valid: false,
        reason: `El argumento '${token}' contiene caracteres no permitidos. Solo se permiten caracteres alfanum\xE9ricos y separadores est\xE1ndar (- _ . : / \\ =).`
      };
    }
  }
  const forbiddenFlagPattern = /^(--prefix|--config|-c|--script-shell|--eval|-e|--import|--loader)(?:=.*)?$/i;
  for (let i = 1; i < tokens.length; i++) {
    const token = tokens[i];
    if (forbiddenFlagPattern.test(token)) {
      return {
        valid: false,
        reason: `El argumento '${token}' no est\xE1 permitido por el Gatekeeper (flags de configuraci\xF3n/evasi\xF3n prohibidas).`
      };
    }
    if (token.includes("..")) {
      return {
        valid: false,
        reason: `El argumento '${token}' no est\xE1 permitido por el Gatekeeper (secuencias relativas '..' prohibidas).`
      };
    }
    if (token.startsWith("/") || token.startsWith("\\") || /^[a-zA-Z]:[/\\]/.test(token)) {
      return {
        valid: false,
        reason: `El argumento '${token}' no est\xE1 permitido por el Gatekeeper (rutas absolutas prohibidas).`
      };
    }
  }
  let pkgScripts = {};
  let pkgDeps = /* @__PURE__ */ new Set();
  try {
    const pkgPath = path21.join(repoPath, "package.json");
    if (fs18.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs18.readFileSync(pkgPath, "utf8"));
      if (pkg.scripts && typeof pkg.scripts === "object") {
        pkgScripts = pkg.scripts;
      }
      if (pkg.dependencies && typeof pkg.dependencies === "object") {
        Object.keys(pkg.dependencies).forEach((d) => pkgDeps.add(d));
      }
      if (pkg.devDependencies && typeof pkg.devDependencies === "object") {
        Object.keys(pkg.devDependencies).forEach((d) => pkgDeps.add(d));
      }
    }
  } catch {
  }
  if (["npm", "pnpm", "yarn"].includes(runner)) {
    const subCmd = tokens[1];
    if (!subCmd) {
      return {
        valid: false,
        reason: `Debe especificar un subcomando para ${runner} (ej: '${runner} test' o '${runner} run <script>').`
      };
    }
    if (subCmd === "test" || subCmd === "t") {
      if (!pkgScripts["test"]) {
        return {
          valid: false,
          reason: `El script 'test' no est\xE1 definido en el package.json de '${repoPath}'.`
        };
      }
      return { valid: true, command: trimmed };
    }
    if (subCmd === "run") {
      const scriptName = tokens[2];
      if (!scriptName) {
        return {
          valid: false,
          reason: `Debe especificar el nombre del script a ejecutar (ej: '${runner} run <script>').`
        };
      }
      if (!pkgScripts[scriptName]) {
        return {
          valid: false,
          reason: `El script '${scriptName}' no est\xE1 definido en los scripts de package.json.`
        };
      }
      return { valid: true, command: trimmed };
    }
    if ((runner === "yarn" || runner === "pnpm") && pkgScripts[subCmd]) {
      return { valid: true, command: trimmed };
    }
    return {
      valid: false,
      reason: `Subcomando '${subCmd}' no autorizado para ${runner}. Solo se permiten '${runner} test' o '${runner} run <script>'.`
    };
  }
  if (runner === "npx") {
    const tool = tokens[1];
    if (!tool) {
      return {
        valid: false,
        reason: "Debe especificar la herramienta a ejecutar con npx (ej: 'npx tsc --noEmit')."
      };
    }
    const safeToolsAllowlist = /* @__PURE__ */ new Set([
      "tsc",
      "eslint",
      "vitest",
      "jest",
      "playwright",
      "prettier",
      "biome"
    ]);
    if (!safeToolsAllowlist.has(tool) && !pkgDeps.has(tool)) {
      return {
        valid: false,
        reason: `La herramienta '${tool}' no est\xE1 permitida para ejecuci\xF3n con npx. Solo se permiten herramientas del stack de calidad (${Array.from(safeToolsAllowlist).join(", ")}) o dependencias declaradas en package.json.`
      };
    }
    return { valid: true, command: trimmed };
  }
  return {
    valid: false,
    reason: `El ejecutable '${runner}' no est\xE1 permitido en verifyCommand. Solo se permiten scripts de package.json ('npm test', 'npm run <script>') o herramientas de verificaci\xF3n ('npx <herramienta>').`
  };
}
function getModifiedFiles(repoPath) {
  try {
    const out = execSync("git status --porcelain -z", {
      cwd: repoPath,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 32 * 1024 * 1024
    });
    const items = out.split("\0").filter(Boolean);
    const files = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.startsWith("R ") || item.startsWith("RM") || item.startsWith("RD") || item.startsWith("C ") || item.startsWith("CM")) {
        files.push(item.slice(3).trim().replace(/\\/g, "/"));
        i++;
      } else if (item.length > 3) {
        files.push(item.slice(3).trim().replace(/\\/g, "/"));
      }
    }
    return files;
  } catch {
    try {
      let walk2 = function(dir) {
        const entries = fs18.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "dist") continue;
          const full = path21.join(dir, entry.name);
          if (entry.isDirectory()) walk2(full);
          else if (entry.isFile()) files.push(path21.relative(repoPath, full));
        }
      };
      var walk = walk2;
      const files = [];
      walk2(repoPath);
      return files;
    } catch {
      return [];
    }
  }
}
function validateGatekeeperTransition(task, targetStatus, options, repoPath) {
  const normTarget = normalizeStatus(targetStatus);
  const isTransitionToTerminal = normTarget === "ready" || normTarget === "done";
  const result = {};
  if (normTarget === "ready") {
    const execCwd = repoPath || process.cwd();
    let enforceLocCeiling = false;
    let auditMaxLines = DEFAULT_MAX_LINES;
    let auditExcluded = [];
    try {
      const configPath = path21.join(execCwd, ".gripm", "config.json");
      if (fs18.existsSync(configPath)) {
        const cfg = JSON.parse(fs18.readFileSync(configPath, "utf8"));
        if (cfg?.guardrails?.enforceLocCeiling === true) {
          enforceLocCeiling = true;
        }
        if (cfg?.audit?.rules?.loc === false) {
          enforceLocCeiling = false;
        }
        if (cfg?.audit?.thresholds?.maxLines || cfg?.audit?.maxLines) {
          auditMaxLines = Number(cfg.audit.thresholds?.maxLines || cfg.audit.maxLines);
        }
        if (Array.isArray(cfg?.audit?.exclude)) {
          auditExcluded = cfg.audit.exclude;
        }
      }
    } catch {
    }
    if (enforceLocCeiling) {
      const gitignoreRules = parseIgnoreFile(path21.join(execCwd, ".gitignore"));
      const locignoreRules = parseIgnoreFile(path21.join(execCwd, ".locignore"));
      const gripmLocignore = parseIgnoreFile(path21.join(execCwd, ".gripm", "locignore"));
      const extraExcludes = parseIgnoreLines(auditExcluded);
      const combinedRules = [...gitignoreRules, ...locignoreRules, ...gripmLocignore, ...extraExcludes];
      const modified = getModifiedFiles(execCwd);
      const violations = [];
      for (const relFile of modified) {
        const fullPath = path21.join(execCwd, relFile);
        if (!fs18.existsSync(fullPath)) continue;
        try {
          const stat = fs18.statSync(fullPath);
          if (!stat.isFile()) continue;
        } catch {
          continue;
        }
        const ext = path21.extname(relFile).toLowerCase();
        if (!DEFAULT_EXTENSIONS.has(ext)) continue;
        if (isIgnored(relFile, false, combinedRules, DEFAULT_IGNORED_DIRS)) continue;
        const lines = countFileLines(fullPath);
        if (lines > auditMaxLines) {
          violations.push({ file: relFile.replace(/\\/g, "/"), lines });
        }
      }
      if (violations.length > 0) {
        result.locViolations = violations;
        const manualOverride2 = isManualOverrideAutomation(execCwd);
        if (!options?.force && !manualOverride2) {
          const taskId = task.code || task.id || "unknown";
          const violationsList = violations.map((v) => ` - ${v.file} (${v.lines} lines > ${auditMaxLines} ceiling)`).join("\n");
          throw new Error(
            `[MCP Gatekeeper] Transition rejected: Cannot move task '${taskId}' to '${normTarget}' because architectural guardrails are active (guardrails.enforceLocCeiling: true) and ${violations.length} modified file(s) exceed the ${auditMaxLines} LOC ceiling:
${violationsList}

Corrective action: Refactor and modularize large files to be under ${auditMaxLines} lines of code, or specify 'force: true' if explicitly authorized by the Product Owner.`
          );
        }
      }
    }
  }
  const manualOverride = isManualOverrideAutomation(repoPath);
  if (!options?.force && !manualOverride && isTransitionToTerminal) {
    const acs = task.acceptanceCriteriaList || task.acceptanceCriteria || [];
    const unchecked = acs.filter((ac) => !ac.checked);
    if (unchecked.length > 0) {
      const taskId = task.code || task.id || "unknown";
      const uncheckedList = unchecked.map((ac) => ` - [ ] #${ac.index} ${ac.text}`).join("\n");
      throw new Error(
        `[MCP Gatekeeper] Transition rejected: Cannot move task '${taskId}' to '${normTarget}' because it has ${unchecked.length} uncompleted acceptance criteria:
${uncheckedList}

Corrective action: Complete the implementation of each pending criterion and mark it as completed (- [x]) before certifying the task as '${normTarget}'.`
      );
    }
    const verifyCmd = options?.verifyCommand || (normTarget === "ready" ? getConfiguredVerifyCommand(repoPath) : void 0);
    if (verifyCmd && typeof verifyCmd === "string") {
      const execCwd = repoPath || process.cwd();
      const validation = validateVerifyCommand(verifyCmd, execCwd);
      if (!validation.valid) {
        throw new Error(
          `[MCP Gatekeeper Security] Transition rejected: Verification command '${verifyCmd}' is not permitted when attempting to move '${task.code || task.id}' to '${normTarget}':
${validation.reason}

Corrective action: Use only scripts defined in package.json (e.g. 'npm test', 'npm run <script>') or authorized tools ('npx tsc --noEmit').`
        );
      }
      try {
        execSync(validation.command || verifyCmd, {
          cwd: execCwd,
          stdio: "pipe",
          encoding: "utf8",
          timeout: 15e3
        });
      } catch (execErr) {
        const outMsg = (execErr.stderr || execErr.stdout || execErr.message || "").toString().trim();
        throw new Error(
          `[MCP Gatekeeper] Transition rejected: Verification command '${verifyCmd}' failed when attempting to move '${task.code || task.id}' to '${normTarget}':
${outMsg}

Corrective action: Check the verification script errors, fix the issues, and retry certifying the task.`
        );
      }
    }
  }
  return result;
}
var init_gatekeeperSecurity = __esm({
  "server/services/backlog/gatekeeperSecurity.ts"() {
    "use strict";
    init_backlogMdParser();
    init_check_loc();
    init_lifecycleGates();
  }
});

// server/services/backlog/backlogCycles.ts
import fs19 from "node:fs";
import path22 from "node:path";
function resolveJsonBacklogPath(project) {
  if (project.isDemo) return DEMO_FILE2;
  if (project.repoPath) {
    return path22.join(project.repoPath, ".gripm/backlog.json");
  }
  return path22.join(PKG_ROOT3, `data/${project.id}-backlog.json`);
}
function getProjectTasksDir(project) {
  if (!project.repoPath) return "";
  return path22.join(project.repoPath, project.backlogDir || "backlog", "tasks");
}
function getProjectSprintsPath(project) {
  if (!project.repoPath) return "";
  return path22.join(project.repoPath, project.backlogDir || "backlog", "sprints.json");
}
function getProjectReleasesPath(project) {
  if (!project.repoPath) return "";
  return path22.join(project.repoPath, project.backlogDir || "backlog", "releases.json");
}
function getProjectRetrospectivesPath(project) {
  if (!project.repoPath) return "";
  return path22.join(project.repoPath, project.backlogDir || "backlog", "retrospectives.json");
}
function getProjectTaskAllocationLockPath(project) {
  if (project.repoPath) {
    const baseDir = path22.join(project.repoPath, project.backlogDir || "backlog");
    return path22.join(baseDir, ".task-allocation.lock");
  }
  return path22.join(PKG_ROOT3, `data/.${project.id}-task-allocation.lock`);
}
function resolveLegibleSprint(project, val) {
  if (!val) return void 0;
  const clean = String(val).trim();
  if (!clean) return void 0;
  const lower = clean.toLowerCase();
  if (lower === "backlog-futuro" || lower === "backlog" || lower === "sin sprint" || lower === "sin-sprint" || lower === "none" || lower === "null") {
    return void 0;
  }
  if (!project.repoPath) return clean;
  const sprintsPath = getProjectSprintsPath(project);
  if (fs19.existsSync(sprintsPath)) {
    try {
      const registeredSprints = JSON.parse(fs19.readFileSync(sprintsPath, "utf8"));
      if (Array.isArray(registeredSprints) && registeredSprints.length > 0) {
        const matched = registeredSprints.find(
          (s) => s.id && s.id.toLowerCase() === lower || s.name && s.name.trim().toLowerCase() === lower
        );
        if (matched) {
          return matched.name || clean;
        }
      }
    } catch {
    }
  }
  if (lower.startsWith("sprint-") || lower.includes("backlog-futuro")) {
    return void 0;
  }
  return clean;
}
function parseReleaseNotesMd(repoPath, projectPrefix, knownItems = []) {
  if (!repoPath) return [];
  const possiblePaths = [
    path22.join(repoPath, "docs/RELEASE_NOTES.md"),
    path22.join(repoPath, "docs/releasenotes.md"),
    path22.join(repoPath, "RELEASE_NOTES.md"),
    path22.join(repoPath, "releasenotes.md"),
    path22.join(repoPath, "docs/CHANGELOG.md"),
    path22.join(repoPath, "CHANGELOG.md"),
    path22.join(repoPath, "changelog.md")
  ];
  let notesContent = "";
  for (const p of possiblePaths) {
    if (fs19.existsSync(p)) {
      try {
        notesContent = fs19.readFileSync(p, "utf8");
        break;
      } catch {
      }
    }
  }
  if (!notesContent.trim()) return [];
  const knownCodeSet = new Set(knownItems.map((it) => (it.code || it.id || "").toUpperCase()).filter(Boolean));
  const prefixUpper = (projectPrefix || "").toUpperCase().trim();
  const sections = notesContent.split(/(?=^##\s+)/m);
  const releases = [];
  for (const section of sections) {
    const trimmed = section.trim();
    if (!trimmed.startsWith("##")) continue;
    const firstLineEnd = trimmed.indexOf("\n");
    const headerLine = firstLineEnd > 0 ? trimmed.substring(0, firstLineEnd) : trimmed;
    const bodyContent = firstLineEnd > 0 ? trimmed.substring(firstLineEnd + 1) : "";
    const vMatch = headerLine.match(/^##\s*\[?([vV]?\d+(?:\.\d+)*(?:-[a-zA-Z0-9.]+)?(?:[^\s\]\u2014\u2013-]+)?)\]?/);
    if (!vMatch) continue;
    const rawVersion = vMatch[1].trim();
    const version = rawVersion.replace(/^v(?=\d)/i, "");
    const dateMatch = headerLine.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    const date = dateMatch ? dateMatch[1] : "";
    let title = headerLine.replace(/^##\s*\[?[^\]]+\]?/, "").trim();
    if (date) {
      title = title.replace(date, "").trim();
    }
    title = title.replace(/^[-:\u2014\u2013🚀 ]+/, "").trim();
    if (!title) title = `Release ${version}`;
    let summary = "";
    const summaryMatch = bodyContent.match(/###\s*(?:🎯\s*)?Resumen\s*\n+([^\n#]+)/i);
    if (summaryMatch) {
      summary = summaryMatch[1].replace(/^\*+|\*+$/g, "").trim();
    }
    const itemCodesSet = /* @__PURE__ */ new Set();
    const codeCandidates = trimmed.match(/\b([A-Za-z0-9]+(?:-[A-Za-z0-9]+)+)\b/g) || [];
    for (const code of codeCandidates) {
      const upper = code.toUpperCase();
      if (knownCodeSet.has(upper)) {
        itemCodesSet.add(upper);
      } else if (prefixUpper && upper.startsWith(`${prefixUpper}-`)) {
        itemCodesSet.add(upper);
      }
    }
    for (const it of knownItems) {
      const m = (it.milestone || it.targetSprint || "").replace(/^v/i, "");
      if (m && m === version) {
        itemCodesSet.add(it.code || it.id);
      }
    }
    releases.push({
      id: `rel-${version.replace(/\./g, "-")}`,
      version,
      date,
      title,
      summary,
      status: "released",
      itemCodes: Array.from(itemCodesSet),
      markdownContent: trimmed
    });
  }
  return releases;
}
function readReleases(project) {
  const filePath = getProjectReleasesPath(project);
  if (!filePath || !fs19.existsSync(filePath)) return [];
  return withFileLockSync(filePath, () => {
    try {
      if (!fs19.existsSync(filePath)) return [];
      const content = fs19.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(content);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
}
function mutateReleases(project, mutator) {
  const filePath = getProjectReleasesPath(project);
  if (!filePath) return [];
  return withFileLockSync(filePath, () => {
    let current = [];
    if (fs19.existsSync(filePath)) {
      try {
        const content = fs19.readFileSync(filePath, "utf8");
        const parsed = JSON.parse(content);
        if (Array.isArray(parsed)) current = parsed;
      } catch {
      }
    }
    const result = mutator(current);
    const toWrite = Array.isArray(result) ? result : current;
    atomicWriteFileSync2(filePath, JSON.stringify(toWrite, null, 2), "utf8");
    return toWrite;
  });
}
function readRetrospectives(project) {
  const filePath = getProjectRetrospectivesPath(project);
  if (!filePath || !fs19.existsSync(filePath)) return [];
  return withFileLockSync(filePath, () => {
    try {
      if (!fs19.existsSync(filePath)) return [];
      const content = fs19.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(content);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
}
function mutateRetrospectives(project, mutator) {
  const filePath = getProjectRetrospectivesPath(project);
  if (!filePath) return [];
  return withFileLockSync(filePath, () => {
    let current = [];
    if (fs19.existsSync(filePath)) {
      try {
        const content = fs19.readFileSync(filePath, "utf8");
        const parsed = JSON.parse(content);
        if (Array.isArray(parsed)) current = parsed;
      } catch {
      }
    }
    const result = mutator(current);
    const toWrite = Array.isArray(result) ? result : current;
    atomicWriteFileSync2(filePath, JSON.stringify(toWrite, null, 2), "utf8");
    return toWrite;
  });
}
var DEMO_FILE2;
var init_backlogCycles = __esm({
  "server/services/backlog/backlogCycles.ts"() {
    "use strict";
    init_registry();
    init_atomicWrite();
    init_fs_lock();
    DEMO_FILE2 = fs19.existsSync(path22.resolve(PKG_ROOT3, "data/demo-backlog.json")) ? path22.resolve(PKG_ROOT3, "data/demo-backlog.json") : path22.resolve(PKG_ROOT3, "src/data/demo-backlog.json");
  }
});

// server/services/backlog/backlogStats.ts
function computeBacklogStats(tasks) {
  const total = tasks.length;
  const closedStatuses = ["done", "dismissed", "cancelled", "released"];
  let openCount = 0;
  let doneCount = 0;
  const byStatus = {};
  const byPriority = {};
  const byPrefix = {};
  for (const t of tasks) {
    const s = normalizeStatus(t.status);
    const p = normalizePriority(t.priority);
    const isClosed = closedStatuses.includes(s);
    if (isClosed) doneCount++;
    else openCount++;
    byStatus[s] = (byStatus[s] || 0) + 1;
    byPriority[p] = (byPriority[p] || 0) + 1;
    const code = String(t.code || t.id || "");
    const parts = code.split("-");
    const prefix = parts.length > 2 ? `${parts[0]}-${parts[1]}` : parts[0] || "OTHER";
    if (!byPrefix[prefix]) {
      byPrefix[prefix] = { total: 0, open: 0, done: 0 };
    }
    byPrefix[prefix].total++;
    if (isClosed) byPrefix[prefix].done++;
    else byPrefix[prefix].open++;
  }
  const completionRate = `${total > 0 ? Math.round(doneCount / total * 100) : 0}%`;
  return {
    total,
    open: openCount,
    done: doneCount,
    completionRate,
    byStatus,
    byPriority,
    byPrefix
  };
}
var init_backlogStats = __esm({
  "server/services/backlog/backlogStats.ts"() {
    "use strict";
    init_backlogMdParser();
  }
});

// server/services/backlog/taskNormalizer.ts
function normalizeTaskUpdates(project, updates) {
  const u = updates || {};
  const inner = u.updates && typeof u.updates === "object" ? u.updates : null;
  const usedUpdatesObject = Boolean(inner && !u.status && inner.status);
  const rawStatus = u.status || inner?.status;
  const status = rawStatus ? normalizeStatus(rawStatus) : void 0;
  const title = u.title !== void 0 ? u.title : inner?.title;
  const description = u.description !== void 0 ? u.description : inner?.description;
  const rawPriority = u.priority || inner?.priority;
  const priority = rawPriority ? normalizePriority(rawPriority) : void 0;
  const rawType = u.type || inner?.type;
  const type = rawType ? normalizeType(rawType) : void 0;
  const implementationPlan = u.implementationPlan !== void 0 ? u.implementationPlan : inner?.implementationPlan;
  const implementationNotes = u.implementationNotes !== void 0 ? u.implementationNotes : u.notes !== void 0 ? u.notes : u.fix !== void 0 ? u.fix : inner?.implementationNotes;
  let sprint;
  let targetSprint;
  let sprints;
  let clearSprint = false;
  const rawSprint = u.sprint !== void 0 ? u.sprint : u.targetSprint !== void 0 ? u.targetSprint : inner?.sprint;
  if (rawSprint !== void 0) {
    const legSprint = resolveLegibleSprint(project, rawSprint);
    if (legSprint) {
      sprint = legSprint;
      targetSprint = legSprint;
      sprints = [legSprint];
    } else {
      clearSprint = true;
      sprint = void 0;
      targetSprint = void 0;
      sprints = [];
    }
  } else if (u.sprints !== void 0 || inner?.sprints !== void 0) {
    const explicitSprints = Array.isArray(u.sprints) ? u.sprints : Array.isArray(inner?.sprints) ? inner.sprints : [];
    sprints = explicitSprints;
    sprint = explicitSprints.length > 0 ? explicitSprints[0] : void 0;
    targetSprint = sprint;
  }
  let release;
  let targetRelease;
  let milestone;
  let releases;
  if (u.release !== void 0 || u.targetRelease !== void 0 || u.milestone !== void 0 || u.releases !== void 0 || inner?.release !== void 0 || inner?.targetRelease !== void 0 || inner?.milestone !== void 0 || inner?.releases !== void 0) {
    const rawRel = (u.release || u.targetRelease || u.milestone || inner?.release || inner?.targetRelease || inner?.milestone || (Array.isArray(u.releases) && u.releases.length > 0 ? u.releases[0] : "") || (Array.isArray(inner?.releases) && inner.releases.length > 0 ? inner.releases[0] : "") || "").trim();
    const rawRelArr = Array.isArray(u.releases) ? u.releases : Array.isArray(inner?.releases) ? inner.releases : rawRel ? [rawRel] : [];
    releases = rawRelArr.filter(Boolean).filter((r) => !r.toLowerCase().includes("sprint"));
    release = rawRel || void 0;
    targetRelease = rawRel || void 0;
    milestone = rawRel || void 0;
  }
  let estimate;
  const rawEstimate = u.estimate !== void 0 ? u.estimate : inner?.estimate;
  if (rawEstimate !== void 0) {
    if (rawEstimate === "" || rawEstimate === null) {
      estimate = null;
    } else {
      const num = Number(rawEstimate);
      estimate = !isNaN(num) && typeof rawEstimate !== "boolean" && !String(rawEstimate).includes(" ") ? num : rawEstimate;
    }
  }
  const labels = Array.isArray(u.labels) ? u.labels : Array.isArray(inner?.labels) ? inner.labels : void 0;
  const assignees = Array.isArray(u.assignees) ? u.assignees : Array.isArray(inner?.assignees) ? inner.assignees : void 0;
  const parentId = u.parentId !== void 0 ? u.parentId : inner?.parentId;
  const blocks = Array.isArray(u.blocks) ? u.blocks : Array.isArray(inner?.blocks) ? inner.blocks : void 0;
  const blockedBy = Array.isArray(u.blockedBy) ? u.blockedBy : Array.isArray(inner?.blockedBy) ? inner.blockedBy : void 0;
  const blockedReason = u.blockedReason !== void 0 ? u.blockedReason : inner?.blockedReason;
  const dismissedReason = u.dismissedReason !== void 0 ? u.dismissedReason : inner?.dismissedReason;
  const relatedTo = Array.isArray(u.relatedTo) ? u.relatedTo : Array.isArray(inner?.relatedTo) ? inner.relatedTo : void 0;
  const dependencies = Array.isArray(u.dependencies) ? u.dependencies : Array.isArray(inner?.dependencies) ? inner.dependencies : void 0;
  const module = u.module !== void 0 ? u.module : inner?.module;
  const epic = u.epic !== void 0 ? u.epic : inner?.epic;
  const category = u.category !== void 0 ? u.category : inner?.category;
  const impactedFile = u.impactedFile !== void 0 ? u.impactedFile : inner?.impactedFile;
  const risk = u.risk !== void 0 ? u.risk : inner?.risk;
  const checkAllAcs = u.checkAllAcs !== void 0 ? u.checkAllAcs : inner?.checkAllAcs;
  const toggleAcIndex = u.toggleAcIndex !== void 0 ? u.toggleAcIndex : inner?.toggleAcIndex;
  return {
    status,
    rawStatus,
    title,
    description,
    priority,
    type,
    implementationPlan,
    implementationNotes,
    milestone,
    release,
    targetRelease,
    releases,
    sprint,
    targetSprint,
    sprints,
    clearSprint,
    estimate,
    labels,
    assignees,
    parentId,
    blocks,
    blockedBy,
    blockedReason,
    dismissedReason,
    relatedTo,
    dependencies,
    module,
    epic,
    category,
    impactedFile,
    risk,
    checkAllAcs,
    toggleAcIndex,
    usedUpdatesObject
  };
}
var ConflictError;
var init_taskNormalizer = __esm({
  "server/services/backlog/taskNormalizer.ts"() {
    "use strict";
    init_backlogMdParser();
    init_backlogCycles();
    ConflictError = class _ConflictError extends Error {
      conflict = true;
      currentMtime;
      currentItem;
      constructor(message, currentMtime, currentItem) {
        super(message);
        this.name = "ConflictError";
        this.currentMtime = currentMtime;
        this.currentItem = currentItem;
        Object.setPrototypeOf(this, _ConflictError.prototype);
      }
    };
  }
});

// server/services/backlog/backlogSyncEngine.ts
import fs20 from "node:fs";
import path23 from "node:path";
function exportBacklogMd(project, tasks, options) {
  const mdTasks = tasks.map((t) => ({
    id: t.code || t.id,
    title: t.title,
    status: normalizeStatus(t.status),
    type: t.type,
    priority: formatPriorityForMd(t.priority),
    milestone: t.milestone || t.targetSprint,
    description: t.description || "",
    acceptanceCriteria: t.acceptanceCriteriaList || t.acceptanceCriteria || []
  }));
  const content = generateMonolithicBacklogMd(project.name, mdTasks);
  let savedPath;
  if (options?.save !== false && project.repoPath) {
    savedPath = path23.join(project.repoPath, "BACKLOG.md");
    atomicWriteFileSync2(savedPath, content, "utf8");
  }
  return {
    ok: true,
    content,
    savedPath,
    taskCount: tasks.length
  };
}
function syncBacklog(project, tasks, options) {
  let fixedCount = 0;
  const errors = [];
  const warnings = [];
  const autoFix = options?.autoFix === true;
  if (isBacklogMdProject(project) && project.repoPath) {
    const tasksDir = getProjectTasksDir(project);
    if (fs20.existsSync(tasksDir)) {
      const files = fs20.readdirSync(tasksDir).filter((f) => f.endsWith(".md"));
      for (const file of files) {
        const filePath = path23.join(tasksDir, file);
        const content2 = fs20.readFileSync(filePath, "utf8");
        const fmMatch = content2.match(/^---\r?\n([\s\S]*?)\r?\n---/);
        if (!fmMatch) continue;
        const fm = fmMatch[1];
        const statusMatch = fm.match(/^status:\s*['"]?([A-Za-z0-9_-]+)['"]?/m);
        const idMatch = fm.match(/^id:\s*['"]?([A-Za-z0-9_-]+)['"]?/m);
        const rawStatus = (statusMatch ? statusMatch[1] : "").toLowerCase();
        const taskId = idMatch ? idMatch[1] : file.split("-")[0];
        const acBlockMatch = content2.match(/<!-- AC:BEGIN -->([\s\S]*?)<!-- AC:END -->/);
        if (!acBlockMatch) continue;
        const acBlock = acBlockMatch[1];
        const allAcs = acBlock.match(/^-\s*\[([ xX])\]/gm) || [];
        const checkedAcs = acBlock.match(/^-\s*\[[xX]\]/gm) || [];
        const totalAcs = allAcs.length;
        const totalChecked = checkedAcs.length;
        if (totalAcs > 0 && totalChecked === totalAcs && (rawStatus === "draft" || rawStatus === "doing")) {
          warnings.push(
            `${taskId}: Todos los AC completados (${totalChecked}/${totalAcs}) pero status es '${rawStatus}' (aviso de calidad: requiere certificaci\xF3n de QA para pasar a ready)`
          );
        }
        if (rawStatus === "done" && totalAcs > 0 && totalChecked < totalAcs) {
          errors.push(`${taskId}: Status es 'done' pero solo tiene ${totalChecked}/${totalAcs} ACs marcados`);
        }
      }
    }
  }
  const exportRes = exportBacklogMd(project, tasks, { save: false });
  const content = exportRes.content;
  let backlogPath = null;
  let changesWritten = false;
  if (project.repoPath) {
    backlogPath = path23.join(project.repoPath, "BACKLOG.md");
    let existingContent = "";
    if (fs20.existsSync(backlogPath)) {
      try {
        existingContent = fs20.readFileSync(backlogPath, "utf8");
      } catch {
      }
    }
    const normalize = (s) => s.replace(/\r\n/g, "\n").trim();
    const stripDate = (s) => s.replace(/^> Consolidado generado el \d{4}-\d{2}-\d{2} por gripm( ⚡)?\n?/m, "");
    const isDifferent = stripDate(normalize(existingContent)) !== stripDate(normalize(content));
    if (isDifferent || autoFix) {
      atomicWriteFileSync2(backlogPath, content, "utf8");
      changesWritten = true;
    }
  }
  return {
    ok: errors.length === 0,
    autoFix,
    fixedCount,
    errorsFound: errors.length,
    errors,
    warnings,
    taskCount: exportRes.taskCount,
    backlogPath,
    changesWritten
  };
}
var init_backlogSyncEngine = __esm({
  "server/services/backlog/backlogSyncEngine.ts"() {
    "use strict";
    init_backlogMdParser();
    init_registry();
    init_atomicWrite();
    init_backlogCycles();
  }
});

// server/services/backlog/storageHelpers.ts
import fs21 from "node:fs";
function mapMarkdownTaskToCanonical(task, project, filename, fileStat) {
  const rawFm = task.rawExtraFrontmatter || {};
  const isDeletedRaw = task.isDeleted !== void 0 ? task.isDeleted : rawFm.isdeleted !== void 0 ? rawFm.isdeleted : rawFm.isDeleted;
  const isDeletedVal = isDeletedRaw === true || isDeletedRaw === "true";
  const deletedAtVal = task.deletedAt || rawFm.deletedat || rawFm.deletedAt || void 0;
  const previousStatusVal = task.previousStatus || rawFm.previousstatus || rawFm.previousStatus || void 0;
  const sprintVal = task.sprint || task.targetSprint || rawFm.sprint || rawFm.targetSprint || void 0;
  const releaseVal = task.milestone || rawFm.release || rawFm.targetRelease || rawFm.releases || void 0;
  const id = task.id || filename.split("-")[0] || filename.replace(/\.md$/, "");
  const mtime = fileStat ? Math.round(fileStat.mtimeMs) : Date.now();
  const canonical = {
    id,
    code: id,
    projectId: project.id,
    title: task.title || "Sin t\xEDtulo",
    description: task.description || "",
    type: normalizeType(task.type || rawFm.type) || "feature",
    priority: normalizePriority(task.priority || rawFm.priority) || "p2",
    status: normalizeStatus(task.status),
    sprint: sprintVal,
    release: releaseVal,
    targetSprint: sprintVal,
    targetRelease: releaseVal,
    milestone: releaseVal,
    parentId: task.parentId || rawFm.parent || rawFm.parentId || void 0,
    blocks: task.blocks || (rawFm.blocks ? Array.isArray(rawFm.blocks) ? rawFm.blocks : [rawFm.blocks] : []),
    blockedBy: task.blockedBy || (rawFm.blocked_by ? Array.isArray(rawFm.blocked_by) ? rawFm.blocked_by : [rawFm.blocked_by] : []),
    blockedReason: task.blockedReason || rawFm.blocked_reason || rawFm.blockedReason || void 0,
    dismissedReason: task.dismissedReason || rawFm.dismissed_reason || rawFm.dismissedReason || void 0,
    relatedTo: task.relatedTo || (rawFm.related_to ? Array.isArray(rawFm.related_to) ? rawFm.related_to : [rawFm.related_to] : []),
    dependencies: task.dependencies || [],
    sprints: task.sprints && task.sprints.length > 0 ? task.sprints : sprintVal ? [sprintVal] : [],
    releases: task.releases && task.releases.length > 0 ? task.releases.filter((r) => !r.toLowerCase().includes("sprint")) : releaseVal ? [releaseVal] : [],
    module: task.module || rawFm.module || void 0,
    epic: task.epic || rawFm.epic || void 0,
    category: task.category || rawFm.category || void 0,
    impactedFile: task.impactedFile || rawFm.impactedfile || rawFm.impactedFile || void 0,
    risk: task.risk || rawFm.risk || void 0,
    fix: task.fix || rawFm.fix || void 0,
    acceptanceCriteriaList: task.acceptanceCriteria || [],
    acceptanceCriteria: task.acceptanceCriteria || [],
    implementationPlan: task.implementationPlan || "",
    notes: task.implementationNotes || task.fix || void 0,
    implementationNotes: task.implementationNotes || task.fix || void 0,
    finalSummary: task.finalSummary || rawFm.finalsummary || rawFm.finalSummary || void 0,
    assignees: task.assignees || [],
    claimedBy: task.claimedBy || rawFm.claimed_by || rawFm.claimedBy || void 0,
    reviewFeedback: task.reviewFeedback || [],
    labels: task.labels || [],
    estimate: task.estimate !== void 0 ? task.estimate : rawFm.estimate,
    startDate: task.startDate || rawFm.start_date || rawFm.startDate || void 0,
    dueDate: task.dueDate || rawFm.due_date || rawFm.dueDate || rawFm.target_date || rawFm.targetDate || void 0,
    order: rawFm.order !== void 0 ? Number(rawFm.order) : 0,
    isDeleted: isDeletedVal ? true : void 0,
    deletedAt: deletedAtVal,
    previousStatus: previousStatusVal,
    createdAt: task.createdDate ? task.createdDate.includes("T") ? task.createdDate : `${task.createdDate}T00:00:00.000Z` : (/* @__PURE__ */ new Date()).toISOString(),
    updatedAt: task.updatedDate ? task.updatedDate.includes("T") ? task.updatedDate : `${task.updatedDate}T00:00:00.000Z` : (/* @__PURE__ */ new Date()).toISOString(),
    mtime,
    _file: filename,
    _raw: task
  };
  return canonical;
}
function linkReleasesAndItemsInMemory(releases, items) {
  if (releases.length === 0) return;
  for (const rel of releases) {
    const vClean = (rel.version || "").replace(/^v/i, "");
    const existingCodes = new Set((rel.itemCodes || []).map((c7) => c7.toUpperCase()));
    for (const it of items) {
      const itRel = (it.release || it.targetRelease || "").replace(/^v/i, "");
      const inReleases = (it.releases || []).some((r) => r.replace(/^v/i, "") === vClean);
      if (itRel === vClean || inReleases) {
        const codeUpper = (it.code || it.id).toUpperCase();
        if (!existingCodes.has(codeUpper)) {
          existingCodes.add(codeUpper);
          if (!rel.itemCodes) rel.itemCodes = [];
          rel.itemCodes.push(it.code || it.id);
        }
      }
    }
  }
  const releaseByCode = /* @__PURE__ */ new Map();
  for (const rel of releases) {
    const isReleased = rel.status === "released";
    for (const code of rel.itemCodes || []) {
      const key = code.toUpperCase();
      if (!releaseByCode.has(key) || !releaseByCode.get(key).isReleased && isReleased) {
        releaseByCode.set(key, { version: rel.version, date: rel.date, isReleased });
      }
    }
  }
  for (const it of items) {
    const key = (it.code || it.id).toUpperCase();
    if (releaseByCode.has(key)) {
      const rInfo = releaseByCode.get(key);
      it.targetRelease = it.targetRelease || rInfo.version;
      it.release = it.release || rInfo.version;
      if (rInfo.isReleased) {
        it.releasedAt = it.releasedAt || (rInfo.date ? new Date(rInfo.date).toISOString() : void 0);
      }
    }
  }
}
function detectUnregisteredSprintsInMemory(project, sprints, items) {
  if (!project.repoPath) return sprints;
  const detectedSprintNames = /* @__PURE__ */ new Set();
  for (const it of items) {
    const sp = it.sprint || it.targetSprint;
    if (sp && typeof sp === "string" && sp.trim() && sp.toLowerCase() !== "backlog" && !sp.toLowerCase().includes("sin sprint") && sp !== "-") {
      detectedSprintNames.add(sp.trim());
    }
  }
  if (detectedSprintNames.size === 0) return sprints;
  const existingNames = new Set(sprints.map((s) => s.name?.toLowerCase().trim()));
  for (const name of detectedSprintNames) {
    if (!existingNames.has(name.toLowerCase())) {
      const sprintItems = items.filter(
        (it) => (it.sprint || it.targetSprint || "").trim().toLowerCase() === name.toLowerCase()
      );
      const allDone = sprintItems.length > 0 && sprintItems.every((it) => it.status === "done" || it.status === "ready" || it.status === "finish");
      const hasDoing = sprintItems.some((it) => it.status === "doing" || it.status === "review");
      sprints.push({
        id: `sprint-${name.toLowerCase().replace(/[^a-z0-9_-]/g, "-")}`,
        projectId: project.id,
        name,
        goal: "",
        status: allDone ? "completed" : hasDoing ? "active" : "planned",
        createdAt: (/* @__PURE__ */ new Date()).toISOString(),
        completedAt: allDone ? (/* @__PURE__ */ new Date()).toISOString() : void 0
      });
    }
  }
  return sprints;
}
function syncTaskReleaseToReleasesJson(project, taskId, rVal, relArray) {
  if (!project.repoPath) return;
  const releasesPath = getProjectReleasesPath(project);
  if (!releasesPath) return;
  withFileLockSync(releasesPath, () => {
    if (!fs21.existsSync(releasesPath)) return;
    try {
      const relsData = JSON.parse(fs21.readFileSync(releasesPath, "utf8"));
      const taskCode = (taskId || "").toUpperCase();
      let changed = false;
      const targetVersion = (rVal || (relArray[0] || "")).replace(/^v/i, "");
      let versionFound = false;
      for (const rel of relsData) {
        const vClean = (rel.version || "").replace(/^v/i, "");
        if (!rel.itemCodes) rel.itemCodes = [];
        const idx = rel.itemCodes.findIndex((c7) => c7.toUpperCase() === taskCode);
        if (targetVersion && vClean === targetVersion) {
          versionFound = true;
          if (idx < 0) {
            rel.itemCodes.push(taskId);
            changed = true;
          }
        } else if (idx >= 0 && !relArray.some((rv) => rv.replace(/^v/i, "") === vClean)) {
          rel.itemCodes.splice(idx, 1);
          changed = true;
        }
      }
      if (targetVersion && !versionFound) {
        const now = /* @__PURE__ */ new Date();
        const todayStr = now.toISOString().slice(0, 10);
        const targetDate = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1e3).toISOString().slice(0, 10);
        relsData.unshift({
          id: `rel-${targetVersion.replace(/\./g, "-")}`,
          projectId: project.id,
          version: targetVersion,
          date: todayStr,
          targetDate,
          status: "unreleased",
          title: `v${targetVersion}`,
          summary: `Versi\xF3n ${targetVersion} creada para planificaci\xF3n.`,
          itemCodes: [taskId],
          markdownContent: `## [${targetVersion}] - Unreleased

### \u{1F3AF} Resumen
*Versi\xF3n ${targetVersion} en planificaci\xF3n.*`,
          createdAt: now.toISOString()
        });
        changed = true;
      }
      if (changed) {
        atomicWriteFileSync2(releasesPath, JSON.stringify(relsData, null, 2), "utf8");
      }
    } catch (syncErr) {
      console.warn("[gripm BacklogService] Error syncing releases.json when saving task:", syncErr.message);
    }
  });
}
function readJsonProjectBacklog(project) {
  const filePath = resolveJsonBacklogPath(project);
  try {
    if (!fs21.existsSync(filePath)) {
      const initial = {
        project: { ...project, storageType: "json" },
        items: [],
        releases: [],
        sprints: [],
        lastUpdated: (/* @__PURE__ */ new Date()).toISOString()
      };
      try {
        atomicWriteFileSync2(filePath, JSON.stringify(initial, null, 2), "utf8");
      } catch (writeErr) {
        console.error(`[gripm BacklogService] Cannot initialize backlog at ${filePath}:`, writeErr.message);
      }
      return initial;
    }
    const jsonStat = fs21.statSync(filePath);
    const jsonMtime = Math.round(jsonStat.mtimeMs);
    const raw = fs21.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    let items = Array.isArray(parsed.items) ? parsed.items : [];
    items = items.map((it) => ({
      ...it,
      code: it.code || it.id,
      projectId: it.projectId || project.id,
      status: normalizeStatus(it.status),
      acceptanceCriteriaList: it.acceptanceCriteriaList || it.acceptanceCriteria || [],
      acceptanceCriteria: it.acceptanceCriteria || it.acceptanceCriteriaList || [],
      mtime: it.mtime || jsonMtime
    }));
    return {
      project: { ...project, storageType: "json" },
      items,
      releases: Array.isArray(parsed.releases) ? parsed.releases : [],
      sprints: Array.isArray(parsed.sprints) ? parsed.sprints : [],
      lastUpdated: parsed.lastUpdated || (/* @__PURE__ */ new Date()).toISOString()
    };
  } catch (err) {
    console.error(`[gripm BacklogService] Error reading backlog for project ${project.id}:`, err.message);
    return {
      project: { ...project, storageType: "json", error: err.message },
      items: [],
      releases: [],
      sprints: [],
      lastUpdated: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
}
function saveJsonTask(project, item) {
  const jsonPath = resolveJsonBacklogPath(project);
  let currentBacklog = { project, items: [] };
  if (fs21.existsSync(jsonPath)) {
    try {
      currentBacklog = JSON.parse(fs21.readFileSync(jsonPath, "utf8"));
    } catch {
    }
  }
  const cleanId = String(item.code || item.id).toLowerCase();
  const idx = (currentBacklog.items || []).findIndex(
    (i) => i.id && String(i.id).toLowerCase() === cleanId || i.code && String(i.code).toLowerCase() === cleanId
  );
  if (idx >= 0) {
    currentBacklog.items[idx] = { ...currentBacklog.items[idx], ...item, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
  } else {
    currentBacklog.items.push({ ...item, createdAt: (/* @__PURE__ */ new Date()).toISOString(), updatedAt: (/* @__PURE__ */ new Date()).toISOString() });
  }
  currentBacklog.lastUpdated = (/* @__PURE__ */ new Date()).toISOString();
  atomicWriteFileSync2(jsonPath, JSON.stringify(currentBacklog, null, 2), "utf8");
}
var init_storageHelpers = __esm({
  "server/services/backlog/storageHelpers.ts"() {
    "use strict";
    init_backlogMdParser();
    init_atomicWrite();
    init_fs_lock();
    init_backlogCycles();
  }
});

// server/services/backlog/backlogStorageEngine.ts
import fs22 from "node:fs";
import path24 from "node:path";
function findTaskFile(project, id) {
  if (!project.repoPath) return null;
  const tasksDir = getProjectTasksDir(project);
  if (!fs22.existsSync(tasksDir)) return null;
  const cleanId = id.toLowerCase();
  const files = fs22.readdirSync(tasksDir).filter((f) => f.endsWith(".md"));
  let found = files.find((f) => {
    const fLower = f.toLowerCase();
    return fLower.startsWith(`${cleanId} `) || fLower.startsWith(`${cleanId}-`) || fLower === `${cleanId}.md`;
  });
  if (!found) {
    for (const f of files) {
      try {
        const fullPath = path24.join(tasksDir, f);
        const stat = fs22.statSync(fullPath);
        const cached = getTaskCacheEntry(fullPath);
        let parsed;
        if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
          recordCacheHit();
          parsed = cached.parsed;
        } else {
          recordCacheMiss();
          const raw = fs22.readFileSync(fullPath, "utf8");
          const fallbackId = f.split("-")[0] || f.replace(/\.md$/, "");
          parsed = parseBacklogMd(raw, fallbackId);
          const canonical = mapMarkdownTaskToCanonical(parsed, project, f, stat);
          setTaskCacheEntry(fullPath, {
            mtimeMs: stat.mtimeMs,
            size: stat.size,
            parsed,
            canonical: { ...canonical }
          });
        }
        if (parsed.id && parsed.id.toLowerCase() === cleanId) {
          found = f;
          break;
        }
      } catch {
      }
    }
  }
  if (!found) return null;
  const filePath = path24.join(tasksDir, found);
  try {
    const stat = fs22.statSync(filePath);
    const cached = getTaskCacheEntry(filePath);
    if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
      recordCacheHit();
      return { filePath, filename: found, task: structuredClone(cached.parsed) };
    }
    recordCacheMiss();
    const raw = fs22.readFileSync(filePath, "utf8");
    const fallbackId = found.split("-")[0] || found.replace(/\.md$/, "");
    const task = parseBacklogMd(raw, fallbackId);
    const canonical = mapMarkdownTaskToCanonical(task, project, found, stat);
    setTaskCacheEntry(filePath, {
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      parsed: structuredClone(task),
      canonical: { ...canonical }
    });
    return { filePath, filename: found, task };
  } catch {
    return { filePath, filename: found, task: {} };
  }
}
function readProjectBacklog(project, listTasksFn, options) {
  if (isBacklogMdProject(project)) {
    const tasksDir = getProjectTasksDir(project);
    try {
      if (!fs22.existsSync(tasksDir)) {
        return {
          project: { ...project, storageType: "markdown" },
          items: [],
          releases: [],
          sprints: [],
          lastUpdated: (/* @__PURE__ */ new Date()).toISOString()
        };
      }
      const items = listTasksFn(project, {
        includeDeleted: true,
        includeArchived: options?.includeArchived === true
      });
      let releases = [];
      const releasesPath = getProjectReleasesPath(project);
      if (fs22.existsSync(releasesPath)) {
        try {
          releases = JSON.parse(fs22.readFileSync(releasesPath, "utf8"));
        } catch {
        }
      }
      if (releases.length === 0 && project.repoPath) {
        const parsed = parseReleaseNotesMd(project.repoPath, project.codePrefix, items);
        if (parsed.length > 0) {
          releases = parsed;
        }
      }
      linkReleasesAndItemsInMemory(releases, items);
      let sprints = [];
      const sprintsPath = getProjectSprintsPath(project);
      if (fs22.existsSync(sprintsPath)) {
        try {
          sprints = JSON.parse(fs22.readFileSync(sprintsPath, "utf8"));
        } catch {
        }
      }
      sprints = (sprints || []).map((s) => ({
        ...s,
        projectId: project.id
      }));
      detectUnregisteredSprintsInMemory(project, sprints, items);
      return {
        project: { ...project, storageType: "markdown" },
        items,
        releases,
        sprints,
        lastUpdated: (/* @__PURE__ */ new Date()).toISOString()
      };
    } catch (err) {
      console.warn(`[gripm BacklogService] Error reading Backlog.md tasks for ${project.id}:`, err.message);
      return {
        project: { ...project, storageType: "markdown", error: err.message },
        items: [],
        releases: [],
        sprints: [],
        lastUpdated: (/* @__PURE__ */ new Date()).toISOString()
      };
    }
  }
  return readJsonProjectBacklog(project);
}
function writeProjectBacklog(project, data) {
  if (isBacklogMdProject(project)) {
    if (project.repoPath) {
      try {
        const dir = path24.join(project.repoPath, project.backlogDir || "backlog");
        if (!fs22.existsSync(dir)) fs22.mkdirSync(dir, { recursive: true });
        const releasesPath = path24.join(dir, "releases.json");
        withFileLockSync(releasesPath, () => {
          let releasesToWrite = data.releases || [];
          if (fs22.existsSync(releasesPath)) {
            try {
              const diskReleases = JSON.parse(fs22.readFileSync(releasesPath, "utf8"));
              if (Array.isArray(diskReleases)) {
                releasesToWrite = releasesToWrite.map((rel) => {
                  const diskMatch = diskReleases.find((dr) => dr.id === rel.id || dr.version === rel.version);
                  if (diskMatch && Array.isArray(diskMatch.itemCodes) && diskMatch.itemCodes.length > 0) {
                    if (!rel.itemCodes || rel.itemCodes.length === 0) {
                      return { ...rel, itemCodes: diskMatch.itemCodes };
                    }
                  }
                  return rel;
                });
              }
            } catch {
            }
          }
          atomicWriteFileSync2(releasesPath, JSON.stringify(releasesToWrite, null, 2), "utf8");
        });
        if (data.sprints !== void 0) {
          atomicWriteFileSync2(path24.join(dir, "sprints.json"), JSON.stringify(data.sprints || [], null, 2), "utf8");
        }
      } catch (err) {
        console.warn(`[gripm BacklogService] Warning writing releases/sprints: ${err.message}`);
      }
    }
    return;
  }
  const filePath = resolveJsonBacklogPath(project);
  data.lastUpdated = (/* @__PURE__ */ new Date()).toISOString();
  try {
    atomicWriteFileSync2(filePath, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    console.error(`[gripm BacklogService] Error writing project backlog to ${filePath}:`, err.message);
  }
}
function saveTask(project, item) {
  if (!project.repoPath && isBacklogMdProject(project)) return;
  if (isBacklogMdProject(project)) {
    const tasksDir = getProjectTasksDir(project);
    if (!fs22.existsSync(tasksDir)) fs22.mkdirSync(tasksDir, { recursive: true });
    const fileInfo = findTaskFile(project, item.code || item.id);
    let existingFile = fileInfo?.filename;
    let existingTask = fileInfo?.task || {};
    const taskData = {
      id: item.code || item.id,
      title: item.title || existingTask.title || "Sin t\xEDtulo",
      status: normalizeStatus(item.status),
      type: normalizeType(item.type || existingTask.type) || "feature",
      priority: item.priority || existingTask.priority || "p2",
      assignees: item.assignees !== void 0 ? item.assignees : existingTask.assignees || [],
      labels: item.labels !== void 0 ? item.labels : existingTask.labels || [],
      dependencies: item.dependencies || existingTask.dependencies || [],
      parentId: item.parentId !== void 0 ? item.parentId : existingTask.parentId,
      blocks: item.blocks !== void 0 ? item.blocks : existingTask.blocks,
      blockedBy: item.blockedBy !== void 0 ? item.blockedBy : existingTask.blockedBy,
      blockedReason: item.blockedReason !== void 0 ? item.blockedReason : existingTask.blockedReason,
      dismissedReason: item.dismissedReason !== void 0 ? item.dismissedReason : existingTask.dismissedReason,
      relatedTo: item.relatedTo !== void 0 ? item.relatedTo : existingTask.relatedTo,
      sprints: item.sprints !== void 0 ? item.sprints : existingTask.sprints,
      releases: item.release !== void 0 || item.targetRelease !== void 0 || item.milestone !== void 0 || item.releases !== void 0 ? (Array.isArray(item.releases) ? item.releases.filter(Boolean) : item.release ? [item.release] : []).filter((r) => !r.toLowerCase().includes("sprint")) : (existingTask.releases || []).filter((r) => !r.toLowerCase().includes("sprint")),
      milestone: item.release !== void 0 || item.targetRelease !== void 0 || item.milestone !== void 0 ? (item.release || item.targetRelease || item.milestone || "").toLowerCase().includes("sprint") ? void 0 : item.release || item.targetRelease || item.milestone || void 0 : existingTask.milestone && !existingTask.milestone.toLowerCase().includes("sprint") ? existingTask.milestone : void 0,
      createdDate: item.createdAt || existingTask.createdDate,
      updatedDate: item.updatedAt || (/* @__PURE__ */ new Date()).toISOString(),
      description: item.description !== void 0 ? item.description : existingTask.description || "",
      acceptanceCriteria: item.acceptanceCriteriaList || existingTask.acceptanceCriteria || [],
      implementationPlan: item.implementationPlan !== void 0 ? item.implementationPlan : existingTask.implementationPlan || "",
      implementationNotes: item.fix || item.implementationNotes || existingTask.implementationNotes,
      finalSummary: item.finalSummary || existingTask.finalSummary,
      reviewFeedback: item.reviewFeedback !== void 0 ? item.reviewFeedback : existingTask.reviewFeedback,
      estimate: item.estimate !== void 0 ? item.estimate === "" ? void 0 : item.estimate : existingTask.estimate,
      startDate: item.startDate !== void 0 ? item.startDate : existingTask.startDate,
      dueDate: item.dueDate !== void 0 ? item.dueDate : existingTask.dueDate,
      rawExtraFrontmatter: {
        ...existingTask.rawExtraFrontmatter || {}
      }
    };
    if (item.isDeleted) {
      taskData.isDeleted = true;
      taskData.deletedAt = item.deletedAt || (/* @__PURE__ */ new Date()).toISOString();
      taskData.previousStatus = item.previousStatus || existingTask.previousStatus || existingTask.status || "draft";
      if (taskData.rawExtraFrontmatter) {
        taskData.rawExtraFrontmatter.isDeleted = "true";
        if (taskData.deletedAt) taskData.rawExtraFrontmatter.deletedAt = taskData.deletedAt;
        if (taskData.previousStatus) taskData.rawExtraFrontmatter.previousStatus = taskData.previousStatus;
      }
    } else {
      taskData.isDeleted = void 0;
      taskData.deletedAt = void 0;
      taskData.previousStatus = void 0;
      if (taskData.rawExtraFrontmatter) {
        delete taskData.rawExtraFrontmatter.isdeleted;
        delete taskData.rawExtraFrontmatter.isDeleted;
        delete taskData.rawExtraFrontmatter.deletedat;
        delete taskData.rawExtraFrontmatter.deletedAt;
        delete taskData.rawExtraFrontmatter.previousstatus;
        delete taskData.rawExtraFrontmatter.previousStatus;
      }
    }
    if (item.estimate !== void 0) {
      if (item.estimate === "" || item.estimate === null) {
        taskData.estimate = void 0;
        if (taskData.rawExtraFrontmatter) delete taskData.rawExtraFrontmatter.estimate;
      } else {
        taskData.estimate = item.estimate;
        if (taskData.rawExtraFrontmatter) taskData.rawExtraFrontmatter.estimate = String(item.estimate);
      }
    }
    if (item.impactedFile !== void 0) taskData.rawExtraFrontmatter.impactedFile = item.impactedFile;
    if (item.risk !== void 0) taskData.rawExtraFrontmatter.risk = item.risk;
    if (item.fix !== void 0) taskData.rawExtraFrontmatter.fix = item.fix;
    if (item.module !== void 0) taskData.rawExtraFrontmatter.module = item.module;
    if (item.epic !== void 0) taskData.rawExtraFrontmatter.epic = item.epic;
    if (item.category !== void 0) taskData.rawExtraFrontmatter.category = item.category;
    const isSprintProvided = item.sprint !== void 0 || item.targetSprint !== void 0 || item.sprints !== void 0;
    const rawSVal = isSprintProvided ? item.sprint || item.targetSprint || (item.sprints && item.sprints.length > 0 ? item.sprints[item.sprints.length - 1] : "") || "" : existingTask.sprint || existingTask.targetSprint || (existingTask.sprints && existingTask.sprints.length > 0 ? existingTask.sprints[existingTask.sprints.length - 1] : "") || "";
    const resolvedSprint = resolveLegibleSprint(project, rawSVal);
    if (resolvedSprint) {
      taskData.sprint = resolvedSprint;
      taskData.targetSprint = resolvedSprint;
      taskData.sprints = [resolvedSprint];
      taskData.rawExtraFrontmatter.sprint = resolvedSprint;
      taskData.rawExtraFrontmatter.targetSprint = resolvedSprint;
    } else {
      taskData.sprint = void 0;
      taskData.targetSprint = void 0;
      taskData.sprints = [];
      delete taskData.rawExtraFrontmatter.sprint;
      delete taskData.rawExtraFrontmatter.targetSprint;
    }
    const isReleaseProvided = item.release !== void 0 || item.targetRelease !== void 0 || item.milestone !== void 0 || item.releases !== void 0;
    if (isReleaseProvided) {
      const rawRVal = (item.release || item.targetRelease || item.milestone || (item.releases && item.releases.length > 0 ? item.releases[0] : "") || "").trim();
      const rVal = rawRVal.toLowerCase().includes("sprint") ? "" : rawRVal;
      const relArray = (Array.isArray(item.releases) ? item.releases.filter(Boolean) : rVal ? [rVal] : []).filter((r) => !r.toLowerCase().includes("sprint"));
      if (rVal || relArray.length > 0) {
        taskData.rawExtraFrontmatter.release = rVal || relArray[0];
        taskData.rawExtraFrontmatter.targetRelease = rVal || relArray[0];
        taskData.milestone = rVal || relArray[0];
        taskData.releases = relArray;
      } else {
        delete taskData.rawExtraFrontmatter.release;
        delete taskData.rawExtraFrontmatter.targetRelease;
        delete taskData.rawExtraFrontmatter.releases;
        taskData.milestone = void 0;
        taskData.releases = [];
      }
      syncTaskReleaseToReleasesJson(project, taskData.id, rVal, relArray);
    }
    if (item.order !== void 0) taskData.rawExtraFrontmatter.order = item.order;
    const content = serializeBacklogMd(taskData);
    const targetFilename = existingFile || generateTaskFilename(taskData.id, taskData.title);
    const targetFilePath = path24.join(tasksDir, targetFilename);
    atomicWriteFileSync2(targetFilePath, content, "utf8");
    invalidateTaskCache(targetFilePath);
    return;
  }
  saveJsonTask(project, item);
}
var init_backlogStorageEngine = __esm({
  "server/services/backlog/backlogStorageEngine.ts"() {
    "use strict";
    init_backlogMdParser();
    init_registry();
    init_atomicWrite();
    init_fs_lock();
    init_taskCache();
    init_backlogCycles();
    init_storageHelpers();
    init_storageHelpers();
  }
});

// server/services/backlog/taskMutationHelpers.ts
function asStringArray(value) {
  return Array.isArray(value) ? value.map(String) : [];
}
function asOptionalString(value) {
  return typeof value === "string" && value ? value : void 0;
}
function buildInitialTaskData(project, data, code, today) {
  let acList = [];
  if (Array.isArray(data.acceptanceCriteria)) {
    acList = data.acceptanceCriteria.map((item, i) => {
      if (typeof item === "string") {
        return { index: i + 1, text: item, checked: false };
      }
      const rec = item && typeof item === "object" ? item : {};
      return {
        index: typeof rec.index === "number" ? rec.index : i + 1,
        text: typeof rec.text === "string" ? rec.text : "",
        checked: Boolean(rec.checked)
      };
    });
  } else if (Array.isArray(data.acceptanceCriteriaList)) {
    acList = data.acceptanceCriteriaList.map((item, i) => {
      const rec = item && typeof item === "object" ? item : {};
      return {
        index: typeof rec.index === "number" ? rec.index : i + 1,
        text: typeof rec.text === "string" ? rec.text : "",
        checked: Boolean(rec.checked)
      };
    });
  }
  let initialEstimate;
  if (data.estimate !== void 0 && data.estimate !== null && data.estimate !== "") {
    const num = Number(data.estimate);
    if (!Number.isNaN(num) && typeof data.estimate !== "boolean" && !String(data.estimate).includes(" ")) {
      initialEstimate = num;
    } else if (typeof data.estimate === "string" || typeof data.estimate === "number") {
      initialEstimate = data.estimate;
    }
  }
  const rawSprint = asOptionalString(data.sprint) || asOptionalString(data.targetSprint);
  const legSprint = rawSprint ? resolveLegibleSprint(project, rawSprint) : void 0;
  const firstRelease = Array.isArray(data.releases) && data.releases.length > 0 ? String(data.releases[0] || "") : "";
  const rawRel = String(
    data.release || data.targetRelease || data.milestone || firstRelease || ""
  ).trim();
  const relArr = Array.isArray(data.releases) ? data.releases.filter(Boolean).map(String).filter((r) => !r.toLowerCase().includes("sprint")) : rawRel ? [rawRel] : [];
  const normalizedSt = normalizeStatus(typeof data.status === "string" ? data.status : "draft");
  const taskData = {
    id: code,
    title: typeof data.title === "string" && data.title ? data.title : "Sin t\xEDtulo",
    status: normalizedSt,
    priority: normalizePriority(typeof data.priority === "string" ? data.priority : "medium"),
    type: typeof data.type === "string" && data.type ? data.type : "feature",
    createdDate: today,
    updatedDate: today,
    startDate: asOptionalString(data.startDate) || asOptionalString(data.start_date),
    dueDate: asOptionalString(data.dueDate) || asOptionalString(data.due_date) || asOptionalString(data.targetDate) || asOptionalString(data.target_date),
    milestone: rawRel || void 0,
    sprint: legSprint || void 0,
    targetSprint: legSprint || void 0,
    sprints: legSprint ? [legSprint] : asStringArray(data.sprints),
    releases: relArr,
    estimate: initialEstimate,
    description: typeof data.description === "string" ? data.description : "",
    acceptanceCriteria: acList,
    implementationPlan: typeof data.implementationPlan === "string" ? data.implementationPlan : "",
    implementationNotes: asOptionalString(data.implementationNotes) || asOptionalString(data.notes) || asOptionalString(data.fix),
    assignees: asStringArray(data.assignees),
    labels: asStringArray(data.labels),
    dependencies: asStringArray(data.dependencies),
    parentId: asOptionalString(data.parentId),
    blocks: asStringArray(data.blocks),
    blockedBy: asStringArray(data.blockedBy),
    blockedReason: asOptionalString(data.blockedReason),
    dismissedReason: asOptionalString(data.dismissedReason),
    relatedTo: asStringArray(data.relatedTo),
    module: asOptionalString(data.module),
    impactedFile: asOptionalString(data.impactedFile),
    risk: asOptionalString(data.risk),
    epic: asOptionalString(data.epic),
    category: asOptionalString(data.category),
    fix: asOptionalString(data.fix)
  };
  return { taskData, acList, normalizedSt };
}
function assertNoOptimisticConflict(taskLabel, currentMtime, currentItem, options) {
  if (!options?.force && typeof options?.expectedMtime === "number") {
    if (currentMtime > options.expectedMtime) {
      throw new ConflictError(
        `Task "${taskLabel}" was modified on disk by another process or agent.`,
        currentMtime,
        currentItem
      );
    }
  }
}
function applyAcceptanceCriteriaUpdates(acList, norm, taskLabel) {
  if (norm.checkAllAcs !== void 0 && acList) {
    return acList.map((ac) => ({
      ...ac,
      checked: Boolean(norm.checkAllAcs)
    }));
  }
  if (norm.toggleAcIndex !== void 0) {
    if (typeof norm.toggleAcIndex !== "number" || !Number.isInteger(norm.toggleAcIndex) || norm.toggleAcIndex < 1) {
      throw new Error(`[Validation] Invalid parameter 'toggleAcIndex': must be a positive integer (1-indexed), received '${norm.toggleAcIndex}'.`);
    }
    const list = acList || [];
    const foundAc = list.find((ac) => ac.index === norm.toggleAcIndex);
    if (!foundAc) {
      throw new Error(`[Validation] Acceptance criterion #${norm.toggleAcIndex} not found in task '${taskLabel}'.`);
    }
    return list.map(
      (ac) => ac.index === norm.toggleAcIndex ? { ...ac, checked: !ac.checked } : ac
    );
  }
  return acList;
}
function applyMarkdownTaskUpdates(current, norm, updates, today) {
  if (norm.status) current.status = normalizeStatus(norm.status);
  if (norm.title !== void 0) current.title = norm.title;
  if (norm.description !== void 0) current.description = norm.description;
  if (norm.priority) current.priority = norm.priority;
  if (norm.type) current.type = norm.type;
  if (norm.implementationPlan !== void 0) current.implementationPlan = norm.implementationPlan;
  if (norm.implementationNotes !== void 0) {
    current.implementationNotes = norm.implementationNotes;
    if (!current.rawExtraFrontmatter) current.rawExtraFrontmatter = {};
    current.rawExtraFrontmatter.fix = norm.implementationNotes;
  }
  if (norm.milestone !== void 0) current.milestone = norm.milestone;
  if (norm.labels !== void 0) current.labels = norm.labels;
  if (norm.assignees !== void 0) current.assignees = norm.assignees;
  if (norm.parentId !== void 0) current.parentId = norm.parentId || void 0;
  if (norm.blocks !== void 0) current.blocks = norm.blocks;
  if (norm.blockedBy !== void 0) current.blockedBy = norm.blockedBy;
  if (norm.blockedReason !== void 0) current.blockedReason = norm.blockedReason || void 0;
  if (norm.dismissedReason !== void 0) current.dismissedReason = norm.dismissedReason || void 0;
  if (norm.relatedTo !== void 0) current.relatedTo = norm.relatedTo;
  if (norm.dependencies !== void 0) current.dependencies = norm.dependencies;
  if (norm.module !== void 0) current.module = norm.module || void 0;
  if (norm.epic !== void 0) current.epic = norm.epic || void 0;
  if (norm.category !== void 0) current.category = norm.category || void 0;
  if (norm.impactedFile !== void 0) current.impactedFile = norm.impactedFile || void 0;
  if (norm.risk !== void 0) current.risk = norm.risk || void 0;
  if (norm.clearSprint) {
    current.sprint = void 0;
    current.targetSprint = void 0;
    current.sprints = [];
    if (current.rawExtraFrontmatter) {
      delete current.rawExtraFrontmatter.sprint;
      delete current.rawExtraFrontmatter.targetSprint;
    }
  } else if (norm.sprint !== void 0) {
    current.sprint = norm.sprint;
    current.targetSprint = norm.sprint;
    current.sprints = norm.sprints || [norm.sprint];
    if (!current.rawExtraFrontmatter) current.rawExtraFrontmatter = {};
    current.rawExtraFrontmatter.sprint = norm.sprint;
    current.rawExtraFrontmatter.targetSprint = norm.sprint;
  } else if (norm.sprints !== void 0) {
    current.sprints = norm.sprints;
  }
  if (norm.estimate !== void 0) {
    if (norm.estimate === null) {
      current.estimate = void 0;
      if (current.rawExtraFrontmatter) delete current.rawExtraFrontmatter.estimate;
    } else {
      current.estimate = norm.estimate;
      if (current.rawExtraFrontmatter) current.rawExtraFrontmatter.estimate = String(norm.estimate);
    }
  }
  current.updatedDate = today;
  if (updates?.appendReviewFeedback && typeof updates.appendReviewFeedback === "object") {
    const existingFeedback = Array.isArray(current.reviewFeedback) ? current.reviewFeedback : [];
    current.reviewFeedback = [...existingFeedback, updates.appendReviewFeedback];
  }
  current.acceptanceCriteria = applyAcceptanceCriteriaUpdates(
    current.acceptanceCriteria,
    norm,
    current.id
  );
}
function applyJsonTaskUpdates(current, norm, updates, now) {
  const wasDone = current.status === "done";
  if (norm.status) current.status = normalizeStatus(norm.status);
  const isNowDone = current.status === "done";
  if (norm.title !== void 0) current.title = norm.title;
  if (norm.description !== void 0) current.description = norm.description;
  if (norm.priority) current.priority = norm.priority;
  if (norm.type) current.type = norm.type;
  if (norm.implementationPlan !== void 0) current.implementationPlan = norm.implementationPlan;
  if (norm.implementationNotes !== void 0) {
    current.implementationNotes = norm.implementationNotes;
    current.fix = norm.implementationNotes;
  }
  if (norm.milestone !== void 0) {
    current.milestone = norm.milestone;
    current.release = norm.release;
    current.targetRelease = norm.targetRelease;
    current.releases = norm.releases;
  }
  if (norm.labels !== void 0) current.labels = norm.labels;
  if (norm.assignees !== void 0) current.assignees = norm.assignees;
  if (norm.parentId !== void 0) current.parentId = norm.parentId || void 0;
  if (norm.blocks !== void 0) current.blocks = norm.blocks;
  if (norm.blockedBy !== void 0) current.blockedBy = norm.blockedBy;
  if (norm.blockedReason !== void 0) current.blockedReason = norm.blockedReason || void 0;
  if (norm.dismissedReason !== void 0) current.dismissedReason = norm.dismissedReason || void 0;
  if (norm.relatedTo !== void 0) current.relatedTo = norm.relatedTo;
  if (norm.dependencies !== void 0) current.dependencies = norm.dependencies;
  if (norm.module !== void 0) current.module = norm.module || void 0;
  if (norm.epic !== void 0) current.epic = norm.epic || void 0;
  if (norm.category !== void 0) current.category = norm.category || void 0;
  if (norm.impactedFile !== void 0) current.impactedFile = norm.impactedFile || void 0;
  if (norm.risk !== void 0) current.risk = norm.risk || void 0;
  if (norm.clearSprint) {
    current.sprint = void 0;
    current.targetSprint = void 0;
    current.sprints = [];
  } else if (norm.sprint !== void 0) {
    current.sprint = norm.sprint;
    current.targetSprint = norm.sprint;
    current.sprints = norm.sprints || [norm.sprint];
  } else if (norm.sprints !== void 0) {
    current.sprints = norm.sprints;
  }
  if (norm.estimate !== void 0) {
    current.estimate = norm.estimate === null ? void 0 : norm.estimate;
  }
  current.updatedAt = now;
  if (updates?.appendReviewFeedback && typeof updates.appendReviewFeedback === "object") {
    const existingFeedback = Array.isArray(current.reviewFeedback) ? current.reviewFeedback : [];
    current.reviewFeedback = [...existingFeedback, updates.appendReviewFeedback];
  }
  if (isNowDone && !wasDone) {
    current.completedAt = now;
  } else if (!isNowDone) {
    current.completedAt = void 0;
  }
  const acList = Array.isArray(current.acceptanceCriteriaList) ? current.acceptanceCriteriaList : void 0;
  const updatedAcs = applyAcceptanceCriteriaUpdates(
    acList,
    norm,
    String(current.id || current.code || "")
  );
  if (updatedAcs !== void 0) {
    current.acceptanceCriteriaList = updatedAcs;
  }
}
function attachUpdateAuditMetadata(params) {
  const { resp, taskLabel, norm, effectiveOptions, lifecycleResult, gateResult, now } = params;
  if (lifecycleResult.transition) {
    resp.transition = lifecycleResult.transition;
  }
  if (norm.usedUpdatesObject) {
    resp.warning = "Notice: Applied 'status' received inside 'updates' object. For maximum compatibility with AGENTS.md, passing 'status' as a top-level field is recommended.";
  }
  if (effectiveOptions?.force || lifecycleResult.bypassed) {
    const reason = effectiveOptions?.force ? "force" : lifecycleResult.bypassReason || "manual-override";
    let forceWarning = reason === "manual-override" ? `[MCP Gatekeeper Audit] Project automation is set to 'manual-override' in .gripm/config.json; bypassed Gatekeeper validations for task '${taskLabel}'.` : `[MCP Gatekeeper Audit] Used 'force: true' to force update task '${taskLabel}', bypassing Gatekeeper validations.`;
    if (gateResult && typeof gateResult === "object" && gateResult.locViolations && gateResult.locViolations.length > 0) {
      forceWarning += ` Bypassed LOC ceiling guardrail: ${gateResult.locViolations.map((v) => `${v.file} (${v.lines} lines)`).join(", ")}.`;
    }
    resp.warning = resp.warning ? `${resp.warning} ${forceWarning}` : forceWarning;
    resp.audit = {
      bypassedGatekeeper: true,
      reason,
      timestamp: now
    };
  }
  return resp;
}
function applyMarkdownSoftDelete(raw, previousStatus, nowIso) {
  let updated = raw;
  updated = updated.replace(/^[iI]s[dD]eleted:.*\r?\n?/gm, "");
  updated = updated.replace(/^[dD]eleted[aA]t:.*\r?\n?/gm, "");
  updated = updated.replace(/^[pP]revious[sS]tatus:.*\r?\n?/gm, "");
  if (/^status:.*$/m.test(updated)) {
    return updated.replace(
      /^(status:.*$)/m,
      `$1
isDeleted: true
deletedAt: "${nowIso}"
previousStatus: "${previousStatus}"`
    );
  }
  return updated.replace(
    /^---\r?\n/,
    `---
isDeleted: true
deletedAt: "${nowIso}"
previousStatus: "${previousStatus}"
`
  );
}
function applyMarkdownRestore(raw) {
  const prevMatch = raw.match(/^[pP]revious[sS]tatus:\s*"?([^"\r\n]+)"?/m);
  const restoreStatus = prevMatch ? prevMatch[1].trim() : "draft";
  let updated = raw;
  if (/^status:.*$/m.test(updated)) {
    updated = updated.replace(/^status:.*$/m, `status: ${restoreStatus}`);
  }
  updated = updated.replace(/^[iI]s[dD]eleted:.*\r?\n?/gm, "");
  updated = updated.replace(/^[dD]eleted[aA]t:.*\r?\n?/gm, "");
  updated = updated.replace(/^[pP]revious[sS]tatus:.*\r?\n?/gm, "");
  return updated;
}
function applyLifecyclePostActions(task, lifecycleResult) {
  if (lifecycleResult.stampedClaimedBy) {
    task.claimedBy = lifecycleResult.stampedClaimedBy;
    if (!task.rawExtraFrontmatter) task.rawExtraFrontmatter = {};
    task.rawExtraFrontmatter.claimed_by = lifecycleResult.stampedClaimedBy;
  }
  if (lifecycleResult.clearedBlockedReason) {
    task.blockedReason = void 0;
    if (task.rawExtraFrontmatter) {
      delete task.rawExtraFrontmatter.blocked_reason;
      delete task.rawExtraFrontmatter.blockedReason;
    }
  }
  if (task.rawExtraFrontmatter) {
    delete task.rawExtraFrontmatter.verifyCommand;
    delete task.rawExtraFrontmatter.verify_command;
    delete task.rawExtraFrontmatter.verifyCmd;
  }
}
function buildBulkUpdateResponse(params) {
  const { project, updatedCount, updatedIds, failedUpdates, options, locViolations } = params;
  const resp = {
    ok: failedUpdates.length === 0,
    projectId: project.id,
    storageType: project.storageType || "markdown",
    updatedCount,
    updatedIds,
    ...failedUpdates.length > 0 ? { failedUpdates, error: `${failedUpdates.length} task(s) failed to update.` } : {}
  };
  if (options?.force) {
    let forceWarning = `[MCP Gatekeeper Audit] Used 'force: true' to force bulk task updates, bypassing Gatekeeper validations.`;
    if (locViolations && locViolations.length > 0) {
      forceWarning += ` Bypassed LOC ceiling guardrail: ${locViolations.map((v) => `${v.file} (${v.lines} lines)`).join(", ")}.`;
    }
    resp.warning = forceWarning;
    resp.audit = {
      bypassedGatekeeper: true,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  return resp;
}
var init_taskMutationHelpers = __esm({
  "server/services/backlog/taskMutationHelpers.ts"() {
    "use strict";
    init_backlogMdParser();
    init_backlogCycles();
    init_taskNormalizer();
  }
});

// server/services/backlog/taskMutations.ts
import fs23 from "node:fs";
import path25 from "node:path";
function createTask(project, data, listTasksFn, computeNextTaskIdFn) {
  const lockPath = getProjectTaskAllocationLockPath(project);
  return withFileLockSync(lockPath, () => {
    const allTasks = listTasksFn(project, { includeDeleted: true });
    const code = typeof data.code === "string" && data.code.trim() ? data.code.trim() : computeNextTaskIdFn(project);
    const today = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const { taskData, acList, normalizedSt } = buildInitialTaskData(project, data || {}, code, today);
    if (isBacklogMdProject(project) && project.repoPath) {
      const tasksDir = getProjectTasksDir(project);
      if (!fs23.existsSync(tasksDir)) fs23.mkdirSync(tasksDir, { recursive: true });
      const filename = generateTaskFilename(code, taskData.title);
      const filepath = path25.join(tasksDir, filename);
      const serialized = serializeBacklogMd(taskData);
      atomicWriteFileSync2(filepath, serialized, "utf8");
      invalidateTaskCache(filepath);
      const fileStat = fs23.existsSync(filepath) ? fs23.statSync(filepath) : void 0;
      const canonical = mapMarkdownTaskToCanonical(taskData, project, filename, fileStat);
      return { ok: true, task: canonical, savedFile: filepath };
    }
    const jsonPath = resolveJsonBacklogPath(project);
    const newItem = {
      ...taskData,
      code,
      projectId: project.id,
      acceptanceCriteriaList: acList,
      order: typeof data.order === "number" ? data.order : allTasks.length + 1,
      createdAt: now,
      updatedAt: now,
      completedAt: normalizedSt === "done" ? now : void 0
    };
    let existingData = { project: { ...project, storageType: "json" }, items: [], releases: [], sprints: [] };
    if (fs23.existsSync(jsonPath)) {
      try {
        existingData = JSON.parse(fs23.readFileSync(jsonPath, "utf8"));
      } catch {
      }
    }
    if (!Array.isArray(existingData.items)) existingData.items = [];
    existingData.items.push(newItem);
    existingData.lastUpdated = now;
    atomicWriteFileSync2(jsonPath, JSON.stringify(existingData, null, 2), "utf8");
    const jsonStat = fs23.existsSync(jsonPath) ? fs23.statSync(jsonPath) : void 0;
    newItem.mtime = jsonStat ? Math.round(jsonStat.mtimeMs) : Date.now();
    return { ok: true, task: newItem, savedFile: jsonPath };
  });
}
function updateTask(project, taskId, updates, options, listTasksFn) {
  if (!taskId || typeof taskId !== "string" || !taskId.trim()) {
    throw new Error(`[Validation] Parameter 'taskId' is required and must be a non-empty string.`);
  }
  const today = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const norm = normalizeTaskUpdates(project, updates);
  const resolvedActorId = options?.actorId || updates?.actorId || updates?.actor_id;
  const effectiveOptions = {
    ...options || {},
    ...resolvedActorId ? { actorId: String(resolvedActorId).trim() } : {}
  };
  if (isBacklogMdProject(project) && project.repoPath) {
    const fileInfo = findTaskFile(project, taskId);
    if (!fileInfo) {
      throw new Error(`Task ${taskId} not found to update.`);
    }
    const { filePath, filename, task: current2 } = fileInfo;
    const previousStatus2 = normalizeStatus(current2.status);
    const previousClaimedBy2 = current2.claimedBy || current2.rawExtraFrontmatter?.claimed_by;
    const fileStat = fs23.existsSync(filePath) ? fs23.statSync(filePath) : void 0;
    const currentMtime2 = fileStat ? Math.round(fileStat.mtimeMs) : Date.now();
    if (!options?.force && typeof options?.expectedMtime === "number" && currentMtime2 > options.expectedMtime) {
      const canonicalCurrent = mapMarkdownTaskToCanonical(current2, project, filename, fileStat);
      assertNoOptimisticConflict(current2.id, currentMtime2, canonicalCurrent, options);
    }
    applyMarkdownTaskUpdates(current2, norm, updates || {}, today);
    const targetStatus2 = norm.status || current2.status;
    const hasDeps = Array.isArray(current2.dependencies) && current2.dependencies.length > 0 || Array.isArray(current2.blockedBy) && current2.blockedBy.length > 0;
    const allTasks = effectiveOptions.allTasks || (hasDeps && listTasksFn ? listTasksFn(project, { includeDeleted: false }) : []);
    const lifecycleResult2 = validateLifecycleTransition({
      task: current2,
      previousStatus: previousStatus2,
      targetStatus: targetStatus2,
      previousClaimedBy: previousClaimedBy2,
      allTasks,
      options: effectiveOptions,
      repoPath: project.repoPath
    });
    const gateResult2 = validateGatekeeperTransition(current2, targetStatus2, effectiveOptions, project.repoPath);
    applyLifecyclePostActions(current2, lifecycleResult2);
    const serialized = serializeBacklogMd(current2);
    atomicWriteFileSync2(filePath, serialized, "utf8");
    invalidateTaskCache(filePath);
    let backlogSynced = false;
    if (lifecycleResult2.shouldAutoSyncBacklog && listTasksFn) {
      try {
        const freshTasks = listTasksFn(project, { includeDeleted: false });
        exportBacklogMd(project, freshTasks, { save: true });
        backlogSynced = true;
      } catch {
      }
    }
    const freshStat = fs23.existsSync(filePath) ? fs23.statSync(filePath) : void 0;
    const canonical = mapMarkdownTaskToCanonical(current2, project, filename, freshStat);
    const resp2 = {
      ok: true,
      updatedTask: canonical,
      filePath,
      ...backlogSynced ? { backlogSynced: true } : {}
    };
    return attachUpdateAuditMetadata({
      resp: resp2,
      taskLabel: current2.id,
      norm,
      effectiveOptions,
      lifecycleResult: lifecycleResult2,
      gateResult: gateResult2,
      now
    });
  }
  const jsonPath = resolveJsonBacklogPath(project);
  if (!fs23.existsSync(jsonPath)) {
    throw new Error(`JSON backlog file not found at ${jsonPath}.`);
  }
  const data = JSON.parse(fs23.readFileSync(jsonPath, "utf8"));
  const cleanId = String(taskId).toLowerCase();
  const idx = (data.items || []).findIndex(
    (i) => i.id && String(i.id).toLowerCase() === cleanId || i.code && String(i.code).toLowerCase() === cleanId
  );
  if (idx < 0) {
    throw new Error(`Task ${taskId} not found to update.`);
  }
  const current = data.items[idx];
  const jsonStat = fs23.existsSync(jsonPath) ? fs23.statSync(jsonPath) : void 0;
  const currentMtime = typeof current.mtime === "number" ? current.mtime : jsonStat ? Math.round(jsonStat.mtimeMs) : Date.now();
  assertNoOptimisticConflict(String(current.code || current.id), currentMtime, current, options);
  const previousStatus = normalizeStatus(current.status);
  const previousClaimedBy = current.claimedBy || current.claimed_by;
  applyJsonTaskUpdates(current, norm, updates || {}, now);
  const targetStatus = norm.status || current.status;
  const lifecycleResult = validateLifecycleTransition({
    task: current,
    previousStatus,
    targetStatus,
    previousClaimedBy,
    allTasks: effectiveOptions.allTasks || data.items || [],
    options: effectiveOptions,
    repoPath: project.repoPath
  });
  const gateResult = validateGatekeeperTransition(current, targetStatus, effectiveOptions, project.repoPath);
  if (lifecycleResult.stampedClaimedBy) {
    current.claimedBy = lifecycleResult.stampedClaimedBy;
  }
  if (lifecycleResult.clearedBlockedReason) {
    current.blockedReason = void 0;
  }
  delete current.verifyCommand;
  data.items[idx] = current;
  data.lastUpdated = now;
  atomicWriteFileSync2(jsonPath, JSON.stringify(data, null, 2), "utf8");
  const freshJsonStat = fs23.existsSync(jsonPath) ? fs23.statSync(jsonPath) : void 0;
  current.mtime = freshJsonStat ? Math.round(freshJsonStat.mtimeMs) : Date.now();
  const resp = { ok: true, updatedTask: current, filePath: jsonPath };
  return attachUpdateAuditMetadata({
    resp,
    taskLabel: String(current.id || current.code),
    norm,
    effectiveOptions,
    lifecycleResult,
    gateResult,
    now
  });
}
function bulkUpdateTasks(project, targetFilter, updates, options, listTasksFn) {
  if (Array.isArray(targetFilter.items)) {
    const updatedIds2 = [];
    const failedUpdates2 = [];
    let updatedCount2 = 0;
    for (const patch of targetFilter.items) {
      if (!patch || !patch.id && !patch.code) continue;
      const targetId = patch.code || patch.id;
      try {
        const res = updateTask(project, targetId, patch, options);
        if (res.ok) {
          updatedCount2++;
          updatedIds2.push(targetId);
        }
      } catch (err) {
        failedUpdates2.push({ id: targetId, error: err.message });
      }
    }
    return buildBulkUpdateResponse({ project, updatedCount: updatedCount2, updatedIds: updatedIds2, failedUpdates: failedUpdates2, options });
  }
  const cleanIds = Array.isArray(targetFilter.taskIds) ? new Set(targetFilter.taskIds.map((id) => String(id).toLowerCase())) : null;
  const pfxFilter = targetFilter.filterPrefix ? String(targetFilter.filterPrefix).toLowerCase() : null;
  const statusFilter = targetFilter.filterStatus ? normalizeStatus(targetFilter.filterStatus) : null;
  const allTasks = listTasksFn ? listTasksFn(project, { includeDeleted: false }) : [];
  const matchedTasks = allTasks.filter((t) => {
    const taskId = String(t.id || t.code || "").toLowerCase();
    if (cleanIds && !cleanIds.has(taskId)) return false;
    if (pfxFilter && !taskId.startsWith(pfxFilter)) return false;
    if (statusFilter && normalizeStatus(t.status) !== statusFilter) return false;
    return true;
  });
  if (matchedTasks.length === 0) {
    return {
      ok: true,
      projectId: project.id,
      storageType: project.storageType || "markdown",
      updatedCount: 0,
      updatedIds: []
    };
  }
  const norm = normalizeTaskUpdates(project, updates);
  let bulkLocViolations = [];
  if (norm.status) {
    for (const t of matchedTasks) {
      const gRes = validateGatekeeperTransition(t, norm.status, options, project.repoPath);
      if (gRes && typeof gRes === "object" && gRes.locViolations && gRes.locViolations.length > 0) {
        bulkLocViolations = gRes.locViolations;
      }
    }
  }
  const updatedIds = [];
  const failedUpdates = [];
  let updatedCount = 0;
  for (const t of matchedTasks) {
    try {
      const res = updateTask(project, t.id || t.code, updates, options);
      if (res.ok) {
        updatedCount++;
        updatedIds.push(t.code || t.id);
      }
    } catch (err) {
      failedUpdates.push({ id: t.id || t.code, error: err.message });
    }
  }
  return buildBulkUpdateResponse({
    project,
    updatedCount,
    updatedIds,
    failedUpdates,
    options,
    locViolations: bulkLocViolations
  });
}
function deleteTask(project, taskId, options) {
  const isPurge = options?.purge === true;
  if (isBacklogMdProject(project) && project.repoPath) {
    const fileInfo = findTaskFile(project, taskId);
    if (!fileInfo) return { ok: false, id: taskId };
    const { filePath, filename, task } = fileInfo;
    const currentStatus = (task.status || "").toLowerCase();
    if (!isPurge && currentStatus === "done") {
      throw new Error("Cannot soft-delete a done item. Done items are protected historical records.");
    }
    if (isPurge) {
      const archiveDir = path25.join(project.repoPath, project.backlogDir || "backlog", "archive");
      if (!fs23.existsSync(archiveDir)) fs23.mkdirSync(archiveDir, { recursive: true });
      fs23.renameSync(filePath, path25.join(archiveDir, filename));
      invalidateTaskCache(filePath);
      return { ok: true, id: taskId, purged: true };
    }
    const previousStatus = task.status || "draft";
    const raw = fs23.readFileSync(filePath, "utf8");
    const updated = applyMarkdownSoftDelete(raw, previousStatus, (/* @__PURE__ */ new Date()).toISOString());
    atomicWriteFileSync2(filePath, updated, "utf8");
    invalidateTaskCache(filePath);
    return { ok: true, id: taskId, softDeleted: true };
  }
  const jsonPath = resolveJsonBacklogPath(project);
  if (!fs23.existsSync(jsonPath)) return { ok: false, id: taskId };
  const data = JSON.parse(fs23.readFileSync(jsonPath, "utf8"));
  const cleanId = taskId.toLowerCase();
  const idx = (data.items || []).findIndex(
    (i) => i.id && String(i.id).toLowerCase() === cleanId || i.code && String(i.code).toLowerCase() === cleanId
  );
  if (idx < 0) return { ok: false, id: taskId };
  const item = data.items[idx];
  if (!isPurge && item.status === "done") {
    throw new Error("Cannot soft-delete a done item.");
  }
  if (isPurge) {
    data.items.splice(idx, 1);
  } else {
    item.previousStatus = item.status;
    item.isDeleted = true;
    item.deletedAt = (/* @__PURE__ */ new Date()).toISOString();
    data.items[idx] = item;
  }
  data.lastUpdated = (/* @__PURE__ */ new Date()).toISOString();
  atomicWriteFileSync2(jsonPath, JSON.stringify(data, null, 2), "utf8");
  return { ok: true, id: taskId, softDeleted: !isPurge, purged: isPurge };
}
function restoreTask(project, taskId) {
  if (isBacklogMdProject(project) && project.repoPath) {
    const fileInfo = findTaskFile(project, taskId);
    if (!fileInfo) return false;
    const { filePath } = fileInfo;
    const raw = applyMarkdownRestore(fs23.readFileSync(filePath, "utf8"));
    atomicWriteFileSync2(filePath, raw, "utf8");
    invalidateTaskCache(filePath);
    return true;
  }
  const jsonPath = resolveJsonBacklogPath(project);
  if (!fs23.existsSync(jsonPath)) return false;
  const data = JSON.parse(fs23.readFileSync(jsonPath, "utf8"));
  const cleanId = taskId.toLowerCase();
  const item = (data.items || []).find(
    (i) => i.id && String(i.id).toLowerCase() === cleanId || i.code && String(i.code).toLowerCase() === cleanId
  );
  if (!item) return false;
  const restoreStatus = item.previousStatus || "draft";
  item.status = restoreStatus;
  delete item.isDeleted;
  delete item.deletedAt;
  delete item.previousStatus;
  data.lastUpdated = (/* @__PURE__ */ new Date()).toISOString();
  atomicWriteFileSync2(jsonPath, JSON.stringify(data, null, 2), "utf8");
  return true;
}
var init_taskMutations = __esm({
  "server/services/backlog/taskMutations.ts"() {
    "use strict";
    init_backlogMdParser();
    init_registry();
    init_atomicWrite();
    init_fs_lock();
    init_taskCache();
    init_backlogStorageEngine();
    init_gatekeeperSecurity();
    init_lifecycleGates();
    init_backlogSyncEngine();
    init_backlogCycles();
    init_taskNormalizer();
    init_taskMutationHelpers();
  }
});

// server/services/archiveService.ts
import fs24 from "node:fs";
import path26 from "node:path";
function getProjectArchiveDir(project) {
  if (!project.repoPath) return "";
  return path26.join(project.repoPath, project.backlogDir || "backlog", "archive");
}
function normalizeReleaseFolderName(version) {
  if (!version || typeof version !== "string") return null;
  const trimmed = version.trim();
  if (!trimmed || trimmed.includes("..") || trimmed.includes("/") || trimmed.includes("\\")) {
    return null;
  }
  const normalized = /^v/i.test(trimmed) ? `v${trimmed.slice(1)}` : `v${trimmed}`;
  if (!SAFE_FOLDER_RE.test(normalized)) return null;
  return normalized;
}
function assertWithinRoot(rootDir, candidatePath) {
  const resolvedRoot = path26.resolve(rootDir);
  const resolvedCandidate = path26.resolve(candidatePath);
  const rel = path26.relative(resolvedRoot, resolvedCandidate);
  if (rel.startsWith("..") || path26.isAbsolute(rel)) {
    throw new Error(`[Security] Archive path escapes repository backlog root: ${candidatePath}`);
  }
  return resolvedCandidate;
}
function moveFileSafe(srcPath, destPath) {
  const destDir = path26.dirname(destPath);
  if (!fs24.existsSync(destDir)) {
    fs24.mkdirSync(destDir, { recursive: true });
  }
  try {
    fs24.renameSync(srcPath, destPath);
  } catch (err) {
    if (err?.code === "EXDEV") {
      const tmpPath = `${destPath}.tmp-${process.pid}-${Date.now()}`;
      fs24.copyFileSync(srcPath, tmpPath);
      fs24.renameSync(tmpPath, destPath);
      fs24.unlinkSync(srcPath);
    } else {
      throw err;
    }
  }
}
function listArchivedTaskFiles(project) {
  if (!isBacklogMdProject(project) || !project.repoPath) return [];
  const archiveDir = getProjectArchiveDir(project);
  if (!archiveDir || !fs24.existsSync(archiveDir)) return [];
  const results = [];
  const backlogRoot = path26.resolve(project.repoPath, project.backlogDir || "backlog");
  function walk(currentDir, groupName) {
    let entries;
    try {
      entries = fs24.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name, void 0, { numeric: true }));
    for (const entry of entries) {
      const fullPath = path26.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, groupName || entry.name);
      } else if (entry.isFile() && entry.name.endsWith(".md")) {
        const relFromBacklog = path26.relative(backlogRoot, fullPath).replace(/\\/g, "/");
        results.push({
          filePath: fullPath,
          filename: entry.name,
          archiveRelPath: relFromBacklog,
          archiveGroup: groupName || "archive"
        });
      }
    }
  }
  walk(archiveDir, "");
  return results;
}
function buildReleasedCodeMap(project) {
  const map = /* @__PURE__ */ new Map();
  const releasesPath = getProjectReleasesPath(project);
  if (!releasesPath || !fs24.existsSync(releasesPath)) return map;
  try {
    const releases = JSON.parse(fs24.readFileSync(releasesPath, "utf8"));
    if (!Array.isArray(releases)) return map;
    for (const rel of releases) {
      if (rel?.status !== "released" || !rel.version) continue;
      const folder = normalizeReleaseFolderName(String(rel.version));
      if (!folder) continue;
      for (const code of rel.itemCodes || []) {
        const key = String(code || "").trim().toUpperCase();
        if (key && !map.has(key)) {
          map.set(key, folder);
        }
      }
    }
  } catch {
  }
  return map;
}
function resolveTaskReleaseFolder(task, taskId, releasedByCode, requestedReleaseFolder) {
  const rawFm = task?.rawExtraFrontmatter || {};
  const releasedAtRaw = task?.releasedAt ?? rawFm.releasedat ?? rawFm.releasedAt ?? rawFm.released_at;
  const releaseCandidate = task?.release ?? task?.targetRelease ?? task?.milestone ?? rawFm.release ?? rawFm.targetrelease ?? rawFm.targetRelease ?? rawFm.target_release ?? rawFm.milestone;
  if (typeof releasedAtRaw === "string" && SEMVER_LIKE_RE.test(releasedAtRaw.trim())) {
    return normalizeReleaseFolderName(releasedAtRaw);
  }
  if (releasedAtRaw && typeof releaseCandidate === "string" && releaseCandidate.trim()) {
    return normalizeReleaseFolderName(releaseCandidate);
  }
  const fromReleasesJson = releasedByCode.get(taskId.toUpperCase());
  if (fromReleasesJson) {
    return fromReleasesJson;
  }
  if (requestedReleaseFolder && typeof releaseCandidate === "string" && releaseCandidate.trim()) {
    const candidateFolder = normalizeReleaseFolderName(releaseCandidate);
    if (candidateFolder === requestedReleaseFolder) {
      return candidateFolder;
    }
  }
  return null;
}
function archiveTasks(project, options = {}) {
  const dryRun = options.dryRun === true;
  const includeDismissed = options.includeDismissed === true;
  const result = {
    ok: true,
    dryRun,
    archivedCount: 0,
    dismissedCount: 0,
    skippedCount: 0,
    moved: [],
    skipped: []
  };
  if (!isBacklogMdProject(project) || !project.repoPath) {
    return result;
  }
  let requestedReleaseFolder = null;
  if (options.release !== void 0 && options.release !== "") {
    requestedReleaseFolder = normalizeReleaseFolderName(options.release);
    if (!requestedReleaseFolder) {
      throw new Error(`[Validation] Invalid release version for archive: "${options.release}"`);
    }
  }
  const backlogRoot = path26.resolve(project.repoPath, project.backlogDir || "backlog");
  const tasksDir = getProjectTasksDir(project);
  const archiveDir = getProjectArchiveDir(project);
  if (!fs24.existsSync(tasksDir)) {
    return result;
  }
  const releasedByCode = buildReleasedCodeMap(project);
  const files = fs24.readdirSync(tasksDir).filter((f) => f.endsWith(".md")).sort((a, b) => a.localeCompare(b, void 0, { numeric: true }));
  for (const file of files) {
    const srcPath = assertWithinRoot(backlogRoot, path26.join(tasksDir, file));
    let raw;
    try {
      raw = fs24.readFileSync(srcPath, "utf8");
    } catch {
      continue;
    }
    const fallbackId = file.split(" - ")[0] || file.replace(/\.md$/, "");
    const parsed = parseBacklogMd(raw, fallbackId);
    const taskId = parsed.id || fallbackId;
    const rawFm = parsed.rawExtraFrontmatter || {};
    const isDeletedRaw = parsed.isDeleted !== void 0 ? parsed.isDeleted : rawFm.isdeleted ?? rawFm.isDeleted;
    if (isDeletedRaw === true || isDeletedRaw === "true") {
      continue;
    }
    const status = normalizeStatus(parsed.status);
    let targetSubdir = null;
    let resolvedRelease;
    if (status === "done") {
      const releaseFolder = resolveTaskReleaseFolder(parsed, taskId, releasedByCode, requestedReleaseFolder);
      if (!releaseFolder) continue;
      if (requestedReleaseFolder && releaseFolder !== requestedReleaseFolder) continue;
      targetSubdir = releaseFolder;
      resolvedRelease = releaseFolder;
    } else if (includeDismissed && (status === "dismissed" || status === "cancelled")) {
      targetSubdir = "dismissed";
    } else {
      continue;
    }
    const destPath = assertWithinRoot(backlogRoot, path26.join(archiveDir, targetSubdir, file));
    if (fs24.existsSync(destPath)) {
      result.skippedCount++;
      result.skipped.push({ id: taskId, reason: "destination_exists" });
      continue;
    }
    const relFrom = path26.relative(project.repoPath, srcPath).replace(/\\/g, "/");
    const relTo = path26.relative(project.repoPath, destPath).replace(/\\/g, "/");
    if (!dryRun) {
      moveFileSafe(srcPath, destPath);
      invalidateTaskCache(srcPath);
    }
    result.moved.push({
      id: taskId,
      status,
      ...resolvedRelease ? { release: resolvedRelease } : {},
      from: relFrom,
      to: relTo
    });
    if (targetSubdir === "dismissed") {
      result.dismissedCount++;
    } else {
      result.archivedCount++;
    }
  }
  return result;
}
var SEMVER_LIKE_RE, SAFE_FOLDER_RE;
var init_archiveService = __esm({
  "server/services/archiveService.ts"() {
    "use strict";
    init_backlogMdParser();
    init_registry();
    init_taskCache();
    init_backlogCycles();
    SEMVER_LIKE_RE = /^v?\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?$/;
    SAFE_FOLDER_RE = /^[A-Za-z0-9._-]+$/;
  }
});

// server/services/backlog/backlogQueryHelpers.ts
import fs25 from "node:fs";
import path27 from "node:path";
function loadMarkdownTasks(project, includeArchived) {
  const items = [];
  const tasksDir = getProjectTasksDir(project);
  if (fs25.existsSync(tasksDir)) {
    const files = fs25.readdirSync(tasksDir).filter((f) => f.endsWith(".md"));
    files.sort((a, b) => a.localeCompare(b, void 0, { numeric: true }));
    const activePaths = /* @__PURE__ */ new Set();
    let orderIdx = 1;
    for (const file of files) {
      try {
        const fullPath = path27.join(tasksDir, file);
        activePaths.add(fullPath);
        const stat = fs25.statSync(fullPath);
        const cached = getTaskCacheEntry(fullPath);
        let canonical;
        if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
          recordCacheHit();
          canonical = { ...cached.canonical };
        } else {
          recordCacheMiss();
          const raw = fs25.readFileSync(fullPath, "utf8");
          const fallbackId = file.split("-")[0] || file.replace(/\.md$/, "");
          const parsed = parseBacklogMd(raw, fallbackId);
          canonical = mapMarkdownTaskToCanonical(parsed, project, file, stat);
          setTaskCacheEntry(fullPath, {
            mtimeMs: stat.mtimeMs,
            size: stat.size,
            parsed,
            canonical: { ...canonical }
          });
        }
        if (canonical.order === 0) canonical.order = orderIdx++;
        items.push(canonical);
      } catch {
      }
    }
    pruneStaleCacheEntries(tasksDir, activePaths);
  }
  if (includeArchived) {
    const archivedRefs = listArchivedTaskFiles(project);
    const seenIds = new Set(items.map((it) => String(it.code || it.id || "").toUpperCase()).filter(Boolean));
    let archiveOrderIdx = items.length + 1;
    for (const ref of archivedRefs) {
      try {
        const stat = fs25.statSync(ref.filePath);
        const cached = getTaskCacheEntry(ref.filePath);
        let canonical;
        if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
          recordCacheHit();
          canonical = { ...cached.canonical };
        } else {
          recordCacheMiss();
          const raw = fs25.readFileSync(ref.filePath, "utf8");
          const fallbackId = ref.filename.split(" - ")[0] || ref.filename.replace(/\.md$/, "");
          const parsed = parseBacklogMd(raw, fallbackId);
          canonical = mapMarkdownTaskToCanonical(parsed, project, ref.filename, stat);
          setTaskCacheEntry(ref.filePath, {
            mtimeMs: stat.mtimeMs,
            size: stat.size,
            parsed,
            canonical: { ...canonical }
          });
        }
        const key = String(canonical.code || canonical.id || "").toUpperCase();
        if (key && seenIds.has(key)) continue;
        if (key) seenIds.add(key);
        canonical.archived = true;
        canonical.archivePath = ref.archiveRelPath;
        if (canonical.order === 0) canonical.order = archiveOrderIdx++;
        items.push(canonical);
      } catch {
      }
    }
  }
  return items;
}
function loadJsonTasks(project) {
  const jsonPath = resolveJsonBacklogPath(project);
  if (!fs25.existsSync(jsonPath)) return [];
  try {
    const raw = fs25.readFileSync(jsonPath, "utf8");
    const data = JSON.parse(raw);
    const jsonStat = fs25.statSync(jsonPath);
    const jsonMtime = Math.round(jsonStat.mtimeMs);
    return (data.items || []).map((it) => ({
      ...it,
      code: it.code || it.id,
      projectId: it.projectId || project.id,
      status: normalizeStatus(it.status),
      priority: normalizePriority(it.priority),
      acceptanceCriteriaList: it.acceptanceCriteriaList || it.acceptanceCriteria || [],
      acceptanceCriteria: it.acceptanceCriteria || it.acceptanceCriteriaList || [],
      sprint: it.sprint || it.targetSprint,
      targetSprint: it.targetSprint || it.sprint,
      mtime: it.mtime || jsonMtime
    }));
  } catch {
    return [];
  }
}
function filterAndPaginateTasks(rawItems, options) {
  let items = rawItems;
  const includeDeleted = options?.includeDeleted === true;
  if (!includeDeleted) {
    items = items.filter((it) => !it.isDeleted && it.isDeleted !== "true");
  }
  if (options?.openOnly) {
    const closed = ["done", "dismissed", "cancelled", "released"];
    items = items.filter((t) => !closed.includes(normalizeStatus(t.status)));
  }
  if (options?.status) {
    const sNorm = normalizeStatus(options.status);
    items = items.filter((t) => normalizeStatus(t.status) === sNorm);
  }
  if (options?.priority) {
    const pNorm = normalizePriority(options.priority);
    items = items.filter((t) => normalizePriority(t.priority) === pNorm);
  }
  if (options?.sprint) {
    const sp = String(options.sprint).toLowerCase();
    items = items.filter(
      (t) => t.sprint && String(t.sprint).toLowerCase() === sp || t.targetSprint && String(t.targetSprint).toLowerCase() === sp || Array.isArray(t.sprints) && t.sprints.some((s) => String(s).toLowerCase() === sp)
    );
  }
  if (options?.milestone) {
    const mLower = String(options.milestone).toLowerCase();
    items = items.filter(
      (t) => t.milestone && String(t.milestone).toLowerCase() === mLower || t.targetSprint && String(t.targetSprint).toLowerCase() === mLower || t.release && String(t.release).toLowerCase() === mLower || t.targetRelease && String(t.targetRelease).toLowerCase() === mLower
    );
  }
  if (options?.prefix) {
    const pfx = String(options.prefix).toLowerCase();
    items = items.filter(
      (t) => t.id && t.id.toLowerCase().startsWith(pfx) || t.code && t.code.toLowerCase().startsWith(pfx)
    );
  }
  if (Array.isArray(options?.taskIds) && options.taskIds.length > 0) {
    const idsSet = new Set(options.taskIds.map((id) => String(id).toLowerCase()));
    items = items.filter(
      (t) => t.id && idsSet.has(t.id.toLowerCase()) || t.code && idsSet.has(t.code.toLowerCase())
    );
  }
  if (options?.search) {
    const q = String(options.search).toLowerCase();
    items = items.filter(
      (t) => t.title && t.title.toLowerCase().includes(q) || t.id && t.id.toLowerCase().includes(q) || t.code && t.code.toLowerCase().includes(q) || t.labels && Array.isArray(t.labels) && t.labels.some((l) => l.toLowerCase().includes(q))
    );
  }
  const offset = options?.offset !== void 0 ? options.offset : 0;
  if (options?.limit !== void 0) {
    items = items.slice(offset, offset + options.limit);
  } else if (offset > 0) {
    items = items.slice(offset);
  }
  return items;
}
function computeNextCorrelativeTaskId(project, allTasks) {
  const cleanPrefix = (project.codePrefix || "DEV").replace(/[^A-Za-z0-9]/g, "").toUpperCase() || "DEV";
  let maxNum = 0;
  const regex = new RegExp(`^${cleanPrefix}-(\\d+)`, "i");
  for (const t of allTasks) {
    const m = (t.code || t.id || "").match(regex);
    if (m) {
      const n = parseInt(m[1], 10);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    }
  }
  if (isBacklogMdProject(project) && project.repoPath) {
    const tasksDir = getProjectTasksDir(project);
    if (fs25.existsSync(tasksDir)) {
      const diskFiles = fs25.readdirSync(tasksDir).filter((f) => f.endsWith(".md"));
      for (const f of diskFiles) {
        const m = f.match(regex);
        if (m) {
          const n = parseInt(m[1], 10);
          if (!isNaN(n) && n > maxNum) maxNum = n;
        }
      }
    }
    const archivedFiles = listArchivedTaskFiles(project);
    for (const ref of archivedFiles) {
      const m = ref.filename.match(regex);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!isNaN(n) && n > maxNum) maxNum = n;
      } else {
        try {
          const raw = fs25.readFileSync(ref.filePath, "utf8");
          const idMatch = raw.match(/^id:\s*['"]?([A-Za-z0-9_-]+)['"]?/m);
          const fmMatch = idMatch ? idMatch[1].match(regex) : null;
          if (fmMatch) {
            const n = parseInt(fmMatch[1], 10);
            if (!isNaN(n) && n > maxNum) maxNum = n;
          }
        } catch {
        }
      }
    }
  }
  const nextNum = maxNum > 0 ? maxNum + 1 : allTasks.length > 0 ? allTasks.length + 1 : 1;
  return `${cleanPrefix}-${String(nextNum).padStart(3, "0")}`;
}
var init_backlogQueryHelpers = __esm({
  "server/services/backlog/backlogQueryHelpers.ts"() {
    "use strict";
    init_backlogMdParser();
    init_registry();
    init_taskCache();
    init_backlogCycles();
    init_backlogStorageEngine();
    init_archiveService();
  }
});

// server/services/backlogService.ts
var BacklogService;
var init_backlogService = __esm({
  "server/services/backlogService.ts"() {
    "use strict";
    init_registry();
    init_fs_lock();
    init_taskCache();
    init_taskCache();
    init_gatekeeperSecurity();
    init_lifecycleGates();
    init_backlogCycles();
    init_backlogStats();
    init_taskNormalizer();
    init_backlogSyncEngine();
    init_backlogStorageEngine();
    init_taskMutations();
    init_backlogCycles();
    init_backlogStats();
    init_backlogSyncEngine();
    init_backlogStorageEngine();
    init_taskMutations();
    init_backlogQueryHelpers();
    init_archiveService();
    init_archiveService();
    BacklogService = class _BacklogService {
      /**
       * Reads all tasks for a project with optional filters.
       * By default, soft-deleted tasks (isDeleted: true) are EXCLUDED (AC 6).
       */
      static listTasks(project, options) {
        const items = isBacklogMdProject(project) && project.repoPath ? loadMarkdownTasks(project, options?.includeArchived === true) : loadJsonTasks(project);
        return filterAndPaginateTasks(items, options);
      }
      /**
       * Retrieves single task by ID.
       */
      static getTask(project, taskId, options) {
        if (!taskId || typeof taskId !== "string" || !taskId.trim()) {
          throw new Error(`[Validation] Parameter 'taskId' is required and must be a non-empty string.`);
        }
        const cleanId = taskId.toLowerCase();
        const includeDeleted = options?.includeDeleted !== false;
        if (project) {
          const activeTasks = _BacklogService.listTasks(project, { includeDeleted: true, includeArchived: false });
          const activeMatch = activeTasks.find(
            (t) => t.id && t.id.toLowerCase() === cleanId || t.code && t.code.toLowerCase() === cleanId
          );
          if (activeMatch && (includeDeleted || !activeMatch.isDeleted)) {
            return {
              found: true,
              project: { id: project.id, name: project.name, storageType: project.storageType },
              task: activeMatch
            };
          }
          if (isBacklogMdProject(project) && project.repoPath) {
            const archivedTasks = _BacklogService.listTasks(project, { includeDeleted: true, includeArchived: true });
            const archivedMatch = archivedTasks.find(
              (t) => t.archived === true && (t.id && t.id.toLowerCase() === cleanId || t.code && t.code.toLowerCase() === cleanId)
            );
            if (archivedMatch && (includeDeleted || !archivedMatch.isDeleted)) {
              return {
                found: true,
                project: { id: project.id, name: project.name, storageType: project.storageType },
                task: archivedMatch
              };
            }
          }
        }
        throw new Error(`Task ${taskId} not found.`);
      }
      /**
       * Calculates dashboard / metrics statistics over active tasks (excluding isDeleted).
       */
      static getStats(project) {
        const tasks = _BacklogService.listTasks(project, { includeDeleted: false });
        return computeBacklogStats(tasks);
      }
      /**
       * Inspects existing tasks in memory and on disk to compute the next correlative task ID.
       */
      static getNextTaskId(project, options) {
        if (options?.withoutLock) {
          return _BacklogService.computeNextTaskId(project);
        }
        const lockPath = getProjectTaskAllocationLockPath(project);
        return withFileLockSync(lockPath, () => {
          return _BacklogService.computeNextTaskId(project);
        });
      }
      static computeNextTaskId(project) {
        const allTasks = _BacklogService.listTasks(project, { includeDeleted: true });
        return computeNextCorrelativeTaskId(project, allTasks);
      }
      /**
       * Creates a new task in the project with correlative code generation under atomic lock.
       */
      static createTask = (project, data) => createTask(project, data, _BacklogService.listTasks, _BacklogService.computeNextTaskId);
      /**
       * Updates an existing task by ID with Lifecycle & Gatekeeper validation.
       */
      static updateTask = (project, taskId, updates, options) => updateTask(project, taskId, updates, options, _BacklogService.listTasks);
      /**
       * Bulk updates tasks with Gatekeeper validation applied to ALL matching tasks (AC 3).
       */
      static bulkUpdateTasks = (project, targetFilter, updates, options) => bulkUpdateTasks(project, targetFilter, updates, options, _BacklogService.listTasks);
      /**
       * Soft deletes or purges a task. Protected done tasks cannot be soft-deleted.
       */
      static deleteTask = deleteTask;
      /**
       * Restores a soft-deleted task to active state.
       */
      static restoreTask = restoreTask;
      /**
       * Exports monolithic BACKLOG.md excluding soft-deleted items (AC 6).
       */
      static exportBacklogMd = (project, options) => {
        const tasks = _BacklogService.listTasks(project, { includeDeleted: false });
        return exportBacklogMd(project, tasks, options);
      };
      /**
       * Synchronizes backlog tasks and BACKLOG.md.
       * DEV-293 / AC 4: Does NOT auto-promote tasks to ready! Only emits quality warnings,
       * and writes BACKLOG.md strictly when real changes exist or autoFix is true.
       */
      static syncBacklog = (project, options) => {
        const tasks = _BacklogService.listTasks(project, { includeDeleted: false });
        return syncBacklog(project, tasks, options);
      };
      /**
       * Reads full project backlog (items, releases, sprints) with ZERO disk mutations (AC 5).
       * Does NOT auto-close sprints, does NOT auto-write releases.json or sprints.json.
       */
      static readProjectBacklog = (project, options) => {
        return readProjectBacklog(project, _BacklogService.listTasks, options);
      };
      /**
       * Archives closed tasks from backlog/tasks/ into backlog/archive/<version>/.
       */
      static archiveTasks = archiveTasks;
      /**
       * Reads releases from disk guarded by atomic file lock.
       */
      static readReleases = readReleases;
      /**
       * Mutates releases on disk guarded by atomic file lock.
       */
      static mutateReleases = mutateReleases;
      /**
       * Reads retrospectives from disk guarded by atomic file lock.
       */
      static readRetrospectives = readRetrospectives;
      /**
       * Mutates retrospectives on disk guarded by atomic file lock.
       */
      static mutateRetrospectives = mutateRetrospectives;
      /**
       * Writes releases and sprints to disk atomically (markdown) or updates backlog.json (JSON).
       */
      static writeProjectBacklog = writeProjectBacklog;
      /**
       * Saves or creates a single task item (used by legacy and HTTP adapters).
       */
      static saveTask = saveTask;
      static getTaskCacheStats = getTaskCacheStats;
      static clearTaskCache = clearTaskCache;
      static invalidateTaskCache = invalidateTaskCache;
      static loadProjectBacklog = (project) => _BacklogService.readProjectBacklog(project);
    };
  }
});

// src/utils/legacyParser.ts
function parseLegacyMarkdown(rawContent, defaultMilestone) {
  if (!rawContent || !rawContent.trim()) return [];
  const lines = rawContent.split(/\r?\n/);
  const items = [];
  let currentHeading = defaultMilestone || "";
  let currentModule = "";
  let currentItem = null;
  let currentDescLines = [];
  let counter = 1;
  const flushCurrentItem = () => {
    if (currentItem) {
      if (currentDescLines.length > 0) {
        currentItem.description = currentDescLines.join("\n").trim();
      }
      items.push(currentItem);
      currentItem = null;
      currentDescLines = [];
    }
  };
  const checkboxRegex = /^(\s*)[-*+]\s+\[([ xX])\]\s+(.*)$/;
  const headerRegex = /^(#{1,4})\s+(.*)$/;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const headerMatch = line.match(headerRegex);
    if (headerMatch) {
      flushCurrentItem();
      const headerText = headerMatch[2].trim();
      const lower = headerText.toLowerCase();
      if (lower.includes("sprint") || lower.includes("milestone") || lower.includes("fase") || lower.includes("v1.") || lower.includes("v0.")) {
        currentHeading = headerText;
      } else if (lower.includes("m\xF3dulo") || lower.includes("modulo") || lower.includes("component")) {
        currentModule = headerText.replace(/m[óo]dulo:?\s*/i, "").trim();
      } else {
        currentHeading = headerText;
      }
      continue;
    }
    const checkMatch = line.match(checkboxRegex);
    if (checkMatch) {
      flushCurrentItem();
      const isChecked = checkMatch[2].toLowerCase() === "x";
      let title = checkMatch[3].trim();
      let priority = "p2";
      if (/(\[p0\]|#p0|\(p0\)|\(alta\)|\(urgente\)|p0:)/i.test(title)) {
        priority = "p0";
        title = title.replace(/(\[p0\]|#p0|\(p0\)|\(alta\)|\(urgente\)|p0:)/gi, "").trim();
      } else if (/(\[p1\]|#p1|\(p1\)|\(high\)|p1:)/i.test(title)) {
        priority = "p1";
        title = title.replace(/(\[p1\]|#p1|\(p1\)|\(high\)|p1:)/gi, "").trim();
      } else if (/(\[p2\]|#p2|\(p2\)|\(medium\)|p2:)/i.test(title)) {
        priority = "p2";
        title = title.replace(/(\[p2\]|#p2|\(p2\)|\(medium\)|p2:)/gi, "").trim();
      } else if (/(\[p3\]|#p3|\(p3\)|\(low\)|p3:)/i.test(title)) {
        priority = "p3";
        title = title.replace(/(\[p3\]|#p3|\(p3\)|\(low\)|p3:)/gi, "").trim();
      }
      let type = "feature";
      if (/(\[bug\]|#bug|\(bug\)|fix:|bug:)/i.test(title)) {
        type = "bug";
        title = title.replace(/(\[bug\]|#bug|\(bug\)|fix:|bug:)/gi, "").trim();
      } else if (/(\[tech[_-]?debt\]|#tech[_-]?debt|refactor:|chore:)/i.test(title)) {
        type = "tech_debt";
        title = title.replace(/(\[tech[_-]?debt\]|#tech[_-]?debt|refactor:|chore:)/gi, "").trim();
      } else if (/(\[ux\]|#ux|\(ux\)|design:|ui:)/i.test(title)) {
        type = "ux";
        title = title.replace(/(\[ux\]|#ux|\(ux\)|design:|ui:)/gi, "").trim();
      } else if (/(\[feat(ure)?\]|#feat(ure)?)/i.test(title)) {
        type = "feature";
        title = title.replace(/(\[feat(ure)?\]|#feat(ure)?)/gi, "").trim();
      }
      title = title.replace(/^[:\-\s]+/, "").trim();
      const isSprintHeading = currentHeading.toLowerCase().includes("sprint");
      const isReleaseHeading = /(v\d|\d+\.\d+)/i.test(currentHeading);
      currentItem = {
        tempId: `IMPORT-${String(counter++).padStart(3, "0")}`,
        title: title || "Sin t\xEDtulo",
        description: "",
        status: isChecked ? "done" : "ready",
        priority,
        type,
        milestone: currentHeading || void 0,
        module: currentModule || void 0,
        sprint: isSprintHeading ? currentHeading : void 0,
        release: isReleaseHeading ? currentHeading : void 0,
        targetSprint: isSprintHeading ? currentHeading : void 0,
        targetRelease: isReleaseHeading ? currentHeading : void 0,
        selected: true
      };
      continue;
    }
    if (currentItem) {
      const trimmed = line.trim();
      if (trimmed) {
        currentDescLines.push(trimmed);
      }
    }
  }
  flushCurrentItem();
  return items;
}
var init_legacyParser = __esm({
  "src/utils/legacyParser.ts"() {
    "use strict";
  }
});

// server/sse/sseManager.ts
import fs30 from "node:fs";
import path32 from "node:path";
function broadcastSse(event, data) {
  const msg = `event: ${event}
data: ${JSON.stringify(data)}

`;
  for (const client of sseClients) {
    try {
      if (client.destroyed || client.writableEnded) {
        sseClients.delete(client);
        continue;
      }
      client.write(msg);
    } catch {
      sseClients.delete(client);
    }
  }
}
function closeWatchers() {
  for (const w of activeWatchers) {
    try {
      w.close();
    } catch {
    }
  }
  activeWatchers = [];
}
function setupProjectWatchers() {
  closeWatchers();
  const registry = getRegistry();
  const dirsToWatch = /* @__PURE__ */ new Set();
  const dataDir = path32.resolve(PKG_ROOT3, "data");
  if (fs30.existsSync(dataDir)) dirsToWatch.add(dataDir);
  for (const p of registry.projects) {
    try {
      if (p.repoPath && fs30.existsSync(p.repoPath)) {
        const backlogDir = path32.join(p.repoPath, p.backlogDir || "backlog");
        if (fs30.existsSync(backlogDir)) dirsToWatch.add(backlogDir);
        const gripmDir = path32.join(p.repoPath, ".gripm");
        if (fs30.existsSync(gripmDir)) dirsToWatch.add(gripmDir);
      }
    } catch (err) {
      console.warn(`[gripm Watcher] Error checking repoPath for ${p.id}:`, err.message);
    }
  }
  let debounceTimer = null;
  const notifyChange = (eventDir, filename) => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      broadcastSse("backlog_changed", {
        dir: eventDir,
        file: filename,
        timestamp: Date.now()
      });
    }, 250);
  };
  for (const dir of dirsToWatch) {
    try {
      const watcher = fs30.watch(dir, { recursive: true }, (_eventType, filename) => {
        if (filename && (filename.endsWith(".log") || filename.endsWith(".tmp") || filename.includes(".git") || filename.startsWith(".") && !filename.includes("gripm") && !filename.includes("backlog"))) {
          return;
        }
        notifyChange(dir, filename);
      });
      watcher.on("error", (err) => {
        console.warn(`[gripm Watcher] Error on ${dir}:`, err?.message || err);
      });
      activeWatchers.push(watcher);
    } catch (err) {
      console.warn(`[gripm Watcher] Could not watch ${dir}:`, err.message);
    }
  }
}
function handleSseRoute(req, res, originHeader, isAllowedOrigin) {
  const sseHeaders = {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive"
  };
  if (originHeader && isAllowedOrigin) {
    sseHeaders["Access-Control-Allow-Origin"] = originHeader;
    sseHeaders["Vary"] = "Origin";
  }
  res.writeHead(200, sseHeaders);
  res.write(`event: connected
data: ${JSON.stringify({ status: "connected", clients: sseClients.size + 1 })}

`);
  sseClients.add(res);
  let cleanedUp = false;
  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    clearInterval(pingInterval);
    sseClients.delete(res);
  };
  const pingInterval = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      cleanup();
    }
  }, 25e3);
  if (typeof pingInterval.unref === "function") pingInterval.unref();
  req.on("close", cleanup);
  req.on("error", cleanup);
  res.on("close", cleanup);
  res.on("error", cleanup);
}
var sseClients, activeWatchers;
var init_sseManager = __esm({
  "server/sse/sseManager.ts"() {
    "use strict";
    init_registry();
    sseClients = /* @__PURE__ */ new Set();
    activeWatchers = [];
  }
});

// server/middleware/security.ts
import crypto from "node:crypto";
function applySecurityHeaders(res) {
  if (typeof res.setHeader === "function") {
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; object-src 'none'; base-uri 'self';"
    );
  }
}
function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(payload));
}
function getBody(req, res) {
  return new Promise((resolve, reject) => {
    if (req.body !== void 0 && req.body !== null) {
      if (typeof req.body === "string") {
        try {
          return resolve(JSON.parse(req.body));
        } catch (e) {
          return resolve({});
        }
      }
      return resolve(req.body);
    }
    let body = "";
    let receivedBytes = 0;
    let aborted = false;
    req.on("data", (chunk) => {
      if (aborted) return;
      receivedBytes += chunk ? chunk.length || Buffer.byteLength(chunk) : 0;
      if (receivedBytes > MAX_BODY_SIZE) {
        aborted = true;
        const err = new Error("Payload Too Large: request body exceeds 10MB limit");
        err.statusCode = 413;
        res.statusCode = 413;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ error: "Payload Too Large: request body exceeds 10MB limit" }));
        reject(err);
        if (typeof req.destroy === "function") req.destroy();
        return;
      }
      body += chunk;
    });
    req.on("end", () => {
      if (aborted) return;
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", (err) => {
      if (aborted) return;
      reject(err);
    });
  });
}
function getEphemeralToken() {
  return ephemeralToken;
}
function generateEphemeralToken() {
  ephemeralToken = crypto.randomBytes(16).toString("hex");
  return ephemeralToken;
}
function parseHostHeader(rawHost) {
  const trimmed = (rawHost || "").trim().toLowerCase();
  if (trimmed.startsWith("[")) {
    const end = trimmed.indexOf("]");
    if (end !== -1) {
      return trimmed.slice(0, end + 1);
    }
  }
  return trimmed.split(":")[0];
}
function extractRequestToken(req) {
  const headerToken = req.headers["x-gripm-token"];
  if (headerToken && typeof headerToken === "string") {
    return headerToken.trim();
  }
  const authHeader = req.headers["authorization"];
  if (authHeader && typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  if (req.url) {
    try {
      const urlObj = new URL(req.url, "http://localhost");
      const queryToken = urlObj.searchParams.get("token");
      if (queryToken) return queryToken.trim();
    } catch {
    }
  }
  return null;
}
function validateSecurity(req, res) {
  applySecurityHeaders(res);
  const hostHeader = parseHostHeader(req.headers.host || "");
  const originHeader = req.headers.origin;
  const configuredHost = (process.env.GRIPM_HOST || "127.0.0.1").toLowerCase();
  const isLoopbackHost = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(hostHeader);
  const isIpHost = /^(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/.test(hostHeader) || hostHeader.includes(":") || hostHeader.endsWith(".local");
  const extraAllowedHosts = (process.env.GRIPM_ALLOWED_HOSTS || "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  const isAllowedHost = isLoopbackHost || configuredHost !== "0.0.0.0" && hostHeader === configuredHost || configuredHost === "0.0.0.0" && isIpHost || extraAllowedHosts.includes(hostHeader);
  if (!isAllowedHost) {
    res.statusCode = 403;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Forbidden: Invalid or untrusted Host header" }));
    return null;
  }
  let isAllowedOrigin = false;
  if (originHeader) {
    try {
      const originUrl = new URL(originHeader);
      const originHost = originUrl.hostname.toLowerCase();
      const isLoopbackOrigin = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(originHost);
      isAllowedOrigin = isLoopbackOrigin || originHost === hostHeader || configuredHost !== "0.0.0.0" && originHost === configuredHost || extraAllowedHosts.includes(originHost);
      if (!isAllowedOrigin) {
        res.statusCode = 403;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ error: "Forbidden: Cross-Origin request blocked" }));
        return null;
      }
    } catch {
      res.statusCode = 403;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Forbidden: Malformed Origin header" }));
      return null;
    }
  }
  let activeToken = process.env.GRIPM_TOKEN || getEphemeralToken();
  if (configuredHost === "0.0.0.0" && !activeToken) {
    activeToken = generateEphemeralToken();
    process.env.GRIPM_TOKEN = activeToken;
  }
  if (activeToken && !isLoopbackHost) {
    const providedToken = extractRequestToken(req);
    if (!providedToken || providedToken !== activeToken) {
      res.statusCode = 401;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Unauthorized: Ephemeral token required for LAN access" }));
      return null;
    }
  }
  const method = (req.method || "GET").toUpperCase();
  if (["POST", "PUT", "DELETE", "PATCH"].includes(method)) {
    const contentType = (req.headers["content-type"] || "").toLowerCase();
    const contentLength = parseInt(req.headers["content-length"] || "0", 10);
    if (contentLength > 0 || method === "POST" || method === "PUT") {
      if (!contentType.includes("application/json")) {
        res.statusCode = 415;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ error: "Unsupported Media Type: Content-Type must be application/json" }));
        return null;
      }
    }
  }
  if (method === "OPTIONS") {
    if (originHeader && isAllowedOrigin) {
      res.setHeader("Access-Control-Allow-Origin", originHeader);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, PATCH, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Gripm-Token, Authorization");
    }
    res.statusCode = 204;
    res.end();
    return null;
  }
  return { isAllowedOrigin };
}
var MAX_BODY_SIZE, ephemeralToken;
var init_security = __esm({
  "server/middleware/security.ts"() {
    "use strict";
    MAX_BODY_SIZE = 10 * 1024 * 1024;
    ephemeralToken = null;
  }
});

// server/services/storage.ts
function readProjectBacklog2(project, options) {
  return BacklogService.readProjectBacklog(project, options);
}
function writeProjectBacklog2(project, data) {
  BacklogService.writeProjectBacklog(project, data);
}
var init_storage = __esm({
  "server/services/storage.ts"() {
    "use strict";
    init_backlogService();
    init_backlogService();
  }
});

// server/services/auditService.ts
async function scanCodebase2(targetPath, options) {
  const result = await scanCodebase(targetPath, options);
  const violations = (result.loc?.violations || []).map(
    (v) => ({
      file: v.file,
      lines: v.lines,
      status: v.status === "error" ? "error" : "warning"
    })
  );
  const todos = (result.todos || []).map(
    (t) => ({
      id: t.id,
      file: t.file,
      line: t.line,
      type: t.type === "FIXME" || t.type === "HACK" || t.type === "BUG" || t.type === "XXX" ? t.type : "TODO",
      text: t.text,
      snippet: t.snippet
    })
  );
  return {
    score: result.score,
    ...Array.isArray(result.stack) ? { stack: result.stack } : {},
    summary: {
      totalFilesScanned: result.summary.totalFilesScanned,
      locViolationsCount: result.summary.locViolationsCount,
      suppressionsCount: result.summary.suppressionsCount,
      todosCount: result.summary.todosCount,
      testFramework: result.summary.testFramework ?? null,
      verifyCommand: result.summary.verifyCommand ?? null,
      ...result.summary.stack !== void 0 ? { stack: result.summary.stack } : {}
    },
    rules: result.rules,
    loc: {
      maxLines: result.loc.maxLines,
      warnLines: result.loc.warnLines,
      violations
    },
    quality: {
      suppressions: result.quality.suppressions || []
    },
    todos,
    tests: {
      detected: Boolean(result.tests.detected),
      framework: result.tests.framework ?? null,
      verifyCommand: result.tests.verifyCommand ?? null,
      hasTests: Boolean(result.tests.hasTests)
    }
  };
}
var init_auditService = __esm({
  "server/services/auditService.ts"() {
    "use strict";
    init_audit_engine();
  }
});

// server/services/fsExplorer.ts
import fs31 from "node:fs";
import path33 from "node:path";
import os2 from "node:os";
function getAllowedBrowseRoots() {
  const roots = [];
  const homedir = os2.homedir();
  if (homedir) {
    roots.push(path33.resolve(homedir));
    try {
      roots.push(fs31.realpathSync(homedir));
    } catch {
    }
  }
  const cwd = process.cwd();
  if (cwd) {
    roots.push(path33.resolve(cwd));
    try {
      roots.push(fs31.realpathSync(cwd));
    } catch {
    }
  }
  const tmpdir = os2.tmpdir();
  if (tmpdir) {
    roots.push(path33.resolve(tmpdir));
    try {
      roots.push(fs31.realpathSync(tmpdir));
    } catch {
    }
  }
  try {
    const reg = getRegistry();
    if (reg && Array.isArray(reg.projects)) {
      for (const p of reg.projects) {
        if (p.repoPath) {
          roots.push(path33.resolve(p.repoPath));
          try {
            roots.push(fs31.realpathSync(p.repoPath));
          } catch {
          }
        }
      }
    }
  } catch {
  }
  const extra = process.env.GRIPM_ALLOWED_PATHS;
  if (extra) {
    for (const p of extra.split(path33.delimiter)) {
      if (p.trim()) {
        roots.push(path33.resolve(p.trim()));
        try {
          roots.push(fs31.realpathSync(p.trim()));
        } catch {
        }
      }
    }
  }
  return [...new Set(roots)];
}
function isSystemRootDir(targetPath) {
  if (!targetPath || typeof targetPath !== "string") return true;
  try {
    const resolved = path33.resolve(targetPath);
    const parsed = path33.parse(resolved);
    if (resolved.toLowerCase() === parsed.root.toLowerCase()) return true;
    const tmp = os2.tmpdir();
    if (tmp) {
      if (isPathContained(resolved, path33.resolve(tmp))) return false;
      try {
        const realTmp = fs31.realpathSync(tmp);
        if (realTmp && isPathContained(resolved, realTmp)) return false;
      } catch {
      }
    }
    const lower = resolved.toLowerCase();
    const restrictedPrefixes = [
      "c:\\windows",
      "c:\\program files",
      "c:\\program files (x86)",
      "/etc",
      "/var",
      "/usr",
      "/bin",
      "/sbin",
      "/sys",
      "/proc",
      "/dev"
    ];
    return restrictedPrefixes.some((p) => lower === p || lower.startsWith(p + path33.sep));
  } catch {
    return true;
  }
}
function isPathContained(targetPath, rootDir) {
  const relative = path33.relative(rootDir, targetPath);
  return !relative.startsWith("..") && !path33.isAbsolute(relative);
}
function isAllowedBrowsePath(targetPath, extraRoots = []) {
  if (!targetPath || typeof targetPath !== "string") return false;
  try {
    const normalized = path33.resolve(path33.normalize(targetPath));
    if (isSystemRootDir(normalized)) return false;
    const baseRoots = getAllowedBrowseRoots();
    const roots = [...baseRoots];
    for (const er of extraRoots) {
      if (er) {
        roots.push(path33.resolve(er));
        try {
          roots.push(fs31.realpathSync(er));
        } catch {
        }
      }
    }
    const uniqueRoots = [...new Set(roots)];
    let current = normalized;
    const remainingSegments = [];
    let realPath = normalized;
    while (true) {
      try {
        const resolvedAncestor = fs31.realpathSync(current);
        realPath = remainingSegments.length > 0 ? path33.join(resolvedAncestor, ...remainingSegments) : resolvedAncestor;
        break;
      } catch (err) {
        if (err && (err.code === "ENOENT" || err.code === "ENOTDIR")) {
          const parent = path33.dirname(current);
          if (parent === current) {
            realPath = current;
            break;
          }
          remainingSegments.unshift(path33.basename(current));
          current = parent;
        } else {
          return false;
        }
      }
    }
    if (isSystemRootDir(realPath)) return false;
    return uniqueRoots.some((root) => isPathContained(realPath, root));
  } catch {
    return false;
  }
}
function getSafeInitialBrowseDir() {
  const candidates = [
    path33.resolve(process.cwd(), ".."),
    process.cwd(),
    os2.homedir()
  ];
  for (const candidate of candidates) {
    try {
      if (candidate && fs31.existsSync(candidate) && isAllowedBrowsePath(candidate)) {
        fs31.readdirSync(candidate);
        return candidate;
      }
    } catch {
    }
  }
  return path33.resolve(os2.homedir() || process.cwd());
}
var init_fsExplorer = __esm({
  "server/services/fsExplorer.ts"() {
    "use strict";
    init_registry();
  }
});

// server/routes/audit.ts
import path34 from "node:path";
function clearAuditCache(repoPath) {
  if (repoPath) {
    auditCache.delete(path34.resolve(repoPath));
  } else {
    auditCache.clear();
  }
}
function getCachedAudit(repoPath) {
  const key = path34.resolve(repoPath);
  const entry = auditCache.get(key);
  if (entry && Date.now() - entry.timestamp < CACHE_TTL_MS2) {
    return entry.report;
  }
  return null;
}
function setCachedAudit(repoPath, report) {
  const key = path34.resolve(repoPath);
  auditCache.set(key, {
    report,
    timestamp: Date.now()
  });
}
function resolveAuditProject(req, activeProject, registry, body) {
  const urlObj = new URL(req.url || "", "http://localhost");
  const projectId = urlObj.searchParams.get("projectId") || body?.projectId;
  const customPath = urlObj.searchParams.get("path") || body?.path || body?.targetPath;
  let project = activeProject;
  if (projectId && registry?.projects) {
    const found = registry.projects.find((p) => p.id === projectId);
    if (found) project = found;
  }
  let repoPath;
  if (customPath && typeof customPath === "string") {
    if (!isAllowedBrowsePath(customPath)) {
      return { error: "Target path is outside allowed repository paths", statusCode: 400 };
    }
    repoPath = path34.resolve(customPath);
    if (!project || project.repoPath && path34.resolve(project.repoPath) !== repoPath) {
      project = {
        id: projectId || "custom-audit-project",
        name: "Custom Audit Project",
        repoPath,
        storageType: "markdown",
        backlogDir: "backlog",
        codePrefix: "DEV",
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
    }
  } else {
    const targetRepoEnv = process.env.GRIPM_TARGET_REPO;
    repoPath = project?.repoPath || (targetRepoEnv ? path34.resolve(targetRepoEnv) : path34.resolve(process.cwd()));
    repoPath = path34.resolve(repoPath);
  }
  const finalProject = project || {
    id: "default",
    name: "Default Project",
    repoPath,
    storageType: "markdown",
    backlogDir: "backlog",
    codePrefix: "DEV",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  return { project: finalProject, repoPath };
}
async function handleAuditRoutes(req, res, pathname, activeProject, registry) {
  const method = (req.method || "GET").toUpperCase();
  if (pathname === "/api/audit") {
    if (method !== "GET") {
      sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
      return true;
    }
    try {
      const resolved = resolveAuditProject(req, activeProject, registry);
      if ("error" in resolved) {
        sendJson(res, resolved.statusCode, { ok: false, error: resolved.error });
        return true;
      }
      const { repoPath } = resolved;
      const cached = getCachedAudit(repoPath);
      if (cached) {
        sendJson(res, 200, { ok: true, data: cached, cached: true });
        return true;
      }
      const report = await scanCodebase2(repoPath);
      setCachedAudit(repoPath, report);
      sendJson(res, 200, { ok: true, data: report, cached: false });
      return true;
    } catch (err) {
      console.error("[gripm Audit API] Error in GET /api/audit:", err);
      sendJson(res, 500, { ok: false, error: err.message || "Internal server error" });
      return true;
    }
  }
  if (pathname === "/api/audit/refresh") {
    if (method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
      return true;
    }
    try {
      let body = {};
      try {
        body = await getBody(req, res);
      } catch (bodyErr) {
        if (bodyErr?.statusCode === 413) return true;
      }
      const resolved = resolveAuditProject(req, activeProject, registry, body);
      if ("error" in resolved) {
        sendJson(res, resolved.statusCode, { ok: false, error: resolved.error });
        return true;
      }
      const { repoPath } = resolved;
      clearAuditCache(repoPath);
      const report = await scanCodebase2(repoPath);
      setCachedAudit(repoPath, report);
      sendJson(res, 200, { ok: true, data: report });
      return true;
    } catch (err) {
      console.error("[gripm Audit API] Error in POST /api/audit/refresh:", err);
      sendJson(res, 500, { ok: false, error: err.message || "Internal server error" });
      return true;
    }
  }
  if (pathname === "/api/audit/import-todos") {
    if (method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
      return true;
    }
    try {
      let body;
      try {
        body = await getBody(req, res);
      } catch (bodyErr) {
        if (bodyErr?.statusCode === 413) return true;
        sendJson(res, 400, { ok: false, error: "Invalid JSON payload: " + (bodyErr?.message || "Malformed body") });
        return true;
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        sendJson(res, 400, { ok: false, error: "Invalid payload: body must be a JSON object" });
        return true;
      }
      if (body.all !== true && !Array.isArray(body.items)) {
        sendJson(res, 400, { ok: false, error: 'Invalid payload: expected "items" array or "all: true"' });
        return true;
      }
      const resolved = resolveAuditProject(req, activeProject, registry, body);
      if ("error" in resolved) {
        sendJson(res, resolved.statusCode, { ok: false, error: resolved.error });
        return true;
      }
      const { project, repoPath } = resolved;
      let itemsToImport = [];
      if (body.all === true) {
        const report = await scanCodebase2(repoPath);
        itemsToImport = (report.todos || []).map((t) => ({
          file: t.file,
          line: t.line,
          type: t.type,
          text: t.text,
          snippet: t.snippet
        }));
      } else {
        itemsToImport = body.items;
      }
      for (let i = 0; i < itemsToImport.length; i++) {
        const item = itemsToImport[i];
        if (!item || typeof item !== "object") {
          sendJson(res, 400, { ok: false, error: `Invalid item at index ${i}: must be an object` });
          return true;
        }
        if (typeof item.text !== "string" || !item.text.trim()) {
          sendJson(res, 400, { ok: false, error: `Invalid item at index ${i}: "text" must be a non-empty string` });
          return true;
        }
        if (typeof item.file !== "string" || !item.file.trim()) {
          sendJson(res, 400, { ok: false, error: `Invalid item at index ${i}: "file" must be a non-empty string` });
          return true;
        }
      }
      if (itemsToImport.length === 0) {
        sendJson(res, 200, { ok: true, importedCount: 0, taskIds: [] });
        return true;
      }
      const projectConfig = readProjectConfig(project);
      const isSpanish = (projectConfig?.locale || projectConfig?.language || "").toLowerCase().startsWith("es");
      const existingTasks = BacklogService.listTasks(project, { includeDeleted: false });
      const existingTitles = new Set(existingTasks.map((t) => (t.title || "").trim().toLowerCase()));
      const existingLocRefs = /* @__PURE__ */ new Set();
      for (const t of existingTasks) {
        if (Array.isArray(t.acceptanceCriteria)) {
          for (const ac of t.acceptanceCriteria) {
            if (ac.text) {
              const m = ac.text.match(/([a-zA-Z0-9_\-\.\/]+):(\d+)/);
              if (m) existingLocRefs.add(`${m[1]}:${m[2]}`);
            }
          }
        }
        if (t.description) {
          const m = t.description.match(/`([a-zA-Z0-9_\-\.\/]+)`[\s\S]*?(?:Línea|Line):\s*(\d+)/i);
          if (m) existingLocRefs.add(`${m[1]}:${m[2]}`);
        }
      }
      const taskIds = [];
      for (const item of itemsToImport) {
        const cleanType = (item.type || "TODO").trim().toUpperCase();
        let cleanText = (item.text || "").trim();
        if (cleanText.toUpperCase().startsWith(`${cleanType}:`)) {
          cleanText = cleanText.substring(cleanType.length + 1).trim();
        }
        const title = `${cleanType}: ${cleanText}`;
        const fileLocKey = `${item.file}:${item.line || 1}`;
        if (existingTitles.has(title.toLowerCase()) || existingLocRefs.has(fileLocKey)) {
          continue;
        }
        const descLines = isSpanish ? [
          `Deuda t\xE9cnica identificada autom\xE1ticamente por el motor de auditor\xEDa est\xE1tica.`,
          ``,
          `- **Archivo de origen:** \`${item.file}\``,
          `- **L\xEDnea:** ${item.line || 1}`,
          `- **Tipo:** \`${cleanType}\``
        ] : [
          `Technical debt automatically identified by the static audit engine.`,
          ``,
          `- **Source file:** \`${item.file}\``,
          `- **Line:** ${item.line || 1}`,
          `- **Type:** \`${cleanType}\``
        ];
        if (item.snippet && typeof item.snippet === "string" && item.snippet.trim()) {
          descLines.push(``, isSpanish ? `### Fragmento de C\xF3digo:` : `### Code Snippet:`, "```", item.snippet.trim(), "```");
        }
        const description = descLines.join("\n");
        const acText = isSpanish ? `Resolver ${cleanType} en ${item.file}:${item.line || 1}` : `Resolve ${cleanType} in ${item.file}:${item.line || 1}`;
        const taskData = {
          title,
          status: "draft",
          type: "tech_debt",
          labels: ["todo-import", "tech_debt"],
          priority: "medium",
          description,
          acceptanceCriteria: [
            { index: 1, text: acText, checked: false }
          ]
        };
        const createRes = BacklogService.createTask(project, taskData);
        if (!createRes.ok || !createRes.task) {
          throw new Error(`Failed to create task for TODO: "${title}"`);
        }
        const newId = createRes.task.code || createRes.task.id;
        taskIds.push(newId);
        existingTitles.add(title.toLowerCase());
        existingLocRefs.add(fileLocKey);
      }
      if (taskIds.length > 0) {
        broadcastSse("backlog_changed", {
          projectId: project.id,
          action: "todos_imported",
          count: taskIds.length,
          taskIds,
          timestamp: Date.now()
        });
        clearAuditCache(repoPath);
      }
      sendJson(res, 200, {
        ok: true,
        importedCount: taskIds.length,
        taskIds
      });
      return true;
    } catch (err) {
      console.error("[gripm Audit API] Error in POST /api/audit/import-todos:", err);
      sendJson(res, 500, { ok: false, error: err.message || "Failed to import todos" });
      return true;
    }
  }
  return false;
}
var auditCache, CACHE_TTL_MS2;
var init_audit = __esm({
  "server/routes/audit.ts"() {
    "use strict";
    init_auditService();
    init_security();
    init_backlogService();
    init_sseManager();
    init_fsExplorer();
    init_registry();
    auditCache = /* @__PURE__ */ new Map();
    CACHE_TTL_MS2 = 30 * 1e3;
  }
});

// server/services/evidenceGitHelpers.ts
import fs32 from "node:fs";
import path35 from "node:path";
import { execFileSync as execFileSync2 } from "node:child_process";
function runGit(repoPath, args2) {
  try {
    return execFileSync2("git", args2, {
      cwd: repoPath,
      encoding: "utf8",
      timeout: GIT_CMD_TIMEOUT_MS,
      maxBuffer: 4 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: "0",
        GIT_ASKPASS: "echo",
        GIT_PAGER: "cat"
      }
    });
  } catch {
    return null;
  }
}
function parseWorktreeList(raw, currentTopLevel) {
  if (!raw) return [];
  const blocks = raw.trim().split(/\r?\n\r?\n/);
  const normalizedCurrent = currentTopLevel ? path35.resolve(currentTopLevel) : null;
  const list = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    let wtPath = null;
    let head = null;
    let branch = null;
    for (const line of lines) {
      if (line.startsWith("worktree ")) {
        wtPath = line.slice("worktree ".length).trim();
      } else if (line.startsWith("HEAD ")) {
        head = line.slice("HEAD ".length).trim().slice(0, 12);
      } else if (line.startsWith("branch ")) {
        branch = line.slice("branch ".length).trim().replace(/^refs\/heads\//, "");
      }
    }
    if (wtPath) {
      list.push({
        path: wtPath,
        branch,
        head,
        isCurrent: normalizedCurrent !== null && path35.resolve(wtPath) === normalizedCurrent
      });
    }
  }
  return list;
}
function parseNumstatIntoMap(raw, map) {
  if (!raw) return;
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split("	");
    if (parts.length < 3) continue;
    const ins = parts[0] === "-" ? 0 : Number.parseInt(parts[0], 10) || 0;
    const del = parts[1] === "-" ? 0 : Number.parseInt(parts[1], 10) || 0;
    const filePath = parts.slice(2).join("	").trim();
    if (!filePath) continue;
    const existing = map.get(filePath);
    if (existing) {
      existing.insertions += ins;
      existing.deletions += del;
    } else {
      map.set(filePath, {
        path: filePath,
        status: "modified",
        insertions: ins,
        deletions: del
      });
    }
  }
}
function mapPorcelainStatus(xy) {
  if (xy === "??") return "untracked";
  if (xy.includes("R")) return "renamed";
  if (xy.includes("D")) return "deleted";
  if (xy.includes("A")) return "added";
  return "modified";
}
function capDiffSnippet(rawDiff) {
  if (!rawDiff) return { snippet: "", truncated: false };
  let truncated = false;
  let text = rawDiff;
  const lines = text.split(/\r?\n/);
  if (lines.length > MAX_DIFF_LINES) {
    text = lines.slice(0, MAX_DIFF_LINES).join("\n");
    truncated = true;
  }
  if (Buffer.byteLength(text, "utf8") > MAX_DIFF_BYTES) {
    text = Buffer.from(text, "utf8").subarray(0, MAX_DIFF_BYTES).toString("utf8");
    truncated = true;
  }
  return { snippet: text, truncated };
}
function collectGitEvidence(repoPath) {
  const empty = {
    available: false,
    branch: null,
    worktreePath: null,
    isLinkedWorktree: false,
    worktrees: [],
    files: [],
    totalFiles: 0,
    insertions: 0,
    deletions: 0,
    diffSnippet: "",
    truncated: false
  };
  if (!repoPath || !fs32.existsSync(repoPath)) return empty;
  const inside = runGit(repoPath, ["rev-parse", "--is-inside-work-tree"]);
  if (!inside || inside.trim() !== "true") return empty;
  const topLevelRaw = runGit(repoPath, ["rev-parse", "--show-toplevel"]);
  const worktreePath = topLevelRaw ? topLevelRaw.trim() : path35.resolve(repoPath);
  let branch = runGit(repoPath, ["rev-parse", "--abbrev-ref", "HEAD"])?.trim() || null;
  if (!branch) {
    const sym = runGit(repoPath, ["symbolic-ref", "--short", "HEAD"])?.trim();
    if (sym) branch = sym;
  }
  const worktrees = parseWorktreeList(runGit(repoPath, ["worktree", "list", "--porcelain"]), worktreePath);
  const gitDotPath = path35.join(worktreePath, ".git");
  let isLinkedWorktree = false;
  try {
    isLinkedWorktree = fs32.existsSync(gitDotPath) && fs32.statSync(gitDotPath).isFile();
  } catch {
  }
  const fileMap = /* @__PURE__ */ new Map();
  parseNumstatIntoMap(runGit(repoPath, ["diff", "--cached", "--numstat"]), fileMap);
  parseNumstatIntoMap(runGit(repoPath, ["diff", "--numstat"]), fileMap);
  const porcelain = runGit(repoPath, ["status", "--porcelain"]);
  if (porcelain) {
    for (const line of porcelain.split(/\r?\n/)) {
      if (line.length < 4) continue;
      const xy = line.slice(0, 2);
      const rawFile = line.slice(3).trim();
      const arrowIdx = rawFile.indexOf(" -> ");
      const filePath = arrowIdx !== -1 ? rawFile.slice(arrowIdx + 4) : rawFile;
      const status = mapPorcelainStatus(xy);
      const existing = fileMap.get(filePath);
      if (existing) {
        existing.status = status;
      } else {
        fileMap.set(filePath, {
          path: filePath,
          status,
          insertions: 0,
          deletions: 0
        });
      }
    }
  }
  const files = Array.from(fileMap.values()).sort((a, b) => a.path.localeCompare(b.path));
  let insertions = 0;
  let deletions = 0;
  for (const f of files) {
    insertions += f.insertions;
    deletions += f.deletions;
  }
  const stagedDiff = runGit(repoPath, ["diff", "--cached", "--no-color"]) || "";
  const unstagedDiff = runGit(repoPath, ["diff", "--no-color"]) || "";
  const combinedDiff = [stagedDiff.trim(), unstagedDiff.trim()].filter(Boolean).join("\n");
  const { snippet, truncated } = capDiffSnippet(combinedDiff);
  return {
    available: true,
    branch,
    worktreePath,
    isLinkedWorktree,
    worktrees,
    files,
    totalFiles: files.length,
    insertions,
    deletions,
    diffSnippet: snippet,
    truncated
  };
}
var MAX_DIFF_BYTES, MAX_DIFF_LINES, GIT_CMD_TIMEOUT_MS;
var init_evidenceGitHelpers = __esm({
  "server/services/evidenceGitHelpers.ts"() {
    "use strict";
    MAX_DIFF_BYTES = 24 * 1024;
    MAX_DIFF_LINES = 400;
    GIT_CMD_TIMEOUT_MS = 5e3;
  }
});

// server/services/evidenceService.ts
import fs33 from "node:fs";
import path36 from "node:path";
import { spawn } from "node:child_process";
function isEvidenceGateName(value) {
  return typeof value === "string" && ALLOWED_EVIDENCE_GATES.includes(value);
}
function assertSafeTaskId(taskId) {
  if (typeof taskId !== "string" || !SAFE_TASK_ID_PATTERN.test(taskId.trim())) {
    throw new EvidenceValidationError(
      `Invalid taskId '${String(taskId)}'. Only alphanumeric characters, hyphens, and underscores are allowed.`
    );
  }
  return taskId.trim();
}
function resolveEvidenceFilePath(repoPath, taskId) {
  const safeId = assertSafeTaskId(taskId);
  const evidenceDir = path36.resolve(repoPath, ".gripm", "evidence");
  const targetPath = path36.resolve(evidenceDir, `${safeId}.json`);
  const rel = path36.relative(evidenceDir, targetPath);
  if (rel.startsWith("..") || path36.isAbsolute(rel)) {
    throw new EvidenceValidationError("Resolved evidence path escapes .gripm/evidence directory.");
  }
  return targetPath;
}
function readCachedEvidence(repoPath, taskId) {
  const filePath = resolveEvidenceFilePath(repoPath, taskId);
  if (!fs33.existsSync(filePath)) return null;
  try {
    const raw = fs33.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || typeof parsed.gates !== "object" || !parsed.gates) {
      return null;
    }
    const acChecks = parsed.acChecks && typeof parsed.acChecks === "object" && !Array.isArray(parsed.acChecks) ? parsed.acChecks : void 0;
    return {
      version: 1,
      taskId: assertSafeTaskId(taskId),
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : (/* @__PURE__ */ new Date()).toISOString(),
      gates: parsed.gates,
      ...acChecks ? { acChecks } : {}
    };
  } catch {
    return null;
  }
}
function writeCachedEvidence(repoPath, taskId, gates, acChecks) {
  const safeId = assertSafeTaskId(taskId);
  const filePath = resolveEvidenceFilePath(repoPath, safeId);
  const payload = {
    version: 1,
    taskId: safeId,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    gates,
    ...acChecks && Object.keys(acChecks).length > 0 ? { acChecks } : {}
  };
  atomicWriteFileSync2(filePath, JSON.stringify(payload, null, 2) + "\n", "utf8");
  return payload;
}
function getTaskEvidence(repoPath, taskId, claimedBy = null) {
  const safeId = assertSafeTaskId(taskId);
  const resolvedRepo = path36.resolve(repoPath);
  const cached = readCachedEvidence(resolvedRepo, safeId);
  const git = collectGitEvidence(resolvedRepo);
  return {
    taskId: safeId,
    repoPath: resolvedRepo,
    claimedBy: claimedBy || null,
    git,
    gates: cached?.gates || {},
    ...cached?.acChecks ? { acChecks: cached.acChecks } : {},
    cacheUpdatedAt: cached?.updatedAt || null,
    collectedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function resolvePlaybookScript(repoPath, scriptName, disablePkgFallback = false) {
  const localCandidate = path36.join(repoPath, "node_modules", "@gripm", "playbook", "scripts", scriptName);
  if (fs33.existsSync(localCandidate)) return localCandidate;
  if (!disablePkgFallback) {
    const pkgCandidate = path36.join(PKG_ROOT3, "node_modules", "@gripm", "playbook", "scripts", scriptName);
    if (fs33.existsSync(pkgCandidate)) return pkgCandidate;
  }
  return null;
}
function spawnCommandBounded(executable, args2, cwd, timeoutMs) {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let truncated = false;
    let timedOut = false;
    let settled = false;
    const isWinCmd = process.platform === "win32" && /\.(cmd|bat)$/i.test(executable);
    const child = spawn(executable, args2, {
      cwd,
      shell: isWinCmd,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        CI: "true",
        NO_COLOR: "1",
        GIT_TERMINAL_PROMPT: "0"
      }
    });
    const appendBounded = (current, chunk) => {
      const next = current + chunk.toString("utf8");
      if (Buffer.byteLength(next, "utf8") > MAX_RAW_OUTPUT_BYTES) {
        truncated = true;
        return Buffer.from(next, "utf8").subarray(0, MAX_RAW_OUTPUT_BYTES).toString("utf8");
      }
      return next;
    };
    child.stdout?.on("data", (chunk) => {
      stdout = appendBounded(stdout, chunk);
    });
    child.stderr?.on("data", (chunk) => {
      stderr = appendBounded(stderr, chunk);
    });
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill("SIGTERM");
        setTimeout(() => {
          try {
            child.kill("SIGKILL");
          } catch {
          }
        }, 1e3).unref();
      } catch {
      }
    }, timeoutMs);
    timer.unref();
    const finish = (exitCode, errMsg) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (errMsg && !stderr) stderr = errMsg;
      resolve({ exitCode, stdout, stderr, timedOut, truncated });
    };
    child.on("error", (err) => finish(null, err.message));
    child.on("close", (code) => finish(code));
  });
}
function tryParseJsonObject(raw) {
  const trimmed = raw.trim();
  if (!trimmed || !trimmed.startsWith("{") && !trimmed.startsWith("[")) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
    if (Array.isArray(parsed)) {
      return { items: parsed };
    }
    return null;
  } catch {
    return null;
  }
}
function buildGateSummary(gate, status, exitCode, structured, timedOut) {
  if (timedOut) return `${gate} timed out before completing.`;
  if (status === "unavailable") return `${gate} script is not installed in this repository.`;
  if (gate === "check-loc" && structured) {
    const violations = Array.isArray(structured.violations) ? structured.violations.length : 0;
    const warnings = Array.isArray(structured.warnings) ? structured.warnings.length : 0;
    return `LOC check: ${violations} violation(s), ${warnings} warning(s).`;
  }
  if (gate === "audit-ux" && structured) {
    const total = typeof structured.total === "number" ? structured.total : Array.isArray(structured.findings) ? structured.findings.length : 0;
    return `UX audit: ${total} finding(s) reported.`;
  }
  if (status === "pass") return `${gate} passed (exit code 0).`;
  return `${gate} failed (exit code ${exitCode ?? "unknown"}).`;
}
async function runEvidenceGate(repoPath, taskId, options) {
  const safeId = assertSafeTaskId(taskId);
  const resolvedRepo = path36.resolve(repoPath);
  if (!isEvidenceGateName(options.gate)) {
    throw new EvidenceValidationError(
      `Unsupported gate '${String(options.gate)}'. Allowed: ${ALLOWED_EVIDENCE_GATES.join(", ")}.`
    );
  }
  let executable = "";
  let args2 = [];
  let displayCommand = "";
  let timeoutMs = options.timeoutMs ?? PLAYBOOK_GATE_TIMEOUT_MS;
  let unavailableReason = null;
  if (options.gate === "verifyCommand") {
    const cmd = options.verifyCommand || "";
    const validation = validateVerifyCommand(cmd, resolvedRepo);
    if (!validation.valid || !validation.command) {
      throw new EvidenceValidationError(
        `[SEC-01] Verification command rejected: ${validation.reason || "Unauthorized command."}`
      );
    }
    const tokens = validation.command.split(/\s+/);
    const baseBin = tokens[0];
    executable = process.platform === "win32" && ["npm", "npx", "pnpm", "yarn"].includes(baseBin.toLowerCase()) ? `${baseBin}.cmd` : baseBin;
    args2 = tokens.slice(1);
    displayCommand = validation.command;
    timeoutMs = options.timeoutMs ?? VERIFY_CMD_TIMEOUT_MS;
  } else if (options.gate === "check-loc") {
    const scriptPath = resolvePlaybookScript(resolvedRepo, "check-loc.mjs", options.disablePkgFallback);
    displayCommand = "playbook check-loc --json";
    if (!scriptPath) {
      unavailableReason = "Playbook check-loc script is not installed in node_modules/@gripm/playbook.";
    } else {
      executable = process.execPath;
      args2 = [scriptPath, "--json"];
    }
  } else if (options.gate === "audit-ux") {
    const scriptPath = resolvePlaybookScript(resolvedRepo, "audit-ux-code.cjs", options.disablePkgFallback);
    displayCommand = "playbook audit-ux --json";
    if (!scriptPath) {
      unavailableReason = "Playbook audit-ux script is not installed in node_modules/@gripm/playbook.";
    } else {
      executable = process.execPath;
      args2 = [scriptPath, "--json"];
    }
  } else if (options.gate === "gate-qa") {
    const scriptPath = resolvePlaybookScript(resolvedRepo, "gate-qa.mjs", options.disablePkgFallback);
    displayCommand = `playbook gate-qa ${safeId}`;
    if (!scriptPath) {
      unavailableReason = "Playbook gate-qa script is not installed in node_modules/@gripm/playbook.";
    } else {
      executable = process.execPath;
      args2 = [scriptPath, safeId];
    }
  }
  const startedAt = Date.now();
  let run;
  if (unavailableReason) {
    run = {
      gate: options.gate,
      status: "unavailable",
      exitCode: null,
      ranAt: (/* @__PURE__ */ new Date()).toISOString(),
      durationMs: 0,
      command: displayCommand,
      summary: unavailableReason,
      structured: null,
      rawOutput: "",
      truncated: false
    };
  } else {
    const execResult = await spawnCommandBounded(executable, args2, resolvedRepo, timeoutMs);
    const durationMs = Date.now() - startedAt;
    const structured = tryParseJsonObject(execResult.stdout);
    const rawCombined = [execResult.stdout.trim(), execResult.stderr.trim()].filter(Boolean).join("\n");
    const rawOutput = Buffer.byteLength(rawCombined, "utf8") > MAX_RAW_OUTPUT_BYTES ? Buffer.from(rawCombined, "utf8").subarray(0, MAX_RAW_OUTPUT_BYTES).toString("utf8") : rawCombined;
    const status = execResult.timedOut || execResult.exitCode === null ? "error" : execResult.exitCode === 0 ? "pass" : "fail";
    run = {
      gate: options.gate,
      status,
      exitCode: execResult.exitCode,
      ranAt: (/* @__PURE__ */ new Date()).toISOString(),
      durationMs,
      command: displayCommand,
      summary: buildGateSummary(options.gate, status, execResult.exitCode, structured, execResult.timedOut),
      structured,
      rawOutput,
      truncated: execResult.truncated || rawOutput.length < rawCombined.length
    };
  }
  const existing = readCachedEvidence(resolvedRepo, safeId);
  const mergedGates = {
    ...existing?.gates || {},
    [options.gate]: run
  };
  writeCachedEvidence(resolvedRepo, safeId, mergedGates, existing?.acChecks);
  const evidence = getTaskEvidence(resolvedRepo, safeId, options.claimedBy ?? null);
  return { run, evidence };
}
var ALLOWED_EVIDENCE_GATES, SAFE_TASK_ID_PATTERN, MAX_RAW_OUTPUT_BYTES, VERIFY_CMD_TIMEOUT_MS, PLAYBOOK_GATE_TIMEOUT_MS, EvidenceValidationError;
var init_evidenceService = __esm({
  "server/services/evidenceService.ts"() {
    "use strict";
    init_atomicWrite();
    init_gatekeeperSecurity();
    init_registry();
    init_evidenceGitHelpers();
    init_evidenceGitHelpers();
    ALLOWED_EVIDENCE_GATES = [
      "verifyCommand",
      "gate-qa",
      "audit-ux",
      "check-loc"
    ];
    SAFE_TASK_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
    MAX_RAW_OUTPUT_BYTES = 16 * 1024;
    VERIFY_CMD_TIMEOUT_MS = 15e3;
    PLAYBOOK_GATE_TIMEOUT_MS = 25e3;
    EvidenceValidationError = class extends Error {
      statusCode = 400;
      constructor(message) {
        super(message);
        this.name = "EvidenceValidationError";
      }
    };
  }
});

// server/services/reviewService.ts
function isReviewDecision(value) {
  return value === "approve" || value === "request_changes";
}
function normalizeFailedAcIndices(raw) {
  if (raw === void 0 || raw === null) return void 0;
  if (!Array.isArray(raw)) {
    throw new ReviewValidationError("Parameter 'failedAcIndices' must be an array of positive integers.", 400);
  }
  const normalized = [];
  for (const item of raw) {
    const num = Number(item);
    if (!Number.isInteger(num) || num < 1) {
      throw new ReviewValidationError(
        `Invalid AC index '${item}' in 'failedAcIndices': expected positive integers (1-indexed).`,
        400
      );
    }
    normalized.push(num);
  }
  const unique = Array.from(new Set(normalized)).sort((a, b) => a - b);
  return unique.length > 0 ? unique : void 0;
}
function submitTaskReview(project, taskId, input) {
  const cleanTaskId = typeof taskId === "string" ? taskId.trim() : "";
  if (!cleanTaskId) {
    throw new ReviewValidationError("Parameter 'taskId' is required and must be a non-empty string.", 400);
  }
  if (!isReviewDecision(input?.decision)) {
    throw new ReviewValidationError(
      "Invalid or missing 'decision'. Expected 'approve' or 'request_changes'.",
      400
    );
  }
  const comment = typeof input.comment === "string" ? input.comment.trim() : "";
  if (input.decision === "request_changes" && !comment) {
    throw new ReviewValidationError(
      "A non-empty 'comment' is required when requesting changes.",
      400
    );
  }
  const reviewer = typeof input.reviewer === "string" && input.reviewer.trim() ? input.reviewer.trim() : void 0;
  const failedAcIndices = normalizeFailedAcIndices(input.failedAcIndices);
  const lookup = BacklogService.getTask(project, cleanTaskId);
  if (!lookup?.found || !lookup.task) {
    throw new ReviewValidationError(`Task '${cleanTaskId}' not found.`, 404);
  }
  const currentStatus = normalizeStatus(lookup.task.status);
  if (currentStatus !== "review") {
    throw new ReviewValidationError(
      `Task '${lookup.task.code || lookup.task.id}' is in '${currentStatus}' status. Only tasks in 'review' can be approved or sent back for changes.`,
      400
    );
  }
  const targetStatus = input.decision === "approve" ? "ready" : "doing";
  const entry = {
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    decision: input.decision,
    comment,
    ...reviewer ? { reviewer } : {},
    ...failedAcIndices ? { failedAcIndices } : {}
  };
  const expectedMtime = typeof input.expectedMtime === "number" ? input.expectedMtime : void 0;
  const force = Boolean(input.force);
  const updateRes = BacklogService.updateTask(
    project,
    cleanTaskId,
    {
      status: targetStatus,
      appendReviewFeedback: entry
    },
    {
      expectedMtime,
      force,
      actorId: reviewer || "human:reviewer"
    }
  );
  return {
    ok: true,
    task: updateRes.updatedTask,
    entry,
    ...updateRes.warning ? { warning: updateRes.warning } : {}
  };
}
var ReviewValidationError;
var init_reviewService = __esm({
  "server/services/reviewService.ts"() {
    "use strict";
    init_backlogMdParser();
    init_backlogService();
    ReviewValidationError = class extends Error {
      statusCode;
      constructor(message, statusCode = 400) {
        super(message);
        this.name = "ReviewValidationError";
        this.statusCode = statusCode;
      }
    };
  }
});

// server/services/acCheckValidator.ts
import fs34 from "node:fs";
import path37 from "node:path";
function readPackageScripts(repoPath) {
  const pkgPath = path37.join(repoPath, "package.json");
  if (!fs34.existsSync(pkgPath)) return null;
  try {
    const parsed = JSON.parse(fs34.readFileSync(pkgPath, "utf8"));
    if (parsed && typeof parsed.scripts === "object" && parsed.scripts !== null) {
      return parsed.scripts;
    }
    return {};
  } catch {
    return null;
  }
}
function validateAcCheck(spec, repoPath) {
  if (!spec || typeof spec !== "object") {
    return { valid: false, reason: "Missing declarative check specification." };
  }
  if (!ALLOWED_KINDS.includes(spec.kind)) {
    return {
      valid: false,
      reason: `Unsupported check kind '${String(spec.kind)}'. Allowed: ${ALLOWED_KINDS.join(", ")}.`
    };
  }
  if (typeof spec.target !== "string" || !spec.target.trim()) {
    return { valid: false, reason: "Check target must be a non-empty string." };
  }
  const target = spec.target.trim();
  if (SHELL_METACHARS_RE.test(target)) {
    return {
      valid: false,
      reason: "Check target contains forbidden shell metacharacters."
    };
  }
  if (WHITESPACE_RE.test(target)) {
    return {
      valid: false,
      reason: "Check target must not contain whitespace."
    };
  }
  if (target.includes("..")) {
    return {
      valid: false,
      reason: "Check target must not contain '..' path traversal sequences."
    };
  }
  if (path37.isAbsolute(target) || target.startsWith("/") || target.startsWith("\\") || /^[a-zA-Z]:[/\\]/.test(target)) {
    return {
      valid: false,
      reason: "Check target must not be an absolute path."
    };
  }
  const resolvedRepo = path37.resolve(repoPath);
  if (spec.kind === "script") {
    if (!SCRIPT_NAME_RE.test(target)) {
      return {
        valid: false,
        reason: `Invalid npm script name '${target}'.`
      };
    }
    const scripts = readPackageScripts(resolvedRepo);
    if (!scripts || !Object.prototype.hasOwnProperty.call(scripts, target)) {
      return {
        valid: false,
        reason: `Script '${target}' is not defined in package.json.`
      };
    }
    const cmd = target === "test" ? "npm test" : `npm run ${target}`;
    const gatekeeper = validateVerifyCommand(cmd, resolvedRepo);
    if (!gatekeeper.valid) {
      return {
        valid: false,
        reason: gatekeeper.reason || `Script '${target}' rejected by SEC-01 validator.`
      };
    }
    const npmBin = process.platform === "win32" ? "npm.cmd" : "npm";
    const args3 = target === "test" ? ["test"] : ["run", target];
    return { valid: true, executable: npmBin, args: args3, displayCommand: cmd };
  }
  if (spec.kind === "rule") {
    if (!RULE_ID_RE.test(target)) {
      return {
        valid: false,
        reason: `Invalid UX rule ID '${target}'. Expected uppercase format UX-NNN.`
      };
    }
    return { valid: true, displayCommand: `playbook audit-ux --json (rule:${target})` };
  }
  if (spec.kind === "gate") {
    if (!ALLOWED_GATES.has(target)) {
      return {
        valid: false,
        reason: `Unsupported gate '${target}'. Allowed gates: check-loc, qa.`
      };
    }
    return {
      valid: true,
      displayCommand: target === "check-loc" ? "playbook check-loc --json" : "playbook gate-qa"
    };
  }
  if (!TEST_PATH_RE.test(target)) {
    return {
      valid: false,
      reason: `Invalid relative test path '${target}'. Allowed extensions: .js, .mjs, .cjs, .ts.`
    };
  }
  const fullPath = path37.resolve(resolvedRepo, target);
  const rel = path37.relative(resolvedRepo, fullPath);
  if (rel.startsWith("..") || path37.isAbsolute(rel)) {
    return {
      valid: false,
      reason: `Test path '${target}' escapes the repository root.`
    };
  }
  if (!fs34.existsSync(fullPath)) {
    return {
      valid: false,
      reason: `Test file '${target}' does not exist in repository.`
    };
  }
  try {
    const stat = fs34.statSync(fullPath);
    if (!stat.isFile()) {
      return {
        valid: false,
        reason: `Test path '${target}' is not a regular file.`
      };
    }
    const realRepo = fs34.realpathSync(resolvedRepo);
    const realTarget = fs34.realpathSync(fullPath);
    const realRel = path37.relative(realRepo, realTarget);
    if (realRel.startsWith("..") || path37.isAbsolute(realRel)) {
      return {
        valid: false,
        reason: `Test file '${target}' resolves outside the repository root.`
      };
    }
  } catch {
    return {
      valid: false,
      reason: `Cannot inspect test file '${target}'.`
    };
  }
  const args2 = target.endsWith(".ts") ? ["--experimental-strip-types", target] : [target];
  return {
    valid: true,
    executable: process.execPath,
    args: args2,
    displayCommand: `node ${args2.join(" ")}`
  };
}
var ALLOWED_KINDS, ALLOWED_GATES, SHELL_METACHARS_RE, WHITESPACE_RE, SCRIPT_NAME_RE, RULE_ID_RE, TEST_PATH_RE;
var init_acCheckValidator = __esm({
  "server/services/acCheckValidator.ts"() {
    "use strict";
    init_gatekeeperSecurity();
    ALLOWED_KINDS = ["script", "rule", "gate", "test"];
    ALLOWED_GATES = /* @__PURE__ */ new Set(["check-loc", "qa"]);
    SHELL_METACHARS_RE = /[|&;`$()<>\n\r'"]/;
    WHITESPACE_RE = /\s/;
    SCRIPT_NAME_RE = /^[a-zA-Z0-9:_\-.]+$/;
    RULE_ID_RE = /^UX-\d{3}$/;
    TEST_PATH_RE = /^[a-zA-Z0-9_\-./]+\.(js|mjs|cjs|ts)$/;
  }
});

// server/services/acCheckRunner.ts
import path38 from "node:path";
function capOutput(raw) {
  if (!raw) return { text: "", truncated: false };
  if (Buffer.byteLength(raw, "utf8") > MAX_RAW_OUTPUT_BYTES) {
    return {
      text: Buffer.from(raw, "utf8").subarray(0, MAX_RAW_OUTPUT_BYTES).toString("utf8"),
      truncated: true
    };
  }
  return { text: raw, truncated: false };
}
function extractUxFindings(structured) {
  if (!structured) return [];
  const list = Array.isArray(structured.findings) ? structured.findings : Array.isArray(structured.items) ? structured.items : Array.isArray(structured.violations) ? structured.violations : [];
  return list.filter((item) => Boolean(item && typeof item === "object"));
}
function matchesRuleId(finding, ruleId) {
  const candidates = [finding.ruleId, finding.rule, finding.id, finding.code];
  return candidates.some((c7) => typeof c7 === "string" && c7.trim().toUpperCase() === ruleId);
}
async function runAcCheck(project, taskId, acIndex, options = {}) {
  const safeId = assertSafeTaskId(taskId);
  if (!Number.isInteger(acIndex) || acIndex < 1) {
    throw new AcCheckValidationError(
      `Invalid acIndex '${String(acIndex)}'. Must be a positive 1-indexed integer.`,
      400
    );
  }
  if (!project.repoPath) {
    throw new AcCheckValidationError("Project has no repository path configured.", 400);
  }
  const resolvedRepo = path38.resolve(project.repoPath);
  let task;
  try {
    const lookup = BacklogService.getTask(project, safeId);
    task = lookup?.found ? lookup.task : null;
  } catch {
    task = null;
  }
  if (!task) {
    throw new AcCheckValidationError(`Task '${safeId}' not found.`, 404);
  }
  const acList = task.acceptanceCriteriaList || task.acceptanceCriteria || [];
  const ac = acList.find((item) => item.index === acIndex);
  if (!ac) {
    throw new AcCheckValidationError(`Acceptance criterion #${acIndex} not found on task '${safeId}'.`, 400);
  }
  if (!ac.check) {
    throw new AcCheckValidationError(
      `Acceptance criterion #${acIndex} on task '${safeId}' has no declarative [check: ...] reference.`,
      400
    );
  }
  const validation = validateAcCheck(ac.check, resolvedRepo);
  if (!validation.valid) {
    const reason = validation.reason || "Disallowed check specification.";
    const rejectedRun = {
      acIndex,
      check: ac.check,
      status: "error",
      exitCode: null,
      ranAt: (/* @__PURE__ */ new Date()).toISOString(),
      durationMs: 0,
      command: ac.check.raw || `${ac.check.kind}:${ac.check.target}`,
      summary: `[SEC-01] Check rejected: ${reason}`,
      rawOutput: "",
      truncated: false,
      valid: false,
      rejected: true,
      reason
    };
    throw new AcCheckValidationError(rejectedRun.summary, 400, {
      rejected: true,
      run: rejectedRun
    });
  }
  const timeoutMs = options.timeoutMs ?? AC_CHECK_TIMEOUT_MS;
  const claimedBy = typeof task.claimedBy === "string" && task.claimedBy.trim() ? task.claimedBy.trim() : null;
  const startedAt = Date.now();
  let run;
  if (ac.check.kind === "gate") {
    const gateName = ac.check.target === "check-loc" ? "check-loc" : "gate-qa";
    const gateOutcome = await runEvidenceGate(resolvedRepo, safeId, {
      gate: gateName,
      claimedBy,
      timeoutMs,
      disablePkgFallback: options.disablePkgFallback
    });
    run = {
      acIndex,
      check: ac.check,
      status: gateOutcome.run.status,
      exitCode: gateOutcome.run.exitCode,
      ranAt: gateOutcome.run.ranAt,
      durationMs: gateOutcome.run.durationMs,
      command: gateOutcome.run.command,
      summary: gateOutcome.run.summary,
      rawOutput: gateOutcome.run.rawOutput,
      truncated: gateOutcome.run.truncated,
      valid: true
    };
  } else if (ac.check.kind === "rule") {
    const scriptPath = resolvePlaybookScript(resolvedRepo, "audit-ux-code.cjs", options.disablePkgFallback);
    const displayCommand = validation.displayCommand || `playbook audit-ux --json (rule:${ac.check.target})`;
    if (!scriptPath) {
      run = {
        acIndex,
        check: ac.check,
        status: "unavailable",
        exitCode: null,
        ranAt: (/* @__PURE__ */ new Date()).toISOString(),
        durationMs: 0,
        command: displayCommand,
        summary: "Playbook audit-ux script is not installed in node_modules/@gripm/playbook.",
        rawOutput: "",
        truncated: false,
        valid: true
      };
    } else {
      const execResult = await spawnCommandBounded(
        process.execPath,
        [scriptPath, "--json"],
        resolvedRepo,
        timeoutMs
      );
      const durationMs = Date.now() - startedAt;
      const structured = tryParseJsonObject(execResult.stdout);
      if (execResult.timedOut) {
        run = {
          acIndex,
          check: ac.check,
          status: "error",
          exitCode: execResult.exitCode,
          ranAt: (/* @__PURE__ */ new Date()).toISOString(),
          durationMs,
          command: displayCommand,
          summary: `Rule ${ac.check.target} timed out before completing.`,
          rawOutput: capOutput([execResult.stdout.trim(), execResult.stderr.trim()].filter(Boolean).join("\n")).text,
          truncated: execResult.truncated,
          valid: true
        };
      } else if (structured) {
        const allFindings = extractUxFindings(structured);
        const matching = allFindings.filter((f) => matchesRuleId(f, ac.check.target));
        const status = matching.length === 0 ? "pass" : "fail";
        const exitCode = matching.length === 0 ? 0 : 1;
        const formatted = matching.length > 0 ? JSON.stringify(matching, null, 2) : `0 findings for ${ac.check.target} (${allFindings.length} total findings scanned).`;
        const capped = capOutput(formatted);
        run = {
          acIndex,
          check: ac.check,
          status,
          exitCode,
          ranAt: (/* @__PURE__ */ new Date()).toISOString(),
          durationMs,
          command: displayCommand,
          summary: `Rule ${ac.check.target}: ${matching.length} finding(s) detected.`,
          rawOutput: capped.text,
          truncated: execResult.truncated || capped.truncated,
          valid: true
        };
      } else {
        const combined = [execResult.stdout.trim(), execResult.stderr.trim()].filter(Boolean).join("\n");
        const capped = capOutput(combined);
        run = {
          acIndex,
          check: ac.check,
          status: "error",
          exitCode: execResult.exitCode,
          ranAt: (/* @__PURE__ */ new Date()).toISOString(),
          durationMs,
          command: displayCommand,
          summary: `Rule ${ac.check.target}: audit-ux did not return valid JSON output.`,
          rawOutput: capped.text,
          truncated: execResult.truncated || capped.truncated,
          valid: true
        };
      }
    }
  } else {
    const execResult = await spawnCommandBounded(
      validation.executable,
      validation.args,
      resolvedRepo,
      timeoutMs
    );
    const durationMs = Date.now() - startedAt;
    const combined = [execResult.stdout.trim(), execResult.stderr.trim()].filter(Boolean).join("\n");
    const capped = capOutput(combined);
    const status = execResult.timedOut || execResult.exitCode === null ? "error" : execResult.exitCode === 0 ? "pass" : "fail";
    const summary = execResult.timedOut ? `${ac.check.kind}:${ac.check.target} timed out before completing.` : status === "pass" ? `${ac.check.kind}:${ac.check.target} passed (exit code 0).` : `${ac.check.kind}:${ac.check.target} failed (exit code ${execResult.exitCode ?? "unknown"}).`;
    run = {
      acIndex,
      check: ac.check,
      status,
      exitCode: execResult.exitCode,
      ranAt: (/* @__PURE__ */ new Date()).toISOString(),
      durationMs,
      command: validation.displayCommand || `${ac.check.kind}:${ac.check.target}`,
      summary,
      rawOutput: capped.text,
      truncated: execResult.truncated || capped.truncated,
      valid: true
    };
  }
  const existing = readCachedEvidence(resolvedRepo, safeId);
  const mergedAcChecks = {
    ...existing?.acChecks || {},
    [acIndex]: run
  };
  writeCachedEvidence(resolvedRepo, safeId, existing?.gates || {}, mergedAcChecks);
  let acChecked = Boolean(ac.checked);
  if (options.autoCheck === true && run.status === "pass" && run.exitCode === 0) {
    if (!ac.checked) {
      BacklogService.updateTask(project, safeId, { toggleAcIndex: acIndex });
    }
    acChecked = true;
  }
  const evidence = getTaskEvidence(resolvedRepo, safeId, claimedBy);
  return { run, evidence, acChecked };
}
var AC_CHECK_TIMEOUT_MS, AcCheckValidationError;
var init_acCheckRunner = __esm({
  "server/services/acCheckRunner.ts"() {
    "use strict";
    init_backlogService();
    init_evidenceService();
    init_acCheckValidator();
    init_acCheckValidator();
    AC_CHECK_TIMEOUT_MS = 2e4;
    AcCheckValidationError = class extends Error {
      statusCode;
      valid = false;
      rejected;
      run;
      constructor(message, statusCode = 400, options) {
        super(message);
        this.name = "AcCheckValidationError";
        this.statusCode = statusCode;
        this.rejected = options?.rejected ?? false;
        this.run = options?.run;
      }
    };
  }
});

// server/routes/evidence.ts
import path39 from "node:path";
function resolveTaskContext(taskId, explicitProjectId, activeProject, registry) {
  const projects = registry?.projects || [];
  const candidateProjects = explicitProjectId ? projects.filter((p) => p.id === explicitProjectId) : [
    activeProject,
    ...projects.filter((p) => !activeProject || p.id !== activeProject.id)
  ].filter(Boolean);
  for (const project of candidateProjects) {
    if (!project.repoPath) continue;
    try {
      const lookup = BacklogService.getTask(project, taskId);
      const task = lookup?.found ? lookup.task : null;
      if (task) {
        const claimedBy = typeof task.claimedBy === "string" && task.claimedBy.trim() ? task.claimedBy.trim() : typeof task._raw?.claimedBy === "string" && task._raw.claimedBy.trim() ? task._raw.claimedBy.trim() : null;
        return {
          project,
          repoPath: path39.resolve(project.repoPath),
          claimedBy
        };
      }
    } catch {
    }
  }
  const fallbackProject = candidateProjects[0] || activeProject || projects[0] || null;
  if (fallbackProject?.repoPath) {
    return {
      project: fallbackProject,
      repoPath: path39.resolve(fallbackProject.repoPath),
      claimedBy: null
    };
  }
  const envRepo = process.env.GRIPM_TARGET_REPO;
  if (envRepo) {
    return {
      project: {
        id: explicitProjectId || "default",
        name: "Default Project",
        codePrefix: "DEV",
        repoPath: path39.resolve(envRepo),
        storageType: "markdown",
        backlogDir: "backlog",
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      },
      repoPath: path39.resolve(envRepo),
      claimedBy: null
    };
  }
  return null;
}
async function handleEvidenceRoutes(req, res, pathname, activeProject, registry) {
  const method = (req.method || "GET").toUpperCase();
  const urlObj = new URL(req.url || pathname, "http://localhost");
  const getMatch = pathname.match(GET_EVIDENCE_RE);
  if (getMatch) {
    if (method !== "GET") {
      sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
      return true;
    }
    const taskId = decodeURIComponent(getMatch[1]);
    const projectId = urlObj.searchParams.get("projectId");
    const ctx = resolveTaskContext(taskId, projectId, activeProject, registry);
    if (!ctx) {
      sendJson(res, 404, { ok: false, error: "No active project repository found" });
      return true;
    }
    try {
      const evidence = getTaskEvidence(ctx.repoPath, taskId, ctx.claimedBy);
      sendJson(res, 200, { ok: true, evidence });
      return true;
    } catch (err) {
      if (err instanceof EvidenceValidationError) {
        sendJson(res, err.statusCode, { ok: false, error: err.message });
        return true;
      }
      const message = err instanceof Error ? err.message : "Failed to collect task evidence";
      sendJson(res, 500, { ok: false, error: message });
      return true;
    }
  }
  const runMatch = pathname.match(RUN_EVIDENCE_RE);
  if (runMatch) {
    if (method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
      return true;
    }
    const taskId = decodeURIComponent(runMatch[1]);
    let body = {};
    try {
      body = await getBody(req, res) || {};
    } catch (bodyErr) {
      if (bodyErr?.statusCode === 413) return true;
      sendJson(res, 400, { ok: false, error: "Invalid JSON request body" });
      return true;
    }
    if (!isEvidenceGateName(body.gate)) {
      sendJson(res, 400, {
        ok: false,
        error: "Invalid or missing 'gate'. Expected one of: verifyCommand, gate-qa, audit-ux, check-loc."
      });
      return true;
    }
    const projectId = typeof body.projectId === "string" ? body.projectId : urlObj.searchParams.get("projectId");
    const ctx = resolveTaskContext(taskId, projectId, activeProject, registry);
    if (!ctx) {
      sendJson(res, 404, { ok: false, error: "No active project repository found" });
      return true;
    }
    try {
      const verifyCommand = typeof body.verifyCommand === "string" ? body.verifyCommand : void 0;
      const result = await runEvidenceGate(ctx.repoPath, taskId, {
        gate: body.gate,
        verifyCommand,
        claimedBy: ctx.claimedBy
      });
      sendJson(res, 200, { ok: true, run: result.run, evidence: result.evidence });
      return true;
    } catch (err) {
      if (err instanceof EvidenceValidationError) {
        sendJson(res, err.statusCode, { ok: false, error: err.message });
        return true;
      }
      const message = err instanceof Error ? err.message : "Failed to execute evidence gate";
      sendJson(res, 500, { ok: false, error: message });
      return true;
    }
  }
  const acCheckMatch = pathname.match(RUN_AC_CHECK_RE);
  if (acCheckMatch) {
    if (method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
      return true;
    }
    const taskId = decodeURIComponent(acCheckMatch[1]);
    const acIndex = Number.parseInt(acCheckMatch[2], 10);
    let body = {};
    try {
      body = await getBody(req, res) || {};
    } catch (bodyErr) {
      if (bodyErr?.statusCode === 413) return true;
      sendJson(res, 400, { ok: false, error: "Invalid JSON request body" });
      return true;
    }
    const projectId = typeof body.projectId === "string" ? body.projectId : urlObj.searchParams.get("projectId");
    const ctx = resolveTaskContext(taskId, projectId, activeProject, registry);
    if (!ctx) {
      sendJson(res, 404, { ok: false, error: "No active project repository found" });
      return true;
    }
    try {
      const autoCheck = body.autoCheck === true;
      const result = await runAcCheck(ctx.project, taskId, acIndex, { autoCheck });
      if (autoCheck && result.acChecked) {
        broadcastSse("backlog_changed", {
          projectId: ctx.project.id,
          taskId,
          action: "ac_check_passed",
          acIndex
        });
      }
      sendJson(res, 200, { ok: true, data: result });
      return true;
    } catch (err) {
      if (err instanceof AcCheckValidationError) {
        sendJson(res, err.statusCode, {
          ok: false,
          valid: false,
          rejected: err.rejected,
          error: err.message,
          ...err.run ? { run: err.run } : {}
        });
        return true;
      }
      if (err instanceof EvidenceValidationError) {
        sendJson(res, err.statusCode, { ok: false, error: err.message });
        return true;
      }
      const message = err instanceof Error ? err.message : "Failed to execute AC check";
      sendJson(res, 500, { ok: false, error: message });
      return true;
    }
  }
  const reviewMatch = pathname.match(REVIEW_TASK_RE);
  if (reviewMatch) {
    if (method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
      return true;
    }
    const taskId = decodeURIComponent(reviewMatch[1]);
    let body = {};
    try {
      body = await getBody(req, res) || {};
    } catch (bodyErr) {
      if (bodyErr?.statusCode === 413) return true;
      sendJson(res, 400, { ok: false, error: "Invalid JSON request body" });
      return true;
    }
    const projectId = typeof body.projectId === "string" ? body.projectId : urlObj.searchParams.get("projectId");
    const ctx = resolveTaskContext(taskId, projectId, activeProject, registry);
    if (!ctx) {
      sendJson(res, 404, { ok: false, error: "No active project repository found" });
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
      broadcastSse("backlog_changed", {
        projectId: ctx.project.id,
        taskId,
        action: "task_reviewed",
        decision: result.entry.decision,
        status: result.task?.status
      });
      sendJson(res, 200, result);
      return true;
    } catch (err) {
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
      const message = err instanceof Error ? err.message : "Failed to submit task review";
      if (message.includes("[MCP Gatekeeper")) {
        sendJson(res, 400, { ok: false, gatekeeperBlocked: true, error: message });
        return true;
      }
      sendJson(res, 500, { ok: false, error: message });
      return true;
    }
  }
  return false;
}
var GET_EVIDENCE_RE, RUN_EVIDENCE_RE, RUN_AC_CHECK_RE, REVIEW_TASK_RE;
var init_evidence = __esm({
  "server/routes/evidence.ts"() {
    "use strict";
    init_security();
    init_backlogService();
    init_sseManager();
    init_evidenceService();
    init_reviewService();
    init_acCheckRunner();
    GET_EVIDENCE_RE = /^\/api\/tasks\/([^/]+)\/evidence$/;
    RUN_EVIDENCE_RE = /^\/api\/tasks\/([^/]+)\/evidence\/run$/;
    RUN_AC_CHECK_RE = /^\/api\/tasks\/([^/]+)\/ac\/(\d+)\/run$/;
    REVIEW_TASK_RE = /^\/api\/tasks\/([^/]+)\/review$/;
  }
});

// server/services/productContextService.ts
import fs35 from "node:fs";
import path40 from "node:path";
function assertContainedPath(repoRoot, targetPath) {
  const resolvedRoot = path40.resolve(repoRoot);
  const resolvedTarget = path40.resolve(targetPath);
  const rel = path40.relative(resolvedRoot, resolvedTarget);
  if (rel.startsWith("..") || path40.isAbsolute(rel)) {
    throw new ProductContextError("Resolved product context path escapes repository root.", 400);
  }
  return resolvedTarget;
}
function isSafeContainedFile(repoRoot, targetPath) {
  try {
    const resolvedRoot = fs35.realpathSync(path40.resolve(repoRoot));
    const resolvedTarget = fs35.realpathSync(path40.resolve(targetPath));
    const rel = path40.relative(resolvedRoot, resolvedTarget);
    if (rel.startsWith("..") || path40.isAbsolute(rel)) return false;
    const stat = fs35.statSync(resolvedTarget);
    return stat.isFile();
  } catch {
    return false;
  }
}
function extractTitle(content, fallbackName) {
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    const match = /^#\s+(.+?)\s*$/.exec(line.trim());
    if (match) return match[1].trim();
  }
  return fallbackName.replace(/\.md$/i, "");
}
function extractHeadings(content) {
  const headings = [];
  const lines = content.split(/\r?\n/);
  let inCodeBlock = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("```")) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;
    const match = /^#{2,3}\s+(.+?)\s*$/.exec(trimmed);
    if (match) {
      headings.push(match[1].trim());
      if (headings.length >= 24) break;
    }
  }
  return headings;
}
function extractSummary(content) {
  const lines = content.split(/\r?\n/);
  let inFrontmatter = false;
  let inCodeBlock = false;
  const paragraphLines = [];
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (i === 0 && trimmed === "---") {
      inFrontmatter = true;
      continue;
    }
    if (inFrontmatter) {
      if (trimmed === "---") inFrontmatter = false;
      continue;
    }
    if (trimmed.startsWith("```")) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;
    if (!trimmed) {
      if (paragraphLines.length > 0) break;
      continue;
    }
    if (trimmed.startsWith("#") || trimmed.startsWith("---") || trimmed.startsWith("|") || trimmed.startsWith("<!--")) {
      if (paragraphLines.length > 0) break;
      continue;
    }
    paragraphLines.push(trimmed.replace(/^>\s*/, ""));
    if (paragraphLines.join(" ").length >= 220) break;
  }
  const summary = paragraphLines.join(" ").trim();
  return summary.length > 240 ? `${summary.slice(0, 237)}...` : summary;
}
function extractAdrStatus(content) {
  const match = /^\s*(?:\*\*)?(?:status|estado)(?:\*\*)?\s*:\s*(?:\*\*)?([^\r\n*]+?)(?:\*\*)?\s*$/im.exec(content);
  if (match) return match[1].trim();
  const headingMatch = /^##\s+(?:Status|Estado)\s*$\r?\n+([^\r\n#]+)/im.exec(content);
  if (headingMatch) return headingMatch[1].trim();
  return void 0;
}
function readContextDoc(repoRoot, absPath, kind, includeContent) {
  if (!isSafeContainedFile(repoRoot, absPath)) return null;
  const stat = fs35.statSync(absPath);
  const rawBuffer = fs35.readFileSync(absPath);
  const truncated = rawBuffer.byteLength > MAX_DOC_BYTES;
  const content = (truncated ? rawBuffer.subarray(0, MAX_DOC_BYTES) : rawBuffer).toString("utf8");
  const relativePath = path40.relative(path40.resolve(repoRoot), path40.resolve(absPath)).replace(/\\/g, "/");
  const baseName = path40.basename(absPath);
  const lineCount = content.length === 0 ? 0 : content.split(/\r?\n/).length;
  return {
    id: `${kind}:${relativePath}`,
    kind,
    title: extractTitle(content, baseName),
    relativePath,
    summary: extractSummary(content),
    headings: extractHeadings(content),
    ...kind === "adr" ? { status: extractAdrStatus(content) } : {},
    lineCount,
    updatedAt: stat.mtime.toISOString(),
    truncated,
    ...includeContent ? { content } : {}
  };
}
function listMarkdownFiles(repoRoot, relativeDir, ignoreSet) {
  const dirPath = assertContainedPath(repoRoot, path40.join(repoRoot, relativeDir));
  if (!fs35.existsSync(dirPath)) return [];
  try {
    if (!fs35.statSync(dirPath).isDirectory()) return [];
    const entries = fs35.readdirSync(dirPath, { withFileTypes: true });
    return entries.filter((entry) => {
      if (!entry.isFile() && !entry.isSymbolicLink()) return false;
      if (!entry.name.toLowerCase().endsWith(".md")) return false;
      if (ignoreSet && ignoreSet.has(entry.name.toLowerCase())) return false;
      return true;
    }).map((entry) => path40.join(dirPath, entry.name)).sort((a, b) => path40.basename(a).localeCompare(path40.basename(b)));
  } catch {
    return [];
  }
}
function matchesQuery(doc, normalizedQuery) {
  if (!normalizedQuery) return true;
  if (doc.title.toLowerCase().includes(normalizedQuery)) return true;
  if (doc.relativePath.toLowerCase().includes(normalizedQuery)) return true;
  if (doc.summary.toLowerCase().includes(normalizedQuery)) return true;
  if (doc.headings.some((h) => h.toLowerCase().includes(normalizedQuery))) return true;
  if (doc.content && doc.content.toLowerCase().includes(normalizedQuery)) return true;
  return false;
}
function getProductContext(repoPath, options = {}) {
  const resolvedRoot = path40.resolve(repoPath);
  const section = options.section || "all";
  const includeContent = options.includeContent !== false;
  const normalizedQuery = (options.query || "").trim().toLowerCase();
  const projectName = (options.projectName || path40.basename(resolvedRoot) || "Project").trim();
  let domainDoc = null;
  if (section === "all" || section === "domain") {
    const domainCandidates = [
      path40.join(resolvedRoot, "DOMAIN.md"),
      path40.join(resolvedRoot, "docs", "DOMAIN.md")
    ];
    for (const candidate of domainCandidates) {
      if (fs35.existsSync(candidate)) {
        const parsed = readContextDoc(resolvedRoot, candidate, "domain", includeContent);
        if (parsed && matchesQuery(parsed, normalizedQuery)) {
          domainDoc = parsed;
        }
        break;
      }
    }
  }
  const invariants = [];
  if (section === "all" || section === "invariants") {
    const invariantCandidates = [
      path40.join(resolvedRoot, "INVARIANTS.md"),
      path40.join(resolvedRoot, "docs", "INVARIANTS.md"),
      ...listMarkdownFiles(resolvedRoot, path40.join(".agents", "rules"))
    ];
    const seen = /* @__PURE__ */ new Set();
    for (const filePath of invariantCandidates) {
      if (!fs35.existsSync(filePath)) continue;
      const key = path40.resolve(filePath);
      if (seen.has(key)) continue;
      seen.add(key);
      const doc = readContextDoc(resolvedRoot, filePath, "invariant", includeContent);
      if (doc && matchesQuery(doc, normalizedQuery)) {
        invariants.push(doc);
      }
    }
  }
  const adrs = [];
  if (section === "all" || section === "adrs") {
    const adrCandidates = [
      ...listMarkdownFiles(resolvedRoot, path40.join("docs", "adr"), IGNORED_ADR_BASENAMES),
      ...listMarkdownFiles(resolvedRoot, path40.join("backlog", "decisions"), IGNORED_ADR_BASENAMES)
    ];
    const seen = /* @__PURE__ */ new Set();
    for (const filePath of adrCandidates) {
      const key = path40.resolve(filePath);
      if (seen.has(key)) continue;
      seen.add(key);
      const doc = readContextDoc(resolvedRoot, filePath, "adr", includeContent);
      if (doc && matchesQuery(doc, normalizedQuery)) {
        adrs.push(doc);
      }
    }
  }
  const total = (domainDoc ? 1 : 0) + invariants.length + adrs.length;
  return {
    repoPath: resolvedRoot,
    projectName,
    domain: domainDoc,
    invariants,
    adrs,
    counts: {
      hasDomain: Boolean(domainDoc),
      invariants: invariants.length,
      adrs: adrs.length,
      total
    },
    collectedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function buildDomainMdTemplate(projectName) {
  const safeName = (projectName || "Project").trim();
  return [
    `# Domain Glossary - ${safeName}`,
    "",
    "Canonical business vocabulary, core entities, and non-negotiable invariants for humans and AI agents.",
    "Consult this document before naming new modules, API endpoints, database fields, or UI copy.",
    "",
    "## Core Concepts",
    "",
    "| Term | Canonical Meaning | Avoid / Synonyms |",
    "| :--- | :--- | :--- |",
    "| **Task** | Unit of work tracked in `backlog/tasks/` from `draft` to `done`. | Ticket, story (unless explicitly adopted) |",
    "| **Ready** | Verified deliverable certified by QA; waiting for release packaging. | Done, deployed |",
    "| **Done** | Verified deliverable physically deployed in production. | Merged, finished |",
    "",
    "## Critical User Flows",
    "",
    "1. **Flow 1:** Describe the primary happy path and its observable outcome.",
    "2. **Flow 2:** Describe the main recovery or edge-case path.",
    "",
    "## Business Invariants",
    "",
    "- **INV-01:** State an invariant that must never be violated across code or UI.",
    "- **INV-02:** State authorization, state-transition, or data-integrity boundaries.",
    ""
  ].join("\n");
}
function scaffoldDomainMd(repoPath, projectName) {
  const resolvedRoot = path40.resolve(repoPath);
  if (!fs35.existsSync(resolvedRoot) || !fs35.statSync(resolvedRoot).isDirectory()) {
    throw new ProductContextError(`Repository path does not exist: ${resolvedRoot}`, 404);
  }
  const targetPath = assertContainedPath(resolvedRoot, path40.join(resolvedRoot, "DOMAIN.md"));
  if (fs35.existsSync(targetPath)) {
    throw new ProductContextError("DOMAIN.md already exists in this repository.", 409);
  }
  const resolvedName = (projectName || path40.basename(resolvedRoot) || "Project").trim();
  const content = buildDomainMdTemplate(resolvedName);
  atomicWriteFileSync2(targetPath, content);
  const document = readContextDoc(resolvedRoot, targetPath, "domain", true);
  if (!document) {
    throw new ProductContextError("Failed to read newly created DOMAIN.md.", 500);
  }
  return {
    ok: true,
    createdPath: targetPath,
    relativePath: "DOMAIN.md",
    document
  };
}
var MAX_DOC_BYTES, IGNORED_ADR_BASENAMES, ProductContextError;
var init_productContextService = __esm({
  "server/services/productContextService.ts"() {
    "use strict";
    init_atomicWrite();
    MAX_DOC_BYTES = 128 * 1024;
    IGNORED_ADR_BASENAMES = /* @__PURE__ */ new Set(["readme.md", "0000-plantilla.md", "0000-template.md", "template.md"]);
    ProductContextError = class extends Error {
      statusCode;
      constructor(message, statusCode = 400) {
        super(message);
        this.name = "ProductContextError";
        this.statusCode = statusCode;
      }
    };
  }
});

// server/routes/productContext.ts
import path41 from "node:path";
function resolveContextProject(explicitProjectId, activeProject, registry) {
  const projects = registry?.projects || [];
  const chosen = explicitProjectId ? projects.find((p) => p.id === explicitProjectId) || null : activeProject || projects.find((p) => p.id === registry?.activeProjectId) || projects[0] || null;
  if (chosen?.repoPath) {
    return {
      repoPath: path41.resolve(chosen.repoPath),
      projectName: chosen.name || path41.basename(chosen.repoPath)
    };
  }
  const envRepo = process.env.GRIPM_TARGET_REPO;
  if (envRepo) {
    const resolved = path41.resolve(envRepo);
    return { repoPath: resolved, projectName: path41.basename(resolved) };
  }
  return null;
}
async function handleProductContextRoutes(req, res, pathname, activeProject, registry) {
  const method = (req.method || "GET").toUpperCase();
  const urlObj = new URL(req.url || pathname, "http://localhost");
  if (pathname === "/api/product-context") {
    if (method !== "GET") {
      sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
      return true;
    }
    const projectId = urlObj.searchParams.get("projectId");
    const resolved = resolveContextProject(projectId, activeProject, registry);
    if (!resolved) {
      sendJson(res, 404, { ok: false, error: "Active project repository not found." });
      return true;
    }
    const sectionParam = urlObj.searchParams.get("section");
    const section = sectionParam === "domain" || sectionParam === "invariants" || sectionParam === "adrs" ? sectionParam : "all";
    const query = urlObj.searchParams.get("query") || void 0;
    const includeContent = urlObj.searchParams.get("includeContent") !== "false";
    try {
      const data = getProductContext(resolved.repoPath, {
        section,
        query,
        includeContent,
        projectName: resolved.projectName
      });
      sendJson(res, 200, { ok: true, data });
    } catch (err) {
      const status = err instanceof ProductContextError ? err.statusCode : 500;
      sendJson(res, status, { ok: false, error: err?.message || "Failed to read product context." });
    }
    return true;
  }
  if (pathname === "/api/product-context/scaffold-domain") {
    if (method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
      return true;
    }
    let body = {};
    try {
      body = await getBody(req, res);
    } catch {
      return true;
    }
    const projectId = typeof body?.projectId === "string" ? body.projectId : urlObj.searchParams.get("projectId");
    const resolved = resolveContextProject(projectId, activeProject, registry);
    if (!resolved) {
      sendJson(res, 404, { ok: false, error: "Active project repository not found." });
      return true;
    }
    try {
      const projectName = typeof body?.projectName === "string" && body.projectName.trim() ? body.projectName.trim() : resolved.projectName;
      const result = scaffoldDomainMd(resolved.repoPath, projectName);
      sendJson(res, 201, result);
    } catch (err) {
      const status = err instanceof ProductContextError ? err.statusCode : 500;
      sendJson(res, status, { ok: false, error: err?.message || "Failed to scaffold DOMAIN.md." });
    }
    return true;
  }
  return false;
}
var init_productContext = __esm({
  "server/routes/productContext.ts"() {
    "use strict";
    init_security();
    init_productContextService();
  }
});

// server/services/githubBridgeService.ts
import path42 from "node:path";
import { execFileSync as execFileSync3 } from "node:child_process";
function defaultExecFile(cmd, args2, opts) {
  return execFileSync3(cmd, args2, {
    cwd: opts.cwd,
    encoding: "utf8",
    timeout: opts.timeout ?? CLI_TIMEOUT_MS,
    stdio: ["ignore", "pipe", "pipe"]
  });
}
function assertValidOwnerRepo(owner, repo) {
  if (!OWNER_REPO_SEGMENT_RE.test(owner) || !OWNER_REPO_SEGMENT_RE.test(repo)) {
    throw new GithubBridgeError(`Invalid GitHub repository slug '${owner}/${repo}'.`, 400);
  }
  return { owner, repo };
}
function parsePositiveInt(raw, label) {
  const num = Number.parseInt(raw, 10);
  if (!Number.isInteger(num) || num <= 0) {
    throw new GithubBridgeError(`Invalid GitHub ${label} number '${raw}'.`, 400);
  }
  return num;
}
function detectGithubRepoFromGit(repoPath, deps) {
  const run = deps?.execFile || defaultExecFile;
  try {
    const remoteUrl = run("git", ["remote", "get-url", "origin"], { cwd: repoPath, timeout: 3e3 }).trim();
    const httpsMatch = /^https?:\/\/(?:[^@]+@)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/i.exec(remoteUrl);
    if (httpsMatch) return `${httpsMatch[1]}/${httpsMatch[2]}`;
    const sshMatch = /^git@github\.com:([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?$/i.exec(remoteUrl);
    if (sshMatch) return `${sshMatch[1]}/${sshMatch[2]}`;
    return null;
  } catch {
    return null;
  }
}
function parseGithubRef(input, kind, fallbackRepo) {
  const trimmed = typeof input === "string" ? input.trim() : "";
  if (!trimmed) {
    throw new GithubBridgeError(`GitHub ${kind} reference is required.`, 400);
  }
  const urlRe = kind === "issue" ? FULL_ISSUE_URL_RE : FULL_PR_URL_RE;
  const urlMatch = urlRe.exec(trimmed);
  if (urlMatch) {
    const { owner, repo } = assertValidOwnerRepo(urlMatch[1], urlMatch[2]);
    const number = parsePositiveInt(urlMatch[3], kind);
    return { owner, repo, number, repoSlug: `${owner}/${repo}` };
  }
  const shortMatch = SHORT_REF_RE.exec(trimmed);
  if (shortMatch) {
    const { owner, repo } = assertValidOwnerRepo(shortMatch[1], shortMatch[2]);
    const number = parsePositiveInt(shortMatch[3], kind);
    return { owner, repo, number, repoSlug: `${owner}/${repo}` };
  }
  const numMatch = NUMBER_ONLY_RE.exec(trimmed);
  if (numMatch) {
    if (!fallbackRepo || !fallbackRepo.includes("/")) {
      throw new GithubBridgeError(
        `Numeric ${kind} reference '#${numMatch[1]}' requires a GitHub repository (owner/repo) or a git 'origin' remote pointing to github.com.`,
        400
      );
    }
    const [rawOwner, rawRepo] = fallbackRepo.split("/");
    const { owner, repo } = assertValidOwnerRepo(rawOwner, rawRepo);
    const number = parsePositiveInt(numMatch[1], kind);
    return { owner, repo, number, repoSlug: `${owner}/${repo}` };
  }
  throw new GithubBridgeError(
    `Unsupported GitHub ${kind} reference '${trimmed}'. Use a GitHub URL, 'owner/repo#123', or '#123'.`,
    400
  );
}
function detectGithubTransport(repoPath, deps) {
  const run = deps?.execFile || defaultExecFile;
  const env = deps?.env || process.env;
  const detectedRepo = detectGithubRepoFromGit(repoPath, deps);
  let ghAvailable = false;
  let ghAuthenticated = false;
  try {
    run("gh", ["--version"], { cwd: repoPath, timeout: 3e3 });
    ghAvailable = true;
    try {
      run("gh", ["auth", "status"], { cwd: repoPath, timeout: 4e3 });
      ghAuthenticated = true;
    } catch {
      ghAuthenticated = false;
    }
  } catch {
    ghAvailable = false;
  }
  const hasEnvToken = Boolean(env.GITHUB_TOKEN && env.GITHUB_TOKEN.trim().length > 0);
  let transport = "offline";
  if (ghAuthenticated) {
    transport = "gh";
  } else if (hasEnvToken) {
    transport = "token";
  }
  return {
    transport,
    canImport: transport !== "offline",
    canPublish: transport !== "offline",
    ghAvailable,
    ghAuthenticated,
    hasEnvToken,
    detectedRepo
  };
}
function formatGateStatusLabel(status) {
  if (status === "pass") return "PASS";
  if (status === "fail") return "FAIL";
  if (status === "error") return "ERROR";
  if (status === "unavailable") return "UNAVAILABLE";
  return "NOT RUN";
}
function buildPrEvidenceMarkdown(task, evidence) {
  const taskCode = task?.code || task?.id || evidence.taskId;
  const title = task?.title || taskCode;
  const status = task?.status || "unknown";
  const claimedBy = evidence.claimedBy || task?.claimedBy || "unassigned";
  const branch = evidence.git?.branch || "n/a";
  const lines = [
    `## Gripm Verification Evidence - ${taskCode}`,
    "",
    `**Task:** ${title}`,
    `**Status:** \`${status}\` | **Agent / Owner:** \`${claimedBy}\` | **Branch:** \`${branch}\``,
    ""
  ];
  const acList = Array.isArray(task?.acceptanceCriteriaList) ? task.acceptanceCriteriaList : [];
  if (acList.length > 0) {
    const passedCount = acList.filter((c7) => c7.checked).length;
    lines.push(`### Acceptance Criteria (${passedCount}/${acList.length})`);
    for (const ac of acList) {
      const box = ac.checked ? "[x]" : "[ ]";
      const checkTag = ac.check?.raw ? ` \`[check: ${ac.check.raw}]\`` : "";
      lines.push(`- ${box} ${ac.text}${checkTag}`);
    }
    lines.push("");
  }
  const gateNames = ["verifyCommand", "gate-qa", "audit-ux", "check-loc"];
  lines.push("### Verification Gates");
  lines.push("| Gate | Status | Exit | Summary |");
  lines.push("| :--- | :--- | :--- | :--- |");
  for (const gateName of gateNames) {
    const run = evidence.gates?.[gateName];
    const gateStatus = formatGateStatusLabel(run?.status);
    const exitCode = run && run.exitCode !== null && run.exitCode !== void 0 ? String(run.exitCode) : "-";
    const summary = (run?.summary || "Not executed yet").replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
    lines.push(`| \`${gateName}\` | **${gateStatus}** | ${exitCode} | ${summary} |`);
  }
  lines.push("");
  if (evidence.git?.available) {
    lines.push(
      `### Diff Snapshot`,
      `- **Changed files:** ${evidence.git.totalFiles} (+${evidence.git.insertions} / -${evidence.git.deletions})`,
      ""
    );
  }
  lines.push("_Generated locally by `@gripm/board` (local-first verification evidence)._");
  return lines.join("\n");
}
async function fetchGithubIssueData(ref, status, repoPath, deps) {
  if (status.transport === "offline") {
    throw new GithubBridgeError(
      "GitHub transport is offline. Authenticate with `gh auth login` or set `GITHUB_TOKEN` in your environment.",
      412
    );
  }
  let rawJson;
  if (status.transport === "gh") {
    const run = deps?.execFile || defaultExecFile;
    try {
      const stdout = run("gh", ["api", `repos/${ref.owner}/${ref.repo}/issues/${ref.number}`], {
        cwd: repoPath,
        timeout: CLI_TIMEOUT_MS
      });
      rawJson = JSON.parse(stdout);
    } catch (err) {
      throw new GithubBridgeError(`Failed to fetch GitHub issue via gh CLI: ${err?.message || "unknown error"}`, 502);
    }
  } else {
    const fetchFn = deps?.fetchFn || fetch;
    const token = (deps?.env || process.env).GITHUB_TOKEN || "";
    const response = await fetchFn(`https://api.github.com/repos/${ref.owner}/${ref.repo}/issues/${ref.number}`, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "User-Agent": "gripm-board"
      }
    });
    if (!response.ok) {
      throw new GithubBridgeError(`GitHub REST API returned HTTP ${response.status} while fetching issue.`, response.status === 404 ? 404 : 502);
    }
    rawJson = await response.json();
  }
  if (rawJson?.pull_request) {
    throw new GithubBridgeError(`Reference ${ref.repoSlug}#${ref.number} is a Pull Request, not an Issue.`, 400);
  }
  const labels = Array.isArray(rawJson?.labels) ? rawJson.labels.map((l) => typeof l === "string" ? l : l?.name).filter((name) => typeof name === "string" && name.trim().length > 0) : [];
  return {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
    title: typeof rawJson?.title === "string" && rawJson.title.trim() ? rawJson.title.trim() : `GitHub Issue #${ref.number}`,
    body: typeof rawJson?.body === "string" ? rawJson.body.trim() : "",
    url: typeof rawJson?.html_url === "string" ? rawJson.html_url : `https://github.com/${ref.owner}/${ref.repo}/issues/${ref.number}`,
    state: typeof rawJson?.state === "string" ? rawJson.state : "open",
    labels,
    author: typeof rawJson?.user?.login === "string" ? rawJson.user.login : null
  };
}
async function importGithubIssueToTask(project, issueRefInput, options) {
  const repoPath = path42.resolve(project.repoPath || process.cwd());
  const bridgeStatus = detectGithubTransport(repoPath, options?.deps);
  const fallbackRepo = options?.repoOverride?.trim() || bridgeStatus.detectedRepo;
  const parsedRef = parseGithubRef(issueRefInput, "issue", fallbackRepo);
  const issue = await fetchGithubIssueData(parsedRef, bridgeStatus, repoPath, options?.deps);
  const descriptionParts = [
    `Imported from GitHub Issue: ${issue.url}`,
    issue.author ? `Author: @${issue.author}` : null,
    "",
    issue.body || "No description provided in the original GitHub Issue."
  ].filter((part) => part !== null);
  const labels = Array.from(/* @__PURE__ */ new Set(["github-import", ...issue.labels.slice(0, 6)]));
  const priority = options?.priority || (labels.some((l) => /urgent|critical|p0|high/i.test(l)) ? "high" : "medium");
  const taskType = labels.some((l) => /bug|defect/i.test(l)) ? "bug" : "feature";
  const created = BacklogService.createTask(project, {
    title: issue.title,
    description: descriptionParts.join("\n"),
    status: "draft",
    priority,
    type: taskType,
    labels,
    acceptanceCriteria: [
      `Address requirements described in GitHub Issue ${issue.owner}/${issue.repo}#${issue.number}`
    ]
  });
  return {
    ok: true,
    task: created.task || created,
    issue,
    transport: bridgeStatus.transport
  };
}
function getPrEvidenceSummary(project, taskId, deps) {
  const repoPath = path42.resolve(project.repoPath || process.cwd());
  const lookup = BacklogService.getTask(project, taskId);
  if (!lookup?.found || !lookup.task) {
    throw new GithubBridgeError(`Task '${taskId}' not found.`, 404);
  }
  const task = lookup.task;
  const claimedBy = typeof task.claimedBy === "string" && task.claimedBy.trim() ? task.claimedBy.trim() : null;
  const evidence = getTaskEvidence(repoPath, task.code || task.id || taskId, claimedBy);
  const markdown = buildPrEvidenceMarkdown(task, evidence);
  const bridgeStatus = detectGithubTransport(repoPath, deps);
  return {
    taskId: task.code || task.id || taskId,
    markdown,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    transport: bridgeStatus.transport,
    canPublish: bridgeStatus.canPublish,
    detectedRepo: bridgeStatus.detectedRepo
  };
}
async function publishEvidenceToPr(project, taskId, prRefInput, options) {
  const repoPath = path42.resolve(project.repoPath || process.cwd());
  const summary = getPrEvidenceSummary(project, taskId, options?.deps);
  if (!summary.canPublish) {
    throw new GithubBridgeError(
      "GitHub transport is offline. Copy the Markdown summary locally or authenticate via `gh auth login` / `GITHUB_TOKEN`.",
      412
    );
  }
  const fallbackRepo = options?.repoOverride?.trim() || summary.detectedRepo;
  const parsedPr = parseGithubRef(prRefInput, "pr", fallbackRepo);
  let commentUrl = null;
  if (summary.transport === "gh") {
    const run = options?.deps?.execFile || defaultExecFile;
    try {
      const stdout = run(
        "gh",
        ["pr", "comment", String(parsedPr.number), "--repo", parsedPr.repoSlug, "--body", summary.markdown],
        { cwd: repoPath, timeout: CLI_TIMEOUT_MS }
      ).trim();
      const urlMatch = /https:\/\/github\.com\/\S+/.exec(stdout);
      commentUrl = urlMatch ? urlMatch[0] : null;
    } catch (err) {
      throw new GithubBridgeError(`Failed to publish PR comment via gh CLI: ${err?.message || "unknown error"}`, 502);
    }
  } else {
    const fetchFn = options?.deps?.fetchFn || fetch;
    const token = (options?.deps?.env || process.env).GITHUB_TOKEN || "";
    const response = await fetchFn(
      `https://api.github.com/repos/${parsedPr.owner}/${parsedPr.repo}/issues/${parsedPr.number}/comments`,
      {
        method: "POST",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "User-Agent": "gripm-board"
        },
        body: JSON.stringify({ body: summary.markdown })
      }
    );
    if (!response.ok) {
      throw new GithubBridgeError(`GitHub REST API returned HTTP ${response.status} while posting PR comment.`, 502);
    }
    const json = await response.json();
    commentUrl = typeof json?.html_url === "string" ? json.html_url : null;
  }
  return {
    ok: true,
    taskId: summary.taskId,
    prNumber: parsedPr.number,
    repo: parsedPr.repoSlug,
    commentUrl,
    transport: summary.transport,
    markdown: summary.markdown
  };
}
var OWNER_REPO_SEGMENT_RE, FULL_ISSUE_URL_RE, FULL_PR_URL_RE, SHORT_REF_RE, NUMBER_ONLY_RE, CLI_TIMEOUT_MS, GithubBridgeError;
var init_githubBridgeService = __esm({
  "server/services/githubBridgeService.ts"() {
    "use strict";
    init_backlogService();
    init_evidenceService();
    OWNER_REPO_SEGMENT_RE = /^[A-Za-z0-9_.-]{1,100}$/;
    FULL_ISSUE_URL_RE = /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/issues\/(\d+)(?:[/?#].*)?$/i;
    FULL_PR_URL_RE = /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/pull\/(\d+)(?:[/?#].*)?$/i;
    SHORT_REF_RE = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)$/;
    NUMBER_ONLY_RE = /^#?(\d+)$/;
    CLI_TIMEOUT_MS = 1e4;
    GithubBridgeError = class extends Error {
      statusCode;
      constructor(message, statusCode = 400) {
        super(message);
        this.name = "GithubBridgeError";
        this.statusCode = statusCode;
      }
    };
  }
});

// server/routes/githubBridge.ts
import path43 from "node:path";
function resolveTargetProject(explicitProjectId, activeProject, registry) {
  const projects = registry?.projects || [];
  const chosen = explicitProjectId ? projects.find((p) => p.id === explicitProjectId) || null : activeProject || projects.find((p) => p.id === registry?.activeProjectId) || projects[0] || null;
  if (chosen?.repoPath) return chosen;
  const envRepo = process.env.GRIPM_TARGET_REPO;
  if (envRepo) {
    return {
      id: explicitProjectId || "default",
      name: path43.basename(envRepo),
      codePrefix: "DEV",
      repoPath: path43.resolve(envRepo),
      storageType: "markdown",
      backlogDir: "backlog",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  return null;
}
async function handleGithubBridgeRoutes(req, res, pathname, activeProject, registry) {
  const method = (req.method || "GET").toUpperCase();
  const urlObj = new URL(req.url || pathname, "http://localhost");
  if (pathname === "/api/github/status") {
    if (method !== "GET") {
      sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
      return true;
    }
    const project = resolveTargetProject(urlObj.searchParams.get("projectId"), activeProject, registry);
    if (!project?.repoPath) {
      sendJson(res, 404, { ok: false, error: "Active project repository not found." });
      return true;
    }
    const status = detectGithubTransport(path43.resolve(project.repoPath));
    sendJson(res, 200, { ok: true, data: status });
    return true;
  }
  if (pathname === "/api/github/import-issue") {
    if (method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
      return true;
    }
    let body = {};
    try {
      body = await getBody(req, res);
    } catch {
      return true;
    }
    const project = resolveTargetProject(
      typeof body?.projectId === "string" ? body.projectId : urlObj.searchParams.get("projectId"),
      activeProject,
      registry
    );
    if (!project) {
      sendJson(res, 404, { ok: false, error: "Active project repository not found." });
      return true;
    }
    try {
      const result = await importGithubIssueToTask(project, String(body?.issueRef || ""), {
        repoOverride: typeof body?.repo === "string" ? body.repo : void 0,
        priority: body?.priority
      });
      broadcastSse("backlog_changed", { projectId: project.id, timestamp: Date.now() });
      sendJson(res, 201, result);
    } catch (err) {
      const status = err instanceof GithubBridgeError ? err.statusCode : 500;
      sendJson(res, status, { ok: false, error: err?.message || "Failed to import GitHub issue." });
    }
    return true;
  }
  const summaryMatch = pathname.match(PR_SUMMARY_RE);
  if (summaryMatch) {
    if (method !== "GET") {
      sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
      return true;
    }
    const taskId = decodeURIComponent(summaryMatch[1]);
    const project = resolveTargetProject(urlObj.searchParams.get("projectId"), activeProject, registry);
    if (!project) {
      sendJson(res, 404, { ok: false, error: "Active project repository not found." });
      return true;
    }
    try {
      const data = getPrEvidenceSummary(project, taskId);
      sendJson(res, 200, { ok: true, data });
    } catch (err) {
      const status = err instanceof GithubBridgeError ? err.statusCode : 500;
      sendJson(res, status, { ok: false, error: err?.message || "Failed to build PR evidence summary." });
    }
    return true;
  }
  const commentMatch = pathname.match(PR_COMMENT_RE);
  if (commentMatch) {
    if (method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
      return true;
    }
    let body = {};
    try {
      body = await getBody(req, res);
    } catch {
      return true;
    }
    const taskId = decodeURIComponent(commentMatch[1]);
    const project = resolveTargetProject(
      typeof body?.projectId === "string" ? body.projectId : urlObj.searchParams.get("projectId"),
      activeProject,
      registry
    );
    if (!project) {
      sendJson(res, 404, { ok: false, error: "Active project repository not found." });
      return true;
    }
    try {
      const result = await publishEvidenceToPr(project, taskId, String(body?.prRef || ""), {
        repoOverride: typeof body?.repo === "string" ? body.repo : void 0
      });
      sendJson(res, 200, result);
    } catch (err) {
      const status = err instanceof GithubBridgeError ? err.statusCode : 500;
      sendJson(res, status, { ok: false, error: err?.message || "Failed to publish PR evidence comment." });
    }
    return true;
  }
  return false;
}
var PR_SUMMARY_RE, PR_COMMENT_RE;
var init_githubBridge = __esm({
  "server/routes/githubBridge.ts"() {
    "use strict";
    init_security();
    init_sseManager();
    init_githubBridgeService();
    PR_SUMMARY_RE = /^\/api\/tasks\/([^/]+)\/pr-summary$/;
    PR_COMMENT_RE = /^\/api\/tasks\/([^/]+)\/pr-comment$/;
  }
});

// scripts/import-docs.js
import fs36 from "node:fs";
import path44 from "node:path";
import { fileURLToPath as fileURLToPath8 } from "node:url";
function runMigration(docsDir = M3_DOCS_DIR, targetFile = OUT_FILE, projectMeta = null) {
  console.log(`[gripm Migrator] Starting migration from: ${docsDir}`);
  if (!fs36.existsSync(docsDir)) {
    throw new Error(`Docs directory not found: ${docsDir}`);
  }
  if (!projectMeta) {
    throw new Error(
      "[gripm Migrator] projectMeta es obligatorio: no se embeben proyectos por defecto. Pas\xE1 el proyecto destino o ejecut\xE1 la importaci\xF3n desde la UI, que ya lo provee."
    );
  }
  const codePrefix = String(projectMeta.codePrefix || "").trim().toUpperCase();
  if (!codePrefix) {
    throw new Error(
      `[gripm Migrator] El proyecto "${projectMeta.name || projectMeta.id}" no define codePrefix, que es necesario para generar los c\xF3digos de las tareas importadas.`
    );
  }
  const ctx = { codePrefix, projectId: projectMeta.id };
  const itemsMap = /* @__PURE__ */ new Map();
  const qualityLogPath = path44.join(docsDir, "QUALITY_LOG.md");
  if (fs36.existsSync(qualityLogPath)) {
    const content = fs36.readFileSync(qualityLogPath, "utf8");
    parseQualityLog(content, itemsMap, ctx);
  } else {
    console.warn(`[gripm Migrator] Warning: QUALITY_LOG.md not found at ${qualityLogPath}`);
  }
  const backlogPath = path44.join(docsDir, "BACKLOG.md");
  if (fs36.existsSync(backlogPath)) {
    const content = fs36.readFileSync(backlogPath, "utf8");
    parseBacklog(content, itemsMap, ctx);
  } else {
    console.warn(`[gripm Migrator] Warning: BACKLOG.md not found at ${backlogPath}`);
  }
  const specsDir = path44.join(docsDir, "specs");
  if (fs36.existsSync(specsDir)) {
    parseSpecs(specsDir, itemsMap, ctx);
  }
  const releases = [];
  const releaseNotesPath = path44.join(docsDir, "RELEASE_NOTES.md");
  if (fs36.existsSync(releaseNotesPath)) {
    const content = fs36.readFileSync(releaseNotesPath, "utf8");
    const parsedReleases = parseReleaseNotes(content, itemsMap, ctx);
    releases.push(...parsedReleases);
  }
  const items = Array.from(itemsMap.values());
  items.sort((a, b) => {
    const pOrder = { p0: 0, p1: 1, p2: 2, p3: 3 };
    if (pOrder[a.priority] !== pOrder[b.priority]) {
      return pOrder[a.priority] - pOrder[b.priority];
    }
    return a.code.localeCompare(b.code, void 0, { numeric: true });
  });
  const project = projectMeta;
  items.forEach((item, index) => {
    item.order = index + 1;
    if (projectMeta) {
      item.projectId = projectMeta.id;
    }
  });
  const boardData = {
    projects: [project],
    items,
    releases,
    lastUpdated: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (targetFile) {
    if (!fs36.existsSync(path44.dirname(targetFile))) {
      fs36.mkdirSync(path44.dirname(targetFile), { recursive: true });
    }
    fs36.writeFileSync(targetFile, JSON.stringify(boardData, null, 2), "utf8");
    console.log(`[gripm Migrator] Migration successfully written to ${targetFile}`);
  }
  console.log(`[gripm Migrator] Summary: ${items.length} items, ${releases.length} releases, 1 project.`);
  return boardData;
}
function parseQualityLog(content, itemsMap, ctx) {
  const verificationMap = /* @__PURE__ */ new Map();
  const phaseLines = content.split("\n");
  for (const line of phaseLines) {
    const match = line.match(/^-\s*\[x\]\s*`?([A-Z0-9_-]+)`?\s*Verificado\s*\((.*?)\)/i);
    if (match) {
      verificationMap.set(match[1].trim(), match[2].trim());
    }
  }
  const lines = content.split("\n");
  let inTable = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("| ID") || trimmed.startsWith("|ID")) {
      inTable = true;
      continue;
    }
    if (inTable && trimmed.startsWith("|---")) {
      continue;
    }
    if (inTable && !trimmed.startsWith("|")) {
      inTable = false;
      continue;
    }
    if (inTable && trimmed.startsWith("|")) {
      const cols = trimmed.split("|").map((c7) => c7.trim()).filter((_, idx, arr) => idx > 0 && idx < arr.length - 1);
      if (cols.length >= 6) {
        const rawId = cols[0].replace(/\*\*/g, "").replace(/`/g, "").trim();
        const area = cols[1].replace(/\*\*/g, "").trim();
        const desc = cols[2].trim();
        const impactedFile = cols[3].replace(/`/g, "").trim();
        const rawSev = cols[4].replace(/\*\*/g, "").toLowerCase().trim();
        const rawStatus = cols[5].toLowerCase().trim();
        if (!rawId || rawId === "ID") continue;
        let priority = "p2";
        if (rawSev.includes("cr\xEDtica") || rawSev.includes("critica")) priority = "p0";
        else if (rawSev.includes("alta")) priority = "p1";
        else if (rawSev.includes("media")) priority = "p2";
        else if (rawSev.includes("baja")) priority = "p3";
        let type = "bug";
        if (rawId.startsWith("UX-")) type = "ux";
        else if (rawId.startsWith("TEC-")) type = "tech_debt";
        let status = "done";
        if (rawStatus.includes("[ ]")) status = "backlog";
        const code = `${ctx.codePrefix}-${rawId}`;
        const fixNote = verificationMap.get(rawId) || `Verificado en la suite de estabilizaci\xF3n de ${ctx.codePrefix}`;
        itemsMap.set(rawId, {
          id: `item-${rawId.toLowerCase()}`,
          code,
          projectId: ctx.projectId,
          title: desc.length > 90 ? desc.slice(0, 90) + "..." : desc,
          description: desc,
          type,
          priority,
          status,
          module: area,
          impactedFile: impactedFile !== "-" && impactedFile !== "-" ? impactedFile : void 0,
          fix: fixNote,
          targetRelease: "1.0.0",
          targetSprint: "Integridad Financiera",
          sourceDoc: "QUALITY_LOG.md",
          order: itemsMap.size + 1,
          createdAt: "2026-09-10T12:00:00.000Z",
          updatedAt: "2026-09-15T18:00:00.000Z",
          completedAt: status === "done" ? "2026-09-15T18:00:00.000Z" : void 0,
          releasedAt: status === "done" ? "2026-09-15T20:00:00.000Z" : void 0
        });
      }
    }
  }
}
function parseBacklog(content, itemsMap, ctx) {
  const sprintMap = /* @__PURE__ */ new Map();
  const sprintRegex = /### Sprint\s+"([^"]+)"\s*\(([^)]+)\)([\s\S]*?)(?=### Sprint|## |$)/g;
  let sMatch;
  while ((sMatch = sprintRegex.exec(content)) !== null) {
    const sprintName = sMatch[1].trim();
    const sprintBody = sMatch[3];
    const itemLines = sprintBody.split("\n");
    for (const l of itemLines) {
      const lineMatch = l.match(/^-\s*\[([ xX])\]\s*\*\*([A-Z0-9_-]+):?\*\*:?\s*(.*)/);
      if (lineMatch) {
        const isResolved = lineMatch[1].toLowerCase() === "x";
        const id = lineMatch[2].trim();
        const shortNote = lineMatch[3].trim();
        sprintMap.set(id, { sprint: sprintName, isResolved, shortNote });
      }
    }
  }
  const sectionRegex = /###\s+([A-Z0-9_-]+)\s+[-]\s+([^\n]+)([\s\S]*?)(?=\n###\s+[A-Z0-9_-]+\s+[-]|## |$)/g;
  let match;
  while ((match = sectionRegex.exec(content)) !== null) {
    const rawId = match[1].trim();
    const rawTitle = match[2].trim();
    const body = match[3];
    const fileMatch = body.match(/\*\*Archivo:\*\*\s*(?:\[([^\]]+)\]\([^)]+\)|`([^`]+)`|([^\n]+))/i);
    const probMatch = body.match(/\*\*Problema:\*\*\s*([\s\S]*?)(?=\*\*(?:Riesgo|Fix|Impacto):|\n\n##|$)/i);
    const riskMatch = body.match(/\*\*Riesgo:\*\*\s*([\s\S]*?)(?=\*\*(?:Fix|Problema):|\n\n##|$)/i);
    const fixMatch = body.match(/\*\*Fix:\*\*\s*([\s\S]*?)(?=\*\*(?:Riesgo|Problema):|\n\n##|$)/i);
    const impactedFile = fileMatch ? (fileMatch[1] || fileMatch[2] || fileMatch[3] || "").trim() : void 0;
    const problema = probMatch ? probMatch[1].trim() : "";
    const riesgo = riskMatch ? riskMatch[1].trim() : "";
    const fix = fixMatch ? fixMatch[1].trim() : "";
    let type = "bug";
    if (rawId.startsWith("FEAT-")) type = "feature";
    else if (rawId.startsWith("TEC-")) type = "tech_debt";
    else if (rawId.startsWith("UX-")) type = "ux";
    let priority = "p2";
    if (rawId.startsWith("BUG-C")) priority = "p0";
    else if (rawId.startsWith("BUG-A")) priority = "p1";
    else if (rawId.startsWith("TEC-M") || rawId.startsWith("UX-M")) priority = "p2";
    else if (rawId.startsWith("FEAT-S")) priority = "p1";
    const sprintInfo = sprintMap.get(rawId);
    let targetSprint = sprintInfo ? sprintInfo.sprint : void 0;
    let status = "backlog";
    if (sprintInfo) {
      status = sprintInfo.isResolved ? "done" : "backlog";
      if (sprintInfo.sprint.includes("P0")) priority = "p0";
      else if (sprintInfo.sprint.includes("P1")) priority = "p1";
      else if (sprintInfo.sprint.includes("P2")) priority = "p2";
      else if (sprintInfo.sprint.includes("P3")) priority = "p3";
      else if (sprintInfo.sprint.includes("P4")) priority = "p3";
    }
    let module = "Core / Store";
    if (impactedFile) {
      if (impactedFile.includes("supabase") || impactedFile.includes("sql")) module = "Base de Datos / RLS";
      else if (impactedFile.includes("sync") || impactedFile.includes("offline")) module = "Sincronizaci\xF3n Offline";
      else if (impactedFile.includes("components") || impactedFile.includes("pages")) module = "UI / Ergonom\xEDa";
      else if (impactedFile.includes("rules")) module = "Reglas / Automatizaci\xF3n";
      else if (impactedFile.includes("forecast") || impactedFile.includes("cashflow")) module = "Multi-Divisa / Proyecci\xF3n";
    } else {
      if (type === "feature") module = "Arquitectura / Features";
      else if (type === "tech_debt") module = "Deuda T\xE9cnica / Rendimiento";
    }
    if (itemsMap.has(rawId)) {
      const existing = itemsMap.get(rawId);
      existing.title = rawTitle || existing.title;
      if (problema) existing.description = `${existing.description}

${problema}`;
      if (riesgo) existing.risk = riesgo;
      if (fix) existing.fix = `${existing.fix ? existing.fix + "\n\n" : ""}${fix}`;
      if (impactedFile && !existing.impactedFile) existing.impactedFile = impactedFile;
      if (targetSprint) existing.targetSprint = targetSprint;
      if (sprintInfo && sprintInfo.isResolved) existing.status = "done";
    } else {
      itemsMap.set(rawId, {
        id: `item-${rawId.toLowerCase()}`,
        code: `${ctx.codePrefix}-${rawId}`,
        projectId: ctx.projectId,
        title: rawTitle,
        description: problema || rawTitle,
        type,
        priority,
        status,
        module,
        impactedFile,
        risk: riesgo || void 0,
        fix: fix || void 0,
        targetSprint,
        targetRelease: status === "done" ? "1.0.0" : status === "backlog" ? "1.1.0" : void 0,
        sourceDoc: "BACKLOG.md",
        order: itemsMap.size + 1,
        createdAt: "2026-09-12T10:00:00.000Z",
        updatedAt: "2026-09-15T18:00:00.000Z",
        completedAt: status === "done" ? "2026-09-15T18:00:00.000Z" : void 0,
        releasedAt: status === "done" ? "2026-09-15T20:00:00.000Z" : void 0
      });
    }
  }
}
function parseSpecs(specsDir, itemsMap, ctx) {
  const files = fs36.readdirSync(specsDir).filter((f) => f.endsWith(".md"));
  for (const file of files) {
    const filePath = path44.join(specsDir, file);
    const content = fs36.readFileSync(filePath, "utf8");
    const titleMatch = content.match(/^#\s+(.+)$/m);
    const title = titleMatch ? titleMatch[1].replace(/[- - - ].*$/, "").trim() : file.replace(".md", "");
    const paras = content.split("\n\n").map((p) => p.trim()).filter((p) => p && !p.startsWith("#"));
    const description = paras.length > 0 ? paras.slice(0, 2).join("\n\n") : "Especificaci\xF3n t\xE9cnica y requerimientos.";
    let code = `${ctx.codePrefix}-${file.replace(".md", "").toUpperCase()}`;
    const specNumMatch = file.match(/SPEC-(\d+)/i);
    if (specNumMatch) {
      code = `${ctx.codePrefix}-SPEC-${specNumMatch[1]}`;
    }
    let type = "feature";
    if (file.includes("BENCHMARK") || file.includes("DISCOVERY")) type = "tech_debt";
    if (file.includes("brand") || file.includes("a11y") || file.includes("design")) type = "ux";
    let module = "Especificaciones & Arquitectura";
    if (file.includes("sync") || file.includes("db")) module = "Persistencia & Datos";
    else if (file.includes("api") || file.includes("net")) module = "Servicios & API";
    else if (file.includes("agent") || file.includes("mcp")) module = "Agentes & Tooling";
    else if (file.includes("ui") || file.includes("ux")) module = "Dise\xF1o & Ergonom\xEDa";
    else if (file.includes("analytics") || file.includes("metrics")) module = "M\xE9tricas & Monitoreo";
    const itemId = `spec-${file.replace(".md", "").toLowerCase()}`;
    itemsMap.set(itemId, {
      id: itemId,
      code,
      projectId: ctx.projectId,
      title,
      description: description.length > 500 ? description.slice(0, 500) + "..." : description,
      type,
      priority: file.includes("SPEC-001") || file.includes("SPEC-029") ? "p1" : "p2",
      status: "ideas",
      module,
      sourceDoc: `specs/${file}`,
      order: itemsMap.size + 1,
      createdAt: "2026-09-05T00:00:00.000Z",
      updatedAt: "2026-09-15T00:00:00.000Z"
    });
  }
}
function parseReleaseNotes(content, itemsMap, ctx) {
  const releases = [];
  const releaseMatch = content.match(/##\s+\[([0-9.]+)\]\s+[-]\s+([0-9-]+)\s+(?:🚀\s+)?([^\n]+)/);
  if (releaseMatch) {
    const version = releaseMatch[1];
    const date = releaseMatch[2];
    const title = releaseMatch[3].trim();
    const summaryMatch = content.match(/### 🎯 Resumen\s*\n\*?([^\n]+(?:\n[^\n#]+)*)\*?/);
    const summary = summaryMatch ? summaryMatch[1].replace(/\*/g, "").trim() : "";
    const itemCodes = [];
    for (const item of itemsMap.values()) {
      if (item.status === "done" || item.targetRelease === version || item.targetRelease === "1.0.0") {
        itemCodes.push(item.code);
      }
    }
    releases.push({
      id: `rel-${version.replace(/\./g, "-")}`,
      projectId: ctx.projectId,
      version,
      date,
      title,
      summary,
      itemCodes,
      markdownContent: content.trim(),
      createdAt: `${date}T20:00:00.000Z`
    });
  }
  return releases;
}
var __filename9, __dirname7, M3_DOCS_DIR, DATA_DIR, OUT_FILE;
var init_import_docs = __esm({
  "scripts/import-docs.js"() {
    "use strict";
    __filename9 = fileURLToPath8(import.meta.url);
    __dirname7 = path44.dirname(__filename9);
    M3_DOCS_DIR = process.env.M3_DOCS_DIR || "";
    DATA_DIR = path44.join(__dirname7, "../data");
    OUT_FILE = path44.join(DATA_DIR, "gripm-board.json");
    if (process.argv[1] && fileURLToPath8(import.meta.url) === process.argv[1]) {
      try {
        if (!process.env.M3_DOCS_DIR) {
          console.error("[gripm Migrator] Falta la variable de entorno M3_DOCS_DIR con la ruta de documentos a importar.");
          process.exit(1);
        }
        runMigration(process.env.M3_DOCS_DIR);
      } catch (err) {
        console.error("[gripm Migrator] Error during migration:", err);
        process.exit(1);
      }
    }
  }
});

// server/routes/projectsImportBrowseRoutes.ts
import fs37 from "node:fs";
import path45 from "node:path";
async function handleLegacyMdImport(req, res, registry) {
  const body = await getBody(req, res);
  const projectId = body.projectId || registry.projects[0]?.id;
  const project = registry.projects.find((p) => p.id === projectId);
  if (!project) {
    sendJson(res, 404, { error: "Proyecto no encontrado" });
    return true;
  }
  let itemsToImport = [];
  if (Array.isArray(body.items) && body.items.length > 0) {
    itemsToImport = body.items.filter((it) => it.selected !== false);
  } else if (body.content) {
    itemsToImport = parseLegacyMarkdown(body.content, body.defaultMilestone);
  }
  if (itemsToImport.length === 0) {
    sendJson(res, 400, { error: "No se encontraron tareas seleccionadas para importar" });
    return true;
  }
  const currentBacklog = readProjectBacklog2(project);
  const prefix = (project.codePrefix || "ITEM").toUpperCase();
  let maxNum = 0;
  const prefixWithDash = `${prefix}-`;
  for (const item of currentBacklog.items) {
    const code = String(item.code || item.id || "");
    if (code.toUpperCase().startsWith(prefixWithDash)) {
      const match = /^(\d+)/.exec(code.slice(prefixWithDash.length));
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    }
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const createdItems = [];
  let order = currentBacklog.items.length + 1;
  for (const it of itemsToImport) {
    maxNum++;
    const itemCode = `${prefix}-${String(maxNum).padStart(3, "0")}`;
    const newItem = {
      id: itemCode,
      code: itemCode,
      projectId: project.id,
      title: it.title || "Sin t\xEDtulo",
      description: it.description || "",
      status: it.status || "draft",
      type: it.type || "feature",
      priority: normalizePriority(it.priority || "p2"),
      module: it.module || void 0,
      sprint: it.sprint || it.targetSprint || (it.milestone?.toLowerCase().includes("sprint") ? it.milestone : void 0),
      release: it.release || it.targetRelease || (it.milestone && !it.milestone.toLowerCase().includes("sprint") ? it.milestone : void 0),
      targetSprint: it.sprint || it.targetSprint || it.milestone || void 0,
      targetRelease: it.release || it.targetRelease || void 0,
      milestone: it.milestone || void 0,
      order: order++,
      createdAt: now,
      updatedAt: now,
      completedAt: it.status === "done" ? now : void 0
    };
    if (isBacklogMdProject(project)) {
      BacklogService.saveTask(project, newItem);
    } else {
      currentBacklog.items.push(newItem);
    }
    createdItems.push(newItem);
  }
  if (!isBacklogMdProject(project)) {
    writeProjectBacklog2(project, currentBacklog);
  }
  broadcastSse("backlog_changed", {
    projectId: project.id,
    action: "imported",
    count: createdItems.length,
    timestamp: Date.now()
  });
  sendJson(res, 200, {
    ok: true,
    importedCount: createdItems.length,
    items: createdItems
  });
  return true;
}
function handleFsBrowse(res, searchParams) {
  const rawDir = searchParams.get("dir") || "";
  let targetDir = rawDir.trim();
  if (!targetDir) {
    targetDir = getSafeInitialBrowseDir();
  } else {
    targetDir = path45.resolve(path45.normalize(targetDir));
    if (!isAllowedBrowsePath(targetDir)) {
      sendJson(res, 403, { error: "Forbidden: Path is outside allowed roots" });
      return true;
    }
  }
  try {
    if (!fs37.existsSync(targetDir)) {
      targetDir = getSafeInitialBrowseDir();
    }
    const stat = fs37.statSync(targetDir);
    if (!stat.isDirectory()) {
      targetDir = path45.dirname(targetDir);
    }
    if (!isAllowedBrowsePath(targetDir)) {
      sendJson(res, 403, { error: "Forbidden: Path is outside allowed roots" });
      return true;
    }
    const parent = path45.dirname(targetDir);
    const parentPath = parent !== targetDir && isAllowedBrowsePath(parent) ? parent : null;
    let entries = [];
    let dirWarning = void 0;
    try {
      entries = fs37.readdirSync(targetDir, { withFileTypes: true });
    } catch (readErr) {
      console.warn(`[gripm FS] Cannot scan ${targetDir}: ${readErr.message}`);
      dirWarning = readErr.code === "EPERM" || readErr.code === "EACCES" ? `Permiso restringido por el sistema al explorar esta carpeta (${readErr.message}). Puedes escribir o pegar la ruta exacta manualmente.` : `No se pudieron leer subcarpetas: ${readErr.message}`;
    }
    const folders = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith(".") && entry.name !== ".backlog") continue;
      if (["node_modules", "dist", "build", ".git", "$RECYCLE.BIN", "System Volume Information"].includes(entry.name)) continue;
      const fullPath = path45.join(targetDir, entry.name);
      let isGit = false;
      let hasBacklog = false;
      try {
        isGit = fs37.existsSync(path45.join(fullPath, ".git"));
        hasBacklog = fs37.existsSync(path45.join(fullPath, "backlog")) || fs37.existsSync(path45.join(fullPath, ".backlog"));
      } catch {
      }
      folders.push({
        name: entry.name,
        path: fullPath,
        isGit,
        hasBacklog
      });
    }
    folders.sort((a, b) => a.name.localeCompare(b.name, void 0, { sensitivity: "base" }));
    let isCurrentGit = false;
    let hasCurrentBacklog = false;
    let hasCurrentGripm = false;
    try {
      isCurrentGit = fs37.existsSync(path45.join(targetDir, ".git"));
      hasCurrentBacklog = fs37.existsSync(path45.join(targetDir, "backlog")) || fs37.existsSync(path45.join(targetDir, ".backlog"));
      hasCurrentGripm = fs37.existsSync(path45.join(targetDir, ".gripm"));
    } catch {
    }
    sendJson(res, 200, {
      ok: true,
      currentPath: targetDir,
      parentPath,
      folders,
      isGit: isCurrentGit,
      hasBacklog: hasCurrentBacklog,
      hasGripm: hasCurrentGripm,
      warning: dirWarning
    });
    return true;
  } catch (browseErr) {
    const safeDir = getSafeInitialBrowseDir();
    const parent = path45.dirname(safeDir);
    const parentPath = parent !== safeDir && isAllowedBrowsePath(parent) ? parent : null;
    sendJson(res, 200, {
      ok: true,
      currentPath: safeDir,
      parentPath,
      folders: [],
      warning: `No se pudo acceder a la ruta solicitada (${browseErr.message}). Se carg\xF3 una ruta segura.`
    });
    return true;
  }
}
async function handleDocsImport(req, res, registry) {
  try {
    const body = await getBody(req, res).catch(() => ({}));
    const projectId = body.projectId || registry.activeProjectId || registry.projects[0]?.id;
    const targetProject = registry.projects.find((p) => p.id === projectId) || registry.projects[0];
    if (!targetProject) {
      sendJson(res, 404, { ok: false, error: "Proyecto no encontrado" });
      return true;
    }
    const docsDir = body.docsPath || getProjectDocsPath(targetProject);
    if (body.docsPath && !isAllowedBrowsePath(body.docsPath)) {
      sendJson(res, 403, { ok: false, error: "Forbidden: docsPath is outside allowed roots" });
      return true;
    }
    if (!docsDir || !fs37.existsSync(docsDir)) {
      sendJson(res, 400, {
        ok: false,
        error: `El proyecto "${targetProject.name}" no tiene una carpeta de documentaci\xF3n vinculada (/docs) v\xE1lida o existente.`
      });
      return true;
    }
    if (isBacklogMdProject(targetProject)) {
      const boardData = runMigration(docsDir, null, targetProject);
      let updatedCount = 0;
      for (const item of boardData.items || []) {
        item.projectId = targetProject.id;
        BacklogService.saveTask(targetProject, item);
        updatedCount++;
      }
      if (boardData.releases && boardData.releases.length > 0 && targetProject.repoPath) {
        const releasesPath = path45.join(targetProject.repoPath, targetProject.backlogDir || "backlog", "releases.json");
        try {
          if (!fs37.existsSync(path45.dirname(releasesPath))) fs37.mkdirSync(path45.dirname(releasesPath), { recursive: true });
          atomicWriteFileSync2(releasesPath, JSON.stringify(boardData.releases, null, 2), "utf8");
        } catch (relErr) {
          console.warn("[gripm] Error saving releases during import:", relErr.message);
        }
      }
      sendJson(res, 200, {
        ok: true,
        projectId: targetProject.id,
        projectName: targetProject.name,
        importedCount: updatedCount,
        releasesCount: boardData.releases?.length || 0,
        storageType: "markdown"
      });
      return true;
    } else {
      const targetFile = (await Promise.resolve().then(() => (init_registry(), registry_exports))).getProjectBacklogPath(targetProject);
      const boardData = runMigration(docsDir, targetFile, targetProject);
      sendJson(res, 200, {
        ok: true,
        projectId: targetProject.id,
        projectName: targetProject.name,
        importedCount: boardData.items?.length || 0,
        releasesCount: boardData.releases?.length || 0,
        storageType: "json"
      });
      return true;
    }
  } catch (importErr) {
    console.error("[gripm API] Error in /api/import:", importErr);
    sendJson(res, 500, { ok: false, error: importErr.message });
    return true;
  }
}
var init_projectsImportBrowseRoutes = __esm({
  "server/routes/projectsImportBrowseRoutes.ts"() {
    "use strict";
    init_registry();
    init_storage();
    init_backlogService();
    init_fsExplorer();
    init_atomicWrite();
    init_sseManager();
    init_security();
    init_import_docs();
    init_backlogMdParser();
    init_legacyParser();
  }
});

// server/routes/projectsRoutes.ts
import fs38 from "node:fs";
import path46 from "node:path";
function getVisibleProjects(projects, activeProject) {
  return projects.filter((p) => {
    if (p.isDemo || p.id === "demo") return true;
    if (activeProject && (p.id === activeProject.id || p.repoPath && activeProject.repoPath && path46.resolve(p.repoPath) === path46.resolve(activeProject.repoPath))) {
      return true;
    }
    if (p.repoPath) {
      const cfg = readProjectConfig(p);
      if (cfg?.mode === "single") return false;
    }
    return true;
  });
}
async function handleProjectsRoutes(req, res, pathname, _url, searchParams, activeProject, registry, isSingleMode) {
  if (req.method === "POST" && pathname === "/api/import/legacy-md") {
    return handleLegacyMdImport(req, res, registry);
  }
  if (req.method === "POST" && pathname === "/api/projects") {
    const body = await getBody(req, res);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const id = (body.id || body.codePrefix || body.name || `proj-${Date.now()}`).toLowerCase().replace(/[^a-z0-9_-]/g, "-");
    let storageType = body.storageType;
    let backlogDir = body.backlogDir || "backlog";
    if (body.backlogDir) {
      const normBacklog = path46.normalize(body.backlogDir);
      if (path46.isAbsolute(normBacklog) || normBacklog.startsWith("..") || normBacklog.includes(`..${path46.sep}`)) {
        sendJson(res, 400, { ok: false, error: "Invalid backlogDir: must be a relative directory inside the repository" });
        return true;
      }
    }
    const normalizedRepoPath = body.repoPath ? path46.normalize(body.repoPath.trim()) : void 0;
    if (normalizedRepoPath && !isAllowedBrowsePath(normalizedRepoPath)) {
      sendJson(res, 403, { error: "Forbidden: repoPath is outside allowed roots" });
      return true;
    }
    if (!storageType && normalizedRepoPath) {
      const detected = detectProjectStorage(normalizedRepoPath);
      storageType = detected.storageType;
      backlogDir = detected.backlogDir;
    }
    const newProject = {
      id,
      name: body.name || "Nuevo Proyecto",
      codePrefix: (body.codePrefix || "PRJ").toUpperCase().replace(/[^A-Z0-9]/g, "") || "PRJ",
      repoPath: normalizedRepoPath,
      ...body.isDemo ? { isDemo: true } : {},
      storageType: storageType || "json",
      backlogDir,
      createdAt: now
    };
    registry.projects.push(newProject);
    saveRegistry(registry);
    if (newProject.repoPath) {
      readProjectBacklog2(newProject);
    }
    sendJson(res, 201, { ok: true, project: newProject });
    return true;
  }
  if (req.method === "POST" && pathname === "/api/projects/restore-demo") {
    const hasDemo = registry.projects.some((p) => p.id === "demo");
    if (!hasDemo) {
      registry.projects.push({
        id: "demo",
        name: "Proyecto Demo (Tour)",
        codePrefix: "DEMO",
        description: "Proyecto de demostraci\xF3n de gripm. Puedes explorarlo o eliminarlo en cualquier momento.",
        isDemo: true,
        storageType: "json",
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    registry.activeProjectId = "demo";
    saveRegistry(registry);
    const visible = isSingleMode ? activeProject ? [activeProject] : [] : getVisibleProjects(registry.projects, activeProject);
    sendJson(res, 200, { ok: true, projects: visible, activeProjectId: "demo" });
    return true;
  }
  if (req.method === "POST" && pathname === "/api/projects/detect-path") {
    const body = await getBody(req, res);
    const inputPath = body.repoPath ? path46.normalize(body.repoPath.trim()) : "";
    if (!inputPath) {
      sendJson(res, 400, { error: "repoPath required" });
      return true;
    }
    if (!isAllowedBrowsePath(inputPath)) {
      sendJson(res, 403, { error: "Forbidden: repoPath is outside allowed roots" });
      return true;
    }
    const exists = fs38.existsSync(inputPath);
    const isGit = exists && fs38.existsSync(path46.join(inputPath, ".git"));
    const detection = detectProjectStorage(inputPath);
    sendJson(res, 200, {
      ok: true,
      exists,
      isGit,
      normalizedPath: inputPath,
      ...detection
    });
    return true;
  }
  if (req.method === "DELETE" && pathname.startsWith("/api/projects/")) {
    const id = decodeURIComponent(pathname.replace("/api/projects/", ""));
    const initialLen = registry.projects.length;
    registry.projects = registry.projects.filter((p) => p.id !== id);
    if (registry.projects.length === initialLen) {
      sendJson(res, 404, { error: "Project not found in registry" });
      return true;
    }
    if (registry.activeProjectId === id) {
      registry.activeProjectId = registry.projects[0]?.id || "";
    }
    saveRegistry(registry);
    const visible = isSingleMode ? activeProject ? [activeProject] : [] : getVisibleProjects(registry.projects, activeProject);
    sendJson(res, 200, { ok: true, id, remainingProjects: visible });
    return true;
  }
  if (req.method === "POST" && pathname === "/api/projects/active") {
    const body = await getBody(req, res);
    const { projectId } = body || {};
    if (isSingleMode) {
      sendJson(res, 200, { ok: true, activeProjectId: activeProject?.id, singleProject: true });
      return true;
    }
    const visibleProjects = getVisibleProjects(registry.projects, activeProject);
    if (projectId && visibleProjects.some((p) => p.id === projectId)) {
      registry.activeProjectId = projectId;
      saveRegistry(registry);
      sendJson(res, 200, { ok: true, activeProjectId: projectId });
      return true;
    }
    sendJson(res, 400, { error: "Invalid or missing projectId" });
    return true;
  }
  if (req.method === "GET" && (pathname === "/api/fs/browse" || pathname.startsWith("/api/fs/browse"))) {
    return handleFsBrowse(res, searchParams);
  }
  if (req.method === "POST" && /^\/api\/projects\/[^/]+\/detect-storage$/.test(pathname)) {
    const id = decodeURIComponent(pathname.match(/^\/api\/projects\/([^/]+)\/detect-storage$/)[1]);
    const p = registry.projects.find((proj) => proj.id === id);
    if (!p) {
      sendJson(res, 404, { error: "Project not found" });
      return true;
    }
    const detection = detectProjectStorage(p.repoPath);
    sendJson(res, 200, { ok: true, ...detection });
    return true;
  }
  if (req.method === "POST" && /^\/api\/projects\/[^/]+\/convert-to-md$/.test(pathname)) {
    const id = decodeURIComponent(pathname.match(/^\/api\/projects\/([^/]+)\/convert-to-md$/)[1]);
    const project = registry.projects.find((proj) => proj.id === id);
    if (!project || !project.repoPath) {
      sendJson(res, 400, { error: "Project not found or lacks repoPath" });
      return true;
    }
    const currentBacklog = readProjectBacklog2(project);
    const tasksDir = path46.join(project.repoPath, "backlog/tasks");
    if (!fs38.existsSync(tasksDir)) {
      fs38.mkdirSync(tasksDir, { recursive: true });
    }
    let converted = 0;
    for (const item of currentBacklog.items) {
      BacklogService.saveTask({ ...project, storageType: "markdown", backlogDir: "backlog" }, item);
      converted++;
    }
    project.storageType = "markdown";
    project.backlogDir = "backlog";
    saveRegistry(registry);
    sendJson(res, 200, {
      ok: true,
      message: `Convertidos ${converted} items a Backlog.md en ${tasksDir}`,
      convertedCount: converted,
      tasksDir
    });
    return true;
  }
  if (req.method === "POST" && /^\/api\/projects\/[^/]+\/convert-to-json$/.test(pathname)) {
    const id = decodeURIComponent(pathname.match(/^\/api\/projects\/([^/]+)\/convert-to-json$/)[1]);
    const project = registry.projects.find((proj) => proj.id === id);
    if (!project || !project.repoPath) {
      sendJson(res, 400, { error: "Project not found or lacks repoPath" });
      return true;
    }
    const currentBacklog = readProjectBacklog2(project);
    const jsonPath = path46.join(project.repoPath, ".gripm/backlog.json");
    const gripmDir = path46.dirname(jsonPath);
    if (!fs38.existsSync(gripmDir)) {
      fs38.mkdirSync(gripmDir, { recursive: true });
    }
    atomicWriteFileSync2(jsonPath, JSON.stringify(currentBacklog, null, 2), "utf8");
    project.storageType = "json";
    saveRegistry(registry);
    sendJson(res, 200, {
      ok: true,
      message: `Unificadas ${currentBacklog.items.length} tareas en ${jsonPath}`,
      savedPath: jsonPath
    });
    return true;
  }
  if (req.method === "GET" && /^\/api\/projects\/[^/]+\/export-json$/.test(pathname)) {
    const id = decodeURIComponent(pathname.match(/^\/api\/projects\/([^/]+)\/export-json$/)[1]);
    const project = registry.projects.find((proj) => proj.id === id);
    if (!project) {
      sendJson(res, 404, { error: "Project not found" });
      return true;
    }
    const backlog = readProjectBacklog2(project);
    sendJson(res, 200, {
      ok: true,
      project,
      data: backlog
    });
    return true;
  }
  if (req.method === "GET" && /^\/api\/projects\/[^/]+\/export-monolithic-md$/.test(pathname)) {
    const id = decodeURIComponent(pathname.match(/^\/api\/projects\/([^/]+)\/export-monolithic-md$/)[1]);
    const project = registry.projects.find((proj) => proj.id === id);
    if (!project) {
      sendJson(res, 404, { error: "Project not found" });
      return true;
    }
    const result = BacklogService.exportBacklogMd(project, { save: false });
    sendJson(res, 200, {
      ok: true,
      content: result.content
    });
    return true;
  }
  if (req.method === "POST" && /^\/api\/projects\/[^/]+\/export-monolithic-md$/.test(pathname)) {
    const id = decodeURIComponent(pathname.match(/^\/api\/projects\/([^/]+)\/export-monolithic-md$/)[1]);
    const project = registry.projects.find((proj) => proj.id === id);
    if (!project) {
      sendJson(res, 404, { error: "Project not found" });
      return true;
    }
    if (!project.repoPath) {
      sendJson(res, 400, { error: "Project lacks repoPath" });
      return true;
    }
    await getBody(req, res).catch(() => ({}));
    const result = BacklogService.exportBacklogMd(project, { save: true });
    sendJson(res, 200, {
      ok: true,
      content: result.content,
      savedPath: result.savedPath
    });
    return true;
  }
  if (req.method === "POST" && pathname === "/api/import") {
    return handleDocsImport(req, res, registry);
  }
  return false;
}
var init_projectsRoutes = __esm({
  "server/routes/projectsRoutes.ts"() {
    "use strict";
    init_registry();
    init_storage();
    init_backlogService();
    init_fsExplorer();
    init_atomicWrite();
    init_security();
    init_projectsImportBrowseRoutes();
  }
});

// server/routes/cyclesRoutes.ts
import fs39 from "node:fs";
import path47 from "node:path";
async function handleCyclesRoutes(req, res, pathname, searchParams, registry) {
  if (req.method === "POST" && pathname === "/api/releases") {
    const body = await getBody(req, res);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const project = registry.projects.find((p) => p.id === body.projectId) || registry.projects[0];
    if (!project) {
      sendJson(res, 400, { error: "Project not found" });
      return true;
    }
    const backlog = readProjectBacklog2(project);
    const requestedStatus = body.status === "released" ? "released" : "unreleased";
    const isReleased = requestedStatus === "released";
    const isUnreleased = requestedStatus === "unreleased";
    const existingIdx = backlog.releases.findIndex(
      (r) => body.id && r.id === body.id || body.version && (r.version === body.version || r.version?.replace(/^v/i, "") === body.version?.replace(/^v/i, ""))
    );
    const existingRel = existingIdx >= 0 ? backlog.releases[existingIdx] : null;
    let resolvedItemCodes = body.itemCodes;
    if (resolvedItemCodes === void 0 || Array.isArray(resolvedItemCodes) && resolvedItemCodes.length === 0 && existingRel && Array.isArray(existingRel.itemCodes) && existingRel.itemCodes.length > 0 && body.clearItemCodes !== true) {
      resolvedItemCodes = existingRel ? existingRel.itemCodes : [];
    }
    const release = {
      id: body.id || (existingRel ? existingRel.id : `rel-${(body.version || "1.0.0").replace(/\./g, "-")}-${Date.now()}`),
      projectId: project.id,
      version: body.version || (existingRel ? existingRel.version : "1.0.0"),
      date: body.date || (existingRel ? existingRel.date : now.split("T")[0]),
      title: body.title || (existingRel ? existingRel.title : isUnreleased ? `En Preparaci\xF3n: v${body.version}` : `Release v${body.version}`),
      summary: body.summary !== void 0 ? body.summary : existingRel ? existingRel.summary : "",
      itemCodes: resolvedItemCodes || [],
      markdownContent: body.markdownContent !== void 0 ? body.markdownContent : existingRel ? existingRel.markdownContent : "",
      createdAt: body.createdAt || (existingRel ? existingRel.createdAt : now),
      status: requestedStatus,
      targetDate: body.targetDate !== void 0 ? body.targetDate : existingRel ? existingRel.targetDate : void 0,
      scopeNotes: body.scopeNotes !== void 0 ? body.scopeNotes : existingRel ? existingRel.scopeNotes : void 0
    };
    const itemCodeSet = new Set((release.itemCodes || []).map((c7) => c7.toUpperCase()));
    const relVCLean = (release.version || "").replace(/^v/i, "");
    backlog.items = backlog.items.map((it) => {
      const codeUpper = (it.code || it.id || "").toUpperCase();
      const isItemInRelease = itemCodeSet.has(codeUpper);
      const prevRel = (it.targetRelease || it.release || "").replace(/^v/i, "");
      if (isReleased) {
        if (isItemInRelease) {
          const updated = {
            ...it,
            targetRelease: release.version,
            release: release.version,
            releasedAt: now,
            status: it.status === "ready" || it.status === "finish" ? "done" : it.status,
            completedAt: it.completedAt || now,
            updatedAt: now
          };
          if (isBacklogMdProject(project)) {
            BacklogService.saveTask(project, updated);
          }
          return updated;
        }
      } else {
        if (isItemInRelease) {
          if (it.targetRelease !== release.version || it.release !== release.version) {
            const updated = {
              ...it,
              targetRelease: release.version,
              release: release.version,
              milestone: it.milestone || release.version,
              updatedAt: now
            };
            if (isBacklogMdProject(project)) {
              BacklogService.saveTask(project, updated);
            }
            return updated;
          }
        } else if (prevRel === relVCLean) {
          const updated = {
            ...it,
            targetRelease: void 0,
            release: void 0,
            milestone: it.milestone && it.milestone.replace(/^v/i, "") === relVCLean ? void 0 : it.milestone,
            updatedAt: now
          };
          if (isBacklogMdProject(project)) {
            BacklogService.saveTask(project, updated);
          }
          return updated;
        }
      }
      return it;
    });
    const targetIdx = backlog.releases.findIndex((r) => r.id === release.id || r.version === release.version);
    if (targetIdx >= 0) {
      backlog.releases[targetIdx] = { ...backlog.releases[targetIdx], ...release };
    } else {
      backlog.releases.unshift(release);
    }
    writeProjectBacklog2(project, backlog);
    let archiveResult = void 0;
    if (isReleased && isBacklogMdProject(project) && body.autoArchive !== false) {
      const projectConfig = readProjectConfig(project);
      if (projectConfig?.archive?.autoOnRelease !== false) {
        try {
          archiveResult = BacklogService.archiveTasks(project, {
            release: release.version,
            includeDismissed: Boolean(projectConfig?.archive?.includeDismissed)
          });
        } catch (err) {
          console.warn(`[gripm Release] Auto-archive skipped for v${release.version}:`, err.message);
        }
      }
    }
    sendJson(res, 201, { ok: true, release, ...archiveResult ? { archiveResult } : {} });
    return true;
  }
  if (req.method === "DELETE" && pathname.startsWith("/api/releases/")) {
    const releaseId = decodeURIComponent(pathname.replace("/api/releases/", ""));
    const project = registry.projects.find((p) => p.id === registry.activeProjectId) || registry.projects[0];
    if (!project) {
      sendJson(res, 400, { error: "Project not found" });
      return true;
    }
    const backlog = readProjectBacklog2(project);
    const initialCount = backlog.releases.length;
    backlog.releases = (backlog.releases || []).filter((r) => r.id !== releaseId && r.version !== releaseId);
    writeProjectBacklog2(project, backlog);
    sendJson(res, 200, { ok: true, deleted: initialCount > backlog.releases.length });
    return true;
  }
  if (req.method === "POST" && pathname === "/api/releases/sync-legacy") {
    const body = await getBody(req, res);
    const project = registry.projects.find((p) => p.id === body.projectId) || registry.projects.find((p) => p.id === registry.activeProjectId) || registry.projects[0];
    if (!project) {
      sendJson(res, 400, { error: "Project not found" });
      return true;
    }
    const backlog = readProjectBacklog2(project);
    if (project.repoPath) {
      const parsed = parseReleaseNotesMd(project.repoPath, project.codePrefix, backlog.items);
      if (parsed.length > 0) {
        backlog.releases = parsed;
        const releasesPath = path47.join(project.repoPath, project.backlogDir || "backlog", "releases.json");
        try {
          if (!fs39.existsSync(path47.dirname(releasesPath))) fs39.mkdirSync(path47.dirname(releasesPath), { recursive: true });
          atomicWriteFileSync2(releasesPath, JSON.stringify(backlog.releases, null, 2), "utf8");
        } catch (err) {
          console.warn(`[gripm API] Error saving synced releases:`, err.message);
        }
        broadcastSse("backlog_changed", { projectId: project.id, action: "releases_synced", timestamp: Date.now() });
      }
    }
    sendJson(res, 200, {
      ok: true,
      releases: backlog.releases,
      count: backlog.releases.length
    });
    return true;
  }
  if (req.method === "GET" && (pathname === "/api/sprints" || pathname.startsWith("/api/sprints"))) {
    const projectId = searchParams.get("projectId") || registry.activeProjectId || registry.projects[0]?.id;
    const project = registry.projects.find((p) => p.id === projectId) || registry.projects[0];
    if (!project) {
      sendJson(res, 400, { error: "Project not found" });
      return true;
    }
    const backlog = readProjectBacklog2(project);
    sendJson(res, 200, { ok: true, sprints: backlog.sprints || [] });
    return true;
  }
  if (req.method === "POST" && pathname === "/api/sprints") {
    const body = await getBody(req, res);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const project = registry.projects.find((p) => p.id === body.projectId) || registry.projects.find((p) => p.id === registry.activeProjectId) || registry.projects[0];
    if (!project) {
      sendJson(res, 400, { error: "Project not found" });
      return true;
    }
    const backlog = readProjectBacklog2(project);
    backlog.sprints = backlog.sprints || [];
    const requestedStatus = body.status === "active" ? "active" : body.status === "completed" ? "completed" : "planned";
    if (requestedStatus === "active") {
      backlog.sprints = backlog.sprints.map((s) => s.status === "active" ? { ...s, status: "planned" } : s);
    }
    let sprintId = body.id ? String(body.id).trim() : "";
    while (sprintId.startsWith("sprint-sprint-")) {
      sprintId = sprintId.replace(/^sprint-/, "");
    }
    if (!sprintId || /^sprint-\d{10,}$/.test(sprintId)) {
      const nameMatch = (body.name || "").match(/sprint\s*(\d+)/i);
      if (nameMatch) {
        sprintId = `sprint-${nameMatch[1]}`;
      } else {
        let maxNum = -1;
        for (const s of backlog.sprints) {
          const m = (s.id || "").match(/^sprint-(\d+)$/);
          if (m) {
            const num = parseInt(m[1], 10);
            if (num > maxNum) maxNum = num;
          }
        }
        sprintId = `sprint-${maxNum >= 0 ? maxNum + 1 : backlog.sprints.length}`;
      }
    }
    const newSprint = {
      id: sprintId,
      projectId: project.id,
      name: (body.name || `Sprint ${backlog.sprints.length + 1}`).trim(),
      goal: body.goal || "",
      startDate: body.startDate || void 0,
      endDate: body.endDate || void 0,
      durationWeeks: body.durationWeeks || void 0,
      status: requestedStatus,
      createdAt: now
    };
    backlog.sprints.push(newSprint);
    writeProjectBacklog2(project, backlog);
    broadcastSse("backlog_changed", { projectId: project.id, action: "sprint_created", sprintId: newSprint.id, timestamp: Date.now() });
    sendJson(res, 201, { ok: true, sprint: newSprint });
    return true;
  }
  if (req.method === "PUT" && pathname.startsWith("/api/sprints/")) {
    const sprintId = decodeURIComponent(pathname.replace("/api/sprints/", ""));
    const body = await getBody(req, res);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const project = registry.projects.find((p) => p.id === body.projectId) || registry.projects.find((p) => p.id === registry.activeProjectId) || registry.projects[0];
    if (!project) {
      sendJson(res, 400, { error: "Project not found" });
      return true;
    }
    const backlog = readProjectBacklog2(project);
    backlog.sprints = backlog.sprints || [];
    const sIdx = backlog.sprints.findIndex((s) => s.id === sprintId || s.name === sprintId);
    if (sIdx === -1) {
      sendJson(res, 404, { error: "Sprint no encontrado" });
      return true;
    }
    const existingSprint = backlog.sprints[sIdx];
    const oldName = existingSprint.name;
    const newName = body.name ? body.name.trim() : oldName;
    const newStatus = body.status || existingSprint.status;
    if (newStatus === "active") {
      backlog.sprints = backlog.sprints.map((s) => s.id !== existingSprint.id && s.status === "active" ? { ...s, status: "planned" } : s);
    }
    const updatedSprint = {
      ...existingSprint,
      name: newName,
      goal: body.goal !== void 0 ? body.goal : existingSprint.goal,
      startDate: body.startDate !== void 0 ? body.startDate : existingSprint.startDate,
      endDate: body.endDate !== void 0 ? body.endDate : existingSprint.endDate,
      durationWeeks: body.durationWeeks !== void 0 ? body.durationWeeks : existingSprint.durationWeeks,
      status: newStatus,
      completedAt: newStatus === "completed" ? existingSprint.completedAt || now : void 0
    };
    backlog.sprints[sIdx] = updatedSprint;
    if (oldName && newName && oldName !== newName) {
      backlog.items.forEach((it) => {
        if (it.sprint === oldName || it.targetSprint === oldName) {
          it.sprint = newName;
          it.targetSprint = newName;
          if (isBacklogMdProject(project)) {
            BacklogService.saveTask(project, it);
          }
        }
      });
    }
    if (body.retro) {
      try {
        const retrosDir = path47.join(project.repoPath || "", project.backlogDir || "backlog", "retros");
        if (!fs39.existsSync(retrosDir)) {
          fs39.mkdirSync(retrosDir, { recursive: true });
        }
        const todayStr = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
        const sprintKey = String(updatedSprint.id || newName).toLowerCase().replace(/[^a-z0-9_-]/g, "-");
        const retroFile = path47.join(retrosDir, `${sprintKey}-retro.md`);
        const r = body.retro;
        const md = `# Retrospectiva - ${newName}

**Fecha:** ${todayStr}  
**Sprint:** ${newName}  
**Proyecto:** ${project.name}

---

## \u{1F7E2} Fortalezas (\xBFQu\xE9 funcion\xF3 bien y debe repetirse?)
${r.whatWentWell ? r.whatWentWell.trim() : "No se registraron comentarios espec\xEDficos."}

## \u{1F534} Problemas (\xBFQu\xE9 fall\xF3, se rompi\xF3 o tom\xF3 m\xE1s tiempo del esperado?)
${r.whatWentWrong ? r.whatWentWrong.trim() : "No se registraron incidentes cr\xEDticos."}

## \u{1F7E1} Eficiencia (\xBFQu\xE9 podr\xEDa haberse hecho en menos pasos o con menos tokens?)
${r.whatToImprove ? r.whatToImprove.trim() : "Flujo eficiente y directo."}

## \u{1F4CC} Acciones Concretas (Compromisos y Mejoras)
${Array.isArray(r.actions) && r.actions.length > 0 ? r.actions.map((act) => `- [ ] ${act}`).join("\n") : "- [ ] Continuar aplicando las buenas pr\xE1cticas establecidas."}
`;
        atomicWriteFileSync2(retroFile, md, "utf8");
      } catch (e) {
        console.warn("[Retro Save Error]", e.message);
      }
    }
    writeProjectBacklog2(project, backlog);
    broadcastSse("backlog_changed", { projectId: project.id, action: "sprint_updated", sprintId: updatedSprint.id, timestamp: Date.now() });
    sendJson(res, 200, { ok: true, sprint: updatedSprint });
    return true;
  }
  if (req.method === "GET" && (pathname === "/api/retros" || pathname.startsWith("/api/retros"))) {
    const projectId = searchParams.get("projectId");
    const project = registry.projects.find((p) => p.id === projectId) || registry.projects.find((p) => p.id === registry.activeProjectId) || registry.projects[0];
    if (!project) {
      sendJson(res, 400, { error: "Project not found" });
      return true;
    }
    const retrosDir = path47.join(project.repoPath || "", project.backlogDir || "backlog", "retros");
    if (!fs39.existsSync(retrosDir)) {
      sendJson(res, 200, { retros: [] });
      return true;
    }
    const files = fs39.readdirSync(retrosDir).filter((f) => f.endsWith(".md"));
    const retros = files.map((f) => {
      const full = path47.join(retrosDir, f);
      const raw = fs39.readFileSync(full, "utf8");
      const titleMatch = raw.match(/^#\s+(.+)$/m);
      const dateMatch = raw.match(/\*\*Fecha:\*\*\s*([^\n]+)/);
      return {
        file: f,
        sprintId: f.replace(/-retro\.md$/, ""),
        title: titleMatch ? titleMatch[1].trim() : f,
        date: dateMatch ? dateMatch[1].trim() : "",
        content: raw
      };
    });
    sendJson(res, 200, { retros });
    return true;
  }
  if (req.method === "DELETE" && pathname.startsWith("/api/sprints/")) {
    const sprintId = decodeURIComponent(pathname.replace("/api/sprints/", ""));
    const projectId = searchParams.get("projectId") || registry.activeProjectId || registry.projects[0]?.id;
    const project = registry.projects.find((p) => p.id === projectId) || registry.projects[0];
    if (!project) {
      sendJson(res, 400, { error: "Project not found" });
      return true;
    }
    const backlog = readProjectBacklog2(project);
    backlog.sprints = backlog.sprints || [];
    const sIdx = backlog.sprints.findIndex((s) => s.id === sprintId || s.name === sprintId);
    if (sIdx === -1) {
      sendJson(res, 404, { error: "Sprint no encontrado" });
      return true;
    }
    const deletedSprint = backlog.sprints[sIdx];
    backlog.sprints.splice(sIdx, 1);
    backlog.items.forEach((it) => {
      if (it.sprint === deletedSprint.name || it.targetSprint === deletedSprint.name || it.sprint === deletedSprint.id) {
        it.sprint = void 0;
        it.targetSprint = void 0;
        if (it.milestone && it.milestone.toLowerCase().includes("sprint")) {
          it.milestone = void 0;
        }
        if (isBacklogMdProject(project)) {
          BacklogService.saveTask(project, it);
        }
      }
    });
    writeProjectBacklog2(project, backlog);
    broadcastSse("backlog_changed", { projectId: project.id, action: "sprint_deleted", sprintId, timestamp: Date.now() });
    sendJson(res, 200, { ok: true, deleted: true });
    return true;
  }
  return false;
}
var init_cyclesRoutes = __esm({
  "server/routes/cyclesRoutes.ts"() {
    "use strict";
    init_storage();
    init_backlogService();
    init_registry();
    init_atomicWrite();
    init_sseManager();
    init_security();
  }
});

// server/routes/api.ts
import fs40 from "node:fs";
import path48 from "node:path";
async function handleApiRequest(req, res) {
  const url = req.url || "";
  const urlObj = new URL(url, "http://localhost");
  const pathname = decodeURIComponent(urlObj.pathname);
  const searchParams = urlObj.searchParams;
  try {
    const registry = getRegistry();
    const targetRepoEnv = process.env.GRIPM_TARGET_REPO;
    const targetRepo = targetRepoEnv ? path48.resolve(targetRepoEnv) : path48.resolve(process.cwd());
    const targetProject = registry.projects.find((p) => p.repoPath && path48.resolve(p.repoPath) === targetRepo);
    const projectConfig = targetProject || registry.projects[0] ? readProjectConfig(targetProject || registry.projects[0]) : null;
    const envMode = process.env.GRIPM_MODE;
    const configuredMode = envMode || projectConfig?.mode;
    const isMultiMode = configuredMode === "multi";
    const isSingleMode = configuredMode === "single" ? true : isMultiMode ? false : registry.projects.length <= 1;
    let activeProject = isSingleMode ? targetProject || registry.projects.find((p) => p.id === registry.activeProjectId) || registry.projects[0] : registry.projects.find((p) => p.id === registry.activeProjectId) || targetProject || registry.projects[0];
    if (activeProject && activeProject.repoPath) {
      const identity = resolveProjectIdentity(activeProject.repoPath);
      activeProject = {
        ...activeProject,
        id: identity.id || activeProject.id,
        name: identity.name || activeProject.name,
        codePrefix: identity.codePrefix || activeProject.codePrefix
      };
    }
    if (!activeProject && targetRepo) {
      const identity = resolveProjectIdentity(targetRepo);
      activeProject = {
        id: identity.id,
        name: identity.name,
        codePrefix: identity.codePrefix,
        repoPath: targetRepo,
        storageType: "markdown",
        backlogDir: "backlog",
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
    }
    if (pathname.startsWith("/api/audit")) {
      const handled = await handleAuditRoutes(req, res, pathname, activeProject, registry);
      if (handled) return;
    }
    if (pathname.startsWith("/api/product-context")) {
      const handled = await handleProductContextRoutes(req, res, pathname, activeProject, registry);
      if (handled) return;
    }
    if (pathname.startsWith("/api/github")) {
      const handled = await handleGithubBridgeRoutes(req, res, pathname, activeProject, registry);
      if (handled) return;
    }
    if (pathname.startsWith("/api/tasks/")) {
      const handledEvidence = await handleEvidenceRoutes(req, res, pathname, activeProject, registry);
      if (handledEvidence) return;
      const handledGithub = await handleGithubBridgeRoutes(req, res, pathname, activeProject, registry);
      if (handledGithub) return;
    }
    if (req.method === "GET" && pathname === "/api/settings") {
      const urlObj2 = new URL(`http://localhost${url}`);
      const projectId = urlObj2.searchParams.get("projectId");
      const project = isSingleMode && activeProject ? activeProject : registry.projects.find((p) => p.id === (projectId || registry.activeProjectId)) || registry.projects[0];
      const config = readProjectConfig(project);
      return sendJson(res, 200, { ok: true, config, projectId: project?.id });
    }
    if (req.method === "POST" && pathname === "/api/settings") {
      const body = await getBody(req, res);
      const projectId = body.projectId || registry.activeProjectId;
      const project = isSingleMode && activeProject ? activeProject : registry.projects.find((p) => p.id === projectId) || registry.projects[0];
      const configToSave = body.config || body;
      if (configToSave.mode === "multi" || configToSave.mode === "single") {
        process.env.GRIPM_MODE = configToSave.mode;
      }
      const savedPath = writeProjectConfig(configToSave, project);
      clearAuditCache(project?.repoPath);
      broadcastSse("settings_changed", {
        projectId: project?.id,
        config: configToSave,
        timestamp: Date.now()
      });
      return sendJson(res, 200, {
        ok: true,
        config: readProjectConfig(project),
        savedPath
      });
    }
    if (req.method === "GET" && (pathname === "/api/data" || url === "/api/data")) {
      const includeArchived = searchParams.get("includeArchived") === "true";
      const allItems = [];
      const allReleases = [];
      const allSprints = [];
      const resolvedProjects = [];
      const projectsToProcess = isSingleMode && activeProject ? [activeProject] : getVisibleProjects(registry.projects, activeProject);
      for (const p of projectsToProcess) {
        const backlog = readProjectBacklog2(p, { includeArchived });
        const proj = backlog.project || p;
        const docsPath = getProjectDocsPath(proj);
        resolvedProjects.push({
          ...proj,
          docsPath: docsPath || void 0,
          hasDocs: Boolean(docsPath)
        });
        allItems.push(...backlog.items || []);
        allReleases.push(...backlog.releases || []);
        allSprints.push(...backlog.sprints || []);
      }
      const resolvedActiveId = activeProject?.id || registry.activeProjectId || resolvedProjects[0]?.id || "";
      const updateInfo = getCachedUpdateInfo(appVersion);
      checkForUpdates(appVersion).catch(() => {
      });
      return sendJson(res, 200, {
        projects: resolvedProjects,
        activeProjectId: resolvedActiveId,
        singleProject: isSingleMode,
        items: allItems,
        releases: allReleases,
        sprints: allSprints,
        updateAvailable: updateInfo || null,
        lastUpdated: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    if (req.method === "POST" && pathname === "/api/archive") {
      const body = await getBody(req, res);
      const projectId = body?.projectId || searchParams.get("projectId") || registry.activeProjectId;
      const project = isSingleMode && activeProject ? activeProject : registry.projects.find((p) => p.id === projectId) || registry.projects[0];
      if (!project) return sendJson(res, 400, { error: "No active project found" });
      try {
        const result = BacklogService.archiveTasks(project, {
          release: body?.release,
          includeDismissed: body?.includeDismissed === true,
          dryRun: body?.dryRun === true
        });
        if (!result.dryRun && (result.archivedCount > 0 || result.dismissedCount > 0)) {
          broadcastSse("backlog_changed", {
            projectId: project.id,
            action: "archived",
            count: result.archivedCount + result.dismissedCount,
            timestamp: Date.now()
          });
        }
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message || "Archive failed" });
      }
    }
    if (req.method === "GET" && pathname === "/api/updates") {
      const cached = getCachedUpdateInfo(appVersion);
      return sendJson(res, 200, {
        currentVersion: appVersion,
        update: cached || null
      });
    }
    if (req.method === "POST" && pathname === "/api/items") {
      const body = await getBody(req, res);
      const project = registry.projects.find((p) => p.id === (body.projectId || registry.projects[0]?.id)) || registry.projects[0];
      if (!project) return sendJson(res, 400, { error: "No active project found" });
      try {
        const result = BacklogService.createTask(project, body);
        return sendJson(res, 201, {
          ok: true,
          item: result.task,
          task: result.task,
          savedFile: result.savedFile
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message || "Failed to create task" });
      }
    }
    if (req.method === "POST" && pathname === "/api/items/bulk") {
      const body = await getBody(req, res);
      const explicitProjectId = body.projectId || searchParams.get("projectId");
      const targetProject2 = explicitProjectId ? registry.projects.find((p) => p.id === explicitProjectId) : registry.projects.find((p) => p.id === registry.activeProjectId) || registry.projects[0];
      if (!targetProject2) {
        return sendJson(res, 400, { error: "No active project found for bulk update" });
      }
      const targetFilter = {
        taskIds: body.taskIds,
        filterPrefix: body.filterPrefix,
        filterStatus: body.filterStatus,
        items: body.items
      };
      const updates = body.updates || body;
      const result = BacklogService.bulkUpdateTasks(targetProject2, targetFilter, updates, { force: body.force });
      broadcastSse("backlog_changed", {
        projectId: targetProject2.id,
        action: "bulk_updated",
        count: result.updatedCount,
        timestamp: Date.now()
      });
      return sendJson(res, 200, {
        ok: result.ok,
        updatedCount: result.updatedCount,
        count: result.updatedCount,
        updatedIds: result.updatedIds,
        failedUpdates: result.failedUpdates
      });
    }
    if (req.method === "PUT" && pathname.startsWith("/api/items/")) {
      const id = decodeURIComponent(pathname.replace("/api/items/", ""));
      const body = await getBody(req, res);
      const explicitProjectId = body?.projectId || searchParams.get("projectId");
      const candidateProjects = explicitProjectId ? registry.projects.filter((p) => p.id === explicitProjectId) : [
        registry.projects.find((p) => p.id === registry.activeProjectId),
        ...registry.projects.filter((p) => p.id !== registry.activeProjectId)
      ].filter(Boolean);
      for (const p of candidateProjects) {
        try {
          const result = BacklogService.updateTask(p, id, body, {
            force: body?.force,
            expectedMtime: body?.expectedMtime
          });
          if (result.ok) {
            return sendJson(res, 200, {
              ok: true,
              item: result.updatedTask,
              updatedTask: result.updatedTask,
              warning: result.warning,
              audit: result.audit
            });
          }
        } catch (err) {
          if (err instanceof ConflictError || err?.conflict || err?.name === "ConflictError") {
            return sendJson(res, 409, {
              error: "conflict",
              message: err.message,
              currentMtime: err.currentMtime,
              currentItem: err.currentItem
            });
          }
          if (err?.message && (err.message.includes("Gatekeeper") || err.message.includes("[Validation]"))) {
            return sendJson(res, 400, { error: err.message });
          }
          if (err?.message && (err.message.includes("not found") || err.message.includes("no encontrada"))) {
            continue;
          }
          return sendJson(res, 400, { error: err.message });
        }
      }
      return sendJson(res, 404, { error: "Item not found in any registered project" });
    }
    if (req.method === "PATCH" && /^\/api\/items\/[^/]+\/restore$/.test(pathname)) {
      const id = decodeURIComponent(pathname.replace("/api/items/", "").replace("/restore", ""));
      const explicitProjectId = searchParams.get("projectId");
      const candidateProjects = explicitProjectId ? registry.projects.filter((p) => p.id === explicitProjectId) : [
        registry.projects.find((p) => p.id === registry.activeProjectId),
        ...registry.projects.filter((p) => p.id !== registry.activeProjectId)
      ].filter(Boolean);
      for (const p of candidateProjects) {
        const restored = BacklogService.restoreTask(p, id);
        if (restored) {
          broadcastSse("change", { type: "item_restored", id });
          return sendJson(res, 200, { ok: true, id });
        }
      }
      return sendJson(res, 404, { error: "Item not found" });
    }
    if (req.method === "DELETE" && pathname.startsWith("/api/items/")) {
      const isPurge = searchParams.get("purge") === "true";
      const id = decodeURIComponent(pathname.replace("/api/items/", ""));
      const explicitProjectId = searchParams.get("projectId");
      const candidateProjects = explicitProjectId ? registry.projects.filter((p) => p.id === explicitProjectId) : [
        registry.projects.find((p) => p.id === registry.activeProjectId),
        ...registry.projects.filter((p) => p.id !== registry.activeProjectId)
      ].filter(Boolean);
      for (const p of candidateProjects) {
        try {
          const resDel = BacklogService.deleteTask(p, id, { purge: isPurge });
          if (resDel.ok) {
            broadcastSse("change", {
              type: isPurge ? "item_purged" : "item_soft_deleted",
              id
            });
            return sendJson(res, 200, {
              ok: true,
              id,
              purged: isPurge ? true : void 0,
              softDeleted: !isPurge ? true : void 0
            });
          }
        } catch (err) {
          return sendJson(res, 400, { error: err.message });
        }
      }
      return sendJson(res, 404, { error: "Item not found in any registered project" });
    }
    const handledProjects = await handleProjectsRoutes(req, res, pathname, url, searchParams, activeProject, registry, isSingleMode);
    if (handledProjects) return;
    const handledCycles = await handleCyclesRoutes(req, res, pathname, searchParams, registry);
    if (handledCycles) return;
    sendJson(res, 404, { error: "Endpoint not found" });
  } catch (err) {
    if (err?.statusCode === 413) {
      return;
    }
    console.error("[gripm API Error]", err);
    sendJson(res, 500, { error: err.message || "Internal server error" });
  }
}
var appVersion;
var init_api = __esm({
  "server/routes/api.ts"() {
    "use strict";
    init_registry();
    init_storage();
    init_backlogService();
    init_sseManager();
    init_security();
    init_registryConfig();
    init_updateChecker();
    init_audit();
    init_evidence();
    init_productContext();
    init_githubBridge();
    init_projectsRoutes();
    init_cyclesRoutes();
    appVersion = "1.0.0";
    try {
      const pkg = JSON.parse(fs40.readFileSync(path48.resolve(PKG_ROOT3, "package.json"), "utf8"));
      if (pkg.version) appVersion = pkg.version;
    } catch {
    }
  }
});

// server/plugin.ts
var plugin_exports = {};
__export(plugin_exports, {
  gripmApi: () => gripmApi
});
function gripmApi() {
  const apiMiddleware = (req, res, next) => {
    applySecurityHeaders(res);
    const url = req.url || "";
    const pathname = url.split("?")[0];
    if (!pathname.startsWith("/api/")) {
      return next();
    }
    const sec = validateSecurity(req, res);
    if (!sec) {
      return;
    }
    const method = (req.method || "GET").toUpperCase();
    if (method === "GET" && pathname === "/api/events") {
      const originHeader = req.headers.origin;
      return handleSseRoute(req, res, originHeader, sec.isAllowedOrigin);
    }
    handleApiRequest(req, res);
  };
  return {
    name: "vite-plugin-gripm-api",
    // DEV-190: exposed so tests (and embedders) can release the filesystem
    // watchers without waiting for a server close event. `fs.watch()` handles
    // cannot be unref'd, so an explicit release is the only way out.
    closeWatchers,
    configureServer(server) {
      setupProjectWatchers();
      server.middlewares.use(apiMiddleware);
      const httpServer = server.httpServer;
      if (httpServer && typeof httpServer.once === "function") {
        httpServer.once("close", () => closeWatchers());
      }
      if (typeof server.listen === "function") {
        const origListen = server.listen.bind(server);
        server.listen = async (...args2) => {
          const res = await origListen(...args2);
          if (server.resolvedUrls?.local) {
            server.resolvedUrls.local = server.resolvedUrls.local.map(
              (u) => u.replace("127.0.0.1", "localhost")
            );
          }
          return res;
        };
      }
    },
    configurePreviewServer(server) {
      setupProjectWatchers();
      server.middlewares.use(apiMiddleware);
      if (typeof server.listen === "function") {
        const origListen = server.listen.bind(server);
        server.listen = async (...args2) => {
          const res = await origListen(...args2);
          if (server.resolvedUrls?.local) {
            server.resolvedUrls.local = server.resolvedUrls.local.map(
              (u) => u.replace("127.0.0.1", "localhost")
            );
          }
          return res;
        };
      }
    }
  };
}
var init_plugin = __esm({
  "server/plugin.ts"() {
    "use strict";
    init_sseManager();
    init_security();
    init_api();
  }
});

// scripts/gripm-runner.js
init_registryConfig();
init_updateChecker();
import fs42 from "node:fs";
import path50 from "node:path";
import os3 from "node:os";
import { fileURLToPath as fileURLToPath9 } from "node:url";

// scripts/initScaffold.js
init_registryConfig();
import fs12 from "node:fs";
import path12 from "node:path";

// scripts/init/catalog.js
import fs3 from "node:fs";
import path3 from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";
var __filename2 = fileURLToPath2(import.meta.url);
var __dirname2 = path3.dirname(__filename2);
function findPackageRoot(startDir) {
  let curr = startDir;
  while (curr && curr !== path3.dirname(curr)) {
    if (fs3.existsSync(path3.join(curr, "package.json"))) {
      return curr;
    }
    curr = path3.dirname(curr);
  }
  return path3.resolve(startDir, "../..");
}
var PKG_ROOT = findPackageRoot(__dirname2);
var SOLO_PRESET = {
  id: "solo",
  governanceTier: "lite",
  nameEn: "Solo / Minimal",
  nameEs: "Solo / Minimal",
  descriptionEn: "Kanban + MCP + mechanical gates (all add-ons toggleable anytime in Settings)",
  descriptionEs: "Kanban + MCP + gates mec\xE1nicos (todos los add-ons activables en Settings)",
  methodology: "kanban",
  defaultView: "kanban",
  mode: "single",
  modules: {
    sprint: false,
    release: false,
    timeline: false,
    metrics: false,
    calendar: false
  },
  kanban: {
    showIdeasByDefault: false,
    showDoneHistoryByDefault: false,
    wipLimits: {
      "col-doing": 0,
      "col-review": 0,
      "col-ready": 0
    }
  },
  estimation: {
    enabled: false,
    method: "fibonacci"
  },
  assets: {
    skill: true,
    agentsMd: false,
    packageJson: true,
    gitignore: true
  }
};
var LITE_PRESET = {
  ...SOLO_PRESET,
  id: "lite",
  governanceTier: "lite",
  nameEn: "Lite AI-First",
  nameEs: "Lite AI-First",
  descriptionEn: "Zero-ceremony Kanban + MCP + standalone skills (no mandatory sprint or git branch ceremony)",
  descriptionEs: "Kanban cero ceremonia + MCP + skills independientes (sin sprints ni ceremonia git obligatoria)"
};
var STANDARD_PRESET = {
  id: "standard",
  governanceTier: "standard",
  playbookPreset: "pragmatic",
  nameEn: "Standard Board + Playbook",
  nameEs: "Standard Board + Playbook",
  descriptionEn: "Kanban + Releases + MCP + pragmatic Playbook workflow and AGENTS.md guide",
  descriptionEs: "Kanban + Releases + MCP + flujo pragm\xE1tico de Playbook y gu\xEDa AGENTS.md",
  methodology: "kanban",
  defaultView: "kanban",
  mode: "single",
  modules: {
    sprint: false,
    release: true,
    timeline: false,
    metrics: false,
    calendar: false
  },
  kanban: {
    showIdeasByDefault: false,
    showDoneHistoryByDefault: false,
    wipLimits: {
      "col-doing": 0,
      "col-review": 0,
      "col-ready": 0
    }
  },
  estimation: {
    enabled: false,
    method: "fibonacci"
  },
  assets: {
    skill: true,
    agentsMd: true,
    packageJson: true,
    gitignore: true
  }
};
var HYBRID_PRESET = {
  id: "hybrid",
  governanceTier: "standard",
  nameEn: "Hybrid Team / Agile",
  nameEs: "Hybrid Team / Agile",
  descriptionEn: "Adds Sprints/Cycles, Releases, Changelog, Timeline, Metrics & AGENTS.md governance",
  descriptionEs: "Suma Sprints/Cycles, Releases, Changelog, Timeline, M\xE9tricas y gobernanza AGENTS.md",
  methodology: "scrum",
  defaultView: "kanban",
  mode: "single",
  modules: {
    sprint: true,
    release: true,
    timeline: true,
    metrics: true,
    calendar: true
  },
  kanban: {
    showIdeasByDefault: true,
    showDoneHistoryByDefault: false,
    wipLimits: {
      "col-doing": 0,
      "col-review": 0,
      "col-ready": 0
    }
  },
  estimation: {
    enabled: true,
    method: "fibonacci"
  },
  assets: {
    skill: true,
    agentsMd: true,
    packageJson: true,
    gitignore: true
  }
};
var STRICT_PRESET = {
  ...HYBRID_PRESET,
  id: "strict",
  governanceTier: "strict",
  playbookPreset: "strict",
  guardrails: {
    enforceLocCeiling: true
  },
  nameEn: "Strict Governance",
  nameEs: "Gobernanza Estricta (Strict)",
  descriptionEn: "Full Agile + strict mechanical gates, 1000 LOC guardrail, and dev -> main release discipline",
  descriptionEs: "\xC1gil completo + gates mec\xE1nicos estrictos, techo de 1000 LOC y disciplina de release dev -> main"
};
function normalizePresetId(raw) {
  const val = String(raw || "").trim().toLowerCase();
  if (val === "lite" || val === "zero-ceremony") return "lite";
  if (val === "standard" || val === "pragmatic") return "standard";
  if (val === "strict" || val === "enterprise") return "strict";
  if (val === "hybrid" || val === "full" || val === "team" || val === "agile") return "hybrid";
  if (val === "solo" || val === "minimal") return "solo";
  return null;
}
var PRESETS = {
  lite: LITE_PRESET,
  standard: STANDARD_PRESET,
  strict: STRICT_PRESET,
  solo: SOLO_PRESET,
  hybrid: HYBRID_PRESET,
  // Backward-compatible aliases (DEV-398)
  minimal: SOLO_PRESET,
  full: HYBRID_PRESET
};
function renderManifest(plan, isEn = true) {
  const on = "[ON] ";
  const off = "[OFF]";
  const rows = [
    { label: isEn ? "Methodology" : "Metodologia", state: `${plan.methodology || "kanban"}` },
    { label: isEn ? "Mode" : "Modo", state: plan.mode === "multi" ? isEn ? "Multi-Project Hub" : "Hub Multi-Proyecto" : isEn ? "Single-Project" : "Mono-Proyecto" },
    { label: isEn ? "Kanban board" : "Tablero Kanban", state: on },
    { label: isEn ? "Releases module" : "Modulo Releases", state: plan.modules?.release ? on : off },
    { label: isEn ? "Sprints module" : "Modulo Sprints", state: plan.modules?.sprint ? on : off },
    { label: isEn ? "Timeline / Roadmap" : "Timeline / Roadmap", state: plan.modules?.timeline ? on : off },
    { label: isEn ? "Metrics / Analytics" : "Metricas / Analitica", state: plan.modules?.metrics ? on : off },
    { label: isEn ? "Calendar export (.ics)" : "Exportacion Calendario", state: plan.modules?.calendar ? on : off },
    { label: isEn ? "Estimation (Story points)" : "Estimacion de puntos", state: plan.estimation?.enabled ? `${on} (${plan.estimation?.method || "fibonacci"})` : off },
    { label: isEn ? "Ideas / Discovery column" : "Columna Ideas / Descubrimiento", state: plan.kanban?.showIdeasByDefault ? on : off },
    { label: isEn ? "Agent skill (.agents/skills/gripm)" : "Skill de agente (.agents/skills/gripm)", state: plan.assets?.skill ? on : off },
    { label: isEn ? "AGENTS.md governance guide" : "Guia AGENTS.md de gobernanza", state: plan.assets?.agentsMd ? on : off },
    { label: isEn ? 'package.json scripts ("board", "mcp")' : 'Scripts en package.json ("board", "mcp")', state: plan.assets?.packageJson ? on : off },
    { label: isEn ? ".gitignore cache rules" : "Reglas de cache en .gitignore", state: plan.assets?.gitignore ? on : off },
    { label: isEn ? "Gripm Playbook framework" : "Framework Gripm Playbook", state: plan.playbook ? on : off }
  ];
  const header = isEn ? "  Capability Manifest ([ON] active, [OFF] available in Settings):\n  " + "-".repeat(60) : "  Manifiesto de Capacidades ([ON] activo, [OFF] disponible en Configuracion):\n  " + "-".repeat(60);
  const lines = rows.map((r) => `  ${r.state.padEnd(6)} ${r.label}`);
  return `${header}
${lines.join("\n")}
  ${"-".repeat(60)}`;
}
function getSkillTemplate(language = "en") {
  const isEn = String(language).toLowerCase() === "en";
  const skillFile = isEn ? "SKILL.en.md" : "SKILL.es.md";
  const sourceGripmSkill = path3.join(PKG_ROOT, ".agents/skills/gripm", skillFile);
  if (fs3.existsSync(sourceGripmSkill)) {
    try {
      return fs3.readFileSync(sourceGripmSkill, "utf8");
    } catch {
    }
  }
  const baseGripm = path3.join(PKG_ROOT, ".agents/skills/gripm/SKILL.md");
  if (fs3.existsSync(baseGripm)) {
    try {
      return fs3.readFileSync(baseGripm, "utf8");
    } catch {
    }
  }
  console.warn(`[gripm init] WARNING: Could not find canonical skill template in "${sourceGripmSkill}". Generating basic stub.`);
  return "# gripm Agent Skill\n";
}
var CANONICAL_AGENTS_EN = `# AI Agent Contribution Guide (AGENTS.md)

Welcome to **{{projectName}}**. When working on this repository, AI agents (Antigravity, Cursor, Claude Code) and human developers must strictly adhere to the following guidelines:

## 1. Dogfooding and Living Backlog
- **Every code modification must be associated with a task in \`backlog/tasks/\`**.
- Move the task to \`doing\` before writing code.
- Check acceptance criteria (\`- [x]\`) live as they are completed.
- **Canonical Limit of Development: Only up to \`ready\`**. The agent NEVER promotes a task to \`done\` during the sprint. The \`ready\` status (Ready for Release) is the terminal development state in a sprint.
- The \`done\` status belongs exclusively to formally released versions.
- Include the task \`.md\` file in the same commit as the code changes.

## 2. gripm MCP Server
Use gripm tools (\`gripm-mcp\` or \`npm run mcp\`):
- \`gripm_list_tasks\`: Token-efficient task listing and filtering.
- \`gripm_get_task\`: Read full task details and acceptance criteria.
- \`gripm_update_task\`: Update status, plan, and check criteria sequentially.
- \`gripm_sync_backlog\`: Automatically reconcile tasks and regenerate \`BACKLOG.md\`.

## 3. Pre-Commit Safeguards & Developer Sovereignty
- **Prohibited \`git commit\` by Deduction**: The agent only stages workspace changes and validates tests and typing (\`tsc\`). Execute \`git commit\` **solely upon explicit textual instruction from the user**.
- **Zero Inferred Releases**: Belonging to a sprint does not imply having a release assigned. Release fields remain unassigned until explicitly set by the user.
`;
var CANONICAL_AGENTS_ES = `# Gu\xEDa de Contribuci\xF3n para Agentes de IA (AGENTS.md)

Bienvenido a **{{projectName}}**. Al trabajar en este repositorio, tanto agentes de IA (Antigravity, Cursor, Claude Code) como desarrolladores humanos deben adherirse a las siguientes normas:

## 1. Dogfooding y Backlog Vivo
- **Toda modificaci\xF3n de c\xF3digo debe estar asociada a una tarea en \`backlog/tasks/\`**.
- Pasa la tarea a \`doing\` antes de comenzar a codificar.
- Tilda los criterios de aceptaci\xF3n (\`- [x]\`) en vivo a medida que se cumplan.
- **L\xEDmite Can\xF3nico del Desarrollo: S\xF3lo hasta \`ready\`**. El agente NUNCA promueve una tarea a \`done\` durante el sprint. El estado \`ready\` (Ready for Release) es el estado terminal del desarrollo en el sprint.
- El estado \`done\` pertenece exclusivamente al Release formalmente liberado.
- Incluye el archivo \`.md\` de la tarea en el mismo commit que el c\xF3digo.

## 2. Servidor MCP de gripm
Usa las herramientas de gripm (\`gripm-mcp\` o \`npm run mcp\`):
- \`gripm_list_tasks\`: Lista y filtra tareas con m\xEDnimo consumo de tokens.
- \`gripm_get_task\`: Lee detalles y criterios de aceptaci\xF3n.
- \`gripm_update_task\`: Actualiza estado, plan y tilda criterios secuencialmente.
- \`gripm_sync_backlog\`: Reconcilia tareas y regenera \`BACKLOG.md\` autom\xE1ticamente.

## 3. Salvaguarda Pre-Commit y Soberan\xEDa del Desarrollador
- **Prohibido \`git commit\` por deducci\xF3n**: El agente solo prepara los cambios en el \xE1rbol de trabajo y valida pruebas y tipado (\`tsc\`). Se ejecuta \`git commit\` **\xFAnica y exclusivamente ante una orden textual y expl\xEDcita del usuario**.
- **Cero Releases Falsos**: Pertenecer a un sprint no implica tener versi\xF3n asignada. Los campos de release permanecen sin asignar hasta decisi\xF3n expresa del usuario.
`;
function getAgentsMdTemplate(projectName, language = "en") {
  const isEn = String(language).toLowerCase() === "en";
  const filename = isEn ? "AGENTS.en.md" : "AGENTS.es.md";
  const primaryPath = path3.join(PKG_ROOT, "scripts", "templates", filename);
  const fallbackPath = path3.join(PKG_ROOT, ".agents", filename);
  const templatePath = fs3.existsSync(primaryPath) ? primaryPath : fallbackPath;
  if (fs3.existsSync(templatePath)) {
    try {
      return fs3.readFileSync(templatePath, "utf8").replace(/\{\{projectName\}\}/g, projectName);
    } catch {
    }
  }
  const embedded = isEn ? CANONICAL_AGENTS_EN : CANONICAL_AGENTS_ES;
  return embedded.replace(/\{\{projectName\}\}/g, projectName);
}

// scripts/init/prompts.js
async function promptLanguage(rl) {
  const answer = await rl.question(
    "  1. Language / Idioma:\n     [1] English (en) [Default]\n     [2] Espa\xF1ol (es)\n     Select option / Selecciona opci\xF3n [1]: "
  );
  const trimmed = answer.trim().toLowerCase();
  return trimmed === "2" || trimmed === "es" ? "es" : "en";
}
async function promptSuite(rl, isEn = true) {
  const promptText = isEn ? "\n  2. Suite Products to configure:\n     [1] Gripm Board & MCP (Kanban board, MCP server & Cockpit) [Default]\n     [2] Gripm Playbook (Multi-agent agile framework & UX auditor)\n     [3] Both (Gripm Board + Gripm Playbook)\n     [4] None (Cancel)\n     Select option [1]: " : "\n  2. Productos de la Suite a configurar:\n     [1] Gripm Board & MCP (Tablero Kanban, servidor MCP y Cockpit) [Default]\n     [2] Gripm Playbook (Framework agil multi-agente y auditor UX)\n     [3] Ambos (Gripm Board + Gripm Playbook)\n     [4] Ninguno (Cancelar)\n     Selecciona opci\xF3n [1]: ";
  const answer = await rl.question(promptText);
  const trimmed = answer.trim();
  if (trimmed === "2") return "playbook";
  if (trimmed === "3") return "both";
  if (trimmed === "4") return "none";
  return "board";
}
async function promptIdentity(rl, defaultName, defaultPrefix, isEn = true) {
  const namePrompt = isEn ? `
  3. Project name [${defaultName}]: ` : `
  3. Nombre del proyecto [${defaultName}]: `;
  const nameAnswer = await rl.question(namePrompt);
  const projectName = nameAnswer.trim() || defaultName;
  let suggestedPrefix = defaultPrefix;
  if (nameAnswer.trim()) {
    suggestedPrefix = projectName.replace(/^@[^/]+\//, "").replace(/[^a-zA-Z0-9]/g, "").substring(0, 4).toUpperCase() || "PROJ";
  }
  const prefixPrompt = isEn ? `     Task code prefix [${suggestedPrefix}] (2-10 alphanumeric chars): ` : `     Prefijo de c\xF3digo para tareas [${suggestedPrefix}] (2-10 caracteres alfanum\xE9ricos): `;
  const prefixAnswer = await rl.question(prefixPrompt);
  let codePrefix = prefixAnswer.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  if (codePrefix.length < 2) {
    codePrefix = suggestedPrefix;
  } else if (codePrefix.length > 10) {
    codePrefix = codePrefix.substring(0, 10);
  }
  const projectId = projectName.toLowerCase().replace(/^@[^/]+\//, "").replace(/[^a-z0-9_-]/g, "-");
  return { projectName, projectId, codePrefix };
}
async function promptPreset(rl, isEn = true, recommendedPreset = "lite") {
  const recNorm = String(recommendedPreset || "lite").toLowerCase();
  const defaultOption = recNorm === "strict" ? "3" : recNorm === "standard" || recNorm === "hybrid" || recNorm === "full" ? "2" : "1";
  const recBadge1 = defaultOption === "1" ? isEn ? " [Recommended]" : " [Recomendado]" : "";
  const recBadge2 = defaultOption === "2" ? isEn ? " [Recommended]" : " [Recomendado]" : "";
  const recBadge3 = defaultOption === "3" ? isEn ? " [Recommended]" : " [Recomendado]" : "";
  const promptText = isEn ? `
  4. Select Progressive Preset (all modules can be toggled anytime in Settings):
     [1] Lite AI-First (Zero-ceremony Kanban + MCP + standalone skills)${recBadge1}
     [2] Standard Board + Playbook (Kanban + Releases + MCP + pragmatic Playbook)${recBadge2}
     [3] Strict Governance (Full Agile + strict gates + 1000 LOC ceiling + dev -> main)${recBadge3}
     Select option [${defaultOption}]: ` : `
  4. Seleccionar Preset Progresivo (todos los m\xF3dulos se ajustan en cualquier momento en Settings):
     [1] Lite AI-First (Kanban cero ceremonia + MCP + skills independientes)${recBadge1}
     [2] Standard Board + Playbook (Kanban + Releases + MCP + Playbook pragm\xE1tico)${recBadge2}
     [3] Gobernanza Estricta / Strict (\xC1gil completo + gates estrictos + techo 1000 LOC)${recBadge3}
     Selecciona opci\xF3n [${defaultOption}]: `;
  const answer = await rl.question(promptText);
  const trimmed = answer.trim().toLowerCase();
  if (trimmed === "1" || trimmed === "lite" || trimmed === "solo" || trimmed === "minimal") return "lite";
  if (trimmed === "2" || trimmed === "standard" || trimmed === "hybrid" || trimmed === "full") return "standard";
  if (trimmed === "3" || trimmed === "strict") return "strict";
  return defaultOption === "3" ? "strict" : defaultOption === "2" ? "standard" : "lite";
}
async function promptConfirm(rl, question, defaultYes = true) {
  const suffix = defaultYes ? " (Y/n) [Y]: " : " (y/N) [N]: ";
  const answer = await rl.question(`
  ${question}${suffix}`);
  const trimmed = answer.trim().toLowerCase();
  if (!trimmed) return defaultYes;
  return trimmed === "y" || trimmed === "yes" || trimmed === "s" || trimmed === "si" || trimmed === "s\xED";
}
function printDiagnosticSnapshot(report, { hasTypeScript, recommendedProfile, isEn }) {
  const isColorSupported7 = !process.env.NO_COLOR && (Boolean(process.stdout.isTTY) || Boolean(process.env.FORCE_COLOR));
  const c7 = {
    bold: (s) => isColorSupported7 ? `\x1B[1m${s}\x1B[0m` : s,
    dim: (s) => isColorSupported7 ? `\x1B[2m${s}\x1B[0m` : s,
    green: (s) => isColorSupported7 ? `\x1B[32m${s}\x1B[0m` : s,
    cyan: (s) => isColorSupported7 ? `\x1B[36m${s}\x1B[0m` : s,
    yellow: (s) => isColorSupported7 ? `\x1B[33m${s}\x1B[0m` : s,
    red: (s) => isColorSupported7 ? `\x1B[31m${s}\x1B[0m` : s
  };
  const stripAnsi2 = (str) => String(str).replace(/\x1b\[[0-9;]*m/g, "");
  const makeLine = (label, val = "", width = 68) => {
    const innerWidth = width - 4;
    const pLabel = stripAnsi2(label);
    const pVal = stripAnsi2(val);
    const sp = Math.max(1, innerWidth - (pLabel.length + pVal.length));
    return `  \u2502 ${label}${" ".repeat(sp)}${val} \u2502`;
  };
  const score = report?.score ?? 100;
  const scoreColor = score >= 80 ? c7.green : score >= 50 ? c7.yellow : c7.red;
  const filesCount = report?.summary?.totalFilesScanned ?? 0;
  const tsText = hasTypeScript ? isEn ? "Detected" : "Detectado" : isEn ? "None" : "No detectado";
  const testFw = report?.tests?.framework ? `${report.tests.framework} (${report.tests.verifyCommand || "npm test"})` : report?.tests?.hasTests ? isEn ? "Detected" : "Detectado" : isEn ? "None" : "No detectado";
  const locIssues = report?.summary?.locViolationsCount ?? 0;
  const criticalLoc = report?.loc?.violations?.filter((v) => v.status === "error" || v.lines >= 1e3)?.length ?? 0;
  const suppressions = report?.summary?.suppressionsCount ?? 0;
  const todosCount = report?.summary?.todosCount ?? 0;
  const recText = recommendedProfile === "hybrid" || recommendedProfile === "full" ? isEn ? "Hybrid Team / Agile (Sprints + Releases)" : "Hybrid Team / Agile (Sprints + Releases)" : isEn ? "Solo / Minimal (Kanban + MCP)" : "Solo / Minimal (Kanban + MCP)";
  console.log(`  ${c7.bold(isEn ? "Codebase Health & Diagnostic Snapshot:" : "Radiograf\xEDa Inicial y Diagn\xF3stico del Repositorio:")}`);
  console.log("  \u250C\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510");
  console.log(makeLine(isEn ? "Health Score:" : "Salud de C\xF3digo:", scoreColor(`${score}/100`)));
  console.log(makeLine(isEn ? "Files Scanned:" : "Archivos Escaneados:", `${filesCount} ${isEn ? "files" : "archivos"}`));
  console.log(makeLine("TypeScript:", tsText));
  console.log(makeLine(isEn ? "Test Runner:" : "Infraestructura Tests:", testFw));
  console.log(makeLine(isEn ? "LOC Issues:" : "L\xEDmites LOC:", `${locIssues} (${criticalLoc} ${isEn ? "critical >= 1000" : "cr\xEDticos >= 1000"})`));
  console.log(makeLine(isEn ? "Suppressions:" : "Supresiones Calidad:", String(suppressions)));
  console.log(makeLine(isEn ? "TODO / Debt:" : "Deuda Oculta:", `${todosCount} ${isEn ? "markers" : "marcadores"}`));
  console.log(makeLine(isEn ? "Recommended Profile:" : "Perfil Recomendado:", c7.cyan(recText)));
  console.log("  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518\n");
}

// scripts/init/interactiveFlow.js
import readline from "node:readline/promises";
async function runInteractiveInitPrompts(state, { options, auditReport, hasTypeScript, recommendedProfile }) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  try {
    console.log(state.isEn ? "  Initial configuration:\n" : "  Configuraci\xF3n inicial:\n");
    state.language = await promptLanguage(rl);
    state.isEn = state.language === "en";
    const suiteChoice = await promptSuite(rl, state.isEn);
    if (suiteChoice === "board") {
      state.installBoard = true;
      state.installPlaybook = false;
    } else if (suiteChoice === "playbook") {
      state.installBoard = false;
      state.installPlaybook = true;
    } else if (suiteChoice === "both") {
      state.installBoard = true;
      state.installPlaybook = true;
    } else if (suiteChoice === "none") {
      state.installBoard = false;
      state.installPlaybook = false;
      console.log(state.isEn ? "\n  \u2139\uFE0F  Initialization cancelled." : "\n  \u2139\uFE0F  Inicializaci\xF3n cancelada.");
      return {
        cancelled: true,
        result: {
          projectName: state.projectName,
          projectId: state.projectId,
          codePrefix: state.codePrefix,
          mode: state.mode,
          language: state.language,
          profile: "none",
          cancelled: true
        }
      };
    }
    const identity = await promptIdentity(rl, state.projectName, state.codePrefix, state.isEn);
    state.projectName = identity.projectName;
    state.projectId = identity.projectId;
    state.codePrefix = identity.codePrefix;
    printDiagnosticSnapshot(auditReport, { hasTypeScript, recommendedProfile, isEn: state.isEn });
    if (auditReport?.todos && auditReport.todos.length > 0) {
      const todoPrompt = state.isEn ? `Do you want to import the ${auditReport.todos.length} detected TODOs as draft tasks?` : `\xBFDeseas importar los ${auditReport.todos.length} TODOs detectados como tareas borrador?`;
      state.shouldImportTodos = await promptConfirm(rl, todoPrompt, true);
    }
    if (state.installBoard) {
      state.speedMode = "quick";
      state.profile = await promptPreset(rl, state.isEn, recommendedProfile);
      const chosenPreset = PRESETS[state.profile] || PRESETS.lite;
      state.governanceTier = options.tier || chosenPreset.governanceTier || "lite";
      state.guardrails = options.guardrails || chosenPreset.guardrails;
      state.methodology = chosenPreset.methodology;
      state.mode = chosenPreset.mode;
      state.modules = { ...chosenPreset.modules };
      state.estimation = { ...chosenPreset.estimation };
      state.kanban = { ...chosenPreset.kanban };
      state.installSkill = chosenPreset.assets.skill;
      state.installAgentsMd = chosenPreset.assets.agentsMd;
      state.updatePkgJson = chosenPreset.assets.packageJson;
      state.updateGitignore = chosenPreset.assets.gitignore;
      console.log("\n" + renderManifest({
        methodology: state.methodology,
        mode: state.mode,
        modules: state.modules,
        estimation: state.estimation,
        kanban: state.kanban,
        assets: {
          skill: state.installSkill,
          agentsMd: state.installAgentsMd && !state.installPlaybook,
          packageJson: state.updatePkgJson,
          gitignore: state.updateGitignore
        },
        playbook: state.installPlaybook
      }, state.isEn));
      const confirmed = await promptConfirm(
        rl,
        state.isEn ? "Proceed with this configuration?" : "\xBFProceder con esta configuraci\xF3n?",
        true
      );
      if (!confirmed) {
        console.log(state.isEn ? "\n  \u2139\uFE0F  Initialization cancelled." : "\n  \u2139\uFE0F  Inicializaci\xF3n cancelada.");
        return {
          cancelled: true,
          result: {
            projectName: state.projectName,
            projectId: state.projectId,
            codePrefix: state.codePrefix,
            mode: state.mode,
            language: state.language,
            profile: "none",
            cancelled: true
          }
        };
      }
    }
    return { cancelled: false };
  } finally {
    rl.close();
  }
}
function printInitSuccessBanner(installBoard, isEnOutput) {
  if (installBoard) {
    if (isEnOutput) {
      console.log(`
  \u2714 gripm initialized successfully!

  To open the board:
  \u2022 npm run board
    (or direct: npx @gripm/board)

  To start the MCP server:
  \u2022 npm run mcp
    (or: npx -p @gripm/board gripm-mcp)

  Tip: Run 'npm install -g @gripm/board'
  to use the global direct command 'gripm'.
`);
    } else {
      console.log(`
  \u2714 \xA1gripm inicializado con \xE9xito!

  Para abrir el tablero:
  \u2022 npm run board
    (o directo: npx @gripm/board)

  Para iniciar el servidor MCP:
  \u2022 npm run mcp
    (o: npx -p @gripm/board gripm-mcp)

  Consejo: Ejecuta 'npm install -g @gripm/board'
  para usar el comando global directo 'gripm'.
`);
    }
  } else {
    console.log(
      isEnOutput ? "\n  \u2714 Gripm Playbook initialized successfully!" : "\n  \u2714 \xA1Gripm Playbook inicializado con \xE9xito!"
    );
  }
}

// scripts/init/writers.js
import fs4 from "node:fs";
import path4 from "node:path";
init_registryConfig();
import { fileURLToPath as fileURLToPath3 } from "node:url";
init_configSchema();
var __filename3 = fileURLToPath3(import.meta.url);
var __dirname3 = path4.dirname(__filename3);
function findPackageRoot2(startDir) {
  let curr = startDir;
  while (curr && curr !== path4.dirname(curr)) {
    if (fs4.existsSync(path4.join(curr, "package.json"))) {
      return curr;
    }
    curr = path4.dirname(curr);
  }
  return path4.resolve(startDir, "../..");
}
var PKG_ROOT2 = findPackageRoot2(__dirname3);
function writeConfig(targetRepo, configData, isEn = true) {
  const gripmDir = path4.join(targetRepo, ".gripm");
  if (!fs4.existsSync(gripmDir)) {
    fs4.mkdirSync(gripmDir, { recursive: true });
  }
  const configFile = path4.join(gripmDir, "config.json");
  let existing = {};
  if (fs4.existsSync(configFile)) {
    try {
      existing = JSON.parse(fs4.readFileSync(configFile, "utf8"));
    } catch {
    }
  }
  const methodology = configData.methodology || existing.methodology || "kanban";
  const locale = normalizeLocale(
    configData.locale ?? configData.language,
    existing.locale ?? existing.language
  );
  const modules = normalizeModules(
    { ...existing.modules || {}, ...configData.modules || {} },
    { ...existing.enabledTabs || {}, ...configData.enabledTabs || {} },
    methodology,
    configData.calendarExport ?? existing.calendarExport
  );
  const defaultMeta = buildDefaultVisibleCardMetadata(methodology);
  const visibleCardMetadata = {
    ...defaultMeta,
    ...existing.visibleCardMetadata || {},
    ...configData.visibleCardMetadata || {}
  };
  if (methodology === "kanban" && configData.visibleCardMetadata?.sprint === void 0 && existing.visibleCardMetadata?.sprint === void 0) {
    visibleCardMetadata.sprint = false;
  }
  const archive = normalizeArchiveConfig({
    ...existing.archive || {},
    ...configData.archive || {}
  });
  const explicitConfig = {
    projectName: configData.projectName || existing.projectName,
    projectId: configData.projectId || existing.projectId,
    codePrefix: configData.codePrefix || existing.codePrefix,
    locale,
    theme: configData.theme || existing.theme || "dark",
    density: configData.density || existing.density || "comfortable",
    autoSave: configData.autoSave !== void 0 ? configData.autoSave : existing.autoSave !== void 0 ? existing.autoSave : true,
    mode: configData.mode || existing.mode || "single",
    preset: configData.preset || existing.preset,
    governanceTier: configData.governanceTier || existing.governanceTier,
    automation: configData.automation || existing.automation,
    methodology,
    defaultView: configData.defaultView || existing.defaultView || "kanban",
    modules,
    visibleCardMetadata,
    archive,
    kanban: {
      showIdeasByDefault: Boolean(configData.kanban?.showIdeasByDefault ?? existing.kanban?.showIdeasByDefault),
      showDoneHistoryByDefault: Boolean(configData.kanban?.showDoneHistoryByDefault ?? existing.kanban?.showDoneHistoryByDefault),
      wipLimits: configData.kanban?.wipLimits || existing.kanban?.wipLimits || {
        "col-doing": 0,
        "col-review": 0,
        "col-ready": 0
      }
    },
    estimation: {
      enabled: Boolean(configData.estimation?.enabled ?? existing.estimation?.enabled),
      method: configData.estimation?.method || existing.estimation?.method || "fibonacci"
    },
    version: "1.0.0"
  };
  if (configData.verifyCommand || existing.verifyCommand) {
    explicitConfig.verifyCommand = configData.verifyCommand || existing.verifyCommand;
  }
  if (configData.audit || existing.audit) {
    explicitConfig.audit = configData.audit || existing.audit;
  }
  if (configData.guardrails || existing.guardrails) {
    explicitConfig.guardrails = { ...existing.guardrails || {}, ...configData.guardrails || {} };
  }
  fs4.writeFileSync(configFile, JSON.stringify(explicitConfig, null, 2) + "\n", "utf8");
  console.log(
    isEn ? `  \u2705 .gripm/config.json saved (Project: ${explicitConfig.projectName}, Locale: ${explicitConfig.locale}, Mode: ${explicitConfig.mode === "single" ? "Single-Project" : "Multi-Project Hub"}${explicitConfig.verifyCommand ? `, verify: ${explicitConfig.verifyCommand}` : ""})` : `  \u2705 .gripm/config.json guardado (Proyecto: ${explicitConfig.projectName}, Idioma: ${explicitConfig.locale}, Modo: ${explicitConfig.mode === "single" ? "Mono-Proyecto" : "Multi-Proyecto Hub"}${explicitConfig.verifyCommand ? `, verify: ${explicitConfig.verifyCommand}` : ""})`
  );
  return explicitConfig;
}
function ensureTasksDir(targetRepo, isEn = true) {
  const tasksDir = path4.join(targetRepo, "backlog/tasks");
  if (!fs4.existsSync(tasksDir)) {
    fs4.mkdirSync(tasksDir, { recursive: true });
    console.log(isEn ? "  \u2705 backlog/tasks/ directory created for Markdown tasks" : "  \u2705 Directorio backlog/tasks/ creado para tareas Markdown");
    return { created: true };
  }
  console.log(isEn ? "  \u2139\uFE0F  Existing backlog/tasks/ directory preserved" : "  \u2139\uFE0F  Directorio backlog/tasks/ existente preservado");
  return { created: false };
}
function registerInHub(targetRepo, meta, isEn = true) {
  try {
    const registry = loadRegistryFile(PKG_ROOT2);
    const existingIdx = registry.projects.findIndex((p) => p.id === meta.projectId || p.repoPath && path4.resolve(p.repoPath) === path4.resolve(targetRepo));
    const projectEntry = {
      id: meta.projectId,
      name: meta.projectName,
      codePrefix: meta.codePrefix,
      repoPath: path4.resolve(targetRepo),
      storageType: "markdown",
      backlogDir: "backlog",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    if (existingIdx !== -1) {
      registry.projects[existingIdx] = { ...registry.projects[existingIdx], ...projectEntry };
    } else {
      registry.projects.unshift(projectEntry);
    }
    registry.activeProjectId = meta.projectId;
    saveRegistryFile(registry, PKG_ROOT2);
    console.log(isEn ? "  \u2705 Project registered in global Hub (~/.gripm/registry.json)" : "  \u2705 Proyecto registrado en el Hub global (~/.gripm/registry.json)");
    return true;
  } catch (err) {
    console.warn(isEn ? "  \u26A0\uFE0F Could not register in global Hub:" : "  \u26A0\uFE0F No se pudo registrar en el Hub global:", err.message);
    return false;
  }
}
function writeSkill(targetRepo, language, isEn = true) {
  const skillContent = getSkillTemplate(language);
  const gripmSkillDir = path4.join(targetRepo, ".agents/skills/gripm");
  if (!fs4.existsSync(gripmSkillDir)) {
    fs4.mkdirSync(gripmSkillDir, { recursive: true });
  }
  fs4.writeFileSync(path4.join(gripmSkillDir, "SKILL.md"), skillContent, "utf8");
  console.log(
    isEn ? `  \u2705 Agent skill installed at .agents/skills/gripm/SKILL.md (${language})` : `  \u2705 Skill para agentes instalada en .agents/skills/gripm/SKILL.md (${language})`
  );
  return true;
}
function writeAgentsMd(targetRepo, projectName, language, force = false, isEn = true) {
  const agentsMdPath = path4.join(targetRepo, "AGENTS.md");
  if (!fs4.existsSync(agentsMdPath) || force) {
    fs4.writeFileSync(agentsMdPath, getAgentsMdTemplate(projectName, language), "utf8");
    console.log(
      isEn ? `  \u2705 Governance guide generated at AGENTS.md (${language})` : `  \u2705 Gu\xEDa de gobernanza generada en AGENTS.md (${language})`
    );
    return true;
  }
  console.log(isEn ? "  \u2139\uFE0F  Existing AGENTS.md preserved" : "  \u2139\uFE0F  AGENTS.md existente preservado");
  return true;
}
function writePackageJsonScripts(targetRepo, isEn = true) {
  const hostPkgPath = path4.join(targetRepo, "package.json");
  if (!fs4.existsSync(hostPkgPath)) return false;
  try {
    const pkg = JSON.parse(fs4.readFileSync(hostPkgPath, "utf8"));
    pkg.scripts = pkg.scripts || {};
    let modified = false;
    const canonicalBoard = "gripm 2>/dev/null || npx -y @gripm/board";
    const canonicalMcp = "gripm-mcp 2>/dev/null || npx -y -p @gripm/board gripm-mcp";
    if (!pkg.scripts.board || !pkg.scripts.board.includes("gripm")) {
      pkg.scripts.board = canonicalBoard;
      modified = true;
    }
    if (!pkg.scripts.mcp || !pkg.scripts.mcp.includes("gripm")) {
      pkg.scripts.mcp = canonicalMcp;
      modified = true;
    }
    if (modified) {
      fs4.writeFileSync(hostPkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");
      console.log(isEn ? '  \u2705 Scripts "board" and "mcp" added to package.json' : '  \u2705 Scripts "board" y "mcp" agregados a package.json');
    } else {
      console.log(isEn ? "  \u2139\uFE0F  package.json scripts were already configured" : "  \u2139\uFE0F  Scripts de package.json ya estaban configurados");
    }
    return true;
  } catch (err) {
    console.warn(isEn ? "  \u26A0\uFE0F Could not update package.json:" : "  \u26A0\uFE0F No se pudo actualizar package.json:", err.message);
    return false;
  }
}
function writeGitignore(targetRepo, isEn = true) {
  const gitignorePath = path4.join(targetRepo, ".gitignore");
  const ignoreLines = [
    "",
    "# gripm local cache",
    ".gripm/update-cache.json",
    ".gripm/*.tmp"
  ].join("\n");
  if (fs4.existsSync(gitignorePath)) {
    const content = fs4.readFileSync(gitignorePath, "utf8");
    if (!content.includes(".gripm/update-cache.json")) {
      fs4.appendFileSync(gitignorePath, ignoreLines + "\n", "utf8");
      console.log(isEn ? "  \u2705 gripm rules added to .gitignore" : "  \u2705 Reglas de gripm a\xF1adidas a .gitignore");
    } else {
      console.log(isEn ? "  \u2139\uFE0F  .gitignore already contained gripm rules" : "  \u2139\uFE0F  .gitignore ya conten\xEDa las reglas de gripm");
    }
  } else {
    fs4.writeFileSync(gitignorePath, ignoreLines.trim() + "\n", "utf8");
    console.log(isEn ? "  \u2705 .gitignore file created with gripm rules" : "  \u2705 Archivo .gitignore creado con reglas de gripm");
  }
  return true;
}
function importTodosAsTasks(targetRepo, todos = [], options = {}) {
  const isEn = options.isEn !== false;
  const tasksDir = path4.join(targetRepo, "backlog/tasks");
  if (!fs4.existsSync(tasksDir)) {
    fs4.mkdirSync(tasksDir, { recursive: true });
  }
  const codePrefix = (options.codePrefix || "DEV").toUpperCase();
  const prefixWithDash = `${codePrefix.toLowerCase()}-`;
  let maxNum = 0;
  try {
    const existingFiles = fs4.readdirSync(tasksDir).filter((f) => f.endsWith(".md"));
    for (const f of existingFiles) {
      if (!f.toLowerCase().startsWith(prefixWithDash)) continue;
      const match = f.slice(prefixWithDash.length).match(/^(\d+)/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    }
  } catch {
  }
  const now = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
  let importedCount = 0;
  const createdFiles = [];
  for (const todo of todos) {
    maxNum++;
    const taskId = `${codePrefix}-${String(maxNum).padStart(3, "0")}`;
    const cleanTitle = (todo.text || `Resolver ${todo.type} en ${todo.file}:${todo.line}`).replace(/[/\\?%*:|"<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 100) || `Resolver ${todo.type}`;
    const slug = cleanTitle.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "todo";
    const filename = `${taskId} - ${slug}.md`;
    const fullPath = path4.join(tasksDir, filename);
    const priority = todo.type === "BUG" ? "urgent" : todo.type === "FIXME" ? "high" : "medium";
    const itemType = todo.type === "BUG" || todo.type === "FIXME" ? "bug" : "tech_debt";
    const content = `---
id: ${taskId}
title: ${JSON.stringify(cleanTitle)}
status: draft
created_date: '${now}'
updated_date: '${now}'
labels:
  - "todo"
  - "code-audit"
  - ${JSON.stringify(todo.type.toLowerCase())}
priority: ${priority}
type: ${itemType}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Detectado autom\xE1ticamente por el esc\xE1ner est\xE1tico de c\xF3digo en \`${todo.file}:${todo.line}\`:

\`\`\`
${todo.snippet || todo.text}
\`\`\`
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [ ] #1 Resolver el marcador ${todo.type} identificado en ${todo.file}:${todo.line}
<!-- AC:END -->
`;
    fs4.writeFileSync(fullPath, content, "utf8");
    createdFiles.push(fullPath);
    importedCount++;
  }
  console.log(
    isEn ? `  \u2705 ${importedCount} TODOs imported as draft tasks in backlog/tasks/` : `  \u2705 ${importedCount} TODOs importados como tareas borrador en backlog/tasks/`
  );
  return { importedCount, createdFiles };
}

// scripts/init/playbookDelegate.js
import fs6 from "node:fs";
import path6 from "node:path";
import { spawnSync } from "node:child_process";

// scripts/init/playbookOptions.js
init_adapters();
init_selection();
var catalog = loadCatalogFromManifest();
var PLAYBOOK_INIT_CHOICES = {
  harnesses: HARNESS_CHOICES,
  skills: getSkillChoices(catalog.skills),
  rules: getRuleChoices(),
  scripts: getScriptChoices(),
  docs: getDocChoices(),
  presets: PRESET_CHOICES,
  automation: AUTOMATION_CHOICES
};
var selectionCatalog = {
  harnesses: HARNESS_CHOICES.map(({ value }) => value),
  skills: catalog.skills,
  rules: catalog.rules,
  scripts: catalog.scripts,
  docs: catalog.docs
};
var selectionType = {
  harnesses: "harness",
  skills: "skill",
  rules: "rule",
  scripts: "script",
  docs: "doc"
};
var choiceCatalog = {
  preset: PRESET_CHOICES.map(({ value }) => value),
  automation: AUTOMATION_CHOICES.map(({ value }) => value),
  tier: ["lite", "standard", "strict"]
};
var DEFAULT_PLAYBOOK_SELECTION = {
  harnesses: selectionCatalog.harnesses,
  preset: "pragmatic",
  automation: "automated"
};
var DEFAULT_GRANULAR_PLAYBOOK_SELECTION = {
  ...DEFAULT_PLAYBOOK_SELECTION,
  skills: selectionCatalog.skills,
  rules: selectionCatalog.rules,
  scripts: selectionCatalog.scripts,
  docs: selectionCatalog.docs
};
function normalizePlaybookOptions(options = {}) {
  const normalized = {};
  for (const [key, validValues] of Object.entries(selectionCatalog)) {
    if (options[key] === void 0) continue;
    normalized[key] = [...new Set(parseSelectionList(options[key], validValues, selectionType[key]))];
  }
  if (normalized.harnesses && normalized.harnesses.length === 0) {
    throw new Error("Select at least one Playbook harness.");
  }
  for (const [key, validValues] of Object.entries(choiceCatalog)) {
    const value = options[key];
    if (value === void 0) continue;
    if (!validValues.includes(value)) {
      throw new Error(`Unknown Playbook ${key} "${value}". Available: ${validValues.join(", ")}`);
    }
    normalized[key] = value;
  }
  return normalized;
}
function parsePlaybookCliOptions(args2) {
  const parsed = {};
  const listFlags = {
    "--playbook-harness": "harnesses",
    "--playbook-skills": "skills",
    "--playbook-rules": "rules",
    "--playbook-scripts": "scripts",
    "--playbook-docs": "docs"
  };
  const valueFlags = {
    "--playbook-preset": "preset",
    "--playbook-automation": "automation",
    "--playbook-tier": "tier"
  };
  for (let index = 0; index < args2.length; index += 1) {
    const flag = args2[index];
    const key = listFlags[flag] || valueFlags[flag];
    if (!key) {
      if (flag.startsWith("--playbook-")) {
        throw new Error(`Unknown Playbook option "${flag}".`);
      }
      continue;
    }
    const value = args2[index + 1];
    if (!value || value.startsWith("--")) {
      throw new Error(`Option "${flag}" requires a value.`);
    }
    index += 1;
    if (listFlags[flag]) {
      if (parsed[key] === void 0) parsed[key] = [];
      if (value === "all" || value === "none") {
        if (parsed[key].length > 0 || parsed[`${key}Mode`] !== void 0) {
          throw new Error(`Option "${flag}" cannot combine "${value}" with other selections.`);
        }
        parsed[`${key}Mode`] = value;
      } else {
        if (parsed[`${key}Mode`] !== void 0) {
          throw new Error(`Option "${flag}" cannot combine "${parsed[`${key}Mode`]}" with other selections.`);
        }
        parsed[key].push(...value.split(",").map((item) => item.trim()).filter(Boolean));
      }
    } else {
      if (parsed[key] !== void 0) {
        throw new Error(`Option "${flag}" can only be provided once.`);
      }
      parsed[key] = value;
    }
  }
  for (const key of Object.keys(selectionCatalog)) {
    if (parsed[`${key}Mode`] === "all") parsed[key] = selectionCatalog[key];
    if (parsed[`${key}Mode`] === "none") parsed[key] = [];
    delete parsed[`${key}Mode`];
  }
  return parsed;
}

// scripts/init/playbookDelegate.js
function resolvePlaybookCommand(targetRepo = process.cwd()) {
  const isWin = process.platform === "win32";
  if (process.env.GRIPM_PLAYBOOK_CLI) {
    const raw = process.env.GRIPM_PLAYBOOK_CLI.trim();
    if (raw.endsWith(".js") || raw.endsWith(".mjs") || raw.endsWith(".cjs")) {
      return {
        command: process.execPath,
        baseArgs: [path6.resolve(raw)],
        shell: false
      };
    }
    return {
      command: raw,
      baseArgs: [],
      shell: isWin
    };
  }
  const localBin = path6.join(targetRepo, "node_modules/.bin", isWin ? "playbook.cmd" : "playbook");
  if (fs6.existsSync(localBin)) {
    return {
      command: localBin,
      baseArgs: [],
      shell: isWin
    };
  }
  const npxCmd = isWin ? "npx.cmd" : "npx";
  return {
    command: npxCmd,
    baseArgs: ["-y", "@gripm/playbook@^3.0.0"],
    shell: isWin
  };
}
function delegatePlaybookInit(targetRepo, options = {}, isEn = true) {
  const { command, baseArgs, shell } = resolvePlaybookCommand(targetRepo);
  console.log(
    isEn ? "\n  \u{1F4E6} Delegating to Gripm Playbook CLI (@gripm/playbook init)..." : "\n  \u{1F4E6} Delegando al CLI de Gripm Playbook (@gripm/playbook init)..."
  );
  const initArgs = ["init", "--repo", path6.resolve(targetRepo)];
  if (options.language || options.lang) {
    initArgs.push("--lang", options.language || options.lang);
  }
  if (options.name || options.projectName) {
    initArgs.push("--name", options.name || options.projectName);
  }
  if (options.board !== false) {
    initArgs.push("--no-board");
  }
  if (options.yes) {
    initArgs.push("--yes");
  }
  if (options.mode) {
    initArgs.push("--mode", options.mode);
  }
  const playbookOptions = normalizePlaybookOptions(options.playbookOptions);
  for (const harness of playbookOptions.harnesses || []) {
    initArgs.push("--harness", harness);
  }
  for (const key of ["skills", "rules", "scripts", "docs"]) {
    if (playbookOptions[key] !== void 0) {
      initArgs.push(`--${key}`, playbookOptions[key].length ? playbookOptions[key].join(",") : "none");
    }
  }
  if (playbookOptions.preset) {
    initArgs.push("--preset", playbookOptions.preset);
  }
  if (playbookOptions.automation) {
    initArgs.push("--automation", playbookOptions.automation);
  }
  const effectiveTier = options.tier || playbookOptions.tier;
  if (effectiveTier) {
    initArgs.push("--tier", effectiveTier);
  }
  const allArgs = [...baseArgs, ...initArgs];
  const result = spawnSync(command, allArgs, {
    cwd: targetRepo,
    stdio: "inherit",
    shell
  });
  if (result.error) {
    console.warn(
      isEn ? `  \u26A0\uFE0F Could not spawn Gripm Playbook CLI: ${result.error.message}` : `  \u26A0\uFE0F No se pudo ejecutar el CLI de Gripm Playbook: ${result.error.message}`
    );
    return false;
  }
  if (result.status !== 0) {
    console.warn(
      isEn ? `  \u26A0\uFE0F Gripm Playbook initialization exited with code ${result.status}.` : `  \u26A0\uFE0F La inicializaci\xF3n de Gripm Playbook finaliz\xF3 con c\xF3digo ${result.status}.`
    );
    return false;
  }
  console.log(
    isEn ? "  \u2705 Gripm Playbook initialized successfully." : "  \u2705 Gripm Playbook inicializado con \xE9xito."
  );
  return true;
}

// scripts/init/mcpSetup.js
import fs7 from "node:fs";
import path7 from "node:path";
var MCP_HARNESS_SPECS = {
  claude: {
    id: "claude",
    label: "Claude Code",
    relPath: ".mcp.json",
    containerKey: "mcpServers",
    serverName: "gripm",
    buildEntry: () => ({
      command: "npx",
      args: ["-y", "-p", "@gripm/board", "gripm-mcp"]
    }),
    detectPaths: [".mcp.json", "CLAUDE.md", ".claude"]
  },
  cursor: {
    id: "cursor",
    label: "Cursor",
    relPath: ".cursor/mcp.json",
    containerKey: "mcpServers",
    serverName: "gripm",
    buildEntry: () => ({
      command: "npx",
      args: ["-y", "-p", "@gripm/board", "gripm-mcp"]
    }),
    detectPaths: [".cursor", ".cursorrules"]
  },
  copilot: {
    id: "copilot",
    label: "VS Code Copilot",
    relPath: ".vscode/mcp.json",
    containerKey: "servers",
    serverName: "gripm",
    buildEntry: () => ({
      type: "stdio",
      command: "npx",
      args: ["-y", "-p", "@gripm/board", "gripm-mcp"]
    }),
    detectPaths: [".vscode", ".github/copilot-instructions.md"]
  },
  windsurf: {
    id: "windsurf",
    label: "Windsurf",
    relPath: ".windsurf/mcp.json",
    containerKey: "mcpServers",
    serverName: "gripm",
    buildEntry: () => ({
      command: "npx",
      args: ["-y", "-p", "@gripm/board", "gripm-mcp"]
    }),
    detectPaths: [".windsurf", ".windsurfrules"]
  },
  opencode: {
    id: "opencode",
    label: "OpenCode",
    relPath: "opencode.json",
    containerKey: "mcp",
    serverName: "gripm",
    buildEntry: () => ({
      type: "local",
      command: ["npx", "-y", "-p", "@gripm/board", "gripm-mcp"],
      enabled: true
    }),
    detectPaths: ["opencode.json"]
  }
};
var DEFAULT_MCP_HARNESSES = ["claude", "cursor", "copilot"];
var ALL_MCP_HARNESSES = Object.keys(MCP_HARNESS_SPECS);
var HARNESS_ALIASES = {
  "claude": "claude",
  "claude-code": "claude",
  "cursor": "cursor",
  "copilot": "copilot",
  "vscode": "copilot",
  "vs-code": "copilot",
  "windsurf": "windsurf",
  "opencode": "opencode",
  "open-code": "opencode"
};
function normalizeMcpHarnessList(raw) {
  if (!raw) return null;
  const list = Array.isArray(raw) ? raw : String(raw).split(",");
  const result = [];
  for (const item of list) {
    const clean = String(item || "").trim().toLowerCase();
    if (!clean) continue;
    if (clean === "all") return [...ALL_MCP_HARNESSES];
    const mapped = HARNESS_ALIASES[clean];
    if (!mapped) {
      throw new Error(`Unknown MCP harness "${item}". Supported: ${ALL_MCP_HARNESSES.join(", ")}, all`);
    }
    if (!result.includes(mapped)) result.push(mapped);
  }
  return result.length > 0 ? result : null;
}
function detectProjectHarnesses(targetRepo) {
  const detected = [];
  for (const [id, spec] of Object.entries(MCP_HARNESS_SPECS)) {
    const found = spec.detectPaths.some((rel) => fs7.existsSync(path7.join(targetRepo, rel)));
    if (found) detected.push(id);
  }
  return detected;
}
function deepEqualJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}
function writeFileAtomically(filePath, content) {
  const dir = path7.dirname(filePath);
  if (!fs7.existsSync(dir)) {
    fs7.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs7.writeFileSync(tmpPath, content, "utf8");
  fs7.renameSync(tmpPath, filePath);
}
function mergeMcpConfigFile(targetRepo, harnessId, options = {}) {
  const spec = MCP_HARNESS_SPECS[harnessId];
  if (!spec) {
    throw new Error(`Unsupported MCP harness "${harnessId}".`);
  }
  const filePath = path7.join(targetRepo, spec.relPath);
  const existed = fs7.existsSync(filePath);
  let doc = {};
  if (existed) {
    const raw = fs7.readFileSync(filePath, "utf8");
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Root JSON value must be an object.");
      }
      doc = parsed;
    } catch (err) {
      throw new Error(`Cannot merge MCP config in ${spec.relPath}: invalid JSON (${err.message}). File was left untouched.`);
    }
  }
  const existingContainer = doc[spec.containerKey];
  const container = existingContainer && typeof existingContainer === "object" && !Array.isArray(existingContainer) ? { ...existingContainer } : {};
  const desiredEntry = spec.buildEntry();
  const prevEntry = container[spec.serverName];
  if (existed && prevEntry && deepEqualJson(prevEntry, desiredEntry)) {
    return {
      harness: harnessId,
      label: spec.label,
      relPath: spec.relPath,
      filePath,
      status: "unchanged"
    };
  }
  container[spec.serverName] = desiredEntry;
  const mergedDoc = {
    ...doc,
    [spec.containerKey]: container
  };
  if (!options.dryRun) {
    writeFileAtomically(filePath, JSON.stringify(mergedDoc, null, 2) + "\n");
  }
  return {
    harness: harnessId,
    label: spec.label,
    relPath: spec.relPath,
    filePath,
    status: existed ? "merged" : "created"
  };
}
function runMcpMultiHarnessSetup(targetRepo, options = {}) {
  const explicit = normalizeMcpHarnessList(options.harnesses);
  let targets;
  if (explicit) {
    targets = explicit;
  } else if (options.all) {
    targets = [...ALL_MCP_HARNESSES];
  } else {
    const detected = detectProjectHarnesses(targetRepo);
    targets = Array.from(/* @__PURE__ */ new Set([...DEFAULT_MCP_HARNESSES, ...detected]));
  }
  const results = [];
  for (const harnessId of targets) {
    results.push(mergeMcpConfigFile(targetRepo, harnessId, { dryRun: Boolean(options.dryRun) }));
  }
  if (!options.silent) {
    const isEn = options.isEn !== false;
    const prefix = options.dryRun ? "[DRY-RUN] " : "";
    for (const r of results) {
      const icon = r.status === "unchanged" ? "\u2022" : "\u2705";
      const actionLabel = r.status === "created" ? isEn ? "created" : "creado" : r.status === "merged" ? isEn ? "merged" : "fusionado" : isEn ? "unchanged" : "sin cambios";
      console.log(`  ${icon} ${prefix}MCP (${r.label}): ${r.relPath} (${actionLabel})`);
    }
  }
  return {
    ok: true,
    harnesses: targets,
    results
  };
}

// scripts/initScaffold.js
init_audit_engine();
async function runInitWizard(targetRepo = process.cwd(), options = {}) {
  const isInteractive = options.isInteractive !== false && Boolean(process.stdin.isTTY) && !options.yes;
  const detectedIdentity = resolveProjectIdentity(targetRepo);
  let auditReport = null;
  try {
    auditReport = await scanCodebase(targetRepo);
  } catch {
  }
  let hasTypeScript = fs12.existsSync(path12.join(targetRepo, "tsconfig.json"));
  const pkgJsonPath = path12.join(targetRepo, "package.json");
  if (!hasTypeScript && fs12.existsSync(pkgJsonPath)) {
    try {
      const pkg = JSON.parse(fs12.readFileSync(pkgJsonPath, "utf8"));
      if (pkg.devDependencies?.typescript || pkg.dependencies?.typescript) {
        hasTypeScript = true;
      }
    } catch {
    }
  }
  const hasTests = Boolean(auditReport?.tests?.hasTests || auditReport?.tests?.detected);
  const detectedVerifyCommand = auditReport?.tests?.verifyCommand || (hasTests ? "npm test" : null);
  const recommendedProfile = hasTypeScript && hasTests ? "hybrid" : "solo";
  let projectName = options.name || detectedIdentity.name;
  let projectId = options.id || detectedIdentity.id;
  let codePrefix = options.codePrefix || detectedIdentity.codePrefix;
  let language = (options.language || options.lang || "en").toLowerCase();
  if (language !== "es") language = "en";
  let isEn = language === "en";
  console.log(`
  ${isEn ? "gripm \xB7 Repository Initialization Wizard" : "gripm \xB7 Asistente de Inicializaci\xF3n"}

  \u279C  ${isEn ? "Repository:" : "Repositorio:"}  ${targetRepo}
  \u279C  ${isEn ? "Project:" : "Proyecto:"}     ${projectName}
`);
  if (!isInteractive) {
    printDiagnosticSnapshot(auditReport, { hasTypeScript, recommendedProfile, isEn });
  }
  let installBoard = options.board !== void 0 ? Boolean(options.board) : options.noBoard ? false : true;
  let installPlaybook = options.playbook !== void 0 ? Boolean(options.playbook) : options.withPlaybook ? true : options.noPlaybook ? false : false;
  let profile = normalizePresetId(options.preset || options.profile || options.tier) || (options.lite ? "lite" : options.standard ? "standard" : options.strict ? "strict" : options.solo || options.minimal ? "solo" : options.hybrid || options.full ? "hybrid" : null);
  let speedMode = options.speedMode || "quick";
  const basePreset = PRESETS[profile || "solo"] || PRESETS.solo;
  let governanceTier = options.tier || basePreset.governanceTier || "lite";
  let guardrails = options.guardrails || basePreset.guardrails;
  let mode = options.mode || (options.hub || options.multi ? "multi" : options.single ? "single" : basePreset.mode);
  let methodology = options.methodology || basePreset.methodology;
  let modules = { ...basePreset.modules, ...options.modules || {} };
  if (options.enabledTabs) {
    if (options.enabledTabs.sprint !== void 0 && options.modules?.sprint === void 0) modules.sprint = Boolean(options.enabledTabs.sprint);
    if (options.enabledTabs.release !== void 0 && options.modules?.release === void 0) modules.release = Boolean(options.enabledTabs.release);
    if (options.enabledTabs.timeline !== void 0 && options.modules?.timeline === void 0) modules.timeline = Boolean(options.enabledTabs.timeline);
    if (options.enabledTabs.metrics !== void 0 && options.modules?.metrics === void 0) modules.metrics = Boolean(options.enabledTabs.metrics);
  }
  let estimation = options.estimation || { ...basePreset.estimation };
  let kanban = options.kanban || { ...basePreset.kanban };
  let installSkill = options.skill !== void 0 ? options.skill : basePreset.assets.skill;
  let installAgentsMd = options.agentsMd !== void 0 ? options.agentsMd : profile === "solo" ? false : basePreset.assets.agentsMd;
  let updatePkgJson = options.packageJson !== void 0 ? options.packageJson : basePreset.assets.packageJson;
  let updateGitignore = options.gitignore !== void 0 ? options.gitignore : basePreset.assets.gitignore;
  let shouldImportTodos = false;
  let playbookOptions = { ...options.playbookOptions || {} };
  if (isInteractive) {
    const interactiveState = {
      language,
      isEn,
      installBoard,
      installPlaybook,
      projectName,
      projectId,
      codePrefix,
      shouldImportTodos,
      speedMode,
      profile,
      governanceTier,
      guardrails,
      methodology,
      mode,
      modules,
      estimation,
      kanban,
      installSkill,
      installAgentsMd,
      updatePkgJson,
      updateGitignore
    };
    const outcome = await runInteractiveInitPrompts(interactiveState, {
      options,
      auditReport,
      hasTypeScript,
      recommendedProfile
    });
    if (outcome.cancelled) {
      return outcome.result;
    }
    ({
      language,
      isEn,
      installBoard,
      installPlaybook,
      projectName,
      projectId,
      codePrefix,
      shouldImportTodos,
      speedMode,
      profile,
      governanceTier,
      guardrails,
      methodology,
      mode,
      modules,
      estimation,
      kanban,
      installSkill,
      installAgentsMd,
      updatePkgJson,
      updateGitignore
    } = interactiveState);
  } else {
    if (options.importTodos) {
      shouldImportTodos = true;
    }
    if (!profile) {
      profile = recommendedProfile || "solo";
      speedMode = options.speedMode || "quick";
      const chosenPreset = PRESETS[profile] || PRESETS.solo;
      governanceTier = options.tier || chosenPreset.governanceTier || "lite";
      guardrails = options.guardrails || chosenPreset.guardrails;
      methodology = options.methodology || chosenPreset.methodology;
      mode = options.mode || (options.hub || options.multi ? "multi" : options.single ? "single" : chosenPreset.mode);
      modules = { ...chosenPreset.modules, ...options.modules || {} };
      if (options.enabledTabs) {
        if (options.enabledTabs.sprint !== void 0 && options.modules?.sprint === void 0) modules.sprint = Boolean(options.enabledTabs.sprint);
        if (options.enabledTabs.release !== void 0 && options.modules?.release === void 0) modules.release = Boolean(options.enabledTabs.release);
        if (options.enabledTabs.timeline !== void 0 && options.modules?.timeline === void 0) modules.timeline = Boolean(options.enabledTabs.timeline);
        if (options.enabledTabs.metrics !== void 0 && options.modules?.metrics === void 0) modules.metrics = Boolean(options.enabledTabs.metrics);
      }
      estimation = options.estimation || { ...chosenPreset.estimation };
      kanban = options.kanban || { ...chosenPreset.kanban };
      if (options.skill === void 0) installSkill = chosenPreset.assets.skill;
      if (options.agentsMd === void 0) installAgentsMd = chosenPreset.assets.agentsMd;
      if (options.packageJson === void 0) updatePkgJson = chosenPreset.assets.packageJson;
      if (options.gitignore === void 0) updateGitignore = chosenPreset.assets.gitignore;
    }
  }
  let normalizedPlaybookOptions = {};
  let playbookMode;
  if (!installPlaybook && Object.keys(playbookOptions).length > 0) {
    throw new Error("Playbook options require Playbook initialization.");
  }
  if (installPlaybook) {
    if (installBoard) {
      const isGranular = speedMode === "granular";
      const defaults = isGranular ? DEFAULT_GRANULAR_PLAYBOOK_SELECTION : DEFAULT_PLAYBOOK_SELECTION;
      normalizedPlaybookOptions = normalizePlaybookOptions({
        ...defaults,
        ...playbookOptions
      });
      playbookMode = isGranular ? "custom" : "quick";
    } else if (options.yes) {
      normalizedPlaybookOptions = normalizePlaybookOptions({
        harnesses: DEFAULT_PLAYBOOK_SELECTION.harnesses,
        ...playbookOptions
      });
    } else {
      normalizedPlaybookOptions = normalizePlaybookOptions(playbookOptions);
    }
  }
  const verifyCommand = options.verifyCommand || detectedVerifyCommand || void 0;
  const results = {
    projectName,
    projectId,
    codePrefix,
    mode,
    locale: language,
    language,
    profile,
    governanceTier,
    methodology,
    modules,
    verifyCommand: verifyCommand || null,
    recommendedProfile,
    auditReport: auditReport ? { score: auditReport.score, summary: auditReport.summary } : null,
    importedTodosCount: 0,
    gripmConfig: false,
    tasksDir: false,
    tasksDirCreated: false,
    tasksSeeded: false,
    skill: false,
    agentsMd: false,
    playbook: false,
    packageJson: false,
    gitignore: false,
    mcpSetup: null,
    registeredInHub: false,
    success: true
  };
  const isEnOutput = language === "en";
  console.log(isEnOutput ? "\n  \u2699\uFE0F  Applying configuration...\n" : "\n  \u2699\uFE0F  Aplicando configuraci\xF3n elegida...\n");
  if (installBoard) {
    const savedConfig = writeConfig(targetRepo, {
      projectName,
      projectId,
      codePrefix,
      locale: language,
      mode,
      methodology,
      modules,
      kanban,
      estimation,
      verifyCommand,
      governanceTier,
      guardrails,
      preset: installPlaybook ? normalizedPlaybookOptions.preset : basePreset.playbookPreset || void 0,
      automation: installPlaybook ? normalizedPlaybookOptions.automation : void 0
    }, isEnOutput);
    results.gripmConfig = true;
    results.locale = savedConfig.locale;
    results.modules = savedConfig.modules;
    results.visibleCardMetadata = savedConfig.visibleCardMetadata;
    results.archive = savedConfig.archive;
    results.verifyCommand = savedConfig.verifyCommand || null;
    const dirResult = ensureTasksDir(targetRepo, isEnOutput);
    results.tasksDir = true;
    results.tasksDirCreated = dirResult.created;
    if (shouldImportTodos && auditReport?.todos && auditReport.todos.length > 0) {
      const todoRes = importTodosAsTasks(targetRepo, auditReport.todos, {
        codePrefix,
        isEn: isEnOutput
      });
      results.importedTodosCount = todoRes.importedCount;
    }
    if (mode === "multi") {
      results.registeredInHub = registerInHub(targetRepo, {
        projectId,
        projectName,
        codePrefix
      }, isEnOutput);
    } else {
      console.log(
        isEnOutput ? "  \u{1F512} Single-Project mode active: Self-contained execution without external dependencies" : "  \u{1F512} Modo Mono-Proyecto activo: Ejecuci\xF3n autocontenida sin dependencias externas"
      );
    }
    if (installSkill) {
      writeSkill(targetRepo, language, isEnOutput);
      results.skill = true;
    }
    if (installAgentsMd && !installPlaybook) {
      writeAgentsMd(targetRepo, projectName, language, options.force, isEnOutput);
      results.agentsMd = true;
    } else if (installPlaybook) {
      console.log(
        isEnOutput ? "  \u2139\uFE0F  AGENTS.md generation delegated to Gripm Playbook" : "  \u2139\uFE0F  Generaci\xF3n de AGENTS.md delegada a Gripm Playbook"
      );
    }
    if (updatePkgJson) {
      results.packageJson = writePackageJsonScripts(targetRepo, isEnOutput);
    }
    if (updateGitignore) {
      results.gitignore = writeGitignore(targetRepo, isEnOutput);
    }
    if (options.mcpSetup !== false) {
      try {
        results.mcpSetup = runMcpMultiHarnessSetup(targetRepo, {
          harnesses: options.mcpHarnesses || options.playbookOptions?.harnesses,
          all: Boolean(options.mcpAll),
          isEn: isEnOutput
        });
      } catch (err) {
        console.warn(
          isEnOutput ? `  \u26A0\uFE0F  Skipped MCP auto-configuration: ${err.message}` : `  \u26A0\uFE0F  Autoconfiguraci\xF3n MCP omitida: ${err.message}`
        );
      }
    }
  }
  if (installPlaybook) {
    const playbookSuccess = delegatePlaybookInit(targetRepo, {
      language,
      projectName,
      yes: options.yes || installBoard,
      board: installBoard,
      mode: playbookMode,
      tier: normalizedPlaybookOptions.tier || governanceTier,
      playbookOptions: normalizedPlaybookOptions
    }, isEnOutput);
    results.playbook = playbookSuccess;
    if (!playbookSuccess) {
      results.success = false;
      console.error(
        isEnOutput ? "  \u274C Gripm initialization is incomplete because Playbook failed. Board files were preserved." : "  \u274C La inicializaci\xF3n de Gripm qued\xF3 incompleta porque fall\xF3 Playbook. Se conservaron los archivos de Board."
      );
      return results;
    }
  } else {
    console.log(
      isEnOutput ? "  \u2728 Clean repository: Gripm Board configured without Playbook." : "  \u2728 Repositorio limpio: Gripm Board configurado sin Playbook."
    );
  }
  printInitSuccessBanner(installBoard, isEnOutput);
  return results;
}

// scripts/uninstall.js
init_registryConfig();
import fs13 from "node:fs";
import path13 from "node:path";
import readline2 from "node:readline/promises";
var PROTECTED_PATHS = ["backlog", "BACKLOG.md"];
var MANAGED_SCRIPTS = ["board", "mcp"];
var MANAGED_GITIGNORE_MARKERS = [
  ".gripm/update-cache.json",
  ".gripm/*.tmp"
];
var MANAGED_GITIGNORE_HEADERS = [
  "# gripm local cache"
];
function isProtected(relPath) {
  const normalized = relPath.replace(/\\/g, "/").replace(/^\.\//, "");
  return PROTECTED_PATHS.some(
    (p) => normalized === p || normalized.startsWith(`${p}/`)
  );
}
function removeIfExists(repoPath, relPath) {
  const normalized = relPath.replace(/\\/g, "/").replace(/^\.\//, "");
  if (isProtected(normalized)) {
    return { removed: false, reason: "protegido", path: normalized };
  }
  const target = path13.resolve(repoPath, normalized);
  const root = path13.resolve(repoPath);
  if (target !== root && !target.startsWith(root + path13.sep)) {
    return { removed: false, reason: "fuera-del-repo", path: normalized };
  }
  if (!fs13.existsSync(target)) {
    return { removed: false, reason: "no-existe", path: normalized };
  }
  fs13.rmSync(target, { recursive: true, force: true });
  return { removed: true, path: normalized };
}
function revertManagedScripts(repoPath) {
  const pkgPath = path13.join(repoPath, "package.json");
  if (!fs13.existsSync(pkgPath)) {
    return { modified: false, removed: [], preserved: [] };
  }
  let pkg;
  try {
    pkg = JSON.parse(fs13.readFileSync(pkgPath, "utf8"));
  } catch {
    return { modified: false, removed: [], preserved: MANAGED_SCRIPTS, error: "package.json ilegible" };
  }
  const removed = [];
  const preserved = [];
  for (const name of MANAGED_SCRIPTS) {
    const value = pkg.scripts?.[name];
    if (value === void 0) continue;
    const isManaged = value === "gripm" || value === "gripm-mcp" || value.includes("@gripm/board") || value.includes("github:pablojavierrodriguez/gripm");
    if (isManaged) {
      delete pkg.scripts[name];
      removed.push(name);
    } else {
      preserved.push(name);
    }
  }
  if (Object.keys(pkg.scripts || {}).length === 0 && pkg.scripts) {
    delete pkg.scripts;
  }
  if (removed.length > 0) {
    fs13.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");
  }
  return { modified: removed.length > 0, removed, preserved };
}
function revertGitignoreRules(repoPath) {
  const gitignorePath = path13.join(repoPath, ".gitignore");
  if (!fs13.existsSync(gitignorePath)) {
    return { modified: false, removedLines: 0 };
  }
  const original = fs13.readFileSync(gitignorePath, "utf8");
  const lines = original.split("\n");
  const headerIndices = lines.map((l, idx) => MANAGED_GITIGNORE_HEADERS.includes(l.trim()) ? idx : -1).filter((idx) => idx !== -1);
  const kept = lines.filter((line, idx) => {
    if (headerIndices.includes(idx)) return false;
    return !MANAGED_GITIGNORE_MARKERS.includes(line.trim());
  });
  if (kept.length === lines.length) {
    return { modified: false, removedLines: 0 };
  }
  const result = kept.join("\n").replace(/\n{3,}$/, "\n");
  fs13.writeFileSync(gitignorePath, result, "utf8");
  return { modified: true, removedLines: lines.length - kept.length };
}
function uninstallLocalProject(repoPath, options = {}) {
  const result = {
    scope: "local",
    repoPath,
    removed: [],
    skipped: [],
    scripts: { removed: [], preserved: [] },
    agentArtifacts: null
  };
  if (options.removeAgentArtifacts) {
    for (const rel of [".agents/skills/gripm", "AGENTS.md"]) {
      const r = removeIfExists(repoPath, rel);
      (r.removed ? result.removed : result.skipped).push(
        r.removed ? r.path : `${r.path} (${r.reason})`
      );
    }
  } else {
    result.agentArtifacts = "preservados (skill y AGENTS.md conservados)";
  }
  for (const dir of [".gripm"]) {
    const localConfig = removeIfExists(repoPath, dir);
    if (localConfig.removed) {
      result.removed.push(localConfig.path);
    } else if (localConfig.reason !== "no-existe") {
      result.skipped.push(`${localConfig.path} (${localConfig.reason})`);
    }
  }
  result.scripts = revertManagedScripts(repoPath);
  result.gitignore = revertGitignoreRules(repoPath);
  for (const p of PROTECTED_PATHS) {
    if (!fs13.existsSync(path13.join(repoPath, p))) {
      result.integrityWarning = `ATENCI\xD3N: ${p} no existe. El m\xF3dulo nunca lo borra; revis\xE1 que el repositorio est\xE9 completo.`;
    }
  }
  return result;
}
function purgeGlobalGripm(repoPath, options = {}) {
  const result = {
    scope: "global",
    repoPath,
    local: null,
    registry: null,
    unlinkedRepos: [],
    removed: [],
    skipped: []
  };
  result.local = uninstallLocalProject(repoPath, options);
  const registryPath = getRegistryPath();
  if (fs13.existsSync(registryPath)) {
    let registry;
    try {
      registry = loadRegistryFile();
    } catch {
      registry = null;
    }
    if (registry && Array.isArray(registry.projects)) {
      const surviving = [];
      for (const p of registry.projects) {
        const isCurrent = p.repoPath && path13.resolve(p.repoPath) === path13.resolve(repoPath);
        const isDead = p.repoPath && !fs13.existsSync(p.repoPath);
        if (isCurrent) {
          result.removed.push(`registro: ${p.id}`);
        } else if (isDead) {
          result.unlinkedRepos.push({ id: p.id, repoPath: p.repoPath, reason: "ruta inexistente" });
        } else {
          surviving.push(p);
        }
      }
      registry.projects = surviving;
      if (!surviving.some((p) => p.id === registry.activeProjectId)) {
        registry.activeProjectId = surviving[0]?.id || null;
      }
      try {
        saveRegistryFile(registry);
        result.registry = "actualizado";
      } catch (err) {
        result.registry = `error: ${err.message}`;
      }
    }
  } else {
    result.registry = "no-existe";
  }
  return result;
}
async function askYesNo(question, rl) {
  const raw = await rl.question(`${question} (s/N): `);
  const answer = (raw || "").trim().toLowerCase();
  return answer === "s" || answer === "si" || answer === "s\xED" || answer === "y";
}
function printPlan(repoPath, registryInfo) {
  const lines = [
    "",
    "  gripm \xB7 Desacople Seguro",
    ""
  ];
  if (registryInfo && registryInfo.otherProjects > 0) {
    lines.push(`  \u279C  Hub:          ${registryInfo.otherProjects} otros proyectos registrados`);
  }
  lines.push(
    `  \u279C  Repositorio:  ${repoPath}`,
    "",
    "  Se preservan siempre:",
    "    \u2022 backlog/  (tareas, releases.json, retro/)",
    "    \u2022 BACKLOG.md",
    "",
    "  Alcance:",
    "    [1] Desacoplar s\xF3lo este proyecto (Recomendado)",
    "    [2] Desvincular del registro global del Hub",
    "",
    "  Selecciona opci\xF3n [1]: "
  );
  return lines.join("\n");
}
function detectScope(repoPath) {
  let mode = "single";
  const configPath = path13.join(repoPath, ".gripm", "config.json");
  if (fs13.existsSync(configPath)) {
    try {
      const cfg = JSON.parse(fs13.readFileSync(configPath, "utf8"));
      if (cfg && (cfg.mode === "multi" || cfg.mode === "hub")) mode = "multi";
    } catch {
    }
  }
  let otherProjects = 0;
  try {
    const registry = loadRegistryFile();
    if (registry && Array.isArray(registry.projects)) {
      otherProjects = registry.projects.filter(
        (p) => !p.repoPath || path13.resolve(p.repoPath) !== path13.resolve(repoPath)
      ).length;
    }
  } catch {
    otherProjects = 0;
  }
  return { mode, otherProjects };
}
function printResult(result) {
  console.log("\n  Resultado:");
  for (const item of result.removed || []) {
    console.log(`    \u2705 eliminado: ${item}`);
  }
  for (const item of result.skipped || []) {
    console.log(`    \u2139\uFE0F  sin cambios: ${item}`);
  }
  if (result.scripts) {
    if (result.scripts.removed.length > 0) {
      console.log(`    \u2705 scripts de npm revertidos: ${result.scripts.removed.join(", ")}`);
    }
    if (result.scripts.preserved.length > 0) {
      console.log(`    \u{1F512} scripts propios del usuario preservados: ${result.scripts.preserved.join(", ")}`);
    }
  }
  if (result.integrityWarning) {
    console.log(`    \u26A0\uFE0F  ${result.integrityWarning}`);
  }
  if (result.unlinkedRepos && result.unlinkedRepos.length > 0) {
    console.log(`    \u{1F9F9} registros hu\xE9rfanos quitados: ${result.unlinkedRepos.map((r) => r.id).join(", ")}`);
  }
  console.log("\n  \u{1F512} Tu backlog est\xE1 intacto: backlog/ y BACKLOG.md no se tocan nunca.");
}
async function runUninstallCommand(repoPath, options = {}) {
  const { mode, otherProjects } = detectScope(repoPath);
  let scope = "local";
  let removeAgentArtifacts = options.removeAgentArtifacts === true;
  const isInteractive = (options.interactive ?? process.stdin.isTTY) && !options.yes && !options.global;
  if (isInteractive) {
    const rl = readline2.createInterface({
      input: options.input || process.stdin,
      output: options.output || process.stdout
    });
    try {
      console.log(printPlan(repoPath, { otherProjects }));
      const rawAnswer = await rl.question("");
      const answer = (rawAnswer || "").trim();
      if (answer === "2") scope = "global";
      if (await askYesNo("\n  \xBFEliminar tambi\xE9n la skill de agentes (.agents/skills/gripm) y AGENTS.md?", rl)) {
        removeAgentArtifacts = true;
      } else {
        console.log("  \u2139\uFE0F  Se conservar\xE1n la skill y AGENTS.md para seguir colaborando con agentes.");
      }
      if (scope === "global" && otherProjects > 0) {
        const confirmed = await askYesNo(
          `  \u26A0\uFE0F  Esto desregistrar\xE1 ${otherProjects} proyecto(s) m\xE1s de este dispositivo. \xBFContinuar?`,
          rl
        );
        if (!confirmed) {
          scope = "local";
          console.log("  \u2139\uFE0F  Se contin\xFAa con el desacople local solamente.");
        }
      }
    } finally {
      rl.close();
    }
  } else {
    scope = options.global ? "global" : "local";
    console.log(
      options.global ? "\n  \u{1F9F9} Modo no interactivo: purga global (--global)." : `
  \u{1F9F9} Modo no interactivo: desacople local del proyecto (modo detectado: ${mode}).`
    );
  }
  const result = scope === "global" ? purgeGlobalGripm(repoPath, { removeAgentArtifacts }) : uninstallLocalProject(repoPath, { removeAgentArtifacts });
  result.scope = scope;
  printResult(result);
  if (scope === "global") {
    console.log(
      "\n  Para quitar el binario global (si lo instalaste):\n    npm uninstall -g @gripm/board (o gripm)"
    );
  }
  return result;
}

// scripts/portUtils.js
import net from "node:net";
async function isPortAvailable(port, host = "localhost") {
  const checkConnect = (targetHost) => new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const cleanup = () => {
      if (!settled) {
        settled = true;
        socket.destroy();
        clearTimeout(guard);
      }
    };
    const guard = setTimeout(() => {
      cleanup();
      resolve(true);
    }, 150);
    socket.once("connect", () => {
      cleanup();
      resolve(false);
    });
    socket.once("error", () => {
      cleanup();
      resolve(true);
    });
    try {
      socket.connect(port, targetHost);
    } catch {
      cleanup();
      resolve(true);
    }
  });
  const [v4Free, v6Free] = await Promise.all([
    checkConnect("127.0.0.1"),
    checkConnect("::1")
  ]);
  if (!v4Free || !v6Free) {
    return false;
  }
  const checkBind = (targetHost) => new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.once("error", (err) => {
      if (err.code === "EADDRINUSE") {
        resolve(false);
      } else if (err.code === "EADDRNOTAVAIL" || err.code === "EAFNOSUPPORT") {
        resolve(true);
      } else {
        resolve(false);
      }
    });
    server.once("listening", () => {
      server.close(() => resolve(true));
    });
    try {
      server.listen(port, targetHost);
    } catch {
      resolve(false);
    }
  });
  const bindV4 = await checkBind("127.0.0.1");
  if (!bindV4) return false;
  const bindV6 = await checkBind("::1");
  if (!bindV6) return false;
  if (host && host !== "localhost" && host !== "127.0.0.1" && host !== "::1") {
    const bindCustom = await checkBind(host);
    if (!bindCustom) return false;
  }
  return true;
}
async function findAvailablePort(startPort = 4100, host = "localhost", maxAttempts = 30) {
  let candidate = startPort;
  for (let i = 0; i < maxAttempts; i++) {
    const available = await isPortAvailable(candidate, host);
    if (available) {
      return candidate;
    }
    candidate++;
  }
  return startPort;
}

// scripts/init/playbookSync.js
import path14 from "node:path";
import { spawnSync as spawnSync2 } from "node:child_process";
function getFlagValue(args2, flags) {
  for (let i = 0; i < args2.length; i++) {
    if (flags.includes(args2[i]) && args2[i + 1] && !args2[i + 1].startsWith("-")) {
      return args2[i + 1];
    }
  }
  return void 0;
}
function getAllFlagValues(args2, flags) {
  const values = [];
  for (let i = 0; i < args2.length; i++) {
    if (flags.includes(args2[i]) && args2[i + 1] && !args2[i + 1].startsWith("-")) {
      values.push(args2[i + 1]);
    }
  }
  return values;
}
function buildPlaybookSyncArgs(targetRepo, rawArgs = []) {
  const args2 = Array.isArray(rawArgs) ? rawArgs : [];
  const syncArgs = ["sync", "--repo", path14.resolve(targetRepo)];
  const branch = getFlagValue(args2, ["--branch", "-b"]);
  const remote = getFlagValue(args2, ["--remote"]);
  const source = getFlagValue(args2, ["--source", "--from"]);
  const skills = getFlagValue(args2, ["--skills", "--skill"]);
  const rules = getFlagValue(args2, ["--rules"]);
  const scripts = getFlagValue(args2, ["--scripts"]);
  const docs = getFlagValue(args2, ["--docs"]);
  const tier = getFlagValue(args2, ["--tier"]);
  const harnesses = getAllFlagValues(args2, ["--harness"]);
  const commandsOnly = args2.includes("--commands") || args2.includes("--slash-commands");
  const preserveGitRules = args2.includes("--preserve-git-rules") || args2.includes("--no-rules");
  const dryRun = args2.includes("--dry-run");
  const force = args2.includes("--force");
  if (branch) syncArgs.push("--branch", branch);
  if (remote) syncArgs.push("--remote", remote);
  if (source) syncArgs.push("--source", source);
  if (tier) syncArgs.push("--tier", tier);
  for (const h of harnesses) {
    syncArgs.push("--harness", h);
  }
  if (skills) {
    syncArgs.push("--skills", skills);
  } else if (commandsOnly) {
    syncArgs.push("--no-skills");
  }
  if (rules) {
    syncArgs.push("--rules", rules);
  } else if (preserveGitRules || skills || commandsOnly) {
    syncArgs.push("--no-rules");
  }
  if (scripts) {
    syncArgs.push("--scripts", scripts);
  } else if (args2.includes("--no-scripts") || commandsOnly) {
    syncArgs.push("--no-scripts");
  }
  if (docs) {
    syncArgs.push("--docs", docs);
  } else if (args2.includes("--no-docs") || commandsOnly) {
    syncArgs.push("--no-docs");
  }
  if (dryRun) syncArgs.push("--dry-run");
  if (force) syncArgs.push("--force");
  return syncArgs;
}
function runGripmPlaybookSync(targetRepo, rawArgs = []) {
  const { command, baseArgs, shell } = resolvePlaybookCommand(targetRepo);
  const syncArgs = buildPlaybookSyncArgs(targetRepo, rawArgs);
  const allArgs = [...baseArgs, ...syncArgs];
  const result = spawnSync2(command, allArgs, {
    cwd: targetRepo,
    stdio: "inherit",
    shell
  });
  if (result.error) {
    throw new Error(`Failed to execute Playbook sync: ${result.error.message}`);
  }
  return result.status ?? 0;
}

// scripts/cliAdd.ts
init_backlogService();
init_backlogMdParser();
init_registryConfig();
import fs26 from "node:fs";
import path28 from "node:path";
import { fileURLToPath as fileURLToPath7 } from "node:url";
var __filename8 = fileURLToPath7(import.meta.url);
var __dirname6 = path28.dirname(__filename8);
var ROOT_DIR = path28.resolve(__dirname6, "..");
var isColorSupported4 = !process.env.NO_COLOR && (Boolean(process.stdout.isTTY) || Boolean(process.env.FORCE_COLOR));
var c4 = {
  bold: (s) => isColorSupported4 ? `\x1B[1m${s}\x1B[0m` : s,
  dim: (s) => isColorSupported4 ? `\x1B[2m${s}\x1B[0m` : s,
  green: (s) => isColorSupported4 ? `\x1B[32m${s}\x1B[0m` : s,
  cyan: (s) => isColorSupported4 ? `\x1B[36m${s}\x1B[0m` : s,
  yellow: (s) => isColorSupported4 ? `\x1B[33m${s}\x1B[0m` : s,
  red: (s) => isColorSupported4 ? `\x1B[31m${s}\x1B[0m` : s
};
function printAddHelp() {
  console.log(`
  gripm add - Quick task capture from the terminal without opening the browser

  Usage:
    gripm add "<title>" [options]
    gripm add --title "<title>" [options]

  Description:
    Creates a new task locally using the configured storage engine (Markdown or JSON).

  Options:
    --title, -t <text>             Task title (or positional argument)
    --priority, -p <priority>      Priority: low, medium, high, urgent, p0, p1, p2, p3 (default: medium)
    --type <type>                  Type: feature, bug, spike, chore, task (default: feature)
    --due, --due-date <YYYY-MM-DD> Due date
    --description, -d <text>       Task description or notes
    --estimate, -e <value>         Estimate (story points or free value)
    --labels, -l <labels>          Comma-separated labels (e.g., "cli,ux")
    --sprint, -s <sprint>          Target sprint name (e.g., "Sprint 1")
    --repo, -r <path>              Target project directory (default: current directory)
    --json                         Emit structured JSON output
    --help, -h                     Show this help
`);
}
function parseAddArgs(rawArgs) {
  const args2 = [...rawArgs];
  if (args2[0] === "add") {
    args2.shift();
  }
  const opts = {};
  const positionalWords = [];
  for (let i = 0; i < args2.length; i++) {
    const arg = args2[i];
    if (arg === "--help" || arg === "-h" || arg === "-help") {
      opts.help = true;
      continue;
    }
    if (arg === "--json") {
      opts.json = true;
      continue;
    }
    if (arg === "--title" || arg === "-t") {
      opts.title = args2[++i];
      continue;
    }
    if (arg === "--priority" || arg === "-p") {
      opts.priority = args2[++i];
      continue;
    }
    if (arg === "--type") {
      opts.type = args2[++i];
      continue;
    }
    if (arg === "--due" || arg === "--due-date") {
      opts.due = args2[++i];
      continue;
    }
    if (arg === "--description" || arg === "-d" || arg === "--desc") {
      opts.description = args2[++i];
      continue;
    }
    if (arg === "--estimate" || arg === "-e") {
      opts.estimate = args2[++i];
      continue;
    }
    if (arg === "--labels" || arg === "--label" || arg === "-l") {
      const val = args2[++i] || "";
      const split = val.split(",").map((s) => s.trim()).filter(Boolean);
      opts.labels = [...opts.labels || [], ...split];
      continue;
    }
    if (arg === "--sprint" || arg === "-s") {
      opts.sprint = args2[++i];
      continue;
    }
    if (arg === "--repo" || arg === "-r") {
      opts.repo = args2[++i];
      continue;
    }
    if (!arg.startsWith("-")) {
      positionalWords.push(arg);
    }
  }
  if (!opts.title && positionalWords.length > 0) {
    opts.title = positionalWords.join(" ");
  }
  return opts;
}
function resolveProjectForCli(targetRepo) {
  const hasTasks = fs26.existsSync(path28.join(targetRepo, "backlog", "tasks"));
  const hasJson = fs26.existsSync(path28.join(targetRepo, ".gripm", "backlog.json"));
  const hasConfig = fs26.existsSync(path28.join(targetRepo, ".gripm", "config.json"));
  const hasBacklogMd = fs26.existsSync(path28.join(targetRepo, "BACKLOG.md"));
  const registry = loadRegistryFile(ROOT_DIR);
  const matched = (registry?.projects || []).find(
    (p) => p.repoPath && path28.resolve(p.repoPath) === targetRepo
  );
  if (!hasTasks && !hasJson && !hasConfig && !hasBacklogMd && !matched) {
    return null;
  }
  const identity = resolveProjectIdentity(targetRepo);
  let storageType = hasTasks || hasBacklogMd ? "markdown" : hasJson ? "json" : "markdown";
  if (matched?.storageType) {
    storageType = matched.storageType;
  }
  return {
    id: identity.id || matched?.id || path28.basename(targetRepo),
    name: identity.name || matched?.name || path28.basename(targetRepo),
    codePrefix: identity.codePrefix || matched?.codePrefix || "DEV",
    repoPath: targetRepo,
    storageType,
    backlogDir: "backlog",
    createdAt: matched?.createdAt || (/* @__PURE__ */ new Date()).toISOString()
  };
}
async function runAddCommand(rawArgs) {
  const opts = parseAddArgs(rawArgs);
  if (opts.help) {
    printAddHelp();
    return;
  }
  if (!opts.title || !opts.title.trim()) {
    console.error(`
  ${c4.red("\u2716")} Error: Task title is required.`);
    console.error(`    Usage: gripm add "<title>" [--priority high] [--type bug] [--due YYYY-MM-DD]`);
    console.error(`    Run "gripm add --help" to see all available options.
`);
    process.exitCode = 1;
    return;
  }
  if (opts.due) {
    const isFormatValid = /^\d{4}-\d{2}-\d{2}$/.test(opts.due);
    const parsedTime = Date.parse(opts.due);
    if (!isFormatValid || isNaN(parsedTime)) {
      console.error(`
  ${c4.red("\u2716")} Error: Invalid date format for --due: "${opts.due}".`);
      console.error(`    Expected format: YYYY-MM-DD (e.g., 2026-12-31).
`);
      process.exitCode = 1;
      return;
    }
  }
  const targetRepo = opts.repo ? path28.resolve(opts.repo) : process.cwd();
  if (!fs26.existsSync(targetRepo)) {
    console.error(`
  ${c4.red("\u2716")} Error: Specified directory does not exist: "${targetRepo}".
`);
    process.exitCode = 1;
    return;
  }
  const project = resolveProjectForCli(targetRepo);
  if (!project) {
    console.error(`
  ${c4.red("\u2716")} Error: No initialized gripm project found in "${targetRepo}".`);
    console.error(`    Run 'gripm --init' in this directory to initialize it.
`);
    process.exitCode = 1;
    return;
  }
  const taskPayload = {
    title: opts.title.trim(),
    priority: opts.priority ? normalizePriority(opts.priority) : "medium",
    type: opts.type ? normalizeType(opts.type) : "feature",
    status: "draft",
    description: opts.description || "",
    estimate: opts.estimate,
    sprint: opts.sprint,
    labels: opts.labels || [],
    dueDate: opts.due
  };
  const result = BacklogService.createTask(project, taskPayload);
  if (!result.ok || !result.task) {
    console.error(`
  ${c4.red("\u2716")} Error: Failed to create task in storage.`);
    process.exitCode = 1;
    return;
  }
  if (opts.json) {
    console.log(JSON.stringify({
      ok: true,
      task: result.task,
      savedFile: result.savedFile
    }, null, 2));
    return;
  }
  const created = result.task;
  const code = created.code || created.id;
  const relFile = result.savedFile ? path28.relative(targetRepo, result.savedFile) : "";
  console.log(`
  ${c4.green("\u2714")} Task created: ${c4.bold(`[${code}]`)} ${c4.dim(`(${created.priority} / ${created.type})`)}`);
  console.log(`    ${c4.bold("Title:")}       ${created.title}`);
  if (created.dueDate) {
    console.log(`    ${c4.bold("Due:")}         ${created.dueDate}`);
  }
  if (created.estimate !== void 0 && created.estimate !== null && created.estimate !== "") {
    console.log(`    ${c4.bold("Estimate:")}    ${created.estimate}`);
  }
  if (created.labels && created.labels.length > 0) {
    console.log(`    ${c4.bold("Labels:")}      ${created.labels.join(", ")}`);
  }
  if (created.sprint) {
    console.log(`    ${c4.bold("Sprint:")}      ${created.sprint}`);
  }
  if (relFile) {
    console.log(`    ${c4.bold("File:")}        ${relFile}`);
  }
  console.log("");
}

// scripts/cliExport.ts
init_backlogMdParser();
init_backlogService();
init_atomicWrite();
import fs27 from "node:fs";
import path29 from "node:path";
import { execSync as execSync2, execFileSync, spawnSync as spawnSync4 } from "node:child_process";
var isColorSupported5 = !("NO_COLOR" in process.env) && (process.env.FORCE_COLOR === "1" || process.stdout?.isTTY && process.env.TERM !== "dumb");
var c5 = {
  bold: (s) => isColorSupported5 ? `\x1B[1m${s}\x1B[22m` : s,
  dim: (s) => isColorSupported5 ? `\x1B[2m${s}\x1B[22m` : s,
  green: (s) => isColorSupported5 ? `\x1B[32m${s}\x1B[39m` : s,
  yellow: (s) => isColorSupported5 ? `\x1B[33m${s}\x1B[39m` : s,
  red: (s) => isColorSupported5 ? `\x1B[31m${s}\x1B[39m` : s
};
function printExportHelp() {
  console.log(`
  gripm export - Generate consolidated BACKLOG.md report on demand

  Usage:
    gripm export [options]

  Description:
    Exports backlog tasks (Markdown or JSON) into a single consolidated
    Markdown file (default: BACKLOG.md in the repository root).

  Options:
    --repo, -r <path>              Target repository (default: current directory)
    --out, -o <path>               Output file path (default: <repo>/BACKLOG.md)
    --check                        Verify whether output matches tasks without writing
    --staged                       Read tasks from the Git staged index
    --help, -h                     Show this help
`);
}
function parseExportArgs(rawArgs) {
  const args2 = rawArgs[0] === "export" ? rawArgs.slice(1) : [...rawArgs];
  const opts = {
    check: false,
    staged: false,
    help: false
  };
  for (let i = 0; i < args2.length; i++) {
    const arg = args2[i];
    if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else if (arg === "--check") {
      opts.check = true;
    } else if (arg === "--staged") {
      opts.staged = true;
    } else if (arg === "--repo" || arg === "-r") {
      opts.repo = args2[++i];
    } else if (arg === "--out" || arg === "-o") {
      opts.out = args2[++i];
    }
  }
  return opts;
}
function loadStagedMarkdownTasks(repoPath) {
  const out = execSync2("git ls-files -s -z backlog/tasks/", {
    cwd: repoPath,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"]
  });
  const entries = [];
  for (const chunk of out.split("\0")) {
    if (!chunk.endsWith(".md")) continue;
    const tabIdx = chunk.indexOf("	");
    if (tabIdx === -1) continue;
    const meta = chunk.slice(0, tabIdx).trim().split(/\s+/);
    const relPath = chunk.slice(tabIdx + 1);
    entries.push({ sha: meta[1], file: path29.basename(relPath) });
  }
  entries.sort((a, b) => a.file.localeCompare(b.file, void 0, { numeric: true }));
  if (entries.length === 0) return [];
  const res = spawnSync4("git", ["cat-file", "--batch"], {
    cwd: repoPath,
    input: entries.map((e) => e.sha).join("\n") + "\n",
    maxBuffer: 50 * 1024 * 1024
  });
  const buf = res.stdout;
  let offset = 0;
  const items = [];
  for (let i = 0; i < entries.length; i++) {
    const nlIdx = buf.indexOf(10, offset);
    if (nlIdx === -1) break;
    const header = buf.slice(offset, nlIdx).toString("utf8");
    const size = parseInt(header.split(" ")[2], 10);
    const contentStart = nlIdx + 1;
    const contentEnd = contentStart + size;
    const raw = buf.slice(contentStart, contentEnd).toString("utf8");
    offset = contentEnd + 1;
    const entry = entries[i];
    const fallbackId = entry.file.split(" - ")[0] || entry.file.replace(/\.md$/, "");
    const task = parseBacklogMd(raw, fallbackId);
    items.push({
      ...task,
      id: task.id || fallbackId,
      code: task.id || fallbackId
    });
  }
  return items;
}
async function runExportCommand(rawArgs) {
  const opts = parseExportArgs(rawArgs);
  if (opts.help) {
    printExportHelp();
    return;
  }
  const targetRepo = opts.repo ? path29.resolve(opts.repo) : process.cwd();
  if (!fs27.existsSync(targetRepo)) {
    console.error(`
  ${c5.red("\u2716")} Error: Specified directory does not exist: "${targetRepo}".
`);
    process.exitCode = 1;
    return;
  }
  const project = resolveProjectForCli(targetRepo);
  if (!project) {
    console.error(`
  ${c5.red("\u2716")} Error: No initialized gripm project found in "${targetRepo}".`);
    console.error(`    Run 'gripm --init' in this directory to initialize it.
`);
    process.exitCode = 1;
    return;
  }
  const tasks = opts.staged && project.storageType === "markdown" ? loadStagedMarkdownTasks(targetRepo) : BacklogService.listTasks(project, { includeDeleted: false });
  const md = generateMonolithicBacklogMd(
    project.name,
    tasks.map((t) => ({
      id: t.code || t.id,
      title: t.title,
      status: t.status,
      type: t.type,
      priority: t.priority,
      milestone: t.milestone || t.targetSprint,
      description: t.description || "",
      acceptanceCriteria: t.acceptanceCriteria || []
    }))
  );
  const exportPath = opts.out ? path29.resolve(targetRepo, opts.out) : path29.join(targetRepo, "BACKLOG.md");
  if (opts.check) {
    let existing = "";
    if (opts.staged) {
      try {
        existing = execFileSync("git", ["show", ":BACKLOG.md"], {
          cwd: targetRepo,
          encoding: "utf8",
          stdio: ["pipe", "pipe", "pipe"]
        });
      } catch {
        console.error(`  ${c5.red("\u2716")} BACKLOG.md is not present in the Git staged index.`);
        process.exitCode = 1;
        return;
      }
    } else {
      existing = fs27.existsSync(exportPath) ? fs27.readFileSync(exportPath, "utf8") : "";
    }
    const normalizeLf = (s) => s.replace(/\r\n/g, "\n").trim();
    const stripDateHeader = (s) => s.replace(/^> Consolidado generado el \d{4}-\d{2}-\d{2} por gripm( ⚡)?\n?/m, "");
    if (stripDateHeader(normalizeLf(existing)) !== stripDateHeader(normalizeLf(md))) {
      console.error(`  ${c5.red("\u2716")} ${path29.basename(exportPath)} is out of sync with current tasks.`);
      console.error(`    ${c5.yellow("\u25B2")} Run "gripm export" to regenerate it.
`);
      process.exitCode = 1;
      return;
    }
    console.log(`  ${c5.green("\u2714")} ${path29.basename(exportPath)} synchronized (read-only check).`);
    return;
  }
  atomicWriteFileSync2(exportPath, md, "utf8");
  console.log(`  ${c5.green("\u2714")} Consolidated backlog exported to: ${exportPath} (${tasks.length} tasks)`);
}

// scripts/cliArchive.ts
init_registryConfig();
init_archiveService();
import fs28 from "node:fs";
import path30 from "node:path";
function printArchiveHelp() {
  console.log(`
  gripm archive - Archive closed tasks into backlog/archive/<version>/

  Usage:
    gripm archive [options]

  Options:
    --release, -v <version>  Only archive done tasks for a specific release (e.g. v1.15.0)
    --dismissed              Also archive dismissed/cancelled tasks to backlog/archive/dismissed/
    --dry-run                Preview moves without modifying files on disk
    --repo, -r <path>        Target repository root (default: current directory)
    --json                   Emit machine-readable JSON output
    --help, -h               Show this help
`);
}
function getFlagValue2(args2, flags) {
  for (let i = 0; i < args2.length; i++) {
    const arg = args2[i];
    for (const flag of flags) {
      if (arg === flag && args2[i + 1] && !args2[i + 1].startsWith("-")) {
        return args2[i + 1];
      }
      if (arg.startsWith(`${flag}=`)) {
        return arg.slice(flag.length + 1);
      }
    }
  }
  return void 0;
}
function runArchiveCommand(args2 = []) {
  if (args2.includes("--help") || args2.includes("-h")) {
    printArchiveHelp();
    return null;
  }
  const repoArg = getFlagValue2(args2, ["--repo", "-r"]);
  const releaseArg = getFlagValue2(args2, ["--release", "--version", "-v"]);
  const includeDismissed = args2.includes("--dismissed") || args2.includes("--include-dismissed");
  const dryRun = args2.includes("--dry-run");
  const asJson = args2.includes("--json");
  const repoPath = path30.resolve(repoArg || process.cwd());
  if (!fs28.existsSync(path30.join(repoPath, "backlog", "tasks"))) {
    const msg = `No backlog/tasks/ directory found in ${repoPath}`;
    if (asJson) {
      console.log(JSON.stringify({ ok: false, error: msg }, null, 2));
    } else {
      console.error(`  \u2716 ${msg}`);
    }
    process.exitCode = 1;
    return null;
  }
  const identity = resolveProjectIdentity(repoPath);
  const project = {
    id: identity.id,
    name: identity.name,
    codePrefix: identity.codePrefix,
    repoPath,
    storageType: "markdown",
    backlogDir: "backlog",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  const result = archiveTasks(project, {
    release: releaseArg,
    includeDismissed,
    dryRun
  });
  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const totalMoved = result.archivedCount + result.dismissedCount;
  const prefix = dryRun ? "[dry-run] " : "";
  if (totalMoved === 0) {
    console.log(`  \u2139 ${prefix}No eligible closed tasks found to archive.`);
  } else {
    console.log(
      `  \u2714 ${prefix}Archived ${result.archivedCount} released task(s)` + (result.dismissedCount > 0 ? ` and ${result.dismissedCount} dismissed task(s)` : "") + "."
    );
    for (const entry of result.moved) {
      console.log(`    ${entry.id} (${entry.status}): ${entry.from} -> ${entry.to}`);
    }
  }
  if (result.skippedCount > 0) {
    console.log(`  \u25B2 Skipped ${result.skippedCount} task(s) (destination already exists).`);
  }
  return result;
}

// scripts/cliHelp.js
function printAuditHelp() {
  console.log(`
  gripm audit - Static code health and quality audit

  Usage:
    gripm audit [options] [path]

  Description:
    Runs a static repository diagnostic analyzing line-count (LOC) budgets,
    quality suppressions (@ts-ignore, eslint-disable), spec drift, test setup, and TODO markers.

  Options:
    --format json, --json          Emit structured JSON output only
    --strict                       Exit with code 1 on critical violations (>= 1000 LOC or suppressions)
    --quiet, -q                    Quiet mode with minimal one-line summary
    --repo, -r <path>              Target directory to inspect (default: current directory)
    --max, --max-lines <n>         Hard line-count ceiling per file (default: 1000)
    --warn, --warn-lines <n>       Warning line-count threshold (default: 500)
    --exclude <pattern>            Additional exclusion pattern
    --help, -h                     Show this help
`);
}
function printInitHelp() {
  console.log(`
  gripm init - Initialize Gripm Board in the current repository

  Usage:
    gripm init [options]
    gripm --init [options]

  Default (minimalist Kanban + MCP):
    Creates canonical .gripm/config.json (Kanban, zero duplicate keys),
    backlog/tasks/, .agents/skills/gripm/SKILL.md, and project MCP configs.

  Options:
    --repo, -r <path>              Target repository directory (default: current directory)
    --lang, --language <en|es>     Project language (default: en)
    --playbook                     Also install @gripm/playbook deterministic governance
    --no-playbook                  Skip @gripm/playbook installation
    --prefix <CODE>                Custom task ID prefix (e.g. DEV, APP)
    --name <name>                  Custom project name
    --yes, -y                      Accept minimalist defaults non-interactively
    --force                        Overwrite existing generated files
    --help, -h                     Show this help
`);
}
function printMainHelp() {
  console.log(`
  gripm CLI - Local-first Git backlog and AI agent cockpit

  Usage:
    gripm [options]                Launch Gripm Board in the browser (default)
    gripm <command> [options]      Run a specific subcommand

  Commands:
    gripm init [options]           Initialize Gripm Board (minimalist Kanban + MCP default)
    gripm add "<title>" [options]  Quick task capture from the terminal without opening the browser
    gripm archive [options]        Archive closed tasks to backlog/archive/<version>/ (--release, --dismissed, --dry-run)
    gripm export [options]         Generate consolidated BACKLOG.md on demand (--out, --check)
    gripm audit [options]          Static code health, LOC budget, and quality audit
    gripm mcp                      Start the stdio MCP server for AI agents
    gripm mcp --setup              Auto-configure gripm-mcp for Claude Code, Cursor, VS Code Copilot, Windsurf, OpenCode
    gripm playbook sync            Synchronize Gripm Playbook materials into the current project
    gripm import --file <path>     Import tasks from Jira, Linear, or CSV into the local backlog

  Cockpit Options:
    --port, -p <port>              Web server port (default: 4100)
    --host <host>                  Bind address (default: 127.0.0.1)
    --repo, -r <path>              Target project directory (default: current directory)
    --dev                          Start in Vite HMR development mode (requires devDependencies)
    --no-open                      Do not open the browser automatically
    --single                       Force single-project mode
    --hub, --multi                 Open in multi-project hub mode

  Management Options:
    --init                         Alias for "gripm init"
    --yes, -y                      Accept defaults non-interactively (for CI / scripts)
    --uninstall, --clean           Detach gripm from this repository (never deletes backlog/)
    --global, --all                With --uninstall: also purge global device registry
    --remove-agents                With --uninstall: remove agent skill and AGENTS.md
    --version, -v                  Show installed version
    --help, -h                     Show this help

  AI Agent Integration (MCP):
    Run "gripm mcp" or "gripm-mcp" for stdio JSON-RPC 2.0 integration with AI agents.
`);
}
function printMcpHelp() {
  console.log(`
  gripm mcp - Model Context Protocol (MCP) server for AI agents

  Usage:
    gripm mcp [options]
    gripm mcp --setup [options]
    gripm-mcp [options]

  Description:
    Starts the Gripm MCP server over stdio (JSON-RPC 2.0), or with --setup
    non-destructively merges gripm-mcp entries into project harness configs
    (.mcp.json, .cursor/mcp.json, .vscode/mcp.json, .windsurf/mcp.json, opencode.json).

  Options:
    --setup                        Non-destructively configure gripm-mcp in project harness JSON files
    --harness <list>               Comma-separated harnesses (claude,cursor,copilot,windsurf,opencode,all)
    --all                          Configure all supported project-level harnesses
    --dry-run                      With --setup: preview changes without writing files
    --repo, -r <path>              Target repository path (default: current directory)
    --version, -v                  Show installed version
    --help, -h                     Show this help
`);
}
function printPlaybookHelp() {
  console.log(`
  gripm playbook - Gripm Playbook tools and synchronization

  Usage:
    gripm playbook sync [options]

  Commands:
    sync                           Synchronize Gripm Playbook files and templates into the current project

  Options:
    --repo, -r <path>              Target project directory (default: current directory)
    --skills <list>                Sync specific skills without overwriting local git rules
    --commands, --slash-commands   Sync slash commands only while preserving local git rules
    --tier <lite|standard|strict>  Target governance tier for synced templates
    --harness <id>                 Target harness adapter (repeatable)
    --preserve-git-rules           Explicitly preserve local .agents/rules/git-workflow.md
    --branch, -b <branch>          Remote Git branch to synchronize (default: main)
    --remote <url>                 Remote Gripm Playbook repository URL
    --dry-run                      Preview changes without writing to disk
    --force                        Overwrite existing files
    --help, -h                     Show this help

  Note:
    This command synchronizes Gripm Playbook materials into a project; it does not install @gripm/playbook as a standalone CLI.
`);
}
function printImportHelp() {
  console.log(`
  gripm import - Universal offline backlog importer (Jira, Linear, CSV)

  Usage:
    gripm import --file <path> [options]
    gripm import -f <path> [options]

  Description:
    Parses a Jira (JSON or CSV), Linear (CSV or JSON), or generic CSV export,
    converting each item into an individual Markdown task in backlog/tasks/
    100% locally with zero cloud calls.

  Options:
    --file, -f <path>              Path to the file to import (JSON, CSV, or MD) [Required]
    --repo, -r <path>              Target repository path (default: current directory)
    --prefix <prefix>              Task code prefix (e.g., DEV, TASK)
    --dry-run                      Preview detected tasks without writing to disk
    --help, -h                     Show this help
`);
}

// scripts/cliImport.js
import fs29 from "node:fs";
import path31 from "node:path";

// src/utils/universalImporter.ts
init_legacyParser();

// src/utils/importers/importerHelpers.ts
function escapeSectionMarkers2(text) {
  if (!text) return "";
  return text.replace(/<!--\s*(\/?(?:AC|SECTION:[A-Za-z0-9_-]+):(BEGIN|END))\s*-->/gi, "<!\\-- $1 -->");
}
function parseCsv(text) {
  if (!text || !text.trim()) return [];
  const cleaned = text.charCodeAt(0) === 65279 ? text.slice(1) : text;
  const rows = [];
  let currentRow = [];
  let currentField = "";
  let inQuotes = false;
  let i = 0;
  const len = cleaned.length;
  while (i < len) {
    const char = cleaned[i];
    if (inQuotes) {
      if (char === '"') {
        if (i + 1 < len && cleaned[i + 1] === '"') {
          currentField += '"';
          i += 2;
          continue;
        } else {
          inQuotes = false;
          i++;
          continue;
        }
      } else {
        currentField += char;
        i++;
        continue;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
        i++;
        continue;
      } else if (char === ",") {
        currentRow.push(currentField);
        currentField = "";
        i++;
        continue;
      } else if (char === "\r") {
        currentRow.push(currentField);
        currentField = "";
        if (i + 1 < len && cleaned[i + 1] === "\n") {
          i += 2;
        } else {
          i++;
        }
        rows.push(currentRow);
        currentRow = [];
        continue;
      } else if (char === "\n") {
        currentRow.push(currentField);
        currentField = "";
        rows.push(currentRow);
        currentRow = [];
        i++;
        continue;
      } else {
        currentField += char;
        i++;
        continue;
      }
    }
  }
  currentRow.push(currentField);
  rows.push(currentRow);
  if (rows.length > 0) {
    const last = rows[rows.length - 1];
    if (last.length === 1 && last[0].trim() === "") {
      rows.pop();
    }
  }
  return rows;
}
function mapUniversalStatus(rawStatus) {
  if (!rawStatus) return "draft";
  const clean = rawStatus.trim().toLowerCase().replace(/[\s_-]+/g, " ");
  if (clean.includes("review") || clean.includes("testing") || clean.includes("qa") || clean.includes("under review") || clean.includes("code review") || clean.includes("in verification") || /\bpr\b/.test(clean)) {
    return "review";
  }
  if (clean.includes("in progress") || clean.includes("doing") || clean.includes("started") || clean.includes("in development") || clean.includes("in dev") || clean.includes("active") || clean.includes("wip") || clean === "working") {
    return "doing";
  }
  if (clean.includes("ready") || clean.includes("staged") || clean.includes("resolved") || clean.includes("finish")) {
    return "ready";
  }
  if (clean.includes("done") || clean.includes("complete") || clean.includes("closed") || clean.includes("shipped") || clean.includes("released")) {
    return "done";
  }
  if (clean.includes("cancel") || clean.includes("duplicate") || clean.includes("wontfix") || clean.includes("won't fix") || clean.includes("dismissed") || clean.includes("rejected") || clean.includes("abandoned")) {
    return "cancelled";
  }
  return "draft";
}
function mapUniversalPriority(rawPriority) {
  if (rawPriority === void 0 || rawPriority === null) return "p2";
  const clean = String(rawPriority).trim().toLowerCase();
  if (clean === "p0" || clean === "urgent" || clean === "critical" || clean === "blocker" || clean === "highest") {
    return "p0";
  }
  if (clean === "p1" || clean === "high" || clean === "1" || clean === "major") {
    return "p1";
  }
  if (clean === "p2" || clean === "medium" || clean === "normal" || clean === "2" || clean === "moderate" || clean === "med") {
    return "p2";
  }
  if (clean === "p3" || clean === "low" || clean === "lowest" || clean === "3" || clean === "4" || clean === "minor" || clean === "trivial" || clean === "no priority") {
    return "p3";
  }
  return "p2";
}
function mapUniversalType(rawType) {
  if (!rawType) return "feature";
  const clean = rawType.trim().toLowerCase();
  if (clean.includes("bug") || clean.includes("defect") || clean.includes("incident") || clean.includes("error")) {
    return "bug";
  }
  if (clean.includes("epic") || clean.includes("initiative")) {
    return "epic";
  }
  if (clean.includes("ux") || clean.includes("design") || clean.includes("ui")) {
    return "ux";
  }
  if (clean.includes("task") || clean.includes("subtask") || clean.includes("sub-task") || clean.includes("chore") || clean.includes("tech") || clean.includes("refactor") || clean.includes("improvement")) {
    return "tech_debt";
  }
  return "feature";
}
function extractAcceptanceCriteria(rawDesc) {
  if (!rawDesc) return { acs: [], cleanedDescription: "" };
  let normalized = rawDesc;
  if (!normalized.includes("\n") && normalized.includes("\\n")) {
    normalized = normalized.replace(/\\r\\n/g, "\n").replace(/\\n/g, "\n");
  }
  const lines = normalized.split(/\r?\n/);
  const acs = [];
  const keptLines = [];
  let inAcSection = false;
  let acIndex = 1;
  const checkboxRegex = /^\s*[-*+•]?\s*\[([ xX])\]\s*(?:#\d+\s+)?(.*)$/;
  const acHeaderRegex = /^(?:#{1,4}\s*)?(?:acceptance\s*criteria|criterios?\s*(?:de\s*)?aceptaci[oó]n|ac)\s*:?\s*$/i;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (acHeaderRegex.test(trimmed)) {
      inAcSection = true;
      continue;
    }
    const checkMatch = line.match(checkboxRegex);
    if (checkMatch) {
      const checked = checkMatch[1].toLowerCase() === "x";
      const text = checkMatch[2].trim();
      if (text) {
        acs.push({
          index: acIndex++,
          text,
          checked
        });
      }
      continue;
    }
    if (inAcSection) {
      const listItemMatch = line.match(/^\s*(?:[-*+•]|\d+\.)\s+(.*)$/);
      if (listItemMatch && listItemMatch[1].trim()) {
        acs.push({
          index: acIndex++,
          text: listItemMatch[1].trim(),
          checked: false
        });
        continue;
      } else if (trimmed === "") {
        continue;
      } else if (/^#{1,3}\s+/.test(trimmed)) {
        inAcSection = false;
        keptLines.push(line);
        continue;
      }
    }
    keptLines.push(line);
  }
  return {
    acs,
    cleanedDescription: keptLines.join("\n").trim()
  };
}
function isRecord(val) {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}
function extractAdfText(node) {
  if (!node) return "";
  if (typeof node === "string") return node;
  if (!isRecord(node)) return "";
  if (typeof node.text === "string") return node.text;
  if (Array.isArray(node.content)) {
    const joined = node.content.map(extractAdfText).join(node.type === "paragraph" ? "\n" : "");
    return joined;
  }
  return "";
}

// src/utils/importers/jsonImporters.ts
function asStr(v) {
  return typeof v === "string" ? v : void 0;
}
function asStrOrNum(v) {
  return typeof v === "string" || typeof v === "number" ? v : void 0;
}
function getName(v) {
  return isRecord(v) ? asStr(v.name) : void 0;
}
function isJiraJson(obj) {
  if (isRecord(obj) && Array.isArray(obj.issues) && obj.issues.length > 0) {
    const first = obj.issues[0];
    return isRecord(first) && Boolean(first.fields || first.key);
  }
  if (Array.isArray(obj) && obj.length > 0) {
    const first = obj[0];
    return isRecord(first) && Boolean(first.fields || first.key && first.summary);
  }
  return false;
}
function isLinearJson(obj) {
  let list = null;
  if (Array.isArray(obj)) list = obj;
  else if (isRecord(obj) && isRecord(obj.data) && Array.isArray(obj.data.issues)) list = obj.data.issues;
  else if (isRecord(obj) && Array.isArray(obj.issues)) list = obj.issues;
  if (list && list.length > 0) {
    const first = list[0];
    return isRecord(first) && Boolean(
      first.identifier || first.title && (first.state || first.priorityLabel || first.cycle || first.project)
    );
  }
  return false;
}
function parseJiraJson(json, defaultMilestone) {
  const rawIssues = Array.isArray(json) ? json : isRecord(json) && Array.isArray(json.issues) ? json.issues : [];
  let counter = 1;
  const items = [];
  for (const rawIssue of rawIssues) {
    const issue = isRecord(rawIssue) ? rawIssue : {};
    const fields = isRecord(issue.fields) ? issue.fields : issue;
    const key = asStr(issue.key) || asStr(issue.id) || `JIRA-${counter}`;
    const rawSummary = asStr(fields.summary) || asStr(fields.title) || asStr(issue.summary) || "Sin t\xEDtulo";
    let rawDesc = "";
    if (typeof fields.description === "string") {
      rawDesc = fields.description;
    } else if (fields.description && typeof fields.description === "object") {
      rawDesc = extractAdfText(fields.description);
    }
    const { acs, cleanedDescription } = extractAcceptanceCriteria(rawDesc);
    const rawStatus = getName(fields.status) || getName(issue.status) || asStr(fields.status);
    const rawPriority = getName(fields.priority) || getName(issue.priority) || asStrOrNum(fields.priority);
    const rawType = getName(fields.issuetype) || getName(issue.issuetype) || asStr(fields.type);
    const module = Array.isArray(fields.components) ? getName(fields.components[0]) : void 0;
    const release = Array.isArray(fields.fixVersions) ? getName(fields.fixVersions[0]) : void 0;
    let sprint = getName(fields.sprint);
    if (!sprint && Array.isArray(fields.customfield_10020)) {
      sprint = getName(fields.customfield_10020[0]);
    }
    const estimate = asStrOrNum(
      fields.customfield_10016 ?? fields.customfield_10026 ?? fields.storyPoints ?? fields.story_points
    );
    const labels = Array.isArray(fields.labels) ? fields.labels.filter((l) => typeof l === "string") : void 0;
    const assignee = isRecord(fields.assignee) ? asStr(fields.assignee.displayName) || asStr(fields.assignee.name) : void 0;
    items.push({
      tempId: `IMPORT-${String(counter++).padStart(3, "0")}`,
      originalKey: key,
      title: rawSummary.trim(),
      description: cleanedDescription || rawDesc.trim(),
      status: mapUniversalStatus(rawStatus),
      priority: mapUniversalPriority(rawPriority),
      type: mapUniversalType(rawType),
      milestone: release || defaultMilestone || void 0,
      module: module || void 0,
      sprint: sprint || void 0,
      release: release || void 0,
      targetSprint: sprint || void 0,
      targetRelease: release || void 0,
      estimate,
      labels,
      assignees: assignee ? [assignee] : void 0,
      acceptanceCriteria: acs.length > 0 ? acs : void 0,
      selected: true
    });
  }
  return {
    source: "jira-json",
    label: `Jira JSON detectado: ${items.length} tareas`,
    totalFound: items.length,
    items
  };
}
function parseLinearJson(json, defaultMilestone) {
  const rawIssues = Array.isArray(json) ? json : isRecord(json) && isRecord(json.data) && Array.isArray(json.data.issues) ? json.data.issues : isRecord(json) && Array.isArray(json.issues) ? json.issues : [];
  let counter = 1;
  const items = [];
  for (const rawIssue of rawIssues) {
    const issue = isRecord(rawIssue) ? rawIssue : {};
    const key = asStr(issue.identifier) || asStr(issue.id) || `LIN-${counter}`;
    const rawTitle = asStr(issue.title) || "Sin t\xEDtulo";
    const rawDesc = asStr(issue.description) || "";
    const { acs, cleanedDescription } = extractAcceptanceCriteria(rawDesc);
    const rawStatus = getName(issue.state) || getName(issue.status) || asStr(issue.state) || asStr(issue.status);
    const rawPriority = asStrOrNum(issue.priorityLabel ?? issue.priority);
    const cycle = isRecord(issue.cycle) ? issue.cycle : void 0;
    const sprint = asStr(cycle?.name) || (cycle?.number !== void 0 ? `Cycle ${String(cycle.number)}` : void 0);
    const module = getName(issue.project) || getName(issue.team);
    let labels = void 0;
    if (Array.isArray(issue.labels)) {
      labels = issue.labels.map((l) => typeof l === "string" ? l : getName(l)).filter((l) => Boolean(l));
    }
    const assignee = isRecord(issue.assignee) ? asStr(issue.assignee.name) || asStr(issue.assignee.displayName) : void 0;
    items.push({
      tempId: `IMPORT-${String(counter++).padStart(3, "0")}`,
      originalKey: key,
      title: rawTitle.trim(),
      description: cleanedDescription || rawDesc.trim(),
      status: mapUniversalStatus(rawStatus),
      priority: mapUniversalPriority(rawPriority),
      type: "feature",
      milestone: defaultMilestone || void 0,
      module: module || void 0,
      sprint: sprint || void 0,
      targetSprint: sprint || void 0,
      estimate: asStrOrNum(issue.estimate),
      labels,
      assignees: assignee ? [assignee] : void 0,
      acceptanceCriteria: acs.length > 0 ? acs : void 0,
      selected: true
    });
  }
  return {
    source: "linear-json",
    label: `Linear JSON detectado: ${items.length} tareas`,
    totalFound: items.length,
    items
  };
}
function parseGenericJson(array, defaultMilestone) {
  let counter = 1;
  const items = [];
  for (const rawItem of array) {
    const item = isRecord(rawItem) ? rawItem : {};
    const title = item.title || item.summary || item.name || item.task || "Sin t\xEDtulo";
    const rawDesc = asStr(item.description) || asStr(item.details) || asStr(item.notes) || "";
    const { acs, cleanedDescription } = extractAcceptanceCriteria(rawDesc);
    items.push({
      tempId: `IMPORT-${String(counter++).padStart(3, "0")}`,
      originalKey: asStr(item.id) || asStr(item.code) || asStr(item.key) || void 0,
      title: String(title).trim(),
      description: cleanedDescription || String(rawDesc).trim(),
      status: mapUniversalStatus(asStr(item.status) || asStr(item.state)),
      priority: mapUniversalPriority(asStrOrNum(item.priority)),
      type: mapUniversalType(asStr(item.type)),
      milestone: asStr(item.milestone) || defaultMilestone || void 0,
      module: asStr(item.module) || void 0,
      sprint: asStr(item.sprint) || void 0,
      release: asStr(item.release) || void 0,
      targetSprint: asStr(item.sprint) || void 0,
      targetRelease: asStr(item.release) || void 0,
      estimate: asStrOrNum(item.estimate),
      acceptanceCriteria: acs.length > 0 ? acs : void 0,
      selected: true
    });
  }
  return {
    source: "generic-csv",
    label: `JSON gen\xE9rico detectado: ${items.length} tareas`,
    totalFound: items.length,
    items
  };
}

// src/utils/importers/csvImporters.ts
function isJiraCsvHeaders(headers) {
  const hasKey = headers.some((h) => /^(issue\s*key|key|clave(\s*de\s*la\s*incidencia)?|issue\s*id)$/i.test(h));
  const hasJiraFields = headers.some((h) => /^(summary|resumen|issue\s*type|tipo(\s*de\s*incidencia)?)$/i.test(h));
  return hasKey && hasJiraFields;
}
function isLinearCsvHeaders(headers) {
  const hasIdentifier = headers.some((h) => /^(identifier)$/i.test(h));
  const hasLinearFields = headers.some((h) => /^(title|estimate|cycle|cycle\s*name)$/i.test(h));
  return hasIdentifier && hasLinearFields;
}
function isGenericCsvHeaders(headers) {
  return headers.some((h) => /^(title|summary|resumen|name|task|asunto|t[ií]tulo)$/i.test(h));
}
function parseJiraCsv(rows, defaultMilestone) {
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const findCol = (regex) => headers.findIndex((h) => regex.test(h));
  const keyIdx = findCol(/^(issue\s*key|key|clave(\s*de\s*la\s*incidencia)?|issue\s*id)$/i);
  const summaryIdx = findCol(/^(summary|resumen|title|t[ií]tulo)$/i);
  const descIdx = findCol(/^(description|descripci[oó]n|body|details)$/i);
  const statusIdx = findCol(/^(status|estado|state)$/i);
  const priorityIdx = findCol(/^(priority|prioridad)$/i);
  const typeIdx = findCol(/^(issue\s*type|tipo(\s*de\s*incidencia)?|type)$/i);
  const sprintIdx = findCol(/^(sprint|sprints)$/i);
  const moduleIdx = findCol(/^(component[s]?|componentes?|module|m[oó]dulo)$/i);
  const releaseIdx = findCol(/^(fix\s*version[s]?|fix\s*version\/s|release|milestone)$/i);
  const estimateIdx = findCol(/^(story\s*points?|puntos(\s*de\s*historia)?|estimate)$/i);
  const acIdx = findCol(/^(acceptance\s*criteria|criterios?(\s*de\s*aceptaci[oó]n)?|ac)$/i);
  let counter = 1;
  const items = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (row.length === 0 || row.length === 1 && !row[0].trim()) continue;
    const rawSummary = summaryIdx !== -1 ? row[summaryIdx] : `Tarea ${counter}`;
    if (!rawSummary || !rawSummary.trim()) continue;
    const key = keyIdx !== -1 ? row[keyIdx]?.trim() : void 0;
    let rawDesc = descIdx !== -1 ? row[descIdx] || "" : "";
    if (!rawDesc.includes("\n") && rawDesc.includes("\\n")) {
      rawDesc = rawDesc.replace(/\\r\\n/g, "\n").replace(/\\n/g, "\n");
    }
    let acs = [];
    if (acIdx !== -1 && row[acIdx] && row[acIdx].trim()) {
      const parsedAcs = extractAcceptanceCriteria(row[acIdx]);
      acs = parsedAcs.acs;
    }
    const parsedDesc = extractAcceptanceCriteria(rawDesc);
    if (parsedDesc.acs.length > 0) {
      acs = [...acs, ...parsedDesc.acs].map((item, idx) => ({ ...item, index: idx + 1 }));
      rawDesc = parsedDesc.cleanedDescription;
    }
    const rawStatus = statusIdx !== -1 ? row[statusIdx] : "";
    const rawPriority = priorityIdx !== -1 ? row[priorityIdx] : "";
    const rawType = typeIdx !== -1 ? row[typeIdx] : "";
    const sprint = sprintIdx !== -1 ? row[sprintIdx]?.trim() : void 0;
    const module = moduleIdx !== -1 ? row[moduleIdx]?.trim() : void 0;
    const release = releaseIdx !== -1 ? row[releaseIdx]?.trim() : void 0;
    const estimate = estimateIdx !== -1 ? row[estimateIdx]?.trim() : void 0;
    items.push({
      tempId: `IMPORT-${String(counter++).padStart(3, "0")}`,
      originalKey: key || void 0,
      title: rawSummary.trim(),
      description: rawDesc.trim(),
      status: mapUniversalStatus(rawStatus),
      priority: mapUniversalPriority(rawPriority),
      type: mapUniversalType(rawType),
      milestone: release || defaultMilestone || void 0,
      module: module || void 0,
      sprint: sprint || void 0,
      release: release || void 0,
      targetSprint: sprint || void 0,
      targetRelease: release || void 0,
      estimate: estimate || void 0,
      acceptanceCriteria: acs.length > 0 ? acs : void 0,
      selected: true
    });
  }
  return {
    source: "jira-csv",
    label: `Jira CSV detectado: ${items.length} tareas`,
    totalFound: items.length,
    items
  };
}
function parseLinearCsv(rows, defaultMilestone) {
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const findCol = (regex) => headers.findIndex((h) => regex.test(h));
  const idIdx = findCol(/^(identifier|id)$/i);
  const titleIdx = findCol(/^(title|t[ií]tulo|name|summary)$/i);
  const descIdx = findCol(/^(description|descripci[oó]n)$/i);
  const statusIdx = findCol(/^(status|state|estado)$/i);
  const priorityIdx = findCol(/^(priority|prioridad)$/i);
  const estimateIdx = findCol(/^(estimate|estimaci[oó]n|points)$/i);
  const cycleIdx = findCol(/^(cycle(\s*name)?|cycle\s*number|sprint)$/i);
  const projectIdx = findCol(/^(project(\s*name)?|team)$/i);
  const labelsIdx = findCol(/^(labels?|etiquetas?)$/i);
  const assigneeIdx = findCol(/^(assignee(\s*name)?|asignado)$/i);
  let counter = 1;
  const items = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (row.length === 0 || row.length === 1 && !row[0].trim()) continue;
    const rawTitle = titleIdx !== -1 ? row[titleIdx] : `Tarea ${counter}`;
    if (!rawTitle || !rawTitle.trim()) continue;
    const key = idIdx !== -1 ? row[idIdx]?.trim() : void 0;
    let rawDesc = descIdx !== -1 ? row[descIdx] || "" : "";
    if (!rawDesc.includes("\n") && rawDesc.includes("\\n")) {
      rawDesc = rawDesc.replace(/\\r\\n/g, "\n").replace(/\\n/g, "\n");
    }
    const { acs, cleanedDescription } = extractAcceptanceCriteria(rawDesc);
    if (acs.length > 0) {
      rawDesc = cleanedDescription;
    }
    const rawStatus = statusIdx !== -1 ? row[statusIdx] : "";
    const rawPriority = priorityIdx !== -1 ? row[priorityIdx] : "";
    const estimate = estimateIdx !== -1 ? row[estimateIdx]?.trim() : void 0;
    const sprint = cycleIdx !== -1 ? row[cycleIdx]?.trim() : void 0;
    const module = projectIdx !== -1 ? row[projectIdx]?.trim() : void 0;
    let labels = void 0;
    if (labelsIdx !== -1 && row[labelsIdx]) {
      labels = row[labelsIdx].split(",").map((s) => s.trim()).filter(Boolean);
    }
    const assignee = assigneeIdx !== -1 ? row[assigneeIdx]?.trim() : void 0;
    items.push({
      tempId: `IMPORT-${String(counter++).padStart(3, "0")}`,
      originalKey: key || void 0,
      title: rawTitle.trim(),
      description: rawDesc.trim(),
      status: mapUniversalStatus(rawStatus),
      priority: mapUniversalPriority(rawPriority),
      type: "feature",
      milestone: defaultMilestone || void 0,
      module: module || void 0,
      sprint: sprint || void 0,
      targetSprint: sprint || void 0,
      estimate: estimate || void 0,
      labels,
      assignees: assignee ? [assignee] : void 0,
      acceptanceCriteria: acs.length > 0 ? acs : void 0,
      selected: true
    });
  }
  return {
    source: "linear-csv",
    label: `Linear CSV detectado: ${items.length} tareas`,
    totalFound: items.length,
    items
  };
}
function parseGenericCsv(rows, defaultMilestone) {
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const findCol = (regex) => headers.findIndex((h) => regex.test(h));
  const titleIdx = findCol(/^(title|summary|resumen|name|task|asunto|t[ií]tulo)$/i);
  const descIdx = findCol(/^(description|details|notes|body|descripci[oó]n|notas)$/i);
  const statusIdx = findCol(/^(status|state|estado)$/i);
  const priorityIdx = findCol(/^(priority|prioridad)$/i);
  const typeIdx = findCol(/^(type|tipo|kind)$/i);
  const idIdx = findCol(/^(id|code|key|c[oó]digo)$/i);
  const moduleIdx = findCol(/^(module|m[oó]dulo|component)$/i);
  const sprintIdx = findCol(/^(sprint|milestone|hito)$/i);
  let counter = 1;
  const items = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (row.length === 0 || row.length === 1 && !row[0].trim()) continue;
    const title = titleIdx !== -1 ? row[titleIdx] : `Tarea ${counter}`;
    if (!title || !title.trim()) continue;
    const key = idIdx !== -1 ? row[idIdx]?.trim() : void 0;
    let rawDesc = descIdx !== -1 ? row[descIdx] || "" : "";
    if (!rawDesc.includes("\n") && rawDesc.includes("\\n")) {
      rawDesc = rawDesc.replace(/\\r\\n/g, "\n").replace(/\\n/g, "\n");
    }
    const { acs, cleanedDescription } = extractAcceptanceCriteria(rawDesc);
    if (acs.length > 0) {
      rawDesc = cleanedDescription;
    }
    const rawStatus = statusIdx !== -1 ? row[statusIdx] : "";
    const rawPriority = priorityIdx !== -1 ? row[priorityIdx] : "";
    const rawType = typeIdx !== -1 ? row[typeIdx] : "";
    const module = moduleIdx !== -1 ? row[moduleIdx]?.trim() : void 0;
    const sprint = sprintIdx !== -1 ? row[sprintIdx]?.trim() : void 0;
    items.push({
      tempId: `IMPORT-${String(counter++).padStart(3, "0")}`,
      originalKey: key || void 0,
      title: title.trim(),
      description: rawDesc.trim(),
      status: mapUniversalStatus(rawStatus),
      priority: mapUniversalPriority(rawPriority),
      type: mapUniversalType(rawType),
      milestone: defaultMilestone || void 0,
      module: module || void 0,
      sprint: sprint || void 0,
      targetSprint: sprint || void 0,
      acceptanceCriteria: acs.length > 0 ? acs : void 0,
      selected: true
    });
  }
  return {
    source: "generic-csv",
    label: `CSV detectado: ${items.length} tareas`,
    totalFound: items.length,
    items
  };
}

// src/utils/universalImporter.ts
function parseUniversalExport(rawContent, defaultMilestone) {
  if (!rawContent || !rawContent.trim()) {
    return {
      source: "unknown",
      label: "Sin contenido detectable",
      totalFound: 0,
      items: []
    };
  }
  const trimmed = rawContent.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsedJson = JSON.parse(trimmed);
      if (isJiraJson(parsedJson)) {
        return parseJiraJson(parsedJson, defaultMilestone);
      }
      if (isLinearJson(parsedJson)) {
        return parseLinearJson(parsedJson, defaultMilestone);
      }
      if (Array.isArray(parsedJson) && parsedJson.length > 0 && typeof parsedJson[0] === "object") {
        return parseGenericJson(parsedJson, defaultMilestone);
      }
    } catch {
    }
  }
  const csvRows = parseCsv(trimmed);
  if (csvRows.length >= 2 && csvRows[0].length >= 2) {
    const headers = csvRows[0].map((h) => h.trim().toLowerCase());
    if (isJiraCsvHeaders(headers)) {
      return parseJiraCsv(csvRows, defaultMilestone);
    }
    if (isLinearCsvHeaders(headers)) {
      return parseLinearCsv(csvRows, defaultMilestone);
    }
    if (isGenericCsvHeaders(headers)) {
      return parseGenericCsv(csvRows, defaultMilestone);
    }
  }
  if (trimmed.includes("#") || trimmed.includes("- [ ]") || trimmed.includes("- [x]")) {
    const legacyItems = parseLegacyMarkdown(trimmed, defaultMilestone);
    if (legacyItems.length > 0) {
      const items = legacyItems.map((it) => ({
        tempId: it.tempId,
        title: it.title,
        description: it.description,
        status: it.status,
        priority: it.priority,
        type: it.type,
        milestone: it.milestone,
        module: it.module,
        sprint: it.sprint,
        release: it.release,
        targetSprint: it.targetSprint,
        targetRelease: it.targetRelease,
        selected: it.selected
      }));
      return {
        source: "markdown",
        label: `Markdown Legacy detectado: ${items.length} tareas`,
        totalFound: items.length,
        items
      };
    }
  }
  return {
    source: "unknown",
    label: "Formato no reconocido",
    totalFound: 0,
    items: []
  };
}
function formatTaskMarkdown(task, id) {
  const now = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
  const frontmatter = [
    "---",
    `id: ${id}`,
    `title: ${JSON.stringify(task.title || "Sin t\xEDtulo")}`,
    `status: ${task.status}`,
    `created_date: '${now}'`,
    `updated_date: '${now}'`
  ];
  if (task.labels && task.labels.length > 0) {
    frontmatter.push("labels:");
    task.labels.forEach((l) => frontmatter.push(`  - ${JSON.stringify(l)}`));
  }
  const priorityMap = {
    p0: "urgent",
    p1: "high",
    p2: "medium",
    p3: "low"
  };
  frontmatter.push(`priority: ${priorityMap[task.priority] || "medium"}`);
  frontmatter.push(`type: ${task.type || "feature"}`);
  if (task.estimate !== void 0 && task.estimate !== null && task.estimate !== "") {
    if (typeof task.estimate === "number") {
      frontmatter.push(`estimate: ${task.estimate}`);
    } else {
      frontmatter.push(`estimate: ${JSON.stringify(task.estimate)}`);
    }
  }
  if (task.sprint) {
    frontmatter.push(`sprint: ${JSON.stringify(task.sprint)}`);
  }
  if (task.milestone) {
    frontmatter.push(`milestone: ${JSON.stringify(task.milestone)}`);
  }
  if (task.assignees && task.assignees.length > 0) {
    frontmatter.push("assignees:");
    task.assignees.forEach((a) => frontmatter.push(`  - ${JSON.stringify(a)}`));
  }
  if (task.originalKey) {
    frontmatter.push(`original_key: ${JSON.stringify(task.originalKey)}`);
  }
  frontmatter.push("---");
  frontmatter.push("");
  const bodySections = [];
  bodySections.push("## Description\n");
  bodySections.push("<!-- SECTION:DESCRIPTION:BEGIN -->");
  bodySections.push(escapeSectionMarkers2(task.description || ""));
  bodySections.push("<!-- SECTION:DESCRIPTION:END -->\n");
  bodySections.push("## Acceptance Criteria\n");
  bodySections.push("<!-- AC:BEGIN -->");
  if (task.acceptanceCriteria && task.acceptanceCriteria.length > 0) {
    task.acceptanceCriteria.forEach((ac, idx) => {
      const index = ac.index || idx + 1;
      const mark = ac.checked ? "x" : " ";
      bodySections.push(`- [${mark}] #${index} ${escapeSectionMarkers2(ac.text)}`);
    });
  }
  bodySections.push("<!-- AC:END -->\n");
  return `${frontmatter.join("\n")}
${bodySections.join("\n")}`;
}

// scripts/cliImport.js
init_registryConfig();
function runImportCommand(args2, c7) {
  const fileIdx = args2.findIndex((a) => a === "--file" || a === "-f");
  const filePath = fileIdx !== -1 ? args2[fileIdx + 1] : void 0;
  if (!filePath) {
    console.error("Error: Specify the file to import with --file <path> or -f <path>.");
    console.error('Run "gripm import --help" to see available options.');
    process.exitCode = 1;
    return;
  }
  const absoluteFilePath = path31.resolve(filePath);
  if (!fs29.existsSync(absoluteFilePath)) {
    console.error(`Error: File "${filePath}" does not exist.`);
    process.exitCode = 1;
    return;
  }
  const repoIdx = args2.findIndex((a) => a === "--repo" || a === "-r");
  const targetRepo = repoIdx !== -1 && args2[repoIdx + 1] ? path31.resolve(args2[repoIdx + 1]) : process.cwd();
  const dryRun = args2.includes("--dry-run");
  const prefixIdx = args2.findIndex((a) => a === "--prefix");
  const customPrefix = prefixIdx !== -1 ? args2[prefixIdx + 1]?.toUpperCase() : void 0;
  const fileContent = fs29.readFileSync(absoluteFilePath, "utf8");
  const result = parseUniversalExport(fileContent);
  if (result.items.length === 0) {
    console.log(`
  ${c7.yellow("\u25B2")}  No tasks detected to import in ${path31.basename(filePath)} (${result.label}).`);
    return;
  }
  console.log(`
  ${c7.cyan("\u2139")}  ${c7.bold(result.label)}`);
  const tasksDir = path31.join(targetRepo, "backlog/tasks");
  if (!dryRun && !fs29.existsSync(tasksDir)) {
    fs29.mkdirSync(tasksDir, { recursive: true });
  }
  let prefix = customPrefix;
  let maxNum = 0;
  if (fs29.existsSync(tasksDir)) {
    const taskFiles = fs29.readdirSync(tasksDir).filter((f) => f.endsWith(".md"));
    const prefixCounts = {};
    for (const f of taskFiles) {
      const m = f.match(/^([A-Za-z0-9_-]+)-(\d+)/);
      if (m) {
        const p = m[1].toUpperCase();
        const n = parseInt(m[2], 10);
        prefixCounts[p] = (prefixCounts[p] || 0) + 1;
        if (n > maxNum) maxNum = n;
      }
    }
    if (!prefix) {
      let bestPrefix = "";
      let maxCount = 0;
      for (const [p, count] of Object.entries(prefixCounts)) {
        if (count > maxCount) {
          maxCount = count;
          bestPrefix = p;
        }
      }
      if (bestPrefix) prefix = bestPrefix;
    }
  }
  if (!prefix) {
    const identity = resolveProjectIdentity(targetRepo);
    prefix = identity.codePrefix || "TASK";
  }
  console.log(`  ${c7.dim("Task prefix:")} ${c7.bold(prefix)} (next ID: ${prefix}-${String(maxNum + 1).padStart(3, "0")})`);
  if (dryRun) {
    console.log(`  ${c7.yellow("Dry-run mode (--dry-run):")} No files will be modified.
`);
  }
  let importedCount = 0;
  for (const item of result.items) {
    maxNum++;
    const taskId = `${prefix}-${String(maxNum).padStart(3, "0")}`;
    const cleanTitle = (item.title || "Untitled").replace(/[/\\?%*:|"<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
    const filename = `${taskId} - ${cleanTitle}.md`;
    const taskContent = formatTaskMarkdown(item, taskId);
    if (dryRun) {
      console.log(`  [DRY-RUN] ${taskId} \xB7 ${item.title} (${item.status}, ${item.priority})`);
    } else {
      fs29.writeFileSync(path31.join(tasksDir, filename), taskContent, "utf8");
    }
    importedCount++;
  }
  if (dryRun) {
    console.log(`
  ${c7.green("\u2714")}  Dry-run complete: ${importedCount} tasks ready to import.`);
  } else {
    console.log(`
  ${c7.green("\u2714")}  Imported ${importedCount} tasks into backlog/tasks/`);
    console.log(`  ${c7.dim('Run "gripm export" if you need to generate a consolidated BACKLOG.md.')}`);
  }
}

// scripts/cliInitDispatch.js
async function runInitSubcommand(targetRepo, args2, runInitWizard2, parsePlaybookCliOptions2) {
  const isYes = args2.includes("--yes") || args2.includes("-y") || args2.includes("--defaults");
  const isHubInit = args2.includes("--hub") || args2.includes("--multi");
  const isSingleInit = args2.includes("--single");
  const langIdx = args2.findIndex((a) => a === "--language" || a === "--lang");
  const cliLang = langIdx !== -1 && args2[langIdx + 1] ? args2[langIdx + 1].toLowerCase() : void 0;
  const isSolo = args2.includes("--solo") || args2.includes("--minimal");
  const isHybrid = args2.includes("--hybrid") || args2.includes("--full");
  const isLite = args2.includes("--lite");
  const isStandard = args2.includes("--standard");
  const isStrict = args2.includes("--strict");
  const presetIdx = args2.findIndex((a) => a === "--preset");
  const cliPreset = presetIdx !== -1 && args2[presetIdx + 1] ? args2[presetIdx + 1].toLowerCase() : void 0;
  const tierIdx = args2.findIndex((a) => a === "--tier");
  const cliTier = tierIdx !== -1 && args2[tierIdx + 1] ? args2[tierIdx + 1].toLowerCase() : void 0;
  const isWithPlaybook = args2.includes("--with-playbook") || args2.includes("--playbook");
  const isNoPlaybook = args2.includes("--no-playbook");
  const isNoBoard = args2.includes("--no-board");
  const isBoard = args2.includes("--board");
  const prefixIdx = args2.findIndex((a) => a === "--prefix");
  const cliPrefix = prefixIdx !== -1 && args2[prefixIdx + 1] ? args2[prefixIdx + 1].toUpperCase() : void 0;
  const nameIdx = args2.findIndex((a) => a === "--name");
  const cliName = nameIdx !== -1 && args2[nameIdx + 1] ? args2[nameIdx + 1] : void 0;
  const idIdx = args2.findIndex((a) => a === "--id");
  const cliId = idIdx !== -1 && args2[idIdx + 1] ? args2[idIdx + 1] : void 0;
  const modeIdx = args2.findIndex((a) => a === "--mode");
  const rawMode = modeIdx !== -1 && args2[modeIdx + 1] ? args2[modeIdx + 1].toLowerCase() : void 0;
  const cliSpeedMode = rawMode === "quick" || rawMode === "granular" ? rawMode : void 0;
  const cliInstMode = rawMode === "single" || rawMode === "multi" ? rawMode : void 0;
  const initResult = await runInitWizard2(targetRepo, {
    yes: isYes,
    solo: isSolo,
    hybrid: isHybrid,
    lite: isLite,
    standard: isStandard,
    strict: isStrict,
    minimal: isSolo,
    full: isHybrid,
    preset: cliPreset,
    tier: cliTier,
    profile: cliPreset || (isLite ? "lite" : isStandard ? "standard" : isStrict ? "strict" : isSolo ? "solo" : isHybrid ? "hybrid" : void 0),
    mode: isHubInit ? "multi" : isSingleInit ? "single" : cliInstMode,
    speedMode: cliSpeedMode,
    language: cliLang,
    name: cliName,
    id: cliId,
    codePrefix: cliPrefix,
    board: isNoBoard ? false : isBoard ? true : void 0,
    playbook: isNoPlaybook ? false : isWithPlaybook ? true : void 0,
    skill: args2.includes("--no-skill") ? false : args2.includes("--skill") ? true : void 0,
    agentsMd: args2.includes("--no-agents") ? false : args2.includes("--agents") ? true : void 0,
    packageJson: args2.includes("--no-scripts") ? false : args2.includes("--scripts") ? true : void 0,
    gitignore: args2.includes("--no-gitignore") ? false : args2.includes("--gitignore") ? true : void 0,
    mcpSetup: args2.includes("--no-mcp-setup") ? false : true,
    mcpHarnesses: (() => {
      const idx = args2.findIndex((a) => a === "--mcp-harness" || a === "--mcp-harnesses");
      return idx !== -1 && args2[idx + 1] ? args2[idx + 1] : void 0;
    })(),
    importTodos: args2.includes("--import-todos") || args2.includes("--todos") ? true : void 0,
    playbookOptions: parsePlaybookCliOptions2(args2),
    force: args2.includes("--force")
  });
  if (initResult.success === false) {
    process.exitCode = 1;
    return false;
  }
  return true;
}

// scripts/cliServer.js
import fs41 from "node:fs";
import path49 from "node:path";
import { execFile } from "node:child_process";
var MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".map": "application/json",
  ".txt": "text/plain; charset=utf-8"
};
function openBrowser(url) {
  if (process.platform === "darwin") {
    execFile("open", [url], (err) => {
      if (err) console.log(`Open your browser at: ${url}`);
    });
  } else if (process.platform === "win32") {
    execFile("cmd", ["/c", "start", '""', url], (err) => {
      if (err) console.log(`Open your browser at: ${url}`);
    });
  } else {
    execFile("xdg-open", [url], (err) => {
      if (err) console.log(`Open your browser at: ${url}`);
    });
  }
}
async function startDevServer({ pkgRoot, resolvedPort, host }) {
  const { createServer } = await import("vite");
  const server = await createServer({
    root: pkgRoot,
    configFile: path49.resolve(pkgRoot, "vite.config.ts"),
    server: {
      port: resolvedPort,
      host,
      strictPort: false,
      open: false
    }
  });
  await server.listen();
  const address = server.httpServer?.address();
  const actualPort = typeof address === "object" && address?.port ? address.port : resolvedPort;
  const displayHost = host === "127.0.0.1" ? "localhost" : host;
  const url = `http://${displayHost}:${actualPort}`;
  return { server, actualPort, displayHost, url };
}
function serveStaticFile(filePath, req, res) {
  try {
    const stat = fs41.statSync(filePath);
    if (stat.isDirectory()) {
      const indexInDir = path49.join(filePath, "index.html");
      if (fs41.existsSync(indexInDir) && fs41.statSync(indexInDir).isFile()) {
        return serveStaticFile(indexInDir, req, res);
      }
      return false;
    }
    const ext = path49.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Length", stat.size);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; object-src 'none'; base-uri 'self';"
    );
    if (req.method === "HEAD") {
      res.statusCode = 200;
      res.end();
      return true;
    }
    res.statusCode = 200;
    const stream = fs41.createReadStream(filePath);
    stream.on("error", () => {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end("Internal Server Error");
      }
    });
    stream.pipe(res);
    return true;
  } catch {
    return false;
  }
}
async function startProdServer({ pkgRoot, resolvedPort, host }) {
  const http = await import("node:http");
  let apiMiddleware = null;
  let closeWatchers2 = null;
  try {
    const serverBundle = path49.join(pkgRoot, "bin", "server.js");
    let gripmApi2;
    if (fs41.existsSync(serverBundle)) {
      const { pathToFileURL } = await import("node:url");
      const mod = await import(pathToFileURL(serverBundle).href);
      gripmApi2 = mod.gripmApi;
    } else {
      const mod = await Promise.resolve().then(() => (init_plugin(), plugin_exports));
      gripmApi2 = mod.gripmApi;
    }
    const plugin = gripmApi2();
    closeWatchers2 = plugin.closeWatchers;
    plugin.configureServer({
      middlewares: {
        use: (fn) => {
          apiMiddleware = fn;
        }
      }
    });
  } catch {
  }
  const distDir = path49.resolve(pkgRoot, "dist");
  const publicDir = path49.resolve(pkgRoot, "public");
  function handleStatic(req, res) {
    const rawUrl = req.url || "/";
    let pathname = rawUrl.split("?")[0];
    try {
      pathname = decodeURIComponent(pathname);
    } catch {
      res.statusCode = 400;
      res.end("Bad Request");
      return;
    }
    const safePath = path49.normalize(path49.join(distDir, pathname));
    if (!safePath.startsWith(distDir)) {
      res.statusCode = 403;
      res.end("Forbidden");
      return;
    }
    if (fs41.existsSync(safePath) && safePath !== distDir) {
      if (serveStaticFile(safePath, req, res)) return;
    }
    const safePublicPath = path49.normalize(path49.join(publicDir, pathname));
    if (safePublicPath.startsWith(publicDir) && fs41.existsSync(safePublicPath) && safePublicPath !== publicDir) {
      if (serveStaticFile(safePublicPath, req, res)) return;
    }
    const indexPath = path49.join(distDir, "index.html");
    if (pathname === "/" || pathname === "") {
      if (fs41.existsSync(indexPath)) {
        if (serveStaticFile(indexPath, req, res)) return;
      }
      res.statusCode = 503;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end("<h1>dist/index.html not found</h1><p>Run <code>npm run build</code> before starting gripm in production mode.</p>");
      return;
    }
    const hasExtension = path49.extname(pathname).length > 0;
    if (!hasExtension && fs41.existsSync(indexPath)) {
      if (serveStaticFile(indexPath, req, res)) return;
    }
    res.statusCode = 404;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Not Found");
  }
  const server = http.createServer((req, res) => {
    if (apiMiddleware) {
      apiMiddleware(req, res, () => handleStatic(req, res));
    } else {
      handleStatic(req, res);
    }
  });
  if (closeWatchers2) {
    server.on("close", () => {
      try {
        closeWatchers2();
      } catch {
      }
    });
  }
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(resolvedPort, host, () => {
      server.removeListener("error", reject);
      resolve();
    });
  });
  const address = server.address();
  const actualPort = typeof address === "object" && address?.port ? address.port : resolvedPort;
  const displayHost = host === "127.0.0.1" ? "localhost" : host;
  const url = `http://${displayHost}:${actualPort}`;
  return { server, actualPort, displayHost, url };
}

// scripts/gripm-runner.js
init_audit_engine();
var __filename10 = fileURLToPath9(import.meta.url);
var __dirname8 = path50.dirname(__filename10);
var PKG_ROOT4 = path50.resolve(__dirname8, "..");
var pkgJson = JSON.parse(fs42.readFileSync(path50.join(PKG_ROOT4, "package.json"), "utf8"));
var currentVersion = pkgJson.version || "1.0.0";
var args = process.argv.slice(2);
var isColorSupported6 = !process.env.NO_COLOR && (Boolean(process.stdout.isTTY) || Boolean(process.env.FORCE_COLOR));
var c6 = {
  bold: (s) => isColorSupported6 ? `\x1B[1m${s}\x1B[0m` : s,
  dim: (s) => isColorSupported6 ? `\x1B[2m${s}\x1B[0m` : s,
  green: (s) => isColorSupported6 ? `\x1B[32m${s}\x1B[0m` : s,
  cyan: (s) => isColorSupported6 ? `\x1B[36m${s}\x1B[0m` : s,
  yellow: (s) => isColorSupported6 ? `\x1B[33m${s}\x1B[0m` : s
};
function isHelpFlag(arg) {
  return arg === "--help" || arg === "-h" || arg === "--h" || arg === "-help";
}
function hasHelpFlag(argList) {
  return Array.isArray(argList) && argList.some(isHelpFlag);
}
async function main() {
  const VALUE_FLAGS = /* @__PURE__ */ new Set([
    "--port",
    "-p",
    "--host",
    "--repo",
    "-r",
    "--language",
    "--lang",
    "--branch",
    "-b",
    "--remote",
    "--source",
    "--from",
    "--file",
    "-f",
    "--prefix",
    "--title",
    "-t",
    "--priority",
    "--type",
    "--due",
    "--due-date",
    "--description",
    "-d",
    "--desc",
    "--estimate",
    "-e",
    "--labels",
    "--label",
    "-l",
    "--sprint",
    "-s",
    "--name",
    "--id",
    "--mode",
    "--playbook-harness",
    "--playbook-skills",
    "--playbook-rules",
    "--playbook-scripts",
    "--playbook-docs",
    "--playbook-preset",
    "--playbook-automation",
    "--playbook-tier",
    "--skills",
    "--skill",
    "--rules",
    "--docs",
    "--tier",
    "--harness",
    "--mcp-harness",
    "--mcp-harnesses",
    "--format",
    "--out",
    "-o",
    "--preset",
    "--max",
    "--max-lines",
    "--warn",
    "--warn-lines",
    "--exclude"
  ]);
  const nonFlagArgs = [];
  for (let i = 0; i < args.length; i++) {
    if (VALUE_FLAGS.has(args[i])) {
      i++;
      continue;
    }
    if (!args[i].startsWith("-")) {
      nonFlagArgs.push(args[i]);
    }
  }
  const command = nonFlagArgs[0];
  if (command && !["init", "archive", "mcp", "playbook", "help", "import", "add", "audit", "export"].includes(command)) {
    console.error(`Unknown command: "${command}". Run "gripm --help" to see available commands.`);
    process.exitCode = 1;
    return;
  }
  if (command === "help") {
    const sub = nonFlagArgs[1];
    if (sub === "init") {
      printInitHelp();
      process.exit(0);
    }
    if (sub === "archive") {
      printArchiveHelp();
      process.exit(0);
    }
    if (sub === "audit") {
      printAuditHelp();
      process.exit(0);
    }
    if (sub === "add") {
      printAddHelp();
      process.exit(0);
    }
    if (sub === "export") {
      printExportHelp();
      process.exit(0);
    }
    if (sub === "mcp") {
      printMcpHelp();
      process.exit(0);
    }
    if (sub === "playbook") {
      printPlaybookHelp();
      process.exit(0);
    }
    if (sub === "import") {
      printImportHelp();
      process.exit(0);
    }
    printMainHelp();
    process.exit(0);
  }
  if (command === "audit") {
    if (hasHelpFlag(args)) {
      printAuditHelp();
      process.exit(0);
    }
    const auditArgs = args.filter((a) => a !== "audit");
    await runCli2(auditArgs);
    return;
  }
  if (command === "add") {
    if (hasHelpFlag(args)) {
      printAddHelp();
      process.exit(0);
    }
    await runAddCommand(args);
    return;
  }
  if (command === "archive") {
    if (hasHelpFlag(args)) {
      printArchiveHelp();
      process.exit(0);
    }
    runArchiveCommand(args.slice(1));
    return;
  }
  if (command === "export") {
    if (hasHelpFlag(args)) {
      printExportHelp();
      process.exit(0);
    }
    await runExportCommand(args);
    return;
  }
  if (command === "mcp") {
    if (hasHelpFlag(args)) {
      printMcpHelp();
      process.exit(0);
    }
    if (args.includes("--version") || args.includes("-v")) {
      console.log(currentVersion);
      process.exit(0);
    }
    if (args.includes("--setup")) {
      const repoIdx2 = args.findIndex((a) => a === "--repo" || a === "-r");
      const targetRepo2 = repoIdx2 !== -1 && args[repoIdx2 + 1] ? path50.resolve(args[repoIdx2 + 1]) : process.cwd();
      const harnesses = [];
      for (let i = 0; i < args.length; i++) {
        if ((args[i] === "--harness" || args[i] === "--mcp-harness" || args[i] === "--mcp-harnesses") && args[i + 1]) {
          harnesses.push(...args[i + 1].split(",").map((s) => s.trim()).filter(Boolean));
          i++;
        }
      }
      runMcpMultiHarnessSetup(targetRepo2, {
        harnesses: harnesses.length > 0 ? harnesses : void 0,
        all: args.includes("--all"),
        dryRun: args.includes("--dry-run")
      });
      return;
    }
    const mcpBinary = path50.join(PKG_ROOT4, "bin", "gripm-mcp.js");
    const { pathToFileURL } = await import("node:url");
    await import(pathToFileURL(mcpBinary).href);
    return;
  }
  if (command === "playbook") {
    if (hasHelpFlag(args)) {
      printPlaybookHelp();
      process.exit(0);
    }
    const playbookSub = nonFlagArgs[1] || args[args.indexOf("playbook") + 1];
    if (playbookSub !== "sync") {
      console.error("Usage: gripm playbook sync [--repo <path>] [--dry-run] [--force]");
      console.error('Run "gripm playbook --help" to see available options.');
      console.error("This command synchronizes Playbook materials into a project; it does not install @gripm/playbook.");
      process.exitCode = 1;
      return;
    }
    let targetRepo2 = process.cwd();
    const repoIdx2 = args.findIndex((a) => a === "--repo" || a === "-r");
    if (repoIdx2 !== -1 && args[repoIdx2 + 1]) {
      targetRepo2 = path50.resolve(args[repoIdx2 + 1]);
    }
    const exitCode = runGripmPlaybookSync(targetRepo2, args);
    if (exitCode !== 0) {
      process.exitCode = exitCode;
    }
    return;
  }
  if (command === "import") {
    if (hasHelpFlag(args)) {
      printImportHelp();
      process.exit(0);
    }
    runImportCommand(args, c6);
    return;
  }
  if (command === "init" && hasHelpFlag(args)) {
    printInitHelp();
    process.exit(0);
  }
  if (args.includes("--version") || args.includes("-v")) {
    console.log(currentVersion);
    return;
  }
  if (hasHelpFlag(args)) {
    printMainHelp();
    process.exit(0);
  }
  let port = 4100;
  const portIdx = args.findIndex((a) => a === "--port" || a === "-p");
  if (portIdx !== -1 && args[portIdx + 1]) {
    port = parseInt(args[portIdx + 1], 10) || 4100;
  }
  let host = "127.0.0.1";
  const hostIdx = args.findIndex((a) => a === "--host");
  if (hostIdx !== -1 && args[hostIdx + 1]) {
    host = args[hostIdx + 1];
  }
  if (host === "0.0.0.0") {
    const crypto2 = await import("node:crypto");
    const token = process.env.GRIPM_TOKEN || crypto2.randomBytes(16).toString("hex");
    process.env.GRIPM_TOKEN = token;
    console.warn(`
  ${c6.yellow("\u25B2")}  ${c6.yellow("Security warning: Binding to 0.0.0.0 (local network).")}`);
    console.log(`  ${c6.dim("\u279C")}  ${c6.dim("Access token:")}     ${token}`);
    console.log(`  ${c6.dim("\u279C")}  ${c6.dim("Local access:")}     ${c6.cyan("http://localhost:4100/")}`);
    console.log(`  ${c6.dim("\u279C")}  ${c6.dim("LAN access:")}       ${c6.cyan(`http://<LAN-IP>:4100/?token=${token}`)}
`);
  }
  let targetRepo = process.cwd();
  const repoIdx = args.findIndex((a) => a === "--repo" || a === "-r");
  if (repoIdx !== -1 && args[repoIdx + 1]) {
    targetRepo = path50.resolve(args[repoIdx + 1]);
  }
  const shouldOpen = !args.includes("--no-open");
  const isHub = args.includes("--hub") || args.includes("--multi");
  const isSingle = args.includes("--single");
  if (isHub) {
    process.env.GRIPM_MODE = "multi";
  } else if (isSingle) {
    process.env.GRIPM_MODE = "single";
  } else {
    delete process.env.GRIPM_MODE;
  }
  process.env.GRIPM_TARGET_REPO = targetRepo;
  process.env.GRIPM_HOST = host;
  if (command === "init" || args.includes("--init")) {
    const ok = await runInitSubcommand(targetRepo, args, runInitWizard, parsePlaybookCliOptions);
    if (!ok) return;
    process.exit(0);
  }
  if (args.includes("--uninstall") || args.includes("--clean")) {
    const result = await runUninstallCommand(targetRepo, {
      yes: args.includes("--yes") || args.includes("-y"),
      global: args.includes("--global") || args.includes("--all"),
      removeAgentArtifacts: args.includes("--remove-agents")
    });
    process.exit(result && result.integrityWarning ? 2 : 0);
  }
  const tasksDir = path50.join(targetRepo, "backlog/tasks");
  const gripmJson = path50.join(targetRepo, ".gripm/backlog.json");
  let storageType = "markdown";
  if (fs42.existsSync(tasksDir)) {
    storageType = "markdown";
  } else if (fs42.existsSync(gripmJson)) {
    storageType = "json";
  } else {
    storageType = "markdown";
  }
  const isHomeDirectory = path50.resolve(targetRepo).toLowerCase() === path50.resolve(os3.homedir()).toLowerCase();
  const isExplicitProject = args.includes("--repo") || args.includes("-r") || args.includes("--init");
  if (!isHomeDirectory || isExplicitProject) {
    try {
      const registry = loadRegistryFile(PKG_ROOT4);
      const identity = resolveProjectIdentity(targetRepo);
      const projectName = identity.name;
      const projectId = identity.id;
      const codePrefix = identity.codePrefix;
      const existingIdx = registry.projects.findIndex((p) => p.id === projectId || p.repoPath && path50.resolve(p.repoPath) === targetRepo);
      const projectMeta = {
        id: projectId,
        name: projectName,
        codePrefix,
        repoPath: targetRepo,
        storageType,
        backlogDir: "backlog",
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      if (existingIdx !== -1) {
        registry.projects[existingIdx] = { ...registry.projects[existingIdx], ...projectMeta };
      } else {
        registry.projects.unshift(projectMeta);
      }
      registry.activeProjectId = projectId;
      saveRegistryFile(registry, PKG_ROOT4);
    } catch (err) {
    }
  }
  const isDev = args.includes("--dev");
  let server;
  let actualPort;
  let displayHost;
  let url;
  const resolvedPort = await findAvailablePort(port, host);
  if (resolvedPort !== port) {
    console.log(`
  ${c6.yellow("\u25B2")}  Port ${port} is already in use. Using available port ${resolvedPort}...`);
  }
  const started = isDev ? await startDevServer({ pkgRoot: PKG_ROOT4, resolvedPort, host }) : await startProdServer({ pkgRoot: PKG_ROOT4, resolvedPort, host });
  server = started.server;
  actualPort = started.actualPort;
  displayHost = started.displayHost;
  url = started.url;
  console.log(`
  ${c6.bold("gripm")} ${c6.dim(`v${currentVersion}`)}  ${c6.green("ready")}

  ${c6.green("\u279C")}  ${c6.bold("Board:")}       ${c6.cyan(url)}
  ${c6.dim("\u279C")}  ${c6.dim("Project:")}     ${targetRepo}
  ${c6.dim("\u279C")}  ${c6.dim("Mode:")}        ${storageType.toUpperCase()} ${c6.dim("(live)")}
`);
  const cachedUpdate = getCachedUpdateInfo(currentVersion);
  if (cachedUpdate && cachedUpdate.hasUpdate) {
    console.log(formatUpdateBanner(currentVersion, cachedUpdate.latestVersion) + "\n");
  }
  checkForUpdates(currentVersion).then((res) => {
    const isNewerThanCached = cachedUpdate?.latestVersion && semverGreaterThan(res.latestVersion, cachedUpdate.latestVersion);
    if (res.hasUpdate && (!cachedUpdate?.hasUpdate || isNewerThanCached)) {
      console.log("\n" + formatUpdateBanner(currentVersion, res.latestVersion) + "\n");
    }
  }).catch(() => {
  });
  if (shouldOpen) {
    try {
      if (typeof server.openBrowser === "function") {
        server.openBrowser();
      } else {
        openBrowser(url);
      }
    } catch {
      openBrowser(url);
    }
  }
}
main().catch((err) => {
  console.error("Failed to start gripm:", err);
  process.exit(1);
});
