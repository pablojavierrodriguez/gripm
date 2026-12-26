import type {
  AcCheckRunResult,
  EvidenceGateName,
  EvidenceGateRun,
  TaskEvidencePayload
} from '../types/evidence';
import type { ProductContextPayload } from '../types/productContext';
import type { AcceptanceCriterion } from '../types';

/**
 * DEV-406 - Rich interactive fixtures for the public sandbox (gripm.vercel.app).
 * Demonstrates the flagship Gripm flow:
 *   Agent -> Verifiable Evidence (diff + gate-qa pass + audit-ux catching mobile bug)
 *   -> Product Context (DOMAIN.md / Invariants / ADRs) -> Human Approval -> Release
 */

const DEMO_DIFF_CSV = [
  'diff --git a/src/importers/csvDelimiter.ts b/src/importers/csvDelimiter.ts',
  'index 4a12c8e..9f81b3d 100644',
  '--- a/src/importers/csvDelimiter.ts',
  '+++ b/src/importers/csvDelimiter.ts',
  '@@ -12,7 +12,15 @@ export function detectCsvDelimiter(headerLine: string): string {',
  '-  return ",";',
  '+  const candidates = [",", ";", "\\t"] as const;',
  '+  let best: string = ",";',
  '+  let bestCount = 0;',
  '+  for (const sep of candidates) {',
  '+    const count = headerLine.split(sep).length - 1;',
  '+    if (count > bestCount) {',
  '+      best = sep;',
  '+      bestCount = count;',
  '+    }',
  '+  }',
  '+  return best;',
  ' }',
  'diff --git a/src/components/CsvImportBar.tsx b/src/components/CsvImportBar.tsx',
  'index 8c2210a..1d994ef 100644',
  '--- a/src/components/CsvImportBar.tsx',
  '+++ b/src/components/CsvImportBar.tsx',
  '@@ -41,4 +41,6 @@ export function CsvImportBar({ onConfirm }: Props) {',
  '-  return <button onClick={onConfirm}>Import CSV</button>;',
  '+  return (',
  `+    <button className="${'h'}-8 px-2 text-xs" onClick={onConfirm}>Import CSV</button>`,
  '+  );',
  ' }'
].join('\n');

