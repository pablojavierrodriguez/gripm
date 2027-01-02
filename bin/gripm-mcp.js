#!/usr/bin/env node
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};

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

// node_modules/@gripm/playbook/scripts/lib/anti-slop.mjs
import path8 from "node:path";
import { spawnSync } from "node:child_process";
function isTestOrFixturePath(filePath) {
  if (!filePath) return false;
  const norm = `/${filePath.replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase()}`;
  return norm.includes("/tests/") || norm.includes("/test/") || norm.includes("/__tests__/") || norm.includes("/fixtures/") || norm.includes(".test.") || norm.includes(".spec.");
}
function isTestFilePath(filePath) {
  if (!filePath) return false;
  const ext = path8.extname(filePath).toLowerCase();
  if (!CODE_EXTENSIONS.has(ext)) return false;
  const norm = `/${filePath.replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase()}`;
  if (norm.includes("/fixtures/")) return false;
  return norm.includes("/tests/") || norm.includes("/test/") || norm.includes("/__tests__/") || norm.includes(".test.") || norm.includes(".spec.") || /\/scripts\/(?:test|verify)-[^/]+$/.test(norm);
}
function isInspectableCodePath(filePath) {
  if (!filePath) return false;
  const ext = path8.extname(filePath).toLowerCase();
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
    const gitRes = spawnSync("git", ["diff", "HEAD"], {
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

// node_modules/@gripm/playbook/scripts/lib/terminal.mjs
var isColorSupported2;
var init_terminal = __esm({
  "node_modules/@gripm/playbook/scripts/lib/terminal.mjs"() {
    isColorSupported2 = Boolean(
      !("NO_COLOR" in process.env) && process.env.FORCE_COLOR !== "0" && (Boolean(process.env.FORCE_COLOR) || process.stdout?.isTTY && process.env.TERM !== "dumb")
    );
  }
});

// node_modules/@gripm/playbook/scripts/lib/cli-router.mjs
import fs21 from "node:fs";
import path23 from "node:path";
import { fileURLToPath as fileURLToPath3 } from "node:url";
function isDirectEntrypoint(argv1, moduleUrlOrPath) {
  if (!argv1) return false;
  const targetPath = moduleUrlOrPath.startsWith("file://") ? fileURLToPath3(moduleUrlOrPath) : path23.resolve(moduleUrlOrPath);
  const entryPath = path23.resolve(argv1);
  if (entryPath === targetPath) return true;
  try {
    return fs21.realpathSync(entryPath) === fs21.realpathSync(targetPath);
  } catch {
    return false;
  }
}
var SCRIPT_DIR;
var init_cli_router = __esm({
  "node_modules/@gripm/playbook/scripts/lib/cli-router.mjs"() {
    init_terminal();
    SCRIPT_DIR = path23.resolve(path23.dirname(fileURLToPath3(import.meta.url)), "..");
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

// node_modules/@gripm/playbook/scripts/lib/drift-detector.mjs
import fs22 from "node:fs";
import path24 from "node:path";
function isObsoleteAdr(content) {
  return OBSOLETE_ADR_RE.test(content.slice(0, 1200));
}
function normalizeRelPath(raw) {
  return String(raw || "").trim().replace(/\\/g, "/").replace(/^\.\//, "").replace(/#.*$/, "").replace(/\?.*$/, "").replace(/:\d+(?::\d+)?$/, "");
}
function collectLivingDocs(projectRoot) {
  const docs = [];
  const pushIfExists = (rel, kind) => {
    const full = path24.join(projectRoot, rel);
    if (fs22.existsSync(full) && fs22.statSync(full).isFile()) {
      docs.push({ rel: rel.replace(/\\/g, "/"), full, kind });
    }
  };
  pushIfExists("docs/ARCHITECTURE.md", "architecture");
  pushIfExists("DOMAIN.md", "domain");
  const adrDir = path24.join(projectRoot, "docs", "adr");
  if (fs22.existsSync(adrDir) && fs22.statSync(adrDir).isDirectory()) {
    for (const entry of fs22.readdirSync(adrDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
      if (entry.name.toLowerCase() === "readme.md") continue;
      const full = path24.join(adrDir, entry.name);
      const content = fs22.readFileSync(full, "utf8");
      if (isObsoleteAdr(content)) continue;
      docs.push({ rel: `docs/adr/${entry.name}`, full, kind: "adr" });
    }
  }
  const rulesDir = path24.join(projectRoot, ".agents", "rules");
  if (fs22.existsSync(rulesDir) && fs22.statSync(rulesDir).isDirectory()) {
    for (const entry of fs22.readdirSync(rulesDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
      docs.push({ rel: `.agents/rules/${entry.name}`, full: path24.join(rulesDir, entry.name), kind: "rule" });
    }
  }
  const tasksDir = path24.join(projectRoot, "backlog", "tasks");
  if (fs22.existsSync(tasksDir) && fs22.statSync(tasksDir).isDirectory()) {
    for (const entry of fs22.readdirSync(tasksDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
      const full = path24.join(tasksDir, entry.name);
      const content = fs22.readFileSync(full, "utf8");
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
  const pkgPath = path24.join(projectRoot, "package.json");
  if (!fs22.existsSync(pkgPath)) return null;
  try {
    const pkg = JSON.parse(fs22.readFileSync(pkgPath, "utf8"));
    return pkg && typeof pkg.scripts === "object" ? pkg.scripts : {};
  } catch {
    return null;
  }
}
function getExistingTopLevelDirs(projectRoot) {
  const dirs = /* @__PURE__ */ new Set();
  try {
    for (const entry of fs22.readdirSync(projectRoot, { withFileTypes: true })) {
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
  const root = path24.resolve(projectRoot || process.cwd());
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
      content = fs22.readFileSync(doc.full, "utf8");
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
        const fromDoc = path24.resolve(path24.dirname(doc.full), cleanTarget);
        const fromRoot = path24.resolve(root, cleanTarget);
        if (!fs22.existsSync(fromDoc) && !fs22.existsSync(fromRoot)) {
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
          const fromRoot = path24.resolve(root, cleanTarget);
          const fromDoc = path24.resolve(path24.dirname(doc.full), cleanTarget);
          if (!fs22.existsSync(fromRoot) && !fs22.existsSync(fromDoc)) {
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

// scripts/mcp-server.ts
import fs27 from "node:fs";
import path32 from "node:path";
import readline from "node:readline";
import { fileURLToPath as fileURLToPath4 } from "node:url";

// scripts/updateChecker.js
import fs2 from "node:fs";
import path2 from "node:path";

// scripts/registryConfig.js
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var DEFAULT_PKG_ROOT = path.resolve(__dirname, "..");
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

// scripts/updateChecker.js
var CACHE_FILE_NAME = "update-cache.json";
var CACHE_TTL_MS = 4 * 60 * 60 * 1e3;
var NPM_PACKAGE = "@gripm/board";
var GITHUB_REPO = "pablojavierrodriguez/gripm";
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

// scripts/mcpSchemasTask.ts
var REPO_PATH_PROP = {
  type: "string",
  description: "Optional repository root path for multi-workspace resolution (overrides projectId, MCP roots, and --repo)."
};
var TASK_AND_PROJECT_TOOLS = [
  {
    name: "gripm_list_projects",
    description: "Lists registered projects in the gripm cockpit, their repository paths and storage engine (Markdown vs JSON).",
    inputSchema: {
      type: "object",
      properties: {
        repoPath: REPO_PATH_PROP
      }
    }
  },
  {
    name: "gripm_list_tasks",
    description: "Lists backlog tasks with optional filters (openOnly, search, limit, compact format for minimal token usage).",
    inputSchema: {
      type: "object",
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Project ID. If omitted, uses active project." },
        status: {
          type: "string",
          description: 'Filter by status: "draft", "doing", "review", "ready", "done", "dismissed", "cancelled".'
        },
        openOnly: {
          type: "boolean",
          description: "If true, excludes closed/done/dismissed tasks, returning only active or backlog tasks."
        },
        includeArchived: {
          type: "boolean",
          description: "If true, also loads archived historical tasks from backlog/archive/** (default: false, active backlog/tasks/ only)."
        },
        priority: { type: "string", description: 'Filter by priority: "urgent", "high", "medium", "low".' },
        sprint: { type: "string", description: 'Filter by assigned sprint (e.g. "Sprint 8").' },
        milestone: { type: "string", description: "Filter by milestone or release version." },
        search: { type: "string", description: "Search term to match against task title, code, or labels." },
        prefix: { type: "string", description: 'Filter by task code prefix (e.g. "DEV-", "FEAT-").' },
        taskIds: {
          type: "array",
          items: { type: "string" },
          description: 'Explicit list of task IDs to query (e.g. ["DEV-001", "DEV-002"]).'
        },
        limit: { type: "number", description: "Maximum number of tasks to return (recommended to prevent token saturation)." },
        offset: { type: "number", description: "Pagination offset (defaults to 0)." },
        format: {
          type: "string",
          enum: ["detailed", "compact"],
          description: 'Output format. "compact" returns a 1-line summary per task (saves ~90% tokens).'
        }
      }
    }
  },
  {
    name: "gripm_archive_tasks",
    description: "Archives closed done tasks (with release) from backlog/tasks/ into backlog/archive/vX.Y.Z/, and optionally dismissed tasks into backlog/archive/dismissed/.",
    inputSchema: {
      type: "object",
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Project ID. If omitted, uses active project." },
        release: { type: "string", description: 'Optional release version filter (e.g. "v1.15.0" or "1.15.0").' },
        includeDismissed: { type: "boolean", description: "If true, also archive dismissed/cancelled tasks into backlog/archive/dismissed/." },
        dryRun: { type: "boolean", description: "If true, preview archive moves without modifying files on disk." }
      }
    }
  },
  {
    name: "gripm_get_stats",
    description: "Calculates aggregate backlog metrics: total tasks, open, closed, completion percentage, status/priority breakdown, and code prefix breakdown.",
    inputSchema: {
      type: "object",
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Project ID. If omitted, analyzes active project." }
      }
    }
  },
  {
    name: "gripm_bulk_update_tasks",
    description: "Performs atomic batch updates across multiple tasks simultaneously (by taskIds list or prefix/status filter).",
    inputSchema: {
      type: "object",
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Project ID." },
        taskIds: {
          type: "array",
          items: { type: "string" },
          description: 'Explicit list of task IDs to update (e.g. ["DEV-001", "DEV-002"]).'
        },
        filterPrefix: {
          type: "string",
          description: 'Code prefix to match for bulk update (e.g. "FEAT-", "BUG-").'
        },
        filterStatus: {
          type: "string",
          description: 'Filter by current status before applying update (e.g. "draft").'
        },
        updates: {
          type: "object",
          description: "Fields to update across all matching tasks.",
          properties: {
            status: { type: "string", enum: ["draft", "doing", "review", "ready", "done", "dismissed", "cancelled", "ideas"] },
            priority: { type: "string", enum: ["urgent", "high", "medium", "low"] },
            milestone: { type: "string" },
            sprint: { type: "string", description: "Sprint to assign to matching tasks." },
            implementationNotes: { type: "string" },
            labels: { type: "array", items: { type: "string" } },
            estimate: { description: "Estimation value (story points number or T-shirt size string)." }
          }
        }
      },
      required: ["updates"]
    }
  },
  {
    name: "gripm_get_task",
    description: "Retrieves complete details of a task including Acceptance Criteria (AC), Implementation Plan, and Notes.",
    inputSchema: {
      type: "object",
      properties: {
        taskId: { type: "string", description: 'Task ID or code (e.g. "DEV-001").' },
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Project ID (optional if task code is unique)." }
      },
      required: ["taskId"]
    }
  },
  {
    name: "gripm_create_task",
    description: "Creates a new task in the backlog, generating an individual Markdown file in backlog/tasks/.",
    inputSchema: {
      type: "object",
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Project ID." },
        title: { type: "string", description: "Descriptive title for the task." },
        description: { type: "string", description: "Technical description or detailed requirements." },
        type: { type: "string", enum: ["feature", "bug", "tech_debt", "ux"], description: "Item type." },
        priority: { type: "string", enum: ["urgent", "high", "medium", "low"], description: "Priority level." },
        status: { type: "string", enum: ["draft", "doing", "review", "ready", "done", "dismissed", "cancelled", "ideas"], description: "Initial status." },
        acceptanceCriteria: {
          type: "array",
          items: { type: "string" },
          description: "Plain-text list of acceptance criteria."
        },
        implementationPlan: { type: "string", description: "Step-by-step technical implementation plan." },
        milestone: { type: "string", description: "Assigned sprint or milestone." },
        estimate: { description: "Estimation value (story points number or T-shirt size string)." }
      },
      required: ["title"]
    }
  },
  {
    name: "gripm_update_task",
    description: "Updates task status (draft, doing, review, ready, done), acceptance criteria checkboxes, priority, or implementation plan.",
    inputSchema: {
      type: "object",
      properties: {
        taskId: { type: "string", description: "Task ID or code to update." },
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Project ID." },
        status: {
          type: "string",
          enum: ["draft", "doing", "blocked", "review", "ready", "done", "dismissed", "cancelled", "ideas"],
          description: "Task status (canonical top-level field)."
        },
        updates: {
          type: "object",
          description: "Optional update object (supports status, title, description, priority, etc.).",
          properties: {
            status: { type: "string", enum: ["draft", "doing", "blocked", "review", "ready", "done", "dismissed", "cancelled", "ideas"] },
            title: { type: "string" },
            description: { type: "string" },
            priority: { type: "string", enum: ["urgent", "high", "medium", "low"] },
            implementationPlan: { type: "string" },
            milestone: { type: "string" },
            sprint: { type: "string" },
            estimate: { description: "Estimation value (story points number or T-shirt size string)." },
            checkAllAcs: { type: "boolean" }
          }
        },
        title: { type: "string" },
        description: { type: "string" },
        priority: { type: "string", enum: ["urgent", "high", "medium", "low"] },
        implementationPlan: { type: "string", description: "Technical plan update." },
        sprint: { type: "string", description: 'Sprint name to assign (e.g. "Sprint 8").' },
        estimate: { description: "Estimation value (story points number or T-shirt size string)." },
        toggleAcIndex: { type: "number", description: "AC index (1-indexed) to toggle checked/unchecked." },
        checkAllAcs: { type: "boolean", description: "If true, checks all ACs. If false, unchecks all ACs." },
        verifyCommand: { type: "string", description: "Verification command to execute before certifying transition to ready/done." },
        actorId: { type: "string", description: 'Namespaced actor identity (e.g. "antigravity:dev-1", "qa:auditor-2") used to stamp claimed_by on T0 and enforce anti-self-certification on T2.' },
        force: { type: "boolean", description: "Force transition bypassing Gatekeeper checks (requires explicit authorization)." },
        milestone: { type: "string" }
      },
      required: ["taskId"]
    }
  },
  {
    name: "gripm_export_backlog",
    description: "Generates or updates the consolidated BACKLOG.md document at the repository root.",
    inputSchema: {
      type: "object",
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Project ID to consolidate." }
      }
    }
  },
  {
    name: "gripm_list_releases",
    description: "Lists all project releases, versions, changelog notes, and linked tasks (both released and in preparation).",
    inputSchema: {
      type: "object",
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Project ID. If omitted, uses active project." },
        version: { type: "string", description: 'Specific version to query (e.g. "v1.0.0"). If omitted, returns all.' }
      }
    }
  },
  {
    name: "gripm_sync_backlog",
    description: "Audits and automatically reconciles tasks with acceptance criteria and regenerates BACKLOG.md without shell commands.",
    inputSchema: {
      type: "object",
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Project ID. If omitted, uses active project." },
        autoFix: { type: "boolean", description: "If true, auto-promotes completed tasks to Done and reconciles ACs." }
      }
    }
  },
  {
    name: "gripm_create_retro",
    description: "Records and persists a structured sprint retrospective in Markdown inside backlog/retros/sprint-N-retro.md.",
    inputSchema: {
      type: "object",
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Project ID. If omitted, uses active project." },
        sprintId: { type: "string", description: 'Sprint ID or number (e.g. "sprint-8").' },
        sprintName: { type: "string", description: 'Human-readable sprint name (e.g. "Sprint 8").' },
        whatWentWell: { type: "string", description: "Strengths: What worked well and should be repeated?" },
        whatWentWrong: { type: "string", description: "Issues: What failed or took longer than expected?" },
        whatToImprove: { type: "string", description: "Efficiency: What could be improved for next iterations?" },
        actions: {
          type: "array",
          items: { type: "string" },
          description: "Concrete action items for subsequent sprints."
        }
      },
      required: ["sprintId"]
    }
  },
  {
    name: "gripm_list_retros",
    description: "Lists saved sprint retrospectives in backlog/retros/ with summaries and timestamps.",
    inputSchema: {
      type: "object",
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Project ID." }
      }
    }
  },
  {
    name: "gripm_get_repo_health",
    description: "Returns static architecture and code health diagnostic (LOC budgets, suppressions, test framework, and TODOs)",
    inputSchema: {
      type: "object",
      properties: {
        category: {
          type: "string",
          enum: ["all", "loc", "quality", "suppressions", "tests", "todos"],
          description: "Category of health data to retrieve"
        },
        limit: {
          type: "number",
          description: "Limit of items to return in lists"
        },
        repoPath: REPO_PATH_PROP,
        projectId: {
          type: "string",
          description: "Project ID or code to inspect (optional, defaults to active project)."
        }
      }
    }
  },
  {
    name: "gripm_get_task_evidence",
    description: "Returns verifiable evidence for a task: claimed_by identity, active git branch/worktree, diff summary and bounded snippet, plus cached gate runs from .gripm/evidence/<TASK-ID>.json.",
    inputSchema: {
      type: "object",
      properties: {
        taskId: {
          type: "string",
          description: 'Task ID or code (e.g. "DEV-401").'
        },
        repoPath: REPO_PATH_PROP,
        projectId: {
          type: "string",
          description: "Project ID (optional, defaults to active project)."
        }
      },
      required: ["taskId"]
    }
  },
  {
    name: "gripm_review_task",
    description: "Submits an explicit review decision for a task in review status: approve (transitions review -> ready, never done) or request_changes (requires comment, transitions review -> doing), appending structured feedback to ## Review Feedback.",
    inputSchema: {
      type: "object",
      properties: {
        taskId: {
          type: "string",
          description: 'Task ID or code (e.g. "DEV-402"). Must currently be in review status.'
        },
        decision: {
          type: "string",
          enum: ["approve", "request_changes"],
          description: 'Review decision: "approve" moves review -> ready; "request_changes" moves review -> doing.'
        },
        comment: {
          type: "string",
          description: "Structured review feedback comment. Required for request_changes, optional for approve."
        },
        reviewer: {
          type: "string",
          description: 'Optional reviewer identifier or role (e.g. "Tech Lead", "PO").'
        },
        failedAcIndices: {
          type: "array",
          items: { type: "number" },
          description: "Optional 1-indexed AC numbers that require rework."
        },
        force: {
          type: "boolean",
          description: "Optional Gatekeeper override when approving with unchecked ACs."
        },
        repoPath: REPO_PATH_PROP,
        projectId: {
          type: "string",
          description: "Project ID (optional, defaults to active project)."
        }
      },
      required: ["taskId", "decision"]
    }
  },
  {
    name: "gripm_run_ac_check",
    description: "Explicitly runs a declarative executable check attached to an Acceptance Criterion (SEC-01 allowlisted: script, rule, gate, test) and persists the result in .gripm/evidence/<TASK-ID>.json. Never mutates the AC checkbox unless autoCheck is true and exitCode === 0.",
    inputSchema: {
      type: "object",
      properties: {
        taskId: {
          type: "string",
          description: 'Task ID or code (e.g. "DEV-403").'
        },
        acIndex: {
          type: "number",
          description: "1-indexed Acceptance Criterion number to execute."
        },
        autoCheck: {
          type: "boolean",
          description: "If true, marks the AC as checked (- [x]) ONLY when the check passes with exitCode === 0. Defaults to false."
        },
        repoPath: REPO_PATH_PROP,
        projectId: {
          type: "string",
          description: "Project ID (optional, defaults to active project)."
        }
      },
      required: ["taskId", "acIndex"]
    }
  }
];

// scripts/mcpSchemasAppAndBridge.ts
var APP_AND_BRIDGE_TOOLS = [
  {
    name: "gripm_open_board",
    title: "Gripm Board",
    description: "Opens the embedded Gripm Mini-Board UI in the Antigravity side pane or sidebar. Accepts empty {} arguments.",
    inputSchema: {
      type: "object",
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Optional Project ID." },
        status: {
          type: "string",
          description: 'Optional initial status filter (e.g. "doing", "review", "draft").'
        }
      }
    },
    _meta: {
      ui: {
        resourceUri: "ui://gripm/board.html"
      },
      "com.google.antigravity/ui": {
        entrypoints: [
          { type: "aux_pane", title: "Gripm Board" },
          { type: "global", title: "Gripm Board" }
        ]
      }
    }
  },
  {
    name: "gripm_app_list_tasks",
    description: "App-only tool to fetch compact task list and stats for the embedded Gripm Mini-Board.",
    inputSchema: {
      type: "object",
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Optional Project ID." },
        openOnly: { type: "boolean", description: "If true, returns only open tasks." },
        status: { type: "string", description: "Optional status filter." },
        priority: { type: "string", description: "Optional priority filter." },
        search: { type: "string", description: "Optional search term." }
      }
    },
    _meta: {
      ui: {
        visibility: ["app"]
      }
    }
  },
  {
    name: "gripm_app_get_task",
    description: "App-only tool to fetch full task detail and acceptance criteria for the embedded Gripm Mini-Board.",
    inputSchema: {
      type: "object",
      properties: {
        taskId: { type: "string", description: "Task ID or code." },
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Optional Project ID." }
      },
      required: ["taskId"]
    },
    _meta: {
      ui: {
        visibility: ["app"]
      }
    }
  },
  {
    name: "gripm_app_update_task",
    description: "App-only tool to eagerly persist status or acceptance criterion toggles from the embedded Gripm Mini-Board.",
    inputSchema: {
      type: "object",
      properties: {
        taskId: { type: "string", description: "Task ID or code." },
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Optional Project ID." },
        status: {
          type: "string",
          enum: ["draft", "doing", "review", "ready", "done", "dismissed", "cancelled", "ideas"],
          description: "New task status."
        },
        priority: {
          type: "string",
          enum: ["urgent", "high", "medium", "low"],
          description: "New task priority."
        },
        toggleAcIndex: {
          type: "number",
          description: "1-indexed acceptance criterion to toggle."
        }
      },
      required: ["taskId"]
    },
    _meta: {
      ui: {
        visibility: ["app"]
      }
    }
  },
  {
    name: "gripm_app_get_evidence",
    description: "App-only tool to fetch compact verifiable evidence (git diff stats, claimed_by, latest gates) for the embedded Gripm Mini-Board.",
    inputSchema: {
      type: "object",
      properties: {
        taskId: { type: "string", description: "Task ID or code." },
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Optional Project ID." }
      },
      required: ["taskId"]
    },
    _meta: {
      ui: {
        visibility: ["app"]
      }
    }
  },
  {
    name: "gripm_app_review_task",
    description: "App-only tool to submit Approve (review -> ready) or Request Changes (review -> doing) with structured feedback from the embedded Gripm Mini-Board.",
    inputSchema: {
      type: "object",
      properties: {
        taskId: { type: "string", description: "Task ID or code." },
        decision: {
          type: "string",
          enum: ["approve", "request_changes"],
          description: "Review decision."
        },
        comment: { type: "string", description: "Review feedback comment (required for request_changes)." },
        reviewer: { type: "string", description: "Optional reviewer name or role." },
        failedAcIndices: {
          type: "array",
          items: { type: "number" },
          description: "Optional 1-indexed AC numbers requiring rework."
        },
        force: { type: "boolean", description: "Optional Gatekeeper override." },
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Optional Project ID." }
      },
      required: ["taskId", "decision"]
    },
    _meta: {
      ui: {
        visibility: ["app"]
      }
    }
  },
  {
    name: "gripm_get_product_context",
    description: "Reads living product context from the repository (DOMAIN.md glossary, .agents/rules/*.md business invariants, and docs/adr/*.md ADRs) so AI agents align with domain vocabulary and invariants before editing code.",
    inputSchema: {
      type: "object",
      properties: {
        section: {
          type: "string",
          enum: ["all", "domain", "invariants", "adrs"],
          description: "Optional filter for which context section to return (default: all)."
        },
        query: {
          type: "string",
          description: "Optional case-insensitive keyword filter across titles, paths, headings, and content."
        },
        includeContent: {
          type: "boolean",
          description: "Include full Markdown content (default: true). Set false for compact metadata summaries."
        },
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Optional Project ID." }
      }
    }
  },
  {
    name: "gripm_import_github_issue",
    description: "Imports a GitHub Issue as an independent local draft task (100% local-first, zero bidirectional state sync). Uses local gh CLI first, falling back to GITHUB_TOKEN.",
    inputSchema: {
      type: "object",
      properties: {
        issueRef: {
          type: "string",
          description: "GitHub Issue URL (https://github.com/owner/repo/issues/123), owner/repo#123, or #123."
        },
        repo: {
          type: "string",
          description: "Optional owner/repo fallback when passing only #number."
        },
        priority: {
          type: "string",
          enum: ["low", "medium", "high"],
          description: "Optional initial task priority."
        },
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Optional Project ID." }
      },
      required: ["issueRef"]
    }
  },
  {
    name: "gripm_format_pr_evidence",
    description: "Formats a verifiable Markdown PR evidence summary (ACs, cached gates, diff snapshot, claimed_by) for a task. Works 100% offline.",
    inputSchema: {
      type: "object",
      properties: {
        taskId: { type: "string", description: "Task ID or code (e.g. DEV-405)." },
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Optional Project ID." }
      },
      required: ["taskId"]
    }
  },
  {
    name: "gripm_publish_pr_evidence",
    description: "Publishes a task verification evidence summary as a comment on a GitHub Pull Request using local gh CLI or GITHUB_TOKEN.",
    inputSchema: {
      type: "object",
      properties: {
        taskId: { type: "string", description: "Task ID or code (e.g. DEV-405)." },
        prRef: {
          type: "string",
          description: "GitHub PR URL (https://github.com/owner/repo/pull/42), owner/repo#42, or #42."
        },
        repo: {
          type: "string",
          description: "Optional owner/repo fallback when passing only #number."
        },
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Optional Project ID." }
      },
      required: ["taskId", "prRef"]
    }
  }
];

// scripts/mcpToolSchemas.ts
var CANONICAL_TOOLS = [
  ...TASK_AND_PROJECT_TOOLS,
  ...APP_AND_BRIDGE_TOOLS
];

// scripts/mcpSchemasSlim.ts
var OPEN_BOARD_TOOL = APP_AND_BRIDGE_TOOLS.find((t) => t.name === "gripm_open_board");
if (!OPEN_BOARD_TOOL) {
  throw new Error("Missing canonical gripm_open_board definition in APP_AND_BRIDGE_TOOLS.");
}
var SLIM_APP_ONLY_TOOLS = APP_AND_BRIDGE_TOOLS.filter(
  (t) => Array.isArray(t._meta?.ui?.visibility) && (t._meta?.ui?.visibility ?? []).includes("app")
);
var SLIM_TOOLS = [
  OPEN_BOARD_TOOL,
  {
    name: "gripm_task",
    description: "Manage backlog tasks (action: list | next | get | create | update | bulk_update | archive).",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list", "next", "get", "create", "update", "bulk_update", "archive"],
          description: "Task operation to execute."
        },
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Optional Project ID." },
        taskId: { type: "string", description: "Task ID or code (for get, update)." },
        taskIds: { type: "array", items: { type: "string" }, description: "Task IDs (for list, bulk_update)." },
        title: { type: "string", description: "Task title (for create, update)." },
        description: { type: "string", description: "Task description (for create, update)." },
        status: {
          type: "string",
          enum: ["draft", "doing", "blocked", "review", "ready", "done", "dismissed", "cancelled", "ideas"],
          description: "Task status filter or new status."
        },
        priority: {
          type: "string",
          enum: ["urgent", "high", "medium", "low"],
          description: "Task priority filter or new priority."
        },
        type: { type: "string", enum: ["feature", "bug", "tech_debt", "ux"], description: "Item type." },
        sprint: { type: "string", description: "Sprint name." },
        milestone: { type: "string", description: "Milestone or release version." },
        search: { type: "string", description: "Search text (for list)." },
        prefix: { type: "string", description: "Task ID prefix filter (for list)." },
        openOnly: { type: "boolean", description: "Return only open tasks (for list)." },
        includeArchived: { type: "boolean", description: "Include archived tasks (for list)." },
        format: { type: "string", enum: ["detailed", "compact"], description: "Output format (for list)." },
        limit: { type: "number", description: "Max tasks to return (for list, next)." },
        offset: { type: "number", description: "Pagination offset (for list)." },
        acceptanceCriteria: { type: "array", items: { type: "string" }, description: "AC list (for create)." },
        implementationPlan: { type: "string", description: "Implementation plan (for create, update)." },
        estimate: { description: "Story points or T-shirt size." },
        toggleAcIndex: { type: "number", description: "1-indexed AC to toggle (for update)." },
        checkAllAcs: { type: "boolean", description: "Check/uncheck all ACs (for update)." },
        verifyCommand: { type: "string", description: "Allowed verification command (for update)." },
        actorId: { type: "string", description: "Namespaced actor ID for claimed_by / anti-self-certification." },
        force: { type: "boolean", description: "Bypass Gatekeeper checks (for update, bulk_update)." },
        filterPrefix: { type: "string", description: "Prefix filter (for bulk_update)." },
        filterStatus: { type: "string", description: "Current status filter (for bulk_update)." },
        updates: { type: "object", description: "Field updates object (for update, bulk_update)." },
        release: { type: "string", description: "Release version filter (for archive)." },
        includeDismissed: { type: "boolean", description: "Also archive dismissed tasks (for archive)." },
        dryRun: { type: "boolean", description: "Preview without mutating disk (for archive)." }
      },
      required: ["action"]
    }
  },
  {
    name: "gripm_review",
    description: "Inspect evidence, run AC checks, submit review decisions, and bridge GitHub PRs/issues (action: evidence | check_ac | approve | request_changes | format_pr | publish_pr | import_github_issue).",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["evidence", "check_ac", "approve", "request_changes", "format_pr", "publish_pr", "import_github_issue"],
          description: "Review or GitHub bridge action."
        },
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Optional Project ID." },
        taskId: { type: "string", description: "Task ID or code." },
        acIndex: { type: "number", description: "1-indexed AC number (for check_ac)." },
        autoCheck: { type: "boolean", description: "Auto-check AC on exitCode 0 (for check_ac)." },
        comment: { type: "string", description: "Review feedback comment (required for request_changes)." },
        reviewer: { type: "string", description: "Optional reviewer name or role." },
        failedAcIndices: { type: "array", items: { type: "number" }, description: "Failed 1-indexed AC numbers." },
        force: { type: "boolean", description: "Optional Gatekeeper override (for approve)." },
        prRef: { type: "string", description: "GitHub PR URL, owner/repo#N, or #N (for publish_pr)." },
        issueRef: { type: "string", description: "GitHub Issue URL, owner/repo#N, or #N (for import_github_issue)." },
        repo: { type: "string", description: "Optional owner/repo fallback." },
        priority: { type: "string", enum: ["low", "medium", "high"], description: "Initial priority (for import_github_issue)." }
      },
      required: ["action"]
    }
  },
  {
    name: "gripm_context",
    description: "Read living domain context, repository code health, backlog stats, or registered projects (action: domain | health | stats | projects).",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["domain", "health", "stats", "projects"],
          description: "Context query to execute."
        },
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Optional Project ID." },
        section: { type: "string", enum: ["all", "domain", "invariants", "adrs"], description: "Context section (for domain)." },
        query: { type: "string", description: "Keyword filter (for domain)." },
        includeContent: { type: "boolean", description: "Include full Markdown content (for domain)." },
        category: { type: "string", enum: ["all", "loc", "quality", "suppressions", "tests", "todos"], description: "Health category (for health)." },
        limit: { type: "number", description: "Item limit (for health)." }
      },
      required: ["action"]
    }
  },
  {
    name: "gripm_release",
    description: "Inspect releases, sync backlog integrity, or export BACKLOG.md (action: list | sync | export).",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list", "sync", "export"],
          description: "Release or backlog sync action."
        },
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Optional Project ID." },
        version: { type: "string", description: "Specific release version (for list)." },
        autoFix: { type: "boolean", description: "Auto-reconcile tasks (for sync, default: false)." }
      },
      required: ["action"]
    }
  },
  {
    name: "gripm_retro",
    description: "List or create sprint retrospectives in backlog/retros/ (action: list | create).",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list", "create"],
          description: "Retrospective action."
        },
        repoPath: REPO_PATH_PROP,
        projectId: { type: "string", description: "Optional Project ID." },
        sprintId: { type: "string", description: "Sprint ID (for create)." },
        sprintName: { type: "string", description: "Sprint name (for create)." },
        whatWentWell: { type: "string", description: "What went well (for create)." },
        whatWentWrong: { type: "string", description: "What went wrong (for create)." },
        whatToImprove: { type: "string", description: "What to improve (for create)." },
        actions: { type: "array", items: { type: "string" }, description: "Action items (for create)." }
      },
      required: ["action"]
    }
  }
];
var SLIM_SERVER_TOOLS = [
  ...SLIM_TOOLS,
  ...SLIM_APP_ONLY_TOOLS
];