export function buildSandboxEvidenceMap(): Record<string, TaskEvidencePayload> {
  const now = '2026-12-14T04:00:00.000Z';
  return {
    'DEMO-003': {
      taskId: 'DEMO-003',
      repoPath: '/workspace/demo-app',
      claimedBy: 'antigravity:agent-csv-fixer',
      git: {
        available: true,
        branch: 'feat/demo-003-csv-delimiter',
        worktreePath: '/workspace/demo-app-demo-003',
        isLinkedWorktree: true,
        worktrees: [
          { path: '/workspace/demo-app', branch: 'dev', head: '4a12c8e', isCurrent: false },
          { path: '/workspace/demo-app-demo-003', branch: 'feat/demo-003-csv-delimiter', head: '9f81b3d', isCurrent: true }
        ],
        files: [
          { path: 'src/importers/csvDelimiter.ts', status: 'modified', insertions: 14, deletions: 1 },
          { path: 'src/components/CsvImportBar.tsx', status: 'modified', insertions: 3, deletions: 1 },
          { path: 'scripts/test-csv-parser.js', status: 'added', insertions: 48, deletions: 0 }
        ],
        totalFiles: 3,
        insertions: 65,
        deletions: 2,
        diffSnippet: DEMO_DIFF_CSV,
        truncated: false
      },
      gates: {
        verifyCommand: {
          gate: 'verifyCommand',
          status: 'pass',
          exitCode: 0,
          ranAt: now,
          durationMs: 412,
          command: 'npm test',
          summary: '14/14 CSV delimiter unit tests passed',
          structured: null,
          rawOutput: 'TAP version 13\n# tests 14\n# pass 14\n# fail 0\nok - detects semicolon, comma, and tab delimiters\n',
          truncated: false
        },
        'gate-qa': {
          gate: 'gate-qa',
          status: 'pass',
          exitCode: 0,
          ranAt: now,
          durationMs: 680,
          command: 'npx -y @gripm/playbook gate DEMO-003',
          summary: 'Typecheck, unit tests, and diff invariants passed',
          structured: null,
          rawOutput: '[gate-qa] tsc --noEmit: 0 errors\n[gate-qa] npm test: 14 passed\n[gate-qa] Diff scope verified (3 files)\n',
          truncated: false
        },
        'audit-ux': {
          gate: 'audit-ux',
          status: 'fail',
          exitCode: 1,
          ranAt: now,
          durationMs: 215,
          command: 'npx -y @gripm/playbook audit --json',
          summary: '1 mobile UX finding: UX-004 touch target < 44px in CsvImportBar.tsx:44',
          structured: {
            findings: [
              {
                rule: 'UX-004',
                severity: 'ERROR',
                file: 'src/components/CsvImportBar.tsx',
                line: 44,
                message: 'Interactive button uses h-8 (32px) - minimum mobile touch target is 44px (min-h-[44px]).'
              }
            ]
          },
          rawOutput: '[ERROR] UX-004 src/components/CsvImportBar.tsx:44\n  Interactive button uses h-8 (32px). Minimum mobile tap target is 44x44px (use min-h-[44px]).\n',
          truncated: false
        },
        'check-loc': {
          gate: 'check-loc',
          status: 'pass',
          exitCode: 0,
          ranAt: now,
          durationMs: 95,
          command: 'npx -y @gripm/playbook check-loc --json',
          summary: 'All 3 modified files under 500 LOC budget',
          structured: { maxLoc: 142, violations: 0 },
          rawOutput: '[check-loc] 3 files checked - max 142 LOC (budget: 500 warning / 1000 critical).\n',
          truncated: false
        }
      },
      acChecks: {
        1: {
          acIndex: 1,
          check: { kind: 'test', target: 'scripts/test-csv-parser.js', raw: 'test:scripts/test-csv-parser.js' },
          status: 'pass',
          exitCode: 0,
          ranAt: now,
          durationMs: 185,
          command: 'node scripts/test-csv-parser.js',
          summary: 'Passed: detects comma, semicolon, and tab headers',
          rawOutput: 'ok 1 - detects comma delimiter\nok 2 - detects semicolon delimiter\nok 3 - detects tab delimiter\n',
          truncated: false
        },
        4: {
          acIndex: 4,
          check: { kind: 'rule', target: 'UX-004', raw: 'rule:UX-004' },
          status: 'fail',
          exitCode: 1,
          ranAt: now,
          durationMs: 140,
          command: 'npx -y @gripm/playbook audit --rule UX-004',
          summary: 'Failed: CsvImportBar.tsx:44 button height is 32px (< 44px)',
          rawOutput: '[ERROR] UX-004 src/components/CsvImportBar.tsx:44 - button height h-8 < 44px\n',
          truncated: false
        }
      },
      cacheUpdatedAt: now,
      collectedAt: now
    },
    'DEMO-004': {
      taskId: 'DEMO-004',
      repoPath: '/workspace/demo-app',
      claimedBy: 'antigravity:agent-web-push',
      git: {
        available: true,
        branch: 'feat/demo-004-web-push',
        worktreePath: '/workspace/demo-app',
        isLinkedWorktree: false,
        worktrees: [{ path: '/workspace/demo-app', branch: 'feat/demo-004-web-push', head: '7b3e112', isCurrent: true }],
        files: [
          { path: 'src/notifications/pushClient.ts', status: 'added', insertions: 84, deletions: 0 },
          { path: 'public/sw-push.js', status: 'added', insertions: 36, deletions: 0 }
        ],
        totalFiles: 2,
        insertions: 120,
        deletions: 0,
        diffSnippet: 'diff --git a/src/notifications/pushClient.ts b/src/notifications/pushClient.ts\n+export async function subscribeWebPush() { /* verified */ }\n',
        truncated: false
      },
      gates: {
        'gate-qa': {
          gate: 'gate-qa',
          status: 'pass',
          exitCode: 0,
          ranAt: now,
          durationMs: 520,
          command: 'npx -y @gripm/playbook gate DEMO-004',
          summary: 'Certified ready for Release packaging',
          structured: null,
          rawOutput: '[gate-qa] All checks passed. Task certified -> ready.\n',
          truncated: false
        },
        'audit-ux': {
          gate: 'audit-ux',
          status: 'pass',
          exitCode: 0,
          ranAt: now,
          durationMs: 190,
          command: 'npx -y @gripm/playbook audit --json',
          summary: '0 UX violations',
          structured: { findings: [] },
          rawOutput: '[audit-ux] 0 errors, 0 warnings.\n',
          truncated: false
        },
        'check-loc': {
          gate: 'check-loc',
          status: 'pass',
          exitCode: 0,
          ranAt: now,
          durationMs: 88,
          command: 'npx -y @gripm/playbook check-loc --json',
          summary: '0 LOC violations',
          structured: { maxLoc: 84, violations: 0 },
          rawOutput: '[check-loc] All files under 500 LOC.\n',
          truncated: false
        }
      },
      cacheUpdatedAt: now,
      collectedAt: now
    }
  };
}