// server/services/registry.ts
import fs4 from "node:fs";
import path4 from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// scripts/configSchema.js
var DEFAULT_ARCHIVE_CONFIG = Object.freeze({
  autoOnRelease: true,
  includeDismissed: false
});

// server/services/atomicWrite.ts
import fs3 from "node:fs";
import path3 from "node:path";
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
  const resolvedPath = path3.resolve(filePath);
  const dir = path3.dirname(resolvedPath);
  if (!fs3.existsSync(dir)) {
    fs3.mkdirSync(dir, { recursive: true });
  }
  const { encoding, mode } = parseOptions(options);
  const tempPath = `${resolvedPath}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`;
  let fd;
  let renamed = false;
  try {
    fd = fs3.openSync(tempPath, "w", mode);
    if (typeof content === "string") {
      fs3.writeFileSync(fd, content, { encoding });
    } else {
      fs3.writeFileSync(fd, content);
    }
    fs3.fsyncSync(fd);
    fs3.closeSync(fd);
    fd = void 0;
    let attempts = 0;
    while (!renamed) {
      try {
        fs3.renameSync(tempPath, resolvedPath);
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
        fs3.closeSync(fd);
      } catch {
      }
    }
    if (!renamed && fs3.existsSync(tempPath)) {
      try {
        fs3.unlinkSync(tempPath);
      } catch {
      }
    }
  }
}

// server/services/registry.ts
var __filename2 = fileURLToPath2(import.meta.url);
var __dirname2 = path4.dirname(__filename2);
function findPackageRoot(startDir) {
  let curr = startDir;
  while (curr && curr !== path4.dirname(curr)) {
    const pkgPath = path4.join(curr, "package.json");
    if (fs4.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs4.readFileSync(pkgPath, "utf8"));
        if (pkg.name === "@gripm/board" || pkg.name === "gripm") {
          return curr;
        }
      } catch {
      }
    }
    curr = path4.dirname(curr);
  }
  return fs4.existsSync(path4.resolve(startDir, "../package.json")) ? path4.resolve(startDir, "..") : path4.resolve(startDir, "../../");
}
var PKG_ROOT = findPackageRoot(__dirname2);
var DEMO_FILE = fs4.existsSync(path4.resolve(PKG_ROOT, "data/demo-backlog.json")) ? path4.resolve(PKG_ROOT, "data/demo-backlog.json") : path4.resolve(PKG_ROOT, "src/data/demo-backlog.json");
function detectProjectStorage(repoPath) {
  if (!repoPath) return { storageType: "json", backlogDir: "backlog" };
  const normalized = path4.normalize(repoPath.trim());
  try {
    if (fs4.existsSync(path4.join(normalized, "backlog", "tasks"))) {
      return { storageType: "markdown", backlogDir: "backlog" };
    }
    if (fs4.existsSync(path4.join(normalized, ".backlog", "tasks"))) {
      return { storageType: "markdown", backlogDir: ".backlog" };
    }
    if (fs4.existsSync(path4.join(normalized, "backlog"))) {
      return { storageType: "markdown", backlogDir: "backlog" };
    }
    if (fs4.existsSync(path4.join(normalized, ".backlog"))) {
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
function getRegistry() {
  let reg = loadRegistryFile(PKG_ROOT);
  if (!reg || !Array.isArray(reg.projects)) {
    reg = { activeProjectId: "", projects: [] };
  }
  const cwd = process.cwd();
  const hasLocalGripm = fs4.existsSync(path4.join(cwd, ".gripm")) || fs4.existsSync(path4.join(cwd, "backlog"));
  if (hasLocalGripm) {
    const cwdResolved = path4.resolve(cwd);
    const existingLocal = reg.projects.find((p) => p.repoPath && path4.resolve(p.repoPath) === cwdResolved);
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
    if (p.repoPath && !fs4.existsSync(p.repoPath)) return false;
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
var DEFAULT_CONFIG = {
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

// server/utils/fs-lock.ts
import fs5 from "node:fs";
import path5 from "node:path";
function getLockFilePath(targetPath) {
  const resolved = path5.resolve(targetPath);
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
    const stat = fs5.statSync(lockFilePath);
    const age = Date.now() - stat.mtimeMs;
    let isStale = age > staleTimeoutMs;
    if (!isStale) {
      try {
        const content = fs5.readFileSync(lockFilePath, "utf8");
        const payload = JSON.parse(content);
        if (typeof payload.expiresAt === "number" && Date.now() > payload.expiresAt) {
          isStale = true;
        }
      } catch {
      }
    }
    if (isStale) {
      try {
        fs5.unlinkSync(lockFilePath);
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
  const dir = path5.dirname(lockFilePath);
  if (!fs5.existsSync(dir)) {
    fs5.mkdirSync(dir, { recursive: true });
  }
  const startTime = Date.now();
  let currentDelay = minDelay;
  while (true) {
    try {
      const fd = fs5.openSync(lockFilePath, "wx");
      const payload = {
        pid: process.pid,
        createdAt: Date.now(),
        expiresAt: Date.now() + staleTimeoutMs,
        metadata: options?.metadata
      };
      try {
        fs5.writeFileSync(fd, JSON.stringify(payload), "utf8");
      } finally {
        try {
          fs5.closeSync(fd);
        } catch {
        }
      }
      return {
        lockPath: lockFilePath,
        targetPath: path5.resolve(targetPath),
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
    if (fs5.existsSync(lockFilePath)) {
      fs5.unlinkSync(lockFilePath);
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

// server/services/taskCache.ts
import path6 from "node:path";
var taskCache = /* @__PURE__ */ new Map();
var cacheHits = 0;
var cacheMisses = 0;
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
  const normalizedDir = path6.resolve(tasksDir);
  for (const cachedPath of taskCache.keys()) {
    if (path6.dirname(path6.resolve(cachedPath)) === normalizedDir && !activeFilePaths.has(cachedPath)) {
      taskCache.delete(cachedPath);
    }
  }
}

// server/services/backlog/gatekeeperSecurity.ts
import fs8 from "node:fs";
import path10 from "node:path";
import { execSync } from "node:child_process";

// scripts/backlogMdTypes.ts
var AC_CHECK_TAG_RE = /\[check:\s*(script|rule|gate|test):([^\]]+)\]/i;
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
var REVIEW_FEEDBACK_LINE_RE = /^-\s+\[([^\]]+)\]\s+\*\*(APPROVED|CHANGES_REQUESTED)\*\*(?:\s+\(reviewer:\s*([^)]+)\))?(?:\s+\[ACs:\s*([^\]]+)\])?(?::\s*(.*))?$/;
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

// node_modules/@gripm/playbook/scripts/check-loc.mjs
import fs6 from "node:fs";
import path7 from "node:path";
var __filename3 = "__bundled_playbook_lib__";
var __dirname3 = path7.dirname(__filename3);
var DEFAULT_MAX_LINES = 1e3;
var DEFAULT_WARN_LINES = 500;
var DEFAULT_EXTENSIONS = /* @__PURE__ */ new Set([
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
var DEFAULT_IGNORED_DIRS = /* @__PURE__ */ new Set([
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
var CANDIDATE_SRC_DIRS = [
  "src",
  "app",
  "lib",
  "domain",
  "packages",
  "client",
  "frontend"
];
function parseIgnoreLines(lines) {
  return lines.map((line) => line.trim()).filter((line) => line && !line.startsWith("#")).map((pattern) => {
    const isDirOnly = pattern.endsWith("/");
    const clean = pattern.replace(/\/$/, "");
    const escaped = clean.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
    return { pattern: clean, isDirOnly, regex: new RegExp(`(?:^|/)${escaped}(?:/|$)`) };
  });
}
function parseIgnoreFile(filePath) {
  if (!fs6.existsSync(filePath)) return [];
  try {
    const content = fs6.readFileSync(filePath, "utf8");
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
    const content = fs6.readFileSync(filePath, "utf8");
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
  let root = path7.resolve(explicitRoot || options.path || process.cwd());
  let srcTarget = options.src || null;
  if (!srcTarget && options.path) {
    const candidatePath = path7.resolve(explicitRoot || process.cwd(), options.path);
    if (fs6.existsSync(candidatePath) && fs6.statSync(candidatePath).isFile()) {
      root = explicitRoot ? path7.resolve(explicitRoot) : path7.dirname(candidatePath);
      srcTarget = candidatePath;
    }
  } else if (srcTarget && !explicitRoot) {
    const candidateSrc = path7.resolve(process.cwd(), srcTarget);
    if (path7.isAbsolute(srcTarget) && fs6.existsSync(candidateSrc) && fs6.statSync(candidateSrc).isFile()) {
      root = path7.dirname(candidateSrc);
    }
  }
  const maxLines = Number(options.maxLines ?? options.max ?? DEFAULT_MAX_LINES);
  const warnLines = Number(options.warnLines ?? options.warn ?? DEFAULT_WARN_LINES);
  const customExts = options.extensions ? new Set(options.extensions) : DEFAULT_EXTENSIONS;
  const customIgnoredDirs = options.ignoredDirs ? new Set(options.ignoredDirs) : DEFAULT_IGNORED_DIRS;
  const gitignoreRules = parseIgnoreFile(path7.join(root, ".gitignore"));
  const gripmLocignoreNoDot = path7.join(root, ".gripm", "locignore");
  const gripmLocignoreDot = path7.join(root, ".gripm", ".locignore");
  const rootLocignore = path7.join(root, ".locignore");
  const locignorePath = fs6.existsSync(gripmLocignoreNoDot) ? gripmLocignoreNoDot : fs6.existsSync(gripmLocignoreDot) ? gripmLocignoreDot : rootLocignore;
  const locignoreRules = parseIgnoreFile(locignorePath);
  const extraExcludes = Array.isArray(options.exclude) ? parseIgnoreLines(options.exclude) : options.exclude ? parseIgnoreLines([options.exclude]) : [];
  const combinedRules = [...gitignoreRules, ...locignoreRules, ...extraExcludes];
  const violations = [];
  const warnings = [];
  let scanned = 0;
  function walk(currentDir) {
    let entries = [];
    try {
      entries = fs6.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path7.join(currentDir, entry.name);
      const rel = path7.relative(root, full);
      if (entry.isDirectory()) {
        if (!isIgnored(rel, true, combinedRules, customIgnoredDirs)) {
          walk(full);
        }
      } else if (entry.isFile()) {
        const ext = path7.extname(entry.name).toLowerCase();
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
    const target = path7.resolve(root, srcTarget);
    if (fs6.existsSync(target)) {
      const stat = fs6.statSync(target);
      if (stat.isDirectory()) {
        walk(target);
      } else if (stat.isFile()) {
        const lines = countFileLines(target);
        scanned = 1;
        const rel = path7.relative(root, target).replace(/\\/g, "/");
        const item = { file: rel, lines, maxLines, warnLines };
        if (lines >= maxLines) violations.push(item);
        else if (lines >= warnLines) warnings.push(item);
      }
    }
  } else {
    const detectedSrcDirs = CANDIDATE_SRC_DIRS.map((dir) => path7.join(root, dir)).filter((dir) => fs6.existsSync(dir) && fs6.statSync(dir).isDirectory());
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
var isColorSupported = !("NO_COLOR" in process.env) && (process.env.FORCE_COLOR === "1" || process.stdout?.isTTY && process.env.TERM !== "dumb");
var c = {
  bold: (s) => isColorSupported ? `\x1B[1m${s}\x1B[22m` : s,
  dim: (s) => isColorSupported ? `\x1B[2m${s}\x1B[22m` : s,
  green: (s) => isColorSupported ? `\x1B[32m${s}\x1B[39m` : s,
  yellow: (s) => isColorSupported ? `\x1B[33m${s}\x1B[39m` : s,
  red: (s) => isColorSupported ? `\x1B[31m${s}\x1B[39m` : s,
  cyan: (s) => isColorSupported ? `\x1B[36m${s}\x1B[39m` : s
};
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
  const baselinePath = path7.join(result.root, ".gripm", "loc-baseline.json");
  const trackedEntries = [...result.violations, ...result.warnings];
  if (updateBaseline) {
    const filesMap = {};
    for (const entry of trackedEntries) {
      filesMap[entry.file] = entry.lines;
    }
    fs6.mkdirSync(path7.dirname(baselinePath), { recursive: true });
    fs6.writeFileSync(
      baselinePath,
      `${JSON.stringify({ warnLines: result.warnLines, maxLines: result.maxLines, files: filesMap }, null, 2)}
`,
      "utf8"
    );
    console.log(`
  ${c.green("\u2714")} Updated LOC baseline at ${c.cyan(".gripm/loc-baseline.json")} (${Object.keys(filesMap).length} tracked file(s)).
`);
    process.exit(0);
  }
  if (ratchet) {
    if (!fs6.existsSync(baselinePath)) {
      console.error(`
  ${c.red("\u2716")} LOC ratchet failed: missing .gripm/loc-baseline.json (run with --update-baseline first).
`);
      process.exit(1);
    }
    const baseline = JSON.parse(fs6.readFileSync(baselinePath, "utf8"));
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
  ${c.red("\u2716 LOC RATCHET FAILED")} - modular debt increased in ${regressions.length} file(s):`);
      for (const r of regressions) {
        console.error(`    ${c.red("\u2716")} ${r.file.padEnd(55)} ${r.lines} LOC (${r.reason})`);
      }
      console.error("");
      process.exit(1);
    }
    console.log(`
  ${c.green("\u2714 LOC Ratchet passed")} - zero modular debt regressions against .gripm/loc-baseline.json.
`);
    process.exit(0);
  }
  if (formatJson) {
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.passed ? 0 : 1);
  }
  console.log(`
  ${c.bold("gripm")} ${c.dim("\xB7")} File Budget & Modularity Checker
`);
  console.log(`  Target:    ${c.cyan(result.root)}`);
  console.log(`  Scanned:   ${result.scanned} source files`);
  console.log(`  Limits:    Ceiling < ${result.maxLines} LOC \xB7 Warning >= ${result.warnLines} LOC`);
  console.log(`  Mode:      ${result.strict ? c.red("Strict (blocking gate)") : c.dim("Advisory (PO sovereignty - non-blocking)")}
`);
  if (result.warnings.length > 0) {
    console.log(`  ${c.yellow("\u25B2 Warnings (modular refactoring recommended):")}`);
    for (const w of result.warnings) {
      console.log(`    ${c.yellow("\u26A0")} ${w.file.padEnd(55)} ${c.bold(w.lines)} LOC`);
    }
    console.log("");
  }
  if (result.violations.length > 0) {
    if (result.strict) {
      console.log(`  ${c.red("\u2716 Violations (strict mode enabled - hard ceiling breached):")}`);
      for (const v of result.violations) {
        console.log(`    ${c.red("\u2716")} ${v.file.padEnd(55)} ${c.bold(v.lines)} LOC (exceeds ${result.maxLines})`);
      }
      console.log(`
  ${c.red("\u2716 FILE BUDGET FAILED")} - ${result.violations.length} file(s) exceed ${result.maxLines} LOC.
`);
      process.exit(1);
    } else {
      console.log(`  ${c.yellow("\u25B2 Technical Debt Notice (files exceeding " + result.maxLines + " LOC):")}`);
      for (const v of result.violations) {
        console.log(`    ${c.yellow("\u26A0")} ${v.file.padEnd(55)} ${c.bold(v.lines)} LOC (exceeds ${result.maxLines})`);
      }
      console.log(`
  ${c.dim("\u2139 PO Advisory: Large files increase maintenance risk and single points of failure.")}`);
      console.log(`  ${c.dim("  Ensure a refactoring task is tracked and prioritized in the backlog (`backlog/tasks/`).")}`);
      console.log(`  ${c.dim("  The final release decision belongs to the PO.")}
`);
      process.exit(0);
    }
  }
  console.log(`  ${c.green("\u2714 All files within modular limits (< " + result.maxLines + " LOC).")}
`);
  process.exit(0);
}
function isSameEntryFile(argv1, selfPath) {
  if (!argv1) return false;
  if (path7.resolve(argv1) === selfPath) return true;
  try {
    return fs6.realpathSync(path7.resolve(argv1)) === fs6.realpathSync(selfPath);
  } catch {
    return false;
  }
}
var isDirectEntry = isSameEntryFile(process.argv[1], __filename3);
if (isDirectEntry) {
  runCli();
}

// server/services/backlog/lifecycleGates.ts
import fs7 from "node:fs";
import path9 from "node:path";
init_anti_slop();
var RESOLVED_DEP_STATUSES = /* @__PURE__ */ new Set(["ready", "done"]);
function readGripmConfig(repoPath) {
  if (!repoPath) return null;
  try {
    const configPath = path9.join(repoPath, ".gripm", "config.json");
    if (!fs7.existsSync(configPath)) return null;
    const parsed = JSON.parse(fs7.readFileSync(configPath, "utf8"));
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

// server/services/backlog/gatekeeperSecurity.ts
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
    const pkgPath = path10.join(repoPath, "package.json");
    if (fs8.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs8.readFileSync(pkgPath, "utf8"));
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
        const entries = fs8.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "dist") continue;
          const full = path10.join(dir, entry.name);
          if (entry.isDirectory()) walk2(full);
          else if (entry.isFile()) files.push(path10.relative(repoPath, full));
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
      const configPath = path10.join(execCwd, ".gripm", "config.json");
      if (fs8.existsSync(configPath)) {
        const cfg = JSON.parse(fs8.readFileSync(configPath, "utf8"));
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
      const gitignoreRules = parseIgnoreFile(path10.join(execCwd, ".gitignore"));
      const locignoreRules = parseIgnoreFile(path10.join(execCwd, ".locignore"));
      const gripmLocignore = parseIgnoreFile(path10.join(execCwd, ".gripm", "locignore"));
      const extraExcludes = parseIgnoreLines(auditExcluded);
      const combinedRules = [...gitignoreRules, ...locignoreRules, ...gripmLocignore, ...extraExcludes];
      const modified = getModifiedFiles(execCwd);
      const violations = [];
      for (const relFile of modified) {
        const fullPath = path10.join(execCwd, relFile);
        if (!fs8.existsSync(fullPath)) continue;
        try {
          const stat = fs8.statSync(fullPath);
          if (!stat.isFile()) continue;
        } catch {
          continue;
        }
        const ext = path10.extname(relFile).toLowerCase();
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

// server/services/backlog/backlogCycles.ts
import fs9 from "node:fs";
import path11 from "node:path";
var DEMO_FILE2 = fs9.existsSync(path11.resolve(PKG_ROOT, "data/demo-backlog.json")) ? path11.resolve(PKG_ROOT, "data/demo-backlog.json") : path11.resolve(PKG_ROOT, "src/data/demo-backlog.json");
function resolveJsonBacklogPath(project) {
  if (project.isDemo) return DEMO_FILE2;
  if (project.repoPath) {
    return path11.join(project.repoPath, ".gripm/backlog.json");
  }
  return path11.join(PKG_ROOT, `data/${project.id}-backlog.json`);
}
function getProjectTasksDir(project) {
  if (!project.repoPath) return "";
  return path11.join(project.repoPath, project.backlogDir || "backlog", "tasks");
}
function getProjectSprintsPath(project) {
  if (!project.repoPath) return "";
  return path11.join(project.repoPath, project.backlogDir || "backlog", "sprints.json");
}
function getProjectReleasesPath(project) {
  if (!project.repoPath) return "";
  return path11.join(project.repoPath, project.backlogDir || "backlog", "releases.json");
}
function getProjectRetrospectivesPath(project) {
  if (!project.repoPath) return "";
  return path11.join(project.repoPath, project.backlogDir || "backlog", "retrospectives.json");
}
function getProjectTaskAllocationLockPath(project) {
  if (project.repoPath) {
    const baseDir = path11.join(project.repoPath, project.backlogDir || "backlog");
    return path11.join(baseDir, ".task-allocation.lock");
  }
  return path11.join(PKG_ROOT, `data/.${project.id}-task-allocation.lock`);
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
  if (fs9.existsSync(sprintsPath)) {
    try {
      const registeredSprints = JSON.parse(fs9.readFileSync(sprintsPath, "utf8"));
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
    path11.join(repoPath, "docs/RELEASE_NOTES.md"),
    path11.join(repoPath, "docs/releasenotes.md"),
    path11.join(repoPath, "RELEASE_NOTES.md"),
    path11.join(repoPath, "releasenotes.md"),
    path11.join(repoPath, "docs/CHANGELOG.md"),
    path11.join(repoPath, "CHANGELOG.md"),
    path11.join(repoPath, "changelog.md")
  ];
  let notesContent = "";
  for (const p of possiblePaths) {
    if (fs9.existsSync(p)) {
      try {
        notesContent = fs9.readFileSync(p, "utf8");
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
  if (!filePath || !fs9.existsSync(filePath)) return [];
  return withFileLockSync(filePath, () => {
    try {
      if (!fs9.existsSync(filePath)) return [];
      const content = fs9.readFileSync(filePath, "utf8");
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
    if (fs9.existsSync(filePath)) {
      try {
        const content = fs9.readFileSync(filePath, "utf8");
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
  if (!filePath || !fs9.existsSync(filePath)) return [];
  return withFileLockSync(filePath, () => {
    try {
      if (!fs9.existsSync(filePath)) return [];
      const content = fs9.readFileSync(filePath, "utf8");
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
    if (fs9.existsSync(filePath)) {
      try {
        const content = fs9.readFileSync(filePath, "utf8");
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

// server/services/backlog/taskNormalizer.ts
var ConflictError = class _ConflictError extends Error {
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

// server/services/backlog/backlogSyncEngine.ts
import fs10 from "node:fs";
import path12 from "node:path";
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
    savedPath = path12.join(project.repoPath, "BACKLOG.md");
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
    if (fs10.existsSync(tasksDir)) {
      const files = fs10.readdirSync(tasksDir).filter((f) => f.endsWith(".md"));
      for (const file of files) {
        const filePath = path12.join(tasksDir, file);
        const content2 = fs10.readFileSync(filePath, "utf8");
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
    backlogPath = path12.join(project.repoPath, "BACKLOG.md");
    let existingContent = "";
    if (fs10.existsSync(backlogPath)) {
      try {
        existingContent = fs10.readFileSync(backlogPath, "utf8");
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

// server/services/backlog/backlogStorageEngine.ts
import fs12 from "node:fs";
import path13 from "node:path";

// server/services/backlog/storageHelpers.ts
import fs11 from "node:fs";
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
    const existingCodes = new Set((rel.itemCodes || []).map((c4) => c4.toUpperCase()));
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
    if (!fs11.existsSync(releasesPath)) return;
    try {
      const relsData = JSON.parse(fs11.readFileSync(releasesPath, "utf8"));
      const taskCode = (taskId || "").toUpperCase();
      let changed = false;
      const targetVersion = (rVal || (relArray[0] || "")).replace(/^v/i, "");
      let versionFound = false;
      for (const rel of relsData) {
        const vClean = (rel.version || "").replace(/^v/i, "");
        if (!rel.itemCodes) rel.itemCodes = [];
        const idx = rel.itemCodes.findIndex((c4) => c4.toUpperCase() === taskCode);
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
    if (!fs11.existsSync(filePath)) {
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
    const jsonStat = fs11.statSync(filePath);
    const jsonMtime = Math.round(jsonStat.mtimeMs);
    const raw = fs11.readFileSync(filePath, "utf8");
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
  if (fs11.existsSync(jsonPath)) {
    try {
      currentBacklog = JSON.parse(fs11.readFileSync(jsonPath, "utf8"));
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

// server/services/backlog/backlogStorageEngine.ts
function findTaskFile(project, id) {
  if (!project.repoPath) return null;
  const tasksDir = getProjectTasksDir(project);
  if (!fs12.existsSync(tasksDir)) return null;
  const cleanId = id.toLowerCase();
  const files = fs12.readdirSync(tasksDir).filter((f) => f.endsWith(".md"));
  let found = files.find((f) => {
    const fLower = f.toLowerCase();
    return fLower.startsWith(`${cleanId} `) || fLower.startsWith(`${cleanId}-`) || fLower === `${cleanId}.md`;
  });
  if (!found) {
    for (const f of files) {
      try {
        const fullPath = path13.join(tasksDir, f);
        const stat = fs12.statSync(fullPath);
        const cached = getTaskCacheEntry(fullPath);
        let parsed;
        if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
          recordCacheHit();
          parsed = cached.parsed;
        } else {
          recordCacheMiss();
          const raw = fs12.readFileSync(fullPath, "utf8");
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
  const filePath = path13.join(tasksDir, found);
  try {
    const stat = fs12.statSync(filePath);
    const cached = getTaskCacheEntry(filePath);
    if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
      recordCacheHit();
      return { filePath, filename: found, task: structuredClone(cached.parsed) };
    }
    recordCacheMiss();
    const raw = fs12.readFileSync(filePath, "utf8");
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
      if (!fs12.existsSync(tasksDir)) {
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
      if (fs12.existsSync(releasesPath)) {
        try {
          releases = JSON.parse(fs12.readFileSync(releasesPath, "utf8"));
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
      if (fs12.existsSync(sprintsPath)) {
        try {
          sprints = JSON.parse(fs12.readFileSync(sprintsPath, "utf8"));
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
        const dir = path13.join(project.repoPath, project.backlogDir || "backlog");
        if (!fs12.existsSync(dir)) fs12.mkdirSync(dir, { recursive: true });
        const releasesPath = path13.join(dir, "releases.json");
        withFileLockSync(releasesPath, () => {
          let releasesToWrite = data.releases || [];
          if (fs12.existsSync(releasesPath)) {
            try {
              const diskReleases = JSON.parse(fs12.readFileSync(releasesPath, "utf8"));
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
          atomicWriteFileSync2(path13.join(dir, "sprints.json"), JSON.stringify(data.sprints || [], null, 2), "utf8");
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
    if (!fs12.existsSync(tasksDir)) fs12.mkdirSync(tasksDir, { recursive: true });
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
    const targetFilePath = path13.join(tasksDir, targetFilename);
    atomicWriteFileSync2(targetFilePath, content, "utf8");
    invalidateTaskCache(targetFilePath);
    return;
  }
  saveJsonTask(project, item);
}

// server/services/backlog/taskMutations.ts
import fs13 from "node:fs";
import path14 from "node:path";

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

// server/services/backlog/taskMutations.ts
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
      if (!fs13.existsSync(tasksDir)) fs13.mkdirSync(tasksDir, { recursive: true });
      const filename = generateTaskFilename(code, taskData.title);
      const filepath = path14.join(tasksDir, filename);
      const serialized = serializeBacklogMd(taskData);
      atomicWriteFileSync2(filepath, serialized, "utf8");
      invalidateTaskCache(filepath);
      const fileStat = fs13.existsSync(filepath) ? fs13.statSync(filepath) : void 0;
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
    if (fs13.existsSync(jsonPath)) {
      try {
        existingData = JSON.parse(fs13.readFileSync(jsonPath, "utf8"));
      } catch {
      }
    }
    if (!Array.isArray(existingData.items)) existingData.items = [];
    existingData.items.push(newItem);
    existingData.lastUpdated = now;
    atomicWriteFileSync2(jsonPath, JSON.stringify(existingData, null, 2), "utf8");
    const jsonStat = fs13.existsSync(jsonPath) ? fs13.statSync(jsonPath) : void 0;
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
    const fileStat = fs13.existsSync(filePath) ? fs13.statSync(filePath) : void 0;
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
    const freshStat = fs13.existsSync(filePath) ? fs13.statSync(filePath) : void 0;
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
  if (!fs13.existsSync(jsonPath)) {
    throw new Error(`JSON backlog file not found at ${jsonPath}.`);
  }
  const data = JSON.parse(fs13.readFileSync(jsonPath, "utf8"));
  const cleanId = String(taskId).toLowerCase();
  const idx = (data.items || []).findIndex(
    (i) => i.id && String(i.id).toLowerCase() === cleanId || i.code && String(i.code).toLowerCase() === cleanId
  );
  if (idx < 0) {
    throw new Error(`Task ${taskId} not found to update.`);
  }
  const current = data.items[idx];
  const jsonStat = fs13.existsSync(jsonPath) ? fs13.statSync(jsonPath) : void 0;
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
  const freshJsonStat = fs13.existsSync(jsonPath) ? fs13.statSync(jsonPath) : void 0;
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
      const archiveDir = path14.join(project.repoPath, project.backlogDir || "backlog", "archive");
      if (!fs13.existsSync(archiveDir)) fs13.mkdirSync(archiveDir, { recursive: true });
      fs13.renameSync(filePath, path14.join(archiveDir, filename));
      invalidateTaskCache(filePath);
      return { ok: true, id: taskId, purged: true };
    }
    const previousStatus = task.status || "draft";
    const raw = fs13.readFileSync(filePath, "utf8");
    const updated = applyMarkdownSoftDelete(raw, previousStatus, (/* @__PURE__ */ new Date()).toISOString());
    atomicWriteFileSync2(filePath, updated, "utf8");
    invalidateTaskCache(filePath);
    return { ok: true, id: taskId, softDeleted: true };
  }
  const jsonPath = resolveJsonBacklogPath(project);
  if (!fs13.existsSync(jsonPath)) return { ok: false, id: taskId };
  const data = JSON.parse(fs13.readFileSync(jsonPath, "utf8"));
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
    const raw = applyMarkdownRestore(fs13.readFileSync(filePath, "utf8"));
    atomicWriteFileSync2(filePath, raw, "utf8");
    invalidateTaskCache(filePath);
    return true;
  }
  const jsonPath = resolveJsonBacklogPath(project);
  if (!fs13.existsSync(jsonPath)) return false;
  const data = JSON.parse(fs13.readFileSync(jsonPath, "utf8"));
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

// server/services/backlog/backlogQueryHelpers.ts
import fs15 from "node:fs";
import path16 from "node:path";

// server/services/archiveService.ts
import fs14 from "node:fs";
import path15 from "node:path";
var SEMVER_LIKE_RE = /^v?\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?$/;
var SAFE_FOLDER_RE = /^[A-Za-z0-9._-]+$/;
function getProjectArchiveDir(project) {
  if (!project.repoPath) return "";
  return path15.join(project.repoPath, project.backlogDir || "backlog", "archive");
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
  const resolvedRoot = path15.resolve(rootDir);
  const resolvedCandidate = path15.resolve(candidatePath);
  const rel = path15.relative(resolvedRoot, resolvedCandidate);
  if (rel.startsWith("..") || path15.isAbsolute(rel)) {
    throw new Error(`[Security] Archive path escapes repository backlog root: ${candidatePath}`);
  }
  return resolvedCandidate;
}
function moveFileSafe(srcPath, destPath) {
  const destDir = path15.dirname(destPath);
  if (!fs14.existsSync(destDir)) {
    fs14.mkdirSync(destDir, { recursive: true });
  }
  try {
    fs14.renameSync(srcPath, destPath);
  } catch (err) {
    if (err?.code === "EXDEV") {
      const tmpPath = `${destPath}.tmp-${process.pid}-${Date.now()}`;
      fs14.copyFileSync(srcPath, tmpPath);
      fs14.renameSync(tmpPath, destPath);
      fs14.unlinkSync(srcPath);
    } else {
      throw err;
    }
  }
}
function listArchivedTaskFiles(project) {
  if (!isBacklogMdProject(project) || !project.repoPath) return [];
  const archiveDir = getProjectArchiveDir(project);
  if (!archiveDir || !fs14.existsSync(archiveDir)) return [];
  const results = [];
  const backlogRoot = path15.resolve(project.repoPath, project.backlogDir || "backlog");
  function walk(currentDir, groupName) {
    let entries;
    try {
      entries = fs14.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name, void 0, { numeric: true }));
    for (const entry of entries) {
      const fullPath = path15.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, groupName || entry.name);
      } else if (entry.isFile() && entry.name.endsWith(".md")) {
        const relFromBacklog = path15.relative(backlogRoot, fullPath).replace(/\\/g, "/");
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
  if (!releasesPath || !fs14.existsSync(releasesPath)) return map;
  try {
    const releases = JSON.parse(fs14.readFileSync(releasesPath, "utf8"));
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
  const backlogRoot = path15.resolve(project.repoPath, project.backlogDir || "backlog");
  const tasksDir = getProjectTasksDir(project);
  const archiveDir = getProjectArchiveDir(project);
  if (!fs14.existsSync(tasksDir)) {
    return result;
  }
  const releasedByCode = buildReleasedCodeMap(project);
  const files = fs14.readdirSync(tasksDir).filter((f) => f.endsWith(".md")).sort((a, b) => a.localeCompare(b, void 0, { numeric: true }));
  for (const file of files) {
    const srcPath = assertWithinRoot(backlogRoot, path15.join(tasksDir, file));
    let raw;
    try {
      raw = fs14.readFileSync(srcPath, "utf8");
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
    const destPath = assertWithinRoot(backlogRoot, path15.join(archiveDir, targetSubdir, file));
    if (fs14.existsSync(destPath)) {
      result.skippedCount++;
      result.skipped.push({ id: taskId, reason: "destination_exists" });
      continue;
    }
    const relFrom = path15.relative(project.repoPath, srcPath).replace(/\\/g, "/");
    const relTo = path15.relative(project.repoPath, destPath).replace(/\\/g, "/");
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

// server/services/backlog/backlogQueryHelpers.ts
function loadMarkdownTasks(project, includeArchived) {
  const items = [];
  const tasksDir = getProjectTasksDir(project);
  if (fs15.existsSync(tasksDir)) {
    const files = fs15.readdirSync(tasksDir).filter((f) => f.endsWith(".md"));
    files.sort((a, b) => a.localeCompare(b, void 0, { numeric: true }));
    const activePaths = /* @__PURE__ */ new Set();
    let orderIdx = 1;
    for (const file of files) {
      try {
        const fullPath = path16.join(tasksDir, file);
        activePaths.add(fullPath);
        const stat = fs15.statSync(fullPath);
        const cached = getTaskCacheEntry(fullPath);
        let canonical;
        if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
          recordCacheHit();
          canonical = { ...cached.canonical };
        } else {
          recordCacheMiss();
          const raw = fs15.readFileSync(fullPath, "utf8");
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
        const stat = fs15.statSync(ref.filePath);
        const cached = getTaskCacheEntry(ref.filePath);
        let canonical;
        if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
          recordCacheHit();
          canonical = { ...cached.canonical };
        } else {
          recordCacheMiss();
          const raw = fs15.readFileSync(ref.filePath, "utf8");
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
  if (!fs15.existsSync(jsonPath)) return [];
  try {
    const raw = fs15.readFileSync(jsonPath, "utf8");
    const data = JSON.parse(raw);
    const jsonStat = fs15.statSync(jsonPath);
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
    if (fs15.existsSync(tasksDir)) {
      const diskFiles = fs15.readdirSync(tasksDir).filter((f) => f.endsWith(".md"));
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
          const raw = fs15.readFileSync(ref.filePath, "utf8");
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

// server/services/backlogService.ts
var BacklogService = class _BacklogService {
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

// server/services/acCheckRunner.ts
import path20 from "node:path";

// server/services/evidenceService.ts
import fs17 from "node:fs";
import path18 from "node:path";
import { spawn } from "node:child_process";

// server/services/evidenceGitHelpers.ts
import fs16 from "node:fs";
import path17 from "node:path";
import { execFileSync } from "node:child_process";
var MAX_DIFF_BYTES = 24 * 1024;
var MAX_DIFF_LINES = 400;
var GIT_CMD_TIMEOUT_MS = 5e3;
function runGit(repoPath, args) {
  try {
    return execFileSync("git", args, {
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
  const normalizedCurrent = currentTopLevel ? path17.resolve(currentTopLevel) : null;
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
        isCurrent: normalizedCurrent !== null && path17.resolve(wtPath) === normalizedCurrent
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
  if (!repoPath || !fs16.existsSync(repoPath)) return empty;
  const inside = runGit(repoPath, ["rev-parse", "--is-inside-work-tree"]);
  if (!inside || inside.trim() !== "true") return empty;
  const topLevelRaw = runGit(repoPath, ["rev-parse", "--show-toplevel"]);
  const worktreePath = topLevelRaw ? topLevelRaw.trim() : path17.resolve(repoPath);
  let branch = runGit(repoPath, ["rev-parse", "--abbrev-ref", "HEAD"])?.trim() || null;
  if (!branch) {
    const sym = runGit(repoPath, ["symbolic-ref", "--short", "HEAD"])?.trim();
    if (sym) branch = sym;
  }
  const worktrees = parseWorktreeList(runGit(repoPath, ["worktree", "list", "--porcelain"]), worktreePath);
  const gitDotPath = path17.join(worktreePath, ".git");
  let isLinkedWorktree = false;
  try {
    isLinkedWorktree = fs16.existsSync(gitDotPath) && fs16.statSync(gitDotPath).isFile();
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

// server/services/evidenceService.ts
var ALLOWED_EVIDENCE_GATES = [
  "verifyCommand",
  "gate-qa",
  "audit-ux",
  "check-loc"
];
var SAFE_TASK_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
var MAX_RAW_OUTPUT_BYTES = 16 * 1024;
var VERIFY_CMD_TIMEOUT_MS = 15e3;
var PLAYBOOK_GATE_TIMEOUT_MS = 25e3;
var EvidenceValidationError = class extends Error {
  statusCode = 400;
  constructor(message) {
    super(message);
    this.name = "EvidenceValidationError";
  }
};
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
  const evidenceDir = path18.resolve(repoPath, ".gripm", "evidence");
  const targetPath = path18.resolve(evidenceDir, `${safeId}.json`);
  const rel = path18.relative(evidenceDir, targetPath);
  if (rel.startsWith("..") || path18.isAbsolute(rel)) {
    throw new EvidenceValidationError("Resolved evidence path escapes .gripm/evidence directory.");
  }
  return targetPath;
}
function readCachedEvidence(repoPath, taskId) {
  const filePath = resolveEvidenceFilePath(repoPath, taskId);
  if (!fs17.existsSync(filePath)) return null;
  try {
    const raw = fs17.readFileSync(filePath, "utf8");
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
  const resolvedRepo = path18.resolve(repoPath);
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
  const localCandidate = path18.join(repoPath, "node_modules", "@gripm", "playbook", "scripts", scriptName);
  if (fs17.existsSync(localCandidate)) return localCandidate;
  if (!disablePkgFallback) {
    const pkgCandidate = path18.join(PKG_ROOT, "node_modules", "@gripm", "playbook", "scripts", scriptName);
    if (fs17.existsSync(pkgCandidate)) return pkgCandidate;
  }
  return null;
}
function spawnCommandBounded(executable, args, cwd, timeoutMs) {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let truncated = false;
    let timedOut = false;
    let settled = false;
    const isWinCmd = process.platform === "win32" && /\.(cmd|bat)$/i.test(executable);
    const child = spawn(executable, args, {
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
  const resolvedRepo = path18.resolve(repoPath);
  if (!isEvidenceGateName(options.gate)) {
    throw new EvidenceValidationError(
      `Unsupported gate '${String(options.gate)}'. Allowed: ${ALLOWED_EVIDENCE_GATES.join(", ")}.`
    );
  }
  let executable = "";
  let args = [];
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
    args = tokens.slice(1);
    displayCommand = validation.command;
    timeoutMs = options.timeoutMs ?? VERIFY_CMD_TIMEOUT_MS;
  } else if (options.gate === "check-loc") {
    const scriptPath = resolvePlaybookScript(resolvedRepo, "check-loc.mjs", options.disablePkgFallback);
    displayCommand = "playbook check-loc --json";
    if (!scriptPath) {
      unavailableReason = "Playbook check-loc script is not installed in node_modules/@gripm/playbook.";
    } else {
      executable = process.execPath;
      args = [scriptPath, "--json"];
    }
  } else if (options.gate === "audit-ux") {
    const scriptPath = resolvePlaybookScript(resolvedRepo, "audit-ux-code.cjs", options.disablePkgFallback);
    displayCommand = "playbook audit-ux --json";
    if (!scriptPath) {
      unavailableReason = "Playbook audit-ux script is not installed in node_modules/@gripm/playbook.";
    } else {
      executable = process.execPath;
      args = [scriptPath, "--json"];
    }
  } else if (options.gate === "gate-qa") {
    const scriptPath = resolvePlaybookScript(resolvedRepo, "gate-qa.mjs", options.disablePkgFallback);
    displayCommand = `playbook gate-qa ${safeId}`;
    if (!scriptPath) {
      unavailableReason = "Playbook gate-qa script is not installed in node_modules/@gripm/playbook.";
    } else {
      executable = process.execPath;
      args = [scriptPath, safeId];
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
    const execResult = await spawnCommandBounded(executable, args, resolvedRepo, timeoutMs);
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

// server/services/acCheckValidator.ts
import fs18 from "node:fs";
import path19 from "node:path";
var ALLOWED_KINDS = ["script", "rule", "gate", "test"];
var ALLOWED_GATES = /* @__PURE__ */ new Set(["check-loc", "qa"]);
var SHELL_METACHARS_RE = /[|&;`$()<>\n\r'"]/;
var WHITESPACE_RE = /\s/;
var SCRIPT_NAME_RE = /^[a-zA-Z0-9:_\-.]+$/;
var RULE_ID_RE = /^UX-\d{3}$/;
var TEST_PATH_RE = /^[a-zA-Z0-9_\-./]+\.(js|mjs|cjs|ts)$/;
function readPackageScripts(repoPath) {
  const pkgPath = path19.join(repoPath, "package.json");
  if (!fs18.existsSync(pkgPath)) return null;
  try {
    const parsed = JSON.parse(fs18.readFileSync(pkgPath, "utf8"));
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
  if (path19.isAbsolute(target) || target.startsWith("/") || target.startsWith("\\") || /^[a-zA-Z]:[/\\]/.test(target)) {
    return {
      valid: false,
      reason: "Check target must not be an absolute path."
    };
  }
  const resolvedRepo = path19.resolve(repoPath);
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
    const args2 = target === "test" ? ["test"] : ["run", target];
    return { valid: true, executable: npmBin, args: args2, displayCommand: cmd };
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
  const fullPath = path19.resolve(resolvedRepo, target);
  const rel = path19.relative(resolvedRepo, fullPath);
  if (rel.startsWith("..") || path19.isAbsolute(rel)) {
    return {
      valid: false,
      reason: `Test path '${target}' escapes the repository root.`
    };
  }
  if (!fs18.existsSync(fullPath)) {
    return {
      valid: false,
      reason: `Test file '${target}' does not exist in repository.`
    };
  }
  try {
    const stat = fs18.statSync(fullPath);
    if (!stat.isFile()) {
      return {
        valid: false,
        reason: `Test path '${target}' is not a regular file.`
      };
    }
    const realRepo = fs18.realpathSync(resolvedRepo);
    const realTarget = fs18.realpathSync(fullPath);
    const realRel = path19.relative(realRepo, realTarget);
    if (realRel.startsWith("..") || path19.isAbsolute(realRel)) {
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
  const args = target.endsWith(".ts") ? ["--experimental-strip-types", target] : [target];
  return {
    valid: true,
    executable: process.execPath,
    args,
    displayCommand: `node ${args.join(" ")}`
  };
}

// server/services/acCheckRunner.ts
var AC_CHECK_TIMEOUT_MS = 2e4;
var AcCheckValidationError = class extends Error {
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
  return candidates.some((c4) => typeof c4 === "string" && c4.trim().toUpperCase() === ruleId);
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
  const resolvedRepo = path20.resolve(project.repoPath);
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

// scripts/cliAgentCommands.ts
var PRIORITY_RANK = {
  p0: 0,
  urgent: 0,
  critical: 0,
  p1: 1,
  high: 1,
  p2: 2,
  medium: 2,
  p3: 3,
  low: 3
};
var ACTIONABLE_STATUS_RANK = {
  doing: 0,
  review: 1,
  draft: 2,
  blocked: 3
};
function sortActionableTasks(tasks) {
  return [...tasks].sort((a, b) => {
    const pA = PRIORITY_RANK[String(a.priority || "medium").toLowerCase()] ?? 4;
    const pB = PRIORITY_RANK[String(b.priority || "medium").toLowerCase()] ?? 4;
    if (pA !== pB) return pA - pB;
    const sA = ACTIONABLE_STATUS_RANK[String(a.status || "draft").toLowerCase()] ?? 9;
    const sB = ACTIONABLE_STATUS_RANK[String(b.status || "draft").toLowerCase()] ?? 9;
    if (sA !== sB) return sA - sB;
    const idA = String(a.code || a.id || "");
    const idB = String(b.code || b.id || "");
    return idA.localeCompare(idB, void 0, { numeric: true });
  });
}

// scripts/mcpWorkspaceResolver.ts
import fs20 from "node:fs";
import path22 from "node:path";

// server/services/fsExplorer.ts
import fs19 from "node:fs";
import path21 from "node:path";
import os2 from "node:os";
function getAllowedBrowseRoots() {
  const roots = [];
  const homedir = os2.homedir();
  if (homedir) {
    roots.push(path21.resolve(homedir));
    try {
      roots.push(fs19.realpathSync(homedir));
    } catch {
    }
  }
  const cwd = process.cwd();
  if (cwd) {
    roots.push(path21.resolve(cwd));
    try {
      roots.push(fs19.realpathSync(cwd));
    } catch {
    }
  }
  const tmpdir = os2.tmpdir();
  if (tmpdir) {
    roots.push(path21.resolve(tmpdir));
    try {
      roots.push(fs19.realpathSync(tmpdir));
    } catch {
    }
  }
  try {
    const reg = getRegistry();
    if (reg && Array.isArray(reg.projects)) {
      for (const p of reg.projects) {
        if (p.repoPath) {
          roots.push(path21.resolve(p.repoPath));
          try {
            roots.push(fs19.realpathSync(p.repoPath));
          } catch {
          }
        }
      }
    }
  } catch {
  }
  const extra = process.env.GRIPM_ALLOWED_PATHS;
  if (extra) {
    for (const p of extra.split(path21.delimiter)) {
      if (p.trim()) {
        roots.push(path21.resolve(p.trim()));
        try {
          roots.push(fs19.realpathSync(p.trim()));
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
    const resolved = path21.resolve(targetPath);
    const parsed = path21.parse(resolved);
    if (resolved.toLowerCase() === parsed.root.toLowerCase()) return true;
    const tmp = os2.tmpdir();
    if (tmp) {
      if (isPathContained(resolved, path21.resolve(tmp))) return false;
      try {
        const realTmp = fs19.realpathSync(tmp);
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
    return restrictedPrefixes.some((p) => lower === p || lower.startsWith(p + path21.sep));
  } catch {
    return true;
  }
}
function isPathContained(targetPath, rootDir) {
  const relative = path21.relative(rootDir, targetPath);
  return !relative.startsWith("..") && !path21.isAbsolute(relative);
}
function isAllowedBrowsePath(targetPath, extraRoots = []) {
  if (!targetPath || typeof targetPath !== "string") return false;
  try {
    const normalized = path21.resolve(path21.normalize(targetPath));
    if (isSystemRootDir(normalized)) return false;
    const baseRoots = getAllowedBrowseRoots();
    const roots = [...baseRoots];
    for (const er of extraRoots) {
      if (er) {
        roots.push(path21.resolve(er));
        try {
          roots.push(fs19.realpathSync(er));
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
        const resolvedAncestor = fs19.realpathSync(current);
        realPath = remainingSegments.length > 0 ? path21.join(resolvedAncestor, ...remainingSegments) : resolvedAncestor;
        break;
      } catch (err) {
        if (err && (err.code === "ENOENT" || err.code === "ENOTDIR")) {
          const parent = path21.dirname(current);
          if (parent === current) {
            realPath = current;
            break;
          }
          remainingSegments.unshift(path21.basename(current));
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

// scripts/mcpWorkspaceResolver.ts
function parseFileUri(uri, targetPlatform = process.platform) {
  if (!uri || typeof uri !== "string") return null;
  let parsed;
  try {
    parsed = new URL(uri.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "file:") return null;
  if (parsed.hostname && parsed.hostname.toLowerCase() !== "localhost") {
    return null;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    return null;
  }
  if (!pathname) return null;
  if (/^\/[A-Za-z]:(?:\/|$)/.test(pathname)) {
    const winPath = pathname.slice(1);
    if (targetPlatform === "win32") {
      return path22.win32.normalize(winPath);
    }
    return path22.posix.normalize(winPath);
  }
  return path22.posix.normalize(pathname);
}
function validateWorkspacePath(rawPath, knownRoots = [], label = "repoPath") {
  if (!rawPath || typeof rawPath !== "string" || !rawPath.trim()) {
    throw new Error(`[MCP Security] Error: '${label}' debe ser una ruta de directorio no vacia.`);
  }
  const resolved = path22.resolve(rawPath.trim());
  if (!fs20.existsSync(resolved) || !fs20.statSync(resolved).isDirectory()) {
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
function hasGripmBacklog(repoPath) {
  const hasMd = fs20.existsSync(path22.join(repoPath, "backlog/tasks"));
  const hasJson = fs20.existsSync(path22.join(repoPath, ".gripm/backlog.json"));
  return {
    hasBacklog: hasMd || hasJson,
    storageType: hasMd ? "markdown" : "json"
  };
}
function getCliRepoArg(argv = process.argv.slice(2)) {
  const repoIdx = argv.findIndex((a) => a === "--repo" || a === "-r" || a === "-p");
  if (repoIdx !== -1 && argv[repoIdx + 1]) {
    return argv[repoIdx + 1];
  }
  return null;
}
function upsertWorkspaceProject(reg, repoPath, setActive) {
  const resolved = path22.resolve(repoPath);
  const { storageType } = hasGripmBacklog(resolved);
  const existing = reg.projects.find((p) => p.repoPath && path22.resolve(p.repoPath) === resolved);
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
  const synthProject = {
    id: identity.id,
    name: identity.name,
    codePrefix: identity.codePrefix,
    repoPath: resolved,
    storageType,
    backlogDir: "backlog",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  reg.projects.unshift(synthProject);
  if (setActive) {
    reg.activeProjectId = synthProject.id;
  }
  return synthProject;
}
function resolveWorkspaceRegistry(options) {
  let reg = loadRegistryFile(options.rootDir);
  if (!reg || !Array.isArray(reg.projects)) {
    reg = { activeProjectId: "", projects: [] };
  }
  const knownRoots = (reg.projects || []).map((p) => p.repoPath || "").filter(Boolean);
  const cwd = process.cwd();
  if (hasGripmBacklog(cwd).hasBacklog) {
    try {
      const validCwd = validateWorkspacePath(cwd, knownRoots, "cwd");
      upsertWorkspaceProject(reg, validCwd, true);
    } catch {
    }
  }
  const cliRepoRaw = getCliRepoArg(options.argv ?? process.argv.slice(2));
  if (cliRepoRaw) {
    const cliRepo = validateWorkspacePath(cliRepoRaw, knownRoots, "--repo");
    upsertWorkspaceProject(reg, cliRepo, true);
  }
  if (Array.isArray(options.mcpRoots) && options.mcpRoots.length > 0) {
    let firstRootProjectId = "";
    for (const root of options.mcpRoots) {
      if (!root || typeof root.uri !== "string") continue;
      const parsedPath = parseFileUri(root.uri);
      if (!parsedPath) continue;
      try {
        const validatedRoot = validateWorkspacePath(parsedPath, knownRoots, "MCP root");
        if (hasGripmBacklog(validatedRoot).hasBacklog) {
          const proj = upsertWorkspaceProject(reg, validatedRoot, false);
          if (!firstRootProjectId) {
            firstRootProjectId = proj.id;
          }
        }
      } catch {
      }
    }
    if (firstRootProjectId) {
      reg.activeProjectId = firstRootProjectId;
    }
  }
  if (options.explicitRepoPath !== void 0) {
    const validatedExplicit = validateWorkspacePath(options.explicitRepoPath, knownRoots, "repoPath");
    upsertWorkspaceProject(reg, validatedExplicit, true);
  }
  return reg;
}
function resolveTargetProject(reg, args = {}) {
  if (args.repoPath !== void 0) {
    const resolved = path22.resolve(args.repoPath);
    return reg.projects.find((p) => p.repoPath && path22.resolve(p.repoPath) === resolved) || reg.projects.find((p) => p.id === reg.activeProjectId);
  }
  if (args.projectId) {
    return reg.projects.find((p) => p.id === args.projectId) || reg.projects.find((p) => p.id === reg.activeProjectId) || reg.projects[0];
  }
  return reg.projects.find((p) => p.id === reg.activeProjectId) || reg.projects[0];
}

// scripts/mcpHandlers/taskToolHandlers.ts
var MCP_TASK_TOOL_NAMES = /* @__PURE__ */ new Set([
  "gripm_list_projects",
  "gripm_list_tasks",
  "gripm_archive_tasks",
  "gripm_get_stats",
  "gripm_bulk_update_tasks",
  "gripm_get_task",
  "gripm_create_task",
  "gripm_update_task",
  "gripm_export_backlog",
  "gripm_sync_backlog"
]);
function isMcpTaskTool(name) {
  return MCP_TASK_TOOL_NAMES.has(name);
}
function resolveCandidateProjects(registry, args) {
  if (args.repoPath !== void 0) {
    const resolved = resolveTargetProject(registry, args);
    return resolved ? [resolved] : [];
  }
  if (args.projectId) {
    return registry.projects.filter((p) => p.id === args.projectId);
  }
  const active = registry.projects.find((p) => p.id === registry.activeProjectId);
  const others = registry.projects.filter((p) => p.id !== registry.activeProjectId);
  return active ? [active, ...others] : others;
}
function formatAcProgress(task) {
  const acList = task.acceptanceCriteriaList || task.acceptanceCriteria || [];
  return acList.length > 0 ? `${acList.filter((ac) => ac.checked).length}/${acList.length} AC` : "0/0 AC";
}
function handleMcpTaskToolCall(name, args, registry) {
  if (name === "gripm_list_projects") {
    return {
      activeProjectId: registry.activeProjectId,
      projects: registry.projects.map((p) => ({
        id: p.id,
        name: p.name,
        codePrefix: p.codePrefix,
        repoPath: p.repoPath,
        storageType: p.storageType || "json"
      }))
    };
  }
  if (name === "gripm_list_tasks") {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error("No hay proyectos registrados en gripm.");
    if (args.limit !== void 0) {
      if (typeof args.limit !== "number" || !Number.isInteger(args.limit) || args.limit <= 0) {
        throw new Error(`[MCP Validation] Invalid parameter 'limit': must be a positive integer, received '${args.limit}'.`);
      }
    }
    if (args.offset !== void 0) {
      if (typeof args.offset !== "number" || !Number.isInteger(args.offset) || args.offset < 0) {
        throw new Error(`[MCP Validation] Invalid parameter 'offset': must be a non-negative integer, received '${args.offset}'.`);
      }
    }
    const allFiltered = BacklogService.listTasks(targetProject, {
      openOnly: typeof args.openOnly === "boolean" ? args.openOnly : void 0,
      status: typeof args.status === "string" ? args.status : void 0,
      priority: typeof args.priority === "string" ? args.priority : void 0,
      sprint: typeof args.sprint === "string" ? args.sprint : void 0,
      milestone: typeof args.milestone === "string" ? args.milestone : void 0,
      prefix: typeof args.prefix === "string" ? args.prefix : void 0,
      taskIds: Array.isArray(args.taskIds) ? args.taskIds.map(String) : void 0,
      search: typeof args.search === "string" ? args.search : void 0,
      includeDeleted: false,
      includeArchived: args.includeArchived === true
    });
    const totalFiltered = allFiltered.length;
    const offset = typeof args.offset === "number" ? args.offset : 0;
    let tasks = allFiltered;
    if (typeof args.limit === "number") {
      tasks = tasks.slice(offset, offset + args.limit);
    } else if (offset > 0) {
      tasks = tasks.slice(offset);
    }
    if (args.format === "compact") {
      return {
        projectId: targetProject.id,
        projectName: targetProject.name,
        storageType: targetProject.storageType,
        total: totalFiltered,
        showing: tasks.length,
        offset,
        items: tasks.map((t) => {
          const acInfo = formatAcProgress(t);
          const m = t.milestone || t.targetSprint ? ` [${t.milestone || t.targetSprint}]` : "";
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
      tasks: tasks.map((t) => ({
        id: t.code || t.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        type: t.type,
        milestone: t.milestone || t.targetSprint,
        ...t.archived ? { archived: true, archivePath: t.archivePath } : {},
        acProgress: formatAcProgress(t)
      }))
    };
  }
  if (name === "gripm_archive_tasks") {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error("No hay proyectos registrados en gripm.");
    const archiveResult = BacklogService.archiveTasks(targetProject, {
      release: typeof args.release === "string" ? args.release : void 0,
      includeDismissed: args.includeDismissed === true,
      dryRun: args.dryRun === true
    });
    return {
      projectId: targetProject.id,
      projectName: targetProject.name,
      ...archiveResult
    };
  }
  if (name === "gripm_get_stats") {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error("No hay proyectos registrados en gripm.");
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
  if (name === "gripm_bulk_update_tasks") {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error("No hay proyectos registrados en gripm.");
    const updates = args.updates && typeof args.updates === "object" ? args.updates : {};
    return BacklogService.bulkUpdateTasks(
      targetProject,
      {
        taskIds: Array.isArray(args.taskIds) ? args.taskIds.map(String) : void 0,
        filterPrefix: typeof args.filterPrefix === "string" ? args.filterPrefix : void 0,
        filterStatus: typeof args.filterStatus === "string" ? args.filterStatus : void 0
      },
      updates,
      {
        force: typeof args.force === "boolean" ? args.force : void 0,
        verifyCommand: typeof args.verifyCommand === "string" ? args.verifyCommand : void 0
      }
    );
  }
  if (name === "gripm_get_task") {
    if (!args.taskId || typeof args.taskId !== "string" || !args.taskId.trim()) {
      throw new Error(`[MCP Validation] Parameter 'taskId' is required and must be a non-empty string.`);
    }
    const cleanId = args.taskId.toLowerCase();
    const candidateProjects = resolveCandidateProjects(registry, args);
    for (const p of candidateProjects) {
      try {
        const res = BacklogService.getTask(p, cleanId);
        if (res.found) return res;
      } catch {
      }
    }
    throw new Error(`Task ${args.taskId} not found.`);
  }
  if (name === "gripm_create_task") {
    const project = resolveTargetProject(registry, args);
    if (!project) throw new Error("Project not found.");
    return BacklogService.createTask(project, args);
  }
  if (name === "gripm_update_task") {
    if (!args.taskId || typeof args.taskId !== "string" || !args.taskId.trim()) {
      throw new Error(`[MCP Validation] Parameter 'taskId' is required and must be a non-empty string.`);
    }
    if (args.toggleAcIndex !== void 0) {
      if (typeof args.toggleAcIndex !== "number" || !Number.isInteger(args.toggleAcIndex) || args.toggleAcIndex < 1) {
        throw new Error(`[MCP Validation] Invalid parameter 'toggleAcIndex': must be a positive integer (1-indexed), received '${args.toggleAcIndex}'.`);
      }
    }
    const candidateProjects = resolveCandidateProjects(registry, args);
    const actorId = typeof args.actorId === "string" ? args.actorId : typeof args.actor_id === "string" ? args.actor_id : void 0;
    for (const project of candidateProjects) {
      try {
        const res = BacklogService.updateTask(project, args.taskId, args, {
          force: typeof args.force === "boolean" ? args.force : void 0,
          verifyCommand: typeof args.verifyCommand === "string" ? args.verifyCommand : void 0,
          actorId
        });
        if (res.ok) return res;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (message.includes("[MCP Gatekeeper")) {
          throw err;
        }
        if (message.includes("not found") || message.includes("no encontrada")) {
          continue;
        }
        throw err;
      }
    }
    throw new Error(`Task ${args.taskId} not found to update.`);
  }
  if (name === "gripm_export_backlog") {
    const project = resolveTargetProject(registry, args);
    if (!project) throw new Error("Proyecto no encontrado.");
    const res = BacklogService.exportBacklogMd(project, { save: true });
    return {
      ok: true,
      savedPath: res.savedPath || null,
      taskCount: res.taskCount
    };
  }
  if (name === "gripm_sync_backlog") {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error("Proyecto no encontrado.");
    const res = BacklogService.syncBacklog(targetProject, {
      autoFix: typeof args.autoFix === "boolean" ? args.autoFix : void 0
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

// scripts/mcpHandlers/projectHealthToolHandlers.ts
import fs24 from "node:fs";
import path26 from "node:path";

// node_modules/@gripm/playbook/scripts/audit-engine.mjs
import fs23 from "node:fs";
import path25 from "node:path";
init_cli_router();
init_drift_detector();
init_error_catalog();
var __filename4 = "__bundled_playbook_lib__";
var COMMENT_PREFIX = "(?:\\/\\/|#|\\/\\*+|\\*)\\s*";
var TODO_RE = /(?:\/\/|#|\/\*+|\*)\s*(?:(TODO|FIXME|HACK|BUG|XXX)(?:(?:\([^)]*\))?[:\-]|(?!\s+(?:el|la|los|las|un|una|este|esta|ese|esa|del|al)\b)\s+|$)|(todo|fixme|hack|bug|xxx)(?:\([^)]*\))?[:\-])\s*(.*?)(?:\*\/|$)/;
var ANTI_SLOP_PATTERNS = {
  tsIgnore: new RegExp(COMMENT_PREFIX + "@ts-ignore\\b"),
  tsNocheck: new RegExp(COMMENT_PREFIX + "@ts-nocheck\\b"),
  eslintDisable: new RegExp(COMMENT_PREFIX + "eslint-disable(?:-next-line|-line)?\\b"),
  consoleLog: new RegExp("\\bconsole\\.log\\s*\\(")
};
var TS_IGNORE_RE = ANTI_SLOP_PATTERNS.tsIgnore;
var TS_NOCHECK_RE = ANTI_SLOP_PATTERNS.tsNocheck;
var ESLINT_DISABLE_RE = ANTI_SLOP_PATTERNS.eslintDisable;
var CONSOLE_LOG_RE = ANTI_SLOP_PATTERNS.consoleLog;
function detectStack(rootPath) {
  const root = path25.resolve(rootPath || process.cwd());
  const detected = /* @__PURE__ */ new Set();
  const candidateDirs = [root];
  const parent = path25.dirname(root);
  if (parent && parent !== root) candidateDirs.push(parent);
  for (const dir of candidateDirs) {
    const pkgPath = path25.join(dir, "package.json");
    if (fs23.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs23.readFileSync(pkgPath, "utf8"));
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
  const exists = (file) => fs23.existsSync(path25.join(root, file));
  if (exists("tsconfig.json")) detected.add("TypeScript");
  if (["pyproject.toml", "requirements.txt", "setup.py", "Pipfile", "environment.yml"].some(exists)) detected.add("Python");
  if (exists("Cargo.toml")) detected.add("Rust");
  if (exists("go.mod")) detected.add("Go");
  if (fs23.existsSync(root) && fs23.statSync(root).isDirectory()) {
    try {
      const files = fs23.readdirSync(root);
      if (files.some((f) => f.endsWith(".py"))) detected.add("Python");
      if (files.some((f) => f.endsWith(".ts") || f.endsWith(".tsx"))) detected.add("TypeScript");
      if (files.some((f) => f.endsWith(".rs"))) detected.add("Rust");
      if (files.some((f) => f.endsWith(".go"))) detected.add("Go");
    } catch {
    }
  }
  return [...detected];
}
var TEST_CONFIG_MAP = [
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
var VERIFY_COMMAND_FALLBACKS = {
  vitest: "npx vitest run",
  jest: "npx jest",
  "node:test": "node --test",
  pytest: "pytest",
  cargo: "cargo test",
  go: "go test ./..."
};
function detectTests(rootPath) {
  const root = path25.resolve(rootPath || process.cwd());
  let framework = null, verifyCommand = null, hasTests = false;
  const candidateDirs = [root];
  const parent = path25.dirname(root);
  if (parent && parent !== root) candidateDirs.push(parent);
  for (const dir of candidateDirs) {
    const pkgPath = path25.join(dir, "package.json");
    if (fs23.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs23.readFileSync(pkgPath, "utf8"));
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
      if (fs23.existsSync(path25.join(dir, cfg.file))) {
        if (!framework) framework = cfg.fw;
        if (!verifyCommand && cfg.cmd) verifyCommand = cfg.cmd;
        hasTests = true;
      }
    }
    const pyprojectPath = path25.join(dir, "pyproject.toml");
    if (fs23.existsSync(pyprojectPath)) {
      try {
        const content = fs23.readFileSync(pyprojectPath, "utf8");
        if (/tool\.pytest|pytest/i.test(content)) {
          if (!framework) framework = "pytest";
          if (!verifyCommand) verifyCommand = "pytest";
          hasTests = true;
        }
      } catch {
      }
    }
    for (const folder of ["test", "tests", "__tests__", "spec", "specs"]) {
      const p = path25.join(dir, folder);
      if (fs23.existsSync(p) && fs23.readdirSync(p).length > 0) hasTests = true;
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
  const root = path25.resolve(targetPath || options.cwd || options.root || process.cwd());
  let auditConfig = {};
  try {
    const parentDir = path25.dirname(root);
    const configCandidates = [path25.join(root, ".gripm", "config.json"), path25.join(root, ".devboard", "config.json")];
    if (parentDir && parentDir !== root) {
      configCandidates.push(path25.join(parentDir, ".gripm", "config.json"), path25.join(parentDir, ".devboard", "config.json"));
    }
    const configPath = configCandidates.find((p) => fs23.existsSync(p));
    if (configPath) {
      const parsed = JSON.parse(fs23.readFileSync(configPath, "utf8"));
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
  if (!fs23.existsSync(root)) return createEmptyReport(maxLines, warnLines, rules);
  const stat = fs23.statSync(root);
  const gitignoreRules = parseIgnoreFile(path25.join(root, ".gitignore"));
  const locignorePath = [
    path25.join(root, ".gripm", "locignore"),
    path25.join(root, ".gripm", ".locignore"),
    path25.join(root, ".locignore")
  ].find((p) => fs23.existsSync(p)) || path25.join(root, ".locignore");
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
      content = fs23.readFileSync(filePath, "utf8");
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
      entries = fs23.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path25.join(currentDir, entry.name);
      const rel = path25.relative(root, full);
      if (entry.isDirectory()) {
        if (!isIgnored(rel, true, combinedRules, customIgnoredDirs)) walk(full);
      } else if (entry.isFile()) {
        const ext = path25.extname(entry.name).toLowerCase();
        if (customExts.has(ext) && !isIgnored(rel, false, combinedRules, customIgnoredDirs)) scanSingleFile(full, rel);
      }
    }
  }
  if (stat.isFile()) {
    if (customExts.has(path25.extname(root).toLowerCase())) scanSingleFile(root, path25.basename(root));
  } else if (stat.isDirectory()) {
    walk(root);
  }
  locViolations.sort((a, b) => b.lines - a.lines);
  const targetDir = stat.isDirectory() ? root : path25.dirname(root);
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
var isColorSupported3 = !("NO_COLOR" in process.env) && (process.env.FORCE_COLOR === "1" || process.stdout?.isTTY && process.env.TERM !== "dumb");
var c3 = {
  bold: (s) => isColorSupported3 ? `\x1B[1m${s}\x1B[22m` : s,
  dim: (s) => isColorSupported3 ? `\x1B[2m${s}\x1B[22m` : s,
  green: (s) => isColorSupported3 ? `\x1B[32m${s}\x1B[39m` : s,
  yellow: (s) => isColorSupported3 ? `\x1B[33m${s}\x1B[39m` : s,
  red: (s) => isColorSupported3 ? `\x1B[31m${s}\x1B[39m` : s,
  cyan: (s) => isColorSupported3 ? `\x1B[36m${s}\x1B[39m` : s
};
var stripAnsi = (str) => String(str).replace(/\x1b\[[0-9;]*m/g, "");
var makeBoxLine = (label, value = "", width = 68) => `  \u2502 ${label}${" ".repeat(Math.max(1, width - 4 - (stripAnsi(label).length + stripAnsi(value).length)))}${value} \u2502`;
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
var entryBase = process.argv[1] ? path25.basename(process.argv[1]).replace(/\.[cm]?js$/, "") : "";
if (process.argv[1] && (entryBase === "audit-repo" || entryBase === "audit-engine" || isDirectEntrypoint(process.argv[1], __filename4))) {
  runCli2();
}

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

// scripts/mcpHandlers/projectHealthToolHandlers.ts
var MCP_PROJECT_HEALTH_TOOL_NAMES = /* @__PURE__ */ new Set([
  "gripm_list_releases",
  "gripm_create_retro",
  "gripm_list_retros",
  "gripm_get_repo_health"
]);
function isMcpProjectHealthTool(name) {
  return MCP_PROJECT_HEALTH_TOOL_NAMES.has(name);
}
function readTasksForProject(project) {
  return BacklogService.listTasks(project, { includeDeleted: true });
}
function loadReleasesFromDisk(targetProject, rootDir, allTasks) {
  let releases = [];
  const repoPath = targetProject.repoPath || rootDir;
  const releasesJsonPath = path26.join(repoPath, targetProject.backlogDir || "backlog", "releases.json");
  const gripmReleasesPath = path26.join(repoPath, ".gripm/releases.json");
  const dataReleasesPath = path26.join(rootDir, "data/releases.json");
  if (fs24.existsSync(releasesJsonPath)) {
    try {
      releases = JSON.parse(fs24.readFileSync(releasesJsonPath, "utf8"));
    } catch {
    }
  } else if (fs24.existsSync(gripmReleasesPath)) {
    try {
      releases = JSON.parse(fs24.readFileSync(gripmReleasesPath, "utf8"));
    } catch {
    }
  } else if (fs24.existsSync(dataReleasesPath)) {
    try {
      releases = JSON.parse(fs24.readFileSync(dataReleasesPath, "utf8"));
    } catch {
    }
  }
  if (releases.length > 0) return releases;
  const knownCodes = new Set(allTasks.map((t) => (t.code || t.id || "").toUpperCase()).filter(Boolean));
  const codePrefix = (targetProject.codePrefix || "").toUpperCase().trim();
  const notesPaths = [
    path26.join(repoPath, "docs/RELEASE_NOTES.md"),
    path26.join(repoPath, "docs/releasenotes.md"),
    path26.join(repoPath, "RELEASE_NOTES.md"),
    path26.join(repoPath, "releasenotes.md"),
    path26.join(repoPath, "CHANGELOG.md")
  ];
  for (const np of notesPaths) {
    if (!fs24.existsSync(np)) continue;
    try {
      const content = fs24.readFileSync(np, "utf8");
      const sections = content.split(/(?=^##\s+)/m);
      for (const section of sections) {
        const trimmed = section.trim();
        if (!trimmed.startsWith("##")) continue;
        const firstLineEnd = trimmed.indexOf("\n");
        const headerLine = firstLineEnd > 0 ? trimmed.substring(0, firstLineEnd) : trimmed;
        const vMatch = headerLine.match(/^##\s*\[?([vV]?\d+(?:\.\d+)*(?:-[a-zA-Z0-9.]+)?(?:[^\s\]\u2014\u2013-]+)?)\]?/);
        if (!vMatch) continue;
        const rawVersion = vMatch[1].trim();
        const version = rawVersion.replace(/^v(?=\d)/i, "");
        const dateMatch = headerLine.match(/\b(\d{4}-\d{2}-\d{2})\b/);
        const date = dateMatch ? dateMatch[1] : "";
        let title = headerLine.replace(/^##\s*\[?[^\]]+\]?/, "").trim();
        if (date) title = title.replace(date, "").trim();
        title = title.replace(/^[-:\u2014\u2013🚀 ]+/, "").trim();
        const itemCodesSet = /* @__PURE__ */ new Set();
        const candidates = trimmed.match(/\b([A-Za-z0-9]+(?:-[A-Za-z0-9]+)+)\b/g) || [];
        for (const c4 of candidates) {
          const upper = c4.toUpperCase();
          if (knownCodes.has(upper) || codePrefix && upper.startsWith(`${codePrefix}-`)) {
            itemCodesSet.add(upper);
          }
        }
        for (const t of allTasks) {
          const m = (t.milestone || t.targetSprint || "").replace(/^v/i, "");
          const code = t.code || t.id;
          if (m && m === version && code) itemCodesSet.add(code);
        }
        releases.push({
          version,
          date: date || "",
          title: title || `Release ${version}`,
          itemCodes: Array.from(itemCodesSet),
          itemCount: itemCodesSet.size
        });
      }
    } catch {
    }
    if (releases.length > 0) break;
  }
  return releases;
}
async function handleMcpProjectHealthToolCall(name, args, registry, rootDir) {
  if (name === "gripm_list_releases") {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error("No hay proyectos registrados en gripm.");
    const allTasks = readTasksForProject(targetProject);
    const releases = loadReleasesFromDisk(targetProject, rootDir, allTasks);
    if (args.version) {
      const vClean = String(args.version).trim().toLowerCase().replace(/^v/, "");
      const foundRelease = releases.find((r) => String(r.version).toLowerCase().replace(/^v/, "") === vClean);
      if (!foundRelease) {
        return {
          project: targetProject.id,
          version: args.version,
          found: false,
          message: `No se encontr\xF3 el release para la versi\xF3n "${args.version}".`,
          availableVersions: releases.map((r) => r.version)
        };
      }
      const relatedCodes = new Set((foundRelease.itemCodes || []).map((c4) => c4.toLowerCase()));
      const relatedTasks = allTasks.filter((t) => {
        const idLower = String(t.id || t.code || "").toLowerCase();
        if (relatedCodes.has(idLower)) return true;
        const mLower = String(t.milestone || t.targetSprint || "").toLowerCase().replace(/^v/, "");
        return mLower === vClean;
      });
      return {
        project: targetProject.id,
        release: foundRelease,
        taskCount: relatedTasks.length,
        tasks: relatedTasks.map((t) => ({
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
      releases: releases.map((r) => ({
        version: r.version,
        status: r.status || (r.version === "0.2.0" ? "released" : "unreleased"),
        date: r.date,
        title: r.title,
        itemCount: Array.isArray(r.itemCodes) ? r.itemCodes.length : 0,
        itemCodes: r.itemCodes || []
      }))
    };
  }
  if (name === "gripm_create_retro") {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error("Proyecto no encontrado.");
    const sprintKey = String(args.sprintId || args.sprintName || "sprint").toLowerCase().replace(/[^a-z0-9_-]/g, "-");
    const retrosDir = path26.join(targetProject.repoPath || rootDir, targetProject.backlogDir || "backlog", "retros");
    if (!fs24.existsSync(retrosDir)) {
      fs24.mkdirSync(retrosDir, { recursive: true });
    }
    const today = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
    const sprintTitle = args.sprintName || args.sprintId;
    const filePath = path26.join(retrosDir, `${sprintKey}-retro.md`);
    const actions = Array.isArray(args.actions) ? args.actions.map(String) : [];
    const mdContent = `# Retrospectiva - ${sprintTitle}

**Fecha:** ${today}  
**Sprint:** ${sprintTitle}  
**Proyecto:** ${targetProject.name}

---

## \u{1F7E2} Fortalezas (\xBFQu\xE9 funcion\xF3 bien y debe repetirse?)
${typeof args.whatWentWell === "string" && args.whatWentWell ? args.whatWentWell.trim() : "No se registraron comentarios espec\xEDficos."}

## \u{1F534} Problemas (\xBFQu\xE9 fall\xF3, se rompi\xF3 o tom\xF3 m\xE1s tiempo del esperado?)
${typeof args.whatWentWrong === "string" && args.whatWentWrong ? args.whatWentWrong.trim() : "No se registraron incidentes cr\xEDticos."}

## \u{1F7E1} Eficiencia (\xBFQu\xE9 podr\xEDa haberse hecho en menos pasos o con menos tokens?)
${typeof args.whatToImprove === "string" && args.whatToImprove ? args.whatToImprove.trim() : "Flujo eficiente y directo."}

## \u{1F4CC} Acciones Concretas (Compromisos y Mejoras)
${actions.length > 0 ? actions.map((act) => `- [ ] ${act}`).join("\n") : "- [ ] Continuar aplicando las buenas pr\xE1cticas establecidas."}
`;
    atomicWriteFileSync2(filePath, mdContent, "utf8");
    return {
      ok: true,
      sprint: sprintTitle,
      savedFile: filePath,
      actionsCount: actions.length
    };
  }
  if (name === "gripm_list_retros") {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) throw new Error("Proyecto no encontrado.");
    const retrosDir = path26.join(targetProject.repoPath || rootDir, targetProject.backlogDir || "backlog", "retros");
    if (!fs24.existsSync(retrosDir)) {
      return { ok: true, retros: [] };
    }
    const files = fs24.readdirSync(retrosDir).filter((f) => f.endsWith(".md"));
    const retros = [];
    for (const f of files) {
      try {
        const full = path26.join(retrosDir, f);
        const raw = fs24.readFileSync(full, "utf8");
        const titleMatch = raw.match(/^#\s+(.+)$/m);
        const dateMatch = raw.match(/\*\*Fecha:\*\*\s*([^\n]+)/);
        retros.push({
          file: f,
          path: full,
          title: titleMatch ? titleMatch[1].trim() : f.replace(/\.md$/, ""),
          date: dateMatch ? dateMatch[1].trim() : ""
        });
      } catch {
      }
    }
    return {
      ok: true,
      total: retros.length,
      retros
    };
  }
  if (name === "gripm_get_repo_health") {
    if (args.limit !== void 0) {
      if (typeof args.limit !== "number" || !Number.isInteger(args.limit) || args.limit <= 0) {
        throw new Error(`[MCP Validation] Invalid parameter 'limit': must be a positive integer, received '${args.limit}'.`);
      }
    }
    const validCategories = ["all", "loc", "quality", "suppressions", "tests", "todos"];
    const category = typeof args.category === "string" && args.category ? args.category : "all";
    if (!validCategories.includes(category)) {
      throw new Error(`[MCP Validation] Invalid parameter 'category': must be one of [${validCategories.join(", ")}], received '${category}'.`);
    }
    const targetProject = resolveTargetProject(registry, args);
    const repoPath = targetProject?.repoPath || rootDir;
    const report = await scanCodebase2(repoPath);
    const limit = typeof args.limit === "number" ? args.limit : void 0;
    if (category === "loc") {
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
    if (category === "quality" || category === "suppressions") {
      return {
        projectId: targetProject?.id || null,
        score: report.score,
        summary: report.summary,
        quality: {
          suppressions: limit ? report.quality.suppressions.slice(0, limit) : report.quality.suppressions
        }
      };
    }
    if (category === "tests") {
      return {
        projectId: targetProject?.id || null,
        score: report.score,
        summary: report.summary,
        tests: report.tests
      };
    }
    if (category === "todos") {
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

// scripts/mcpEvidenceHandlers.ts
import path27 from "node:path";

// server/services/reviewService.ts
var ReviewValidationError = class extends Error {
  statusCode;
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "ReviewValidationError";
    this.statusCode = statusCode;
  }
};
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

// scripts/mcpEvidenceHandlers.ts
var MCP_EVIDENCE_TOOL_NAMES = /* @__PURE__ */ new Set([
  "gripm_get_task_evidence",
  "gripm_review_task",
  "gripm_run_ac_check"
]);
function isMcpEvidenceTool(name) {
  return MCP_EVIDENCE_TOOL_NAMES.has(name);
}
function resolveCandidateProjects2(registry, args) {
  if (args?.repoPath !== void 0) {
    return [resolveTargetProject(registry, args)].filter(Boolean);
  }
  if (args?.projectId) {
    return registry.projects.filter((p) => p.id === args.projectId);
  }
  return [
    registry.projects.find((p) => p.id === registry.activeProjectId),
    ...registry.projects.filter((p) => p.id !== registry.activeProjectId)
  ].filter(Boolean);
}
async function handleMcpEvidenceToolCall(name, args, registry) {
  if (name === "gripm_get_task_evidence") {
    const taskId = typeof args?.taskId === "string" ? args.taskId.trim() : "";
    if (!taskId) {
      throw new Error("[MCP Validation] Missing required parameter 'taskId'.");
    }
    const targetProject = resolveTargetProject(registry, args);
    const repoPath = args?.repoPath ? path27.resolve(args.repoPath) : targetProject?.repoPath ? path27.resolve(targetProject.repoPath) : path27.resolve(process.cwd());
    let claimedBy = null;
    if (targetProject) {
      try {
        const lookup = BacklogService.getTask(targetProject, taskId);
        const task = lookup?.found ? lookup.task : null;
        if (task?.claimedBy && typeof task.claimedBy === "string") {
          claimedBy = task.claimedBy;
        }
      } catch {
      }
    }
    return getTaskEvidence(repoPath, taskId, claimedBy);
  }
  if (name === "gripm_review_task") {
    const taskId = typeof args?.taskId === "string" ? args.taskId.trim() : "";
    if (!taskId) {
      throw new Error("[MCP Validation] Missing required parameter 'taskId'.");
    }
    const candidateProjects = resolveCandidateProjects2(registry, args);
    for (const project of candidateProjects) {
      try {
        return submitTaskReview(project, taskId, {
          decision: args.decision,
          comment: args.comment,
          reviewer: args.reviewer,
          failedAcIndices: args.failedAcIndices,
          force: args.force
        });
      } catch (err) {
        if (err instanceof ReviewValidationError && err.statusCode === 404) {
          continue;
        }
        throw err;
      }
    }
    throw new Error(`Task ${taskId} not found.`);
  }
  if (name === "gripm_run_ac_check") {
    const taskId = typeof args?.taskId === "string" ? args.taskId.trim() : "";
    if (!taskId) {
      throw new Error("[MCP Validation] Missing required parameter 'taskId'.");
    }
    if (typeof args?.acIndex !== "number" || !Number.isInteger(args.acIndex) || args.acIndex < 1) {
      throw new Error(`[MCP Validation] Invalid parameter 'acIndex': must be a positive integer (1-indexed), received '${args?.acIndex}'.`);
    }
    const candidateProjects = resolveCandidateProjects2(registry, args);
    for (const project of candidateProjects) {
      try {
        const result = await runAcCheck(project, taskId, args.acIndex, {
          autoCheck: args.autoCheck === true
        });
        return { ok: true, data: result };
      } catch (err) {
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

// scripts/mcpContextHandlers.ts
import path29 from "node:path";

// server/services/productContextService.ts
import fs25 from "node:fs";
import path28 from "node:path";
var MAX_DOC_BYTES = 128 * 1024;
var IGNORED_ADR_BASENAMES = /* @__PURE__ */ new Set(["readme.md", "0000-plantilla.md", "0000-template.md", "template.md"]);
var ProductContextError = class extends Error {
  statusCode;
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "ProductContextError";
    this.statusCode = statusCode;
  }
};
function assertContainedPath(repoRoot, targetPath) {
  const resolvedRoot = path28.resolve(repoRoot);
  const resolvedTarget = path28.resolve(targetPath);
  const rel = path28.relative(resolvedRoot, resolvedTarget);
  if (rel.startsWith("..") || path28.isAbsolute(rel)) {
    throw new ProductContextError("Resolved product context path escapes repository root.", 400);
  }
  return resolvedTarget;
}
function isSafeContainedFile(repoRoot, targetPath) {
  try {
    const resolvedRoot = fs25.realpathSync(path28.resolve(repoRoot));
    const resolvedTarget = fs25.realpathSync(path28.resolve(targetPath));
    const rel = path28.relative(resolvedRoot, resolvedTarget);
    if (rel.startsWith("..") || path28.isAbsolute(rel)) return false;
    const stat = fs25.statSync(resolvedTarget);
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
  const stat = fs25.statSync(absPath);
  const rawBuffer = fs25.readFileSync(absPath);
  const truncated = rawBuffer.byteLength > MAX_DOC_BYTES;
  const content = (truncated ? rawBuffer.subarray(0, MAX_DOC_BYTES) : rawBuffer).toString("utf8");
  const relativePath = path28.relative(path28.resolve(repoRoot), path28.resolve(absPath)).replace(/\\/g, "/");
  const baseName = path28.basename(absPath);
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
  const dirPath = assertContainedPath(repoRoot, path28.join(repoRoot, relativeDir));
  if (!fs25.existsSync(dirPath)) return [];
  try {
    if (!fs25.statSync(dirPath).isDirectory()) return [];
    const entries = fs25.readdirSync(dirPath, { withFileTypes: true });
    return entries.filter((entry) => {
      if (!entry.isFile() && !entry.isSymbolicLink()) return false;
      if (!entry.name.toLowerCase().endsWith(".md")) return false;
      if (ignoreSet && ignoreSet.has(entry.name.toLowerCase())) return false;
      return true;
    }).map((entry) => path28.join(dirPath, entry.name)).sort((a, b) => path28.basename(a).localeCompare(path28.basename(b)));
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
  const resolvedRoot = path28.resolve(repoPath);
  const section = options.section || "all";
  const includeContent = options.includeContent !== false;
  const normalizedQuery = (options.query || "").trim().toLowerCase();
  const projectName = (options.projectName || path28.basename(resolvedRoot) || "Project").trim();
  let domainDoc = null;
  if (section === "all" || section === "domain") {
    const domainCandidates = [
      path28.join(resolvedRoot, "DOMAIN.md"),
      path28.join(resolvedRoot, "docs", "DOMAIN.md")
    ];
    for (const candidate of domainCandidates) {
      if (fs25.existsSync(candidate)) {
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
      path28.join(resolvedRoot, "INVARIANTS.md"),
      path28.join(resolvedRoot, "docs", "INVARIANTS.md"),
      ...listMarkdownFiles(resolvedRoot, path28.join(".agents", "rules"))
    ];
    const seen = /* @__PURE__ */ new Set();
    for (const filePath of invariantCandidates) {
      if (!fs25.existsSync(filePath)) continue;
      const key = path28.resolve(filePath);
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
      ...listMarkdownFiles(resolvedRoot, path28.join("docs", "adr"), IGNORED_ADR_BASENAMES),
      ...listMarkdownFiles(resolvedRoot, path28.join("backlog", "decisions"), IGNORED_ADR_BASENAMES)
    ];
    const seen = /* @__PURE__ */ new Set();
    for (const filePath of adrCandidates) {
      const key = path28.resolve(filePath);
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

// scripts/mcpContextHandlers.ts
var MCP_CONTEXT_TOOL_NAMES = /* @__PURE__ */ new Set([
  "gripm_get_product_context"
]);
function isMcpContextTool(name) {
  return MCP_CONTEXT_TOOL_NAMES.has(name);
}
async function handleMcpContextToolCall(name, args, registry) {
  if (name === "gripm_get_product_context") {
    const targetProject = resolveTargetProject(registry, args);
    const repoPath = args?.repoPath ? path29.resolve(args.repoPath) : targetProject?.repoPath ? path29.resolve(targetProject.repoPath) : path29.resolve(process.cwd());
    const section = args?.section === "domain" || args?.section === "invariants" || args?.section === "adrs" ? args.section : "all";
    const query = typeof args?.query === "string" ? args.query : void 0;
    const includeContent = args?.includeContent !== false;
    return getProductContext(repoPath, {
      section,
      query,
      includeContent,
      projectName: targetProject?.name
    });
  }
  throw new Error(`Unknown context tool: ${name}`);
}

// server/services/githubBridgeService.ts
import path30 from "node:path";
import { execFileSync as execFileSync2 } from "node:child_process";
var OWNER_REPO_SEGMENT_RE = /^[A-Za-z0-9_.-]{1,100}$/;
var FULL_ISSUE_URL_RE = /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/issues\/(\d+)(?:[/?#].*)?$/i;
var FULL_PR_URL_RE = /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/pull\/(\d+)(?:[/?#].*)?$/i;
var SHORT_REF_RE = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)$/;
var NUMBER_ONLY_RE = /^#?(\d+)$/;
var CLI_TIMEOUT_MS = 1e4;
var GithubBridgeError = class extends Error {
  statusCode;
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "GithubBridgeError";
    this.statusCode = statusCode;
  }
};
function defaultExecFile(cmd, args, opts) {
  return execFileSync2(cmd, args, {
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
    const passedCount = acList.filter((c4) => c4.checked).length;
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
  const repoPath = path30.resolve(project.repoPath || process.cwd());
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
  const repoPath = path30.resolve(project.repoPath || process.cwd());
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
  const repoPath = path30.resolve(project.repoPath || process.cwd());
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

// scripts/mcpGithubHandlers.ts
var MCP_GITHUB_TOOL_NAMES = /* @__PURE__ */ new Set([
  "gripm_import_github_issue",
  "gripm_format_pr_evidence",
  "gripm_publish_pr_evidence"
]);
function isMcpGithubTool(name) {
  return MCP_GITHUB_TOOL_NAMES.has(name);
}
async function handleMcpGithubToolCall(name, args, registry) {
  const targetProject = resolveTargetProject(registry, args);
  if (!targetProject) {
    throw new Error("[MCP Validation] No target project resolved for GitHub bridge operation.");
  }
  if (name === "gripm_import_github_issue") {
    const issueRef = typeof args?.issueRef === "string" ? args.issueRef.trim() : "";
    if (!issueRef) {
      throw new Error("[MCP Validation] Missing required parameter 'issueRef'.");
    }
    return importGithubIssueToTask(targetProject, issueRef, {
      repoOverride: typeof args?.repo === "string" ? args.repo : void 0,
      priority: args?.priority
    });
  }
  if (name === "gripm_format_pr_evidence") {
    const taskId = typeof args?.taskId === "string" ? args.taskId.trim() : "";
    if (!taskId) {
      throw new Error("[MCP Validation] Missing required parameter 'taskId'.");
    }
    return getPrEvidenceSummary(targetProject, taskId);
  }
  if (name === "gripm_publish_pr_evidence") {
    const taskId = typeof args?.taskId === "string" ? args.taskId.trim() : "";
    const prRef = typeof args?.prRef === "string" ? args.prRef.trim() : "";
    if (!taskId) {
      throw new Error("[MCP Validation] Missing required parameter 'taskId'.");
    }
    if (!prRef) {
      throw new Error("[MCP Validation] Missing required parameter 'prRef'.");
    }
    return publishEvidenceToPr(targetProject, taskId, prRef, {
      repoOverride: typeof args?.repo === "string" ? args.repo : void 0
    });
  }
  throw new Error(`Unknown GitHub bridge tool: ${name}`);
}

// scripts/mcpSlimDispatcher.ts
var SLIM_DISPATCH_TOOL_NAMES = /* @__PURE__ */ new Set([
  "gripm_task",
  "gripm_review",
  "gripm_context",
  "gripm_release",
  "gripm_retro"
]);
function isSlimMcpTool(name) {
  return SLIM_DISPATCH_TOOL_NAMES.has(name);
}
function requireAction(toolName, args, allowed) {
  const action = typeof args.action === "string" ? args.action.trim() : "";
  if (!action || !allowed.includes(action)) {
    throw new Error(
      `[MCP Validation] Invalid or missing 'action' for ${toolName}: expected one of [${allowed.join(", ")}], received '${String(args.action ?? "")}'.`
    );
  }
  return action;
}
function handleSlimTaskNext(args, registry) {
  const targetProject = resolveTargetProject(registry, args);
  if (!targetProject) throw new Error("No registered gripm projects found.");
  let limit = 5;
  if (args.limit !== void 0) {
    if (typeof args.limit !== "number" || !Number.isInteger(args.limit) || args.limit <= 0) {
      throw new Error(`[MCP Validation] Invalid parameter 'limit': must be a positive integer, received '${args.limit}'.`);
    }
    limit = args.limit;
  }
  let tasks = BacklogService.listTasks(targetProject, { includeDeleted: false });
  if (typeof args.status === "string" && args.status.trim()) {
    const s = normalizeStatus(args.status);
    tasks = tasks.filter((t) => normalizeStatus(t.status || "draft") === s);
  } else {
    const actionable = /* @__PURE__ */ new Set(["draft", "doing", "review", "blocked"]);
    tasks = tasks.filter((t) => actionable.has(normalizeStatus(t.status || "draft")));
  }
  if (typeof args.priority === "string" && args.priority.trim()) {
    const p = normalizePriority(args.priority);
    tasks = tasks.filter((t) => normalizePriority(t.priority || "medium") === p);
  }
  const ordered = sortActionableTasks(tasks);
  const sliced = ordered.slice(0, limit).map((t) => {
    const acList = t.acceptanceCriteriaList || t.acceptanceCriteria || [];
    return {
      id: t.code || t.id,
      title: t.title,
      status: t.status,
      priority: t.priority,
      type: t.type,
      milestone: t.milestone || t.targetSprint || null,
      claimedBy: t.claimedBy || null,
      acDone: acList.filter((a) => a.checked).length,
      acTotal: acList.length
    };
  });
  return {
    projectId: targetProject.id,
    projectName: targetProject.name,
    total: ordered.length,
    showing: sliced.length,
    items: sliced
  };
}
async function handleSlimMcpToolCall(name, args, registry, rootDir) {
  if (name === "gripm_task") {
    const action = requireAction(name, args, ["list", "next", "get", "create", "update", "bulk_update", "archive"]);
    if (action === "next") return handleSlimTaskNext(args, registry);
    const map = {
      list: "gripm_list_tasks",
      get: "gripm_get_task",
      create: "gripm_create_task",
      update: "gripm_update_task",
      bulk_update: "gripm_bulk_update_tasks",
      archive: "gripm_archive_tasks"
    };
    return handleMcpTaskToolCall(map[action], args, registry);
  }
  if (name === "gripm_review") {
    const action = requireAction(name, args, [
      "evidence",
      "check_ac",
      "approve",
      "request_changes",
      "format_pr",
      "publish_pr",
      "import_github_issue"
    ]);
    if (action === "evidence") {
      return handleMcpEvidenceToolCall("gripm_get_task_evidence", args, registry);
    }
    if (action === "check_ac") {
      return handleMcpEvidenceToolCall("gripm_run_ac_check", args, registry);
    }
    if (action === "approve" || action === "request_changes") {
      return handleMcpEvidenceToolCall("gripm_review_task", { ...args, decision: action }, registry);
    }
    const ghMap = {
      format_pr: "gripm_format_pr_evidence",
      publish_pr: "gripm_publish_pr_evidence",
      import_github_issue: "gripm_import_github_issue"
    };
    return handleMcpGithubToolCall(ghMap[action], args, registry);
  }
  if (name === "gripm_context") {
    const action = requireAction(name, args, ["domain", "health", "stats", "projects"]);
    if (action === "domain") {
      return handleMcpContextToolCall("gripm_get_product_context", args, registry);
    }
    if (action === "health") {
      return handleMcpProjectHealthToolCall("gripm_get_repo_health", args, registry, rootDir);
    }
    if (action === "stats") {
      return handleMcpTaskToolCall("gripm_get_stats", args, registry);
    }
    return handleMcpTaskToolCall("gripm_list_projects", args, registry);
  }
  if (name === "gripm_release") {
    const action = requireAction(name, args, ["list", "sync", "export"]);
    if (action === "list") {
      return handleMcpProjectHealthToolCall("gripm_list_releases", args, registry, rootDir);
    }
    if (action === "sync") {
      return handleMcpTaskToolCall("gripm_sync_backlog", args, registry);
    }
    return handleMcpTaskToolCall("gripm_export_backlog", args, registry);
  }
  if (name === "gripm_retro") {
    const action = requireAction(name, args, ["list", "create"]);
    const classic = action === "list" ? "gripm_list_retros" : "gripm_create_retro";
    return handleMcpProjectHealthToolCall(classic, args, registry, rootDir);
  }
  throw new Error(`Unknown slim tool: ${name}`);
}

// scripts/mcpAppHandlers.ts
import fs26 from "node:fs";
import path31 from "node:path";
var GRIPM_BOARD_RESOURCE_URI = "ui://gripm/board.html";
var GRIPM_BOARD_MIME_TYPE = "text/html;profile=mcp-app";
var MAX_HTML_BYTES = 10 * 1024 * 1024;
var MAX_TOOL_PAYLOAD_BYTES = 1024 * 1024;
var SAFE_TOOL_PAYLOAD_BUDGET = 900 * 1024;
var MCP_APP_TOOL_NAMES = /* @__PURE__ */ new Set([
  "gripm_open_board",
  "gripm_app_list_tasks",
  "gripm_app_get_task",
  "gripm_app_update_task",
  "gripm_app_get_evidence",
  "gripm_app_review_task"
]);
function isMcpAppTool(name) {
  return MCP_APP_TOOL_NAMES.has(name);
}
function listMcpResources() {
  return [
    {
      uri: GRIPM_BOARD_RESOURCE_URI,
      name: "Gripm Mini-Board",
      description: "Interactive Gripm Mini-Board for Antigravity Side Pane (aux_pane) and Sidebar (global).",
      mimeType: GRIPM_BOARD_MIME_TYPE,
      _meta: {
        ui: {
          prefersBorder: false
        }
      }
    }
  ];
}
function readMcpAppBoardHtml(rootDir) {
  const envOverride = process.env.GRIPM_MCP_APP_HTML;
  const htmlPath = envOverride && envOverride.trim() ? path31.resolve(envOverride.trim()) : path31.join(rootDir, "dist", "mcp-app", "board.html");
  if (!fs26.existsSync(htmlPath)) {
    throw new Error(
      `MCP App bundle not found at ${htmlPath}. Run "npm run build:mcp-app" to generate dist/mcp-app/board.html.`
    );
  }
  const html = fs26.readFileSync(htmlPath, "utf8");
  if (!html.trim()) {
    throw new Error(`MCP App bundle at ${htmlPath} is empty.`);
  }
  const byteSize = Buffer.byteLength(html, "utf8");
  if (byteSize >= MAX_HTML_BYTES) {
    throw new Error(
      `MCP App bundle exceeds 10 MiB limit (${byteSize} bytes >= ${MAX_HTML_BYTES} bytes).`
    );
  }
  return html;
}
function readMcpResource(uri, rootDir) {
  if (uri !== GRIPM_BOARD_RESOURCE_URI) {
    const err = new Error(`Unknown MCP resource URI: ${uri}`);
    err.code = -32602;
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
function summarizeTask(t) {
  const acList = t.acceptanceCriteriaList || t.acceptanceCriteria || [];
  const acDone = acList.filter((ac) => Boolean(ac?.checked)).length;
  const sprintVal = t.sprint || t.targetSprint || t.milestone;
  return {
    id: String(t.code || t.id),
    title: String(t.title || ""),
    status: String(t.status || "draft"),
    priority: String(t.priority || "medium"),
    type: t.type ? String(t.type) : void 0,
    sprint: sprintVal ? String(sprintVal) : void 0,
    milestone: t.milestone || t.targetSprint ? String(t.milestone || t.targetSprint) : void 0,
    acDone,
    acTotal: acList.length
  };
}
function formatTaskDetail(t) {
  const acList = t.acceptanceCriteriaList || t.acceptanceCriteria || [];
  const summary = summarizeTask(t);
  return {
    ...summary,
    description: String(t.description || ""),
    implementationPlan: String(t.implementationPlan || ""),
    labels: Array.isArray(t.labels) ? t.labels.map(String) : [],
    claimedBy: typeof t.claimedBy === "string" && t.claimedBy.trim() ? t.claimedBy.trim() : void 0,
    reviewFeedback: Array.isArray(t.reviewFeedback) ? t.reviewFeedback : [],
    acceptanceCriteria: acList.map((ac, idx) => ({
      index: ac?.index || idx + 1,
      text: String(ac?.text || ac?.title || ""),
      checked: Boolean(ac?.checked)
    }))
  };
}
function fitBoardPayloadWithinBudget(payload) {
  const serialized = JSON.stringify(payload);
  if (Buffer.byteLength(serialized, "utf8") <= SAFE_TOOL_PAYLOAD_BUDGET) {
    return payload;
  }
  const tasks = Array.isArray(payload.tasks) ? [...payload.tasks] : [];
  let truncated = false;
  while (tasks.length > 0 && Buffer.byteLength(JSON.stringify({ ...payload, tasks, truncated: true }), "utf8") > SAFE_TOOL_PAYLOAD_BUDGET) {
    tasks.pop();
    truncated = true;
  }
  return { ...payload, tasks, truncated };
}
function fitDetailPayloadWithinBudget(detail) {
  if (Buffer.byteLength(JSON.stringify(detail), "utf8") <= SAFE_TOOL_PAYLOAD_BUDGET) {
    return detail;
  }
  const trimmed = { ...detail };
  if (typeof trimmed.description === "string" && trimmed.description.length > 4e3) {
    trimmed.description = trimmed.description.slice(0, 4e3) + "\n... [truncated]";
  }
  if (typeof trimmed.implementationPlan === "string" && trimmed.implementationPlan.length > 4e3) {
    trimmed.implementationPlan = trimmed.implementationPlan.slice(0, 4e3) + "\n... [truncated]";
  }
  return trimmed;
}
function resolveCandidateProjects3(registry, args) {
  if (args.repoPath !== void 0) {
    const resolved = resolveTargetProject(registry, args);
    return resolved ? [resolved] : [];
  }
  if (args.projectId) {
    return registry.projects.filter((p) => p.id === args.projectId);
  }
  return [
    registry.projects.find((p) => p.id === registry.activeProjectId),
    ...registry.projects.filter((p) => p.id !== registry.activeProjectId)
  ].filter(Boolean);
}
function collectSelectableProjects(registry, targetProject) {
  const seen = /* @__PURE__ */ new Set();
  const list = [];
  const candidates = [targetProject, ...registry.projects || []];
  for (const proj of candidates) {
    if (!proj || !proj.id || seen.has(proj.id)) continue;
    const isTarget = proj.id === targetProject.id;
    const hasBacklog = Boolean(proj.repoPath && hasGripmBacklog(proj.repoPath).hasBacklog);
    if (!isTarget && !hasBacklog) continue;
    seen.add(proj.id);
    list.push({
      id: proj.id,
      name: proj.name || proj.id,
      repoPath: proj.repoPath || ""
    });
  }
  return list;
}
function buildBoardListPayload(targetProject, args, registry) {
  const openOnly = args.openOnly !== void 0 ? Boolean(args.openOnly) : false;
  const tasks = BacklogService.listTasks(targetProject, {
    openOnly: args.status ? false : openOnly,
    status: args.status,
    priority: args.priority,
    search: args.search,
    includeDeleted: false
  });
  const stats = BacklogService.getStats(targetProject);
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
async function handleMcpAppToolCall(name, args, registry) {
  if (name === "gripm_open_board" || name === "gripm_app_list_tasks") {
    const targetProject = resolveTargetProject(registry, args);
    if (!targetProject) {
      throw new Error("No registered projects found in gripm.");
    }
    const structuredContent = buildBoardListPayload(targetProject, args, registry);
    const contentText = `Gripm Mini-Board for ${targetProject.name}: ${structuredContent.stats.open} open / ${structuredContent.stats.total} total tasks (${structuredContent.tasks.length} shown).`;
    return {
      __mcpAppResult: true,
      contentText,
      structuredContent
    };
  }
  if (name === "gripm_app_get_task") {
    if (!args.taskId || typeof args.taskId !== "string" || !args.taskId.trim()) {
      throw new Error("[MCP Validation] Parameter 'taskId' is required and must be a non-empty string.");
    }
    const cleanId = String(args.taskId).toLowerCase();
    const candidateProjects = resolveCandidateProjects3(registry, args);
    for (const project of candidateProjects) {
      try {
        const res = BacklogService.getTask(project, cleanId);
        if (res.found && res.task) {
          const detail = fitDetailPayloadWithinBudget(formatTaskDetail(res.task));
          return {
            __mcpAppResult: true,
            contentText: JSON.stringify(detail),
            structuredContent: detail
          };
        }
      } catch {
      }
    }
    throw new Error(`Task ${args.taskId} not found.`);
  }
  if (name === "gripm_app_update_task") {
    if (!args.taskId || typeof args.taskId !== "string" || !args.taskId.trim()) {
      throw new Error("[MCP Validation] Parameter 'taskId' is required and must be a non-empty string.");
    }
    if (args.toggleAcIndex !== void 0) {
      if (typeof args.toggleAcIndex !== "number" || !Number.isInteger(args.toggleAcIndex) || args.toggleAcIndex < 1) {
        throw new Error(
          `[MCP Validation] Invalid parameter 'toggleAcIndex': must be a positive integer, received '${args.toggleAcIndex}'.`
        );
      }
    }
    const candidateProjects = resolveCandidateProjects3(registry, args);
    for (const project of candidateProjects) {
      try {
        const res = BacklogService.updateTask(project, args.taskId, args, {
          force: args.force,
          verifyCommand: args.verifyCommand
        });
        if (res.ok) {
          const refreshed = BacklogService.getTask(project, String(args.taskId).toLowerCase());
          const detail = refreshed.found && refreshed.task ? fitDetailPayloadWithinBudget(formatTaskDetail(refreshed.task)) : { id: args.taskId, ok: true };
          return {
            __mcpAppResult: true,
            contentText: JSON.stringify(detail),
            structuredContent: detail
          };
        }
      } catch (err) {
        if (err.message && err.message.includes("[MCP Gatekeeper")) {
          throw err;
        }
        if (err.message && (err.message.includes("not found") || err.message.includes("no encontrada"))) {
          continue;
        }
        throw err;
      }
    }
    throw new Error(`Task ${args.taskId} not found to update.`);
  }
  if (name === "gripm_app_get_evidence") {
    if (!args.taskId || typeof args.taskId !== "string" || !args.taskId.trim()) {
      throw new Error("[MCP Validation] Parameter 'taskId' is required and must be a non-empty string.");
    }
    const taskId = args.taskId.trim();
    const candidateProjects = resolveCandidateProjects3(registry, args);
    let targetProject = candidateProjects[0] || resolveTargetProject(registry, args);
    let claimedBy = null;
    for (const project of candidateProjects) {
      try {
        const lookup = BacklogService.getTask(project, taskId.toLowerCase());
        if (lookup?.found && lookup.task) {
          targetProject = project;
          if (typeof lookup.task.claimedBy === "string" && lookup.task.claimedBy.trim()) {
            claimedBy = lookup.task.claimedBy.trim();
          }
          break;
        }
      } catch {
      }
    }
    const repoPath = args.repoPath ? path31.resolve(args.repoPath) : targetProject?.repoPath ? path31.resolve(targetProject.repoPath) : path31.resolve(process.cwd());
    const full = getTaskEvidence(repoPath, taskId, claimedBy);
    const gatesSummary = Object.fromEntries(
      Object.entries(full.gates || {}).map(([gateName, run]) => [
        gateName,
        run ? {
          gate: run.gate,
          status: run.status,
          summary: run.summary,
          ranAt: run.ranAt,
          durationMs: run.durationMs
        } : null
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
  if (name === "gripm_app_review_task") {
    if (!args.taskId || typeof args.taskId !== "string" || !args.taskId.trim()) {
      throw new Error("[MCP Validation] Parameter 'taskId' is required and must be a non-empty string.");
    }
    const taskId = args.taskId.trim();
    const candidateProjects = resolveCandidateProjects3(registry, args);
    for (const project of candidateProjects) {
      try {
        const res = submitTaskReview(project, taskId, {
          decision: args.decision,
          comment: args.comment,
          reviewer: args.reviewer,
          failedAcIndices: args.failedAcIndices,
          force: args.force
        });
        const refreshed = BacklogService.getTask(project, taskId.toLowerCase());
        const detail = refreshed.found && refreshed.task ? fitDetailPayloadWithinBudget(formatTaskDetail(refreshed.task)) : { id: taskId, ok: true };
        const structuredContent = {
          ...detail,
          reviewEntry: res.entry,
          ...res.warning ? { warning: res.warning } : {}
        };
        return {
          __mcpAppResult: true,
          contentText: JSON.stringify(structuredContent),
          structuredContent
        };
      } catch (err) {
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

// scripts/mcp-server.ts
var __filename5 = fileURLToPath4(import.meta.url);
var __dirname4 = path32.dirname(__filename5);
var ROOT_DIR = path32.resolve(__dirname4, "..");
var currentVersion = "0.5.0";
try {
  const pkg = JSON.parse(fs27.readFileSync(path32.join(ROOT_DIR, "package.json"), "utf8"));
  if (pkg.version) currentVersion = pkg.version;
} catch {
}
var cliArgs = process.argv.slice(2);
var isHelp = cliArgs.some((a) => ["--help", "-h", "--h", "-help"].includes(a)) || cliArgs[0] === "help";
if (isHelp) {
  console.log(`
  gripm-mcp - Model Context Protocol (MCP) server for AI agents

  Usage:
    gripm mcp [options]
    gripm-mcp [options]

  Description:
    Starts the Gripm MCP server over stdio (JSON-RPC 2.0).
    Defaults to slim mode (6 high-level tools) while retaining full runtime
    backwards compatibility for all 27 classic tool names.

  Options:
    --tools <slim|full>   Tool catalog in tools/list (default: slim; or GRIPM_MCP_TOOLS=full)
    --repo, -r <path>     Target repository root (default: current directory)
    --version, -v         Show installed version
    --help, -h            Show this help
`);
  process.exit(0);
}
if (cliArgs.includes("--version") || cliArgs.includes("-v")) {
  console.log(currentVersion);
  process.exit(0);
}
try {
  const cached = getCachedUpdateInfo(currentVersion);
  if (cached && cached.hasUpdate) {
    process.stderr.write("\n" + formatUpdateBanner(currentVersion, cached.latestVersion) + "\n\n");
  }
  checkForUpdates(currentVersion).then((res) => {
    const isNewerThanCached = cached?.latestVersion && semverGreaterThan(res.latestVersion, cached.latestVersion);
    if (res.hasUpdate && (!cached?.hasUpdate || isNewerThanCached)) {
      process.stderr.write("\n" + formatUpdateBanner(currentVersion, res.latestVersion) + "\n\n");
    }
  }).catch(() => {
  });
} catch {
}
function getRegistry2(explicitRepoPath) {
  return resolveWorkspaceRegistry({
    rootDir: ROOT_DIR,
    argv: process.argv.slice(2),
    mcpRoots: cachedMcpRoots,
    explicitRepoPath
  });
}
var clientSupportsRoots = false;
var cachedMcpRoots = [];
var rootsFetched = false;
var rootsFetchPromise = null;
var serverRequestSeq = 0;
var pendingClientRequests = /* @__PURE__ */ new Map();
function sendClientRequest(method, params = {}, timeoutMs = 1500) {
  const reqId = `gripm-srv-${++serverRequestSeq}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingClientRequests.delete(reqId);
      reject(new Error(`Timeout waiting for client response to ${method}`));
    }, timeoutMs);
    if (typeof timer.unref === "function") {
      timer.unref();
    }
    pendingClientRequests.set(reqId, { resolve, reject, timer });
    sendJsonRpc({
      jsonrpc: "2.0",
      id: reqId,
      method,
      params
    });
  });
}
function requestMcpRoots() {
  if (!clientSupportsRoots) {
    rootsFetched = true;
    return Promise.resolve();
  }
  const p = sendClientRequest("roots/list", {}, 1500).then((result) => {
    if (result && Array.isArray(result.roots)) {
      cachedMcpRoots = result.roots;
    }
    rootsFetched = true;
  }).catch(() => {
    rootsFetched = true;
  }).finally(() => {
    if (rootsFetchPromise === p) {
      rootsFetchPromise = null;
    }
  });
  rootsFetchPromise = p;
  return p;
}
async function ensureMcpRoots() {
  if (!clientSupportsRoots || rootsFetched) return;
  if (rootsFetchPromise) {
    await rootsFetchPromise;
    return;
  }
  await requestMcpRoots();
}
function resolveMcpToolsMode(argv) {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--tools" && argv[i + 1]) {
      return argv[i + 1].trim().toLowerCase() === "full" ? "full" : "slim";
    }
    if (argv[i].startsWith("--tools=")) {
      return argv[i].slice("--tools=".length).trim().toLowerCase() === "full" ? "full" : "slim";
    }
  }
  return String(process.env.GRIPM_MCP_TOOLS || "").trim().toLowerCase() === "full" ? "full" : "slim";
}
var TOOLS_MODE = resolveMcpToolsMode(cliArgs);
var TOOLS = TOOLS_MODE === "full" ? CANONICAL_TOOLS : SLIM_SERVER_TOOLS;
async function handleToolCall(rawName, args) {
  await ensureMcpRoots();
  const explicitRepoPath = typeof args?.repoPath === "string" ? args.repoPath : void 0;
  const registry = getRegistry2(explicitRepoPath);
  const name = rawName;
  if (isSlimMcpTool(name)) {
    return handleSlimMcpToolCall(name, args, registry, ROOT_DIR);
  }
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
  if (isMcpTaskTool(name)) {
    return handleMcpTaskToolCall(name, args, registry);
  }
  if (isMcpProjectHealthTool(name)) {
    return handleMcpProjectHealthToolCall(name, args, registry, ROOT_DIR);
  }
  throw new Error(`Herramienta desconocida: ${name}`);
}
try {
  getRegistry2();
} catch (startupErr) {
  console.error(startupErr.message);
  process.exit(1);
}
var rl = readline.createInterface({
  input: process.stdin,
  terminal: false
});
var handleExit = () => {
  try {
    rl.close();
  } catch {
  }
  process.exit(0);
};
process.stdin.on("close", handleExit);
process.stdin.on("end", handleExit);
process.on("SIGINT", handleExit);
process.on("SIGTERM", handleExit);
function sendJsonRpc(response) {
  process.stdout.write(JSON.stringify(response) + "\n");
}
rl.on("line", async (line) => {
  if (!line.trim()) return;
  try {
    const request = JSON.parse(line);
    const { id, method, params } = request;
    if (id !== void 0 && !method) {
      const pending = pendingClientRequests.get(id);
      if (pending) {
        clearTimeout(pending.timer);
        pendingClientRequests.delete(id);
        if (request.error) {
          pending.reject(new Error(request.error.message || "Client request error"));
        } else {
          pending.resolve(request.result);
        }
      }
      return;
    }
    if (method === "initialize") {
      clientSupportsRoots = Boolean(params?.capabilities?.roots);
      cachedMcpRoots = [];
      rootsFetched = !clientSupportsRoots;
      rootsFetchPromise = null;
      sendJsonRpc({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: {
            tools: {},
            resources: {}
          },
          serverInfo: {
            name: "gripm-mcp",
            version: "1.0.0"
          }
        }
      });
      return;
    }
    if (method === "notifications/initialized") {
      if (clientSupportsRoots && !rootsFetchPromise) {
        requestMcpRoots().catch(() => {
        });
      }
      return;
    }
    if (method === "notifications/roots/list_changed") {
      if (clientSupportsRoots) {
        rootsFetched = false;
        requestMcpRoots().catch(() => {
        });
      }
      return;
    }
    if (method === "resources/list") {
      sendJsonRpc({
        jsonrpc: "2.0",
        id,
        result: {
          resources: listMcpResources()
        }
      });
      return;
    }
    if (method === "resources/read") {
      const uri = params?.uri;
      if (!uri || typeof uri !== "string") {
        sendJsonRpc({
          jsonrpc: "2.0",
          id,
          error: {
            code: -32602,
            message: "Missing or invalid resource uri"
          }
        });
        return;
      }
      try {
        const res = readMcpResource(uri, ROOT_DIR);
        sendJsonRpc({
          jsonrpc: "2.0",
          id,
          result: res
        });
      } catch (resErr) {
        sendJsonRpc({
          jsonrpc: "2.0",
          id,
          error: {
            code: resErr?.code || -32603,
            message: resErr?.message || `Failed to read resource: ${uri}`
          }
        });
      }
      return;
    }
    if (method === "tools/list") {
      sendJsonRpc({
        jsonrpc: "2.0",
        id,
        result: {
          tools: TOOLS
        }
      });
      return;
    }
    if (method === "tools/call") {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};
      try {
        const result = await handleToolCall(toolName, toolArgs);
        if (result && typeof result === "object" && "__mcpAppResult" in result && result.__mcpAppResult && "contentText" in result) {
          sendJsonRpc({
            jsonrpc: "2.0",
            id,
            result: {
              content: [
                {
                  type: "text",
                  text: String(result.contentText)
                }
              ],
              structuredContent: "structuredContent" in result ? result.structuredContent : void 0
            }
          });
        } else {
          sendJsonRpc({
            jsonrpc: "2.0",
            id,
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(result, null, 2)
                }
              ]
            }
          });
        }
      } catch (toolErr) {
        sendJsonRpc({
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [
              {
                type: "text",
                text: `Error ejecutando ${toolName}: ${toolErr.message}`
              }
            ]
          }
        });
      }
      return;
    }
    if (id !== void 0) {
      sendJsonRpc({
        jsonrpc: "2.0",
        id,
        error: {
          code: -32601,
          message: `M\xE9todo desconocido: ${method}`
        }
      });
    }
  } catch (parseErr) {
    sendJsonRpc({
      jsonrpc: "2.0",
      id: null,
      error: {
        code: -32700,
        message: "Parse error: invalid JSON"
      }
    });
  }
});