export function buildSandboxGateRun(
  gate: EvidenceGateName,
  verifyCommand?: string
): EvidenceGateRun {
  const ranAt = new Date().toISOString();
  if (gate === 'audit-ux') {
    return {
      gate,
      status: 'pass',
      exitCode: 0,
      ranAt,
      durationMs: 174,
      command: 'npx -y @gripm/playbook audit --json',
      summary: 'Sandbox re-run: 0 UX errors after fixing min-h-[44px]',
      structured: { findings: [] },
      rawOutput: '[audit-ux] Re-checked CsvImportBar.tsx - 0 errors, 0 warnings.\n',
      truncated: false
    };
  }
  if (gate === 'check-loc') {
    return {
      gate,
      status: 'pass',
      exitCode: 0,
      ranAt,
      durationMs: 82,
      command: 'npx -y @gripm/playbook check-loc --json',
      summary: 'All modified files under 500 LOC budget',
      structured: { violations: 0 },
      rawOutput: '[check-loc] 0 violations.\n',
      truncated: false
    };
  }
  if (gate === 'gate-qa') {
    return {
      gate,
      status: 'pass',
      exitCode: 0,
      ranAt,
      durationMs: 590,
      command: 'npx -y @gripm/playbook gate',
      summary: 'Typecheck, tests, and diff gates passed',
      structured: null,
      rawOutput: '[gate-qa] Verification pyramid green (exit 0).\n',
      truncated: false
    };
  }
  return {
    gate: 'verifyCommand',
    status: 'pass',
    exitCode: 0,
    ranAt,
    durationMs: 320,
    command: verifyCommand || 'npm test',
    summary: `Sandbox simulation: '${verifyCommand || 'npm test'}' exited 0`,
    structured: null,
    rawOutput: `$ ${verifyCommand || 'npm test'}\nPASS - all assertions green (exit 0)\n`,
    truncated: false
  };
}

export function buildSandboxAcCheckRun(
  acIndex: number,
  check: { kind: 'script' | 'rule' | 'gate' | 'test'; target: string; raw: string }
): AcCheckRunResult {
  return {
    acIndex,
    check,
    status: 'pass',
    exitCode: 0,
    ranAt: new Date().toISOString(),
    durationMs: 145,
    command: check.raw || `${check.kind}:${check.target}`,
    summary: `Sandbox check passed (${check.kind}:${check.target || 'default'})`,
    rawOutput: `[ac-check] ${check.raw || check.target} -> exit 0 (verified in sandbox)\n`,
    truncated: false
  };
}

export function buildSandboxProductContext(): ProductContextPayload {
  const now = '2026-12-14T04:00:00.000Z';
  const domainContent = [
    '# Domain Glossary - Demo App (Verified Delivery)',
    '',
    'Canonical business vocabulary shared by Tech Leads and AI agents via MCP (`gripm_get_product_context`).',
    '',
    '## Core Concepts',
    '',
    '| Term | Canonical Meaning | Avoid |',
    '| :--- | :--- | :--- |',
    '| **Ready** | Verified deliverable certified by QA gates; waiting for Release packaging. | Done, deployed |',
    '| **Done** | Verified deliverable physically deployed in production. | Merged, finished |',
    '| **Evidence** | Reproducible gate output (`gate-qa`, `audit-ux`, `check-loc`) + git diff snapshot. | Agent self-claim |',
    '',
    '## Non-Negotiable Invariants',
    '',
    '- **INV-01:** Agents ship to `ready`; humans ship to `done` via Release.',
    '- **INV-02:** Every mobile interactive button enforces a minimum 44x44px tap target (`UX-004`).'
  ].join('\n');

  const invContent = [
    '# Domain Invariants - CSV Ingestion & Delivery',
    '',
    '- **CSV-01:** Never silently accept an empty parse result when the delimiter does not match the header.',
    '- **DEL-01:** No task transitions to `done` outside a sealed Release.',
    '- **UX-004:** All mobile controls maintain >= 44x44px hit targets.'
  ].join('\n');

  const adr1Content = [
    '# ADR-0001 - Markdown Tasks in Git as Single Source of Truth',
    '',
    '**Status:** Accepted',
    '',
    '## Decision',
    'Store tasks as individual Markdown files under `backlog/tasks/` so code, specs, and worktrees stay branch-isolated without merge conflicts.'
  ].join('\n');

  const adr2Content = [
    '# ADR-0002 - Deterministic Gates over Advisory Prose',
    '',
    '**Status:** Accepted',
    '',
    '## Decision',
    'Surface real exit codes from `gate-qa`, `audit-ux`, and `check-loc` directly on every `review` card so Tech Leads approve based on evidence, not prose.'
  ].join('\n');

  return {
    repoPath: '/workspace/demo-app',
    projectName: 'Proyecto Demo (Tour)',
    domain: {
      id: 'domain:DOMAIN.md',
      kind: 'domain',
      title: 'Domain Glossary - Demo App (Verified Delivery)',
      relativePath: 'DOMAIN.md',
      summary: 'Canonical business vocabulary shared by Tech Leads and AI agents via MCP.',
      headings: ['Core Concepts', 'Non-Negotiable Invariants'],
      lineCount: domainContent.split('\n').length,
      updatedAt: now,
      truncated: false,
      content: domainContent
    },
    invariants: [
      {
        id: 'invariant:.agents/rules/domain-invariants.md',
        kind: 'invariant',
        title: 'Domain Invariants - CSV Ingestion & Delivery',
        relativePath: '.agents/rules/domain-invariants.md',
        summary: 'CSV-01, DEL-01, and UX-004 non-negotiable invariants.',
        headings: [],
        lineCount: invContent.split('\n').length,
        updatedAt: now,
        truncated: false,
        content: invContent
      }
    ],
    adrs: [
      {
        id: 'adr:docs/adr/0001-local-first-markdown.md',
        kind: 'adr',
        title: 'ADR-0001 - Markdown Tasks in Git as Single Source of Truth',
        relativePath: 'docs/adr/0001-local-first-markdown.md',
        summary: 'Store tasks as individual Markdown files under backlog/tasks/.',
        headings: ['Decision'],
        status: 'Accepted',
        lineCount: adr1Content.split('\n').length,
        updatedAt: now,
        truncated: false,
        content: adr1Content
      },
      {
        id: 'adr:docs/adr/0002-deterministic-gates.md',
        kind: 'adr',
        title: 'ADR-0002 - Deterministic Gates over Advisory Prose',
        relativePath: 'docs/adr/0002-deterministic-gates.md',
        summary: 'Surface real exit codes from gate-qa, audit-ux, and check-loc on review cards.',
        headings: ['Decision'],
        status: 'Accepted',
        lineCount: adr2Content.split('\n').length,
        updatedAt: now,
        truncated: false,
        content: adr2Content
      }
    ],
    counts: {
      hasDomain: true,
      invariants: 1,
      adrs: 2,
      total: 4
    },
    collectedAt: now
  };
}

export function buildSandboxPrMarkdown(
  task: { code?: string; id: string; title: string; status: string; claimedBy?: string; acceptanceCriteriaList?: AcceptanceCriterion[] },
  evidence: TaskEvidencePayload
): string {
  const code = task.code || task.id;
  const lines = [
    `## Gripm Verification Evidence - ${code}`,
    '',
    `**Task:** ${task.title}`,
    `**Status:** \`${task.status}\` | **Agent / Owner:** \`${evidence.claimedBy || task.claimedBy || 'unassigned'}\` | **Branch:** \`${evidence.git.branch || 'n/a'}\``,
    ''
  ];
  const acs = task.acceptanceCriteriaList || [];
  if (acs.length > 0) {
    lines.push(`### Acceptance Criteria (${acs.filter((c) => c.checked).length}/${acs.length})`);
    for (const ac of acs) {
      const checkTag = ac.check?.raw ? ` \`[check: ${ac.check.raw}]\`` : '';
      lines.push(`- [${ac.checked ? 'x' : ' '}] ${ac.text}${checkTag}`);
    }
    lines.push('');
  }
  lines.push('### Verification Gates', '| Gate | Status | Exit | Summary |', '| :--- | :--- | :--- | :--- |');
  for (const gate of ['verifyCommand', 'gate-qa', 'audit-ux', 'check-loc'] as const) {
    const run = evidence.gates[gate];
    lines.push(
      `| \`${gate}\` | **${(run?.status || 'not run').toUpperCase()}** | ${run?.exitCode ?? '-'} | ${run?.summary || 'Not executed yet'} |`
    );
  }
  lines.push('', '_Generated locally by `@gripm/board` (sandbox preview)._');
  return lines.join('\n');
}
