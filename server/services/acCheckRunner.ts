/**
 * server/services/acCheckRunner.ts
 *
 * SEC-01 compliant execution engine for declarative Acceptance Criteria checks (DEV-403).
 * Invariant: Checks are NEVER executed automatically on list, read, save, or sync.
 * Execution happens exclusively on explicit invocation via runAcCheck().
 */

import fs from 'node:fs';
import path from 'node:path';
import type { ProjectMeta } from '../types.ts';
import type {
  AcCheckKind,
  AcCheckRunResult,
  AcCheckSpec,
  AcCheckStatus,
  TaskEvidencePayload
} from '../../src/types/evidence.ts';
import { validateVerifyCommand } from './backlog/gatekeeperSecurity.ts';
import { BacklogService } from './backlogService.ts';
import {
  MAX_RAW_OUTPUT_BYTES,
  assertSafeTaskId,
  getTaskEvidence,
  readCachedEvidence,
  resolvePlaybookScript,
  runEvidenceGate,
  spawnCommandBounded,
  tryParseJsonObject,
  writeCachedEvidence
} from './evidenceService.ts';

const AC_CHECK_TIMEOUT_MS = 20_000;
const ALLOWED_KINDS: readonly AcCheckKind[] = ['script', 'rule', 'gate', 'test'];
const ALLOWED_GATES = new Set(['check-loc', 'qa']);
const SHELL_METACHARS_RE = /[|&;`$()<>\n\r'"]/;
const WHITESPACE_RE = /\s/;
const SCRIPT_NAME_RE = /^[a-zA-Z0-9:_\-.]+$/;
const RULE_ID_RE = /^UX-\d{3}$/;
const TEST_PATH_RE = /^[a-zA-Z0-9_\-./]+\.(js|mjs|cjs|ts)$/;

export interface AcCheckValidationResult {
  valid: boolean;
  reason?: string;
  executable?: string;
  args?: string[];
  displayCommand?: string;
}

export interface RunAcCheckOptions {
  autoCheck?: boolean;
  timeoutMs?: number;
  disablePkgFallback?: boolean;
}

export interface RunAcCheckOutcome {
  run: AcCheckRunResult;
  evidence: TaskEvidencePayload;
  acChecked: boolean;
}

export class AcCheckValidationError extends Error {
  public readonly statusCode: number;
  public readonly valid = false;
  public readonly rejected: boolean;
  public readonly run?: AcCheckRunResult;

  constructor(
    message: string,
    statusCode = 400,
    options?: { rejected?: boolean; run?: AcCheckRunResult }
  ) {
    super(message);
    this.name = 'AcCheckValidationError';
    this.statusCode = statusCode;
    this.rejected = options?.rejected ?? false;
    this.run = options?.run;
  }
}

function capOutput(raw: string): { text: string; truncated: boolean } {
  if (!raw) return { text: '', truncated: false };
  if (Buffer.byteLength(raw, 'utf8') > MAX_RAW_OUTPUT_BYTES) {
    return {
      text: Buffer.from(raw, 'utf8').subarray(0, MAX_RAW_OUTPUT_BYTES).toString('utf8'),
      truncated: true
    };
  }
  return { text: raw, truncated: false };
}

function readPackageScripts(repoPath: string): Record<string, string> | null {
  const pkgPath = path.join(repoPath, 'package.json');
  if (!fs.existsSync(pkgPath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    if (parsed && typeof parsed.scripts === 'object' && parsed.scripts !== null) {
      return parsed.scripts as Record<string, string>;
    }
    return {};
  } catch {
    return null;
  }
}

/**
 * SEC-01 strict allowlist validation for declarative AC check references.
 * Never spawns any process.
 */
export function validateAcCheck(spec: AcCheckSpec | undefined | null, repoPath: string): AcCheckValidationResult {
  if (!spec || typeof spec !== 'object') {
    return { valid: false, reason: 'Missing declarative check specification.' };
  }

  if (!ALLOWED_KINDS.includes(spec.kind)) {
    return {
      valid: false,
      reason: `Unsupported check kind '${String(spec.kind)}'. Allowed: ${ALLOWED_KINDS.join(', ')}.`
    };
  }

  if (typeof spec.target !== 'string' || !spec.target.trim()) {
    return { valid: false, reason: 'Check target must be a non-empty string.' };
  }

  const target = spec.target.trim();

  if (SHELL_METACHARS_RE.test(target)) {
    return {
      valid: false,
      reason: 'Check target contains forbidden shell metacharacters.'
    };
  }

  if (WHITESPACE_RE.test(target)) {
    return {
      valid: false,
      reason: 'Check target must not contain whitespace.'
    };
  }

  if (target.includes('..')) {
    return {
      valid: false,
      reason: "Check target must not contain '..' path traversal sequences."
    };
  }

  if (path.isAbsolute(target) || target.startsWith('/') || target.startsWith('\\') || /^[a-zA-Z]:[/\\]/.test(target)) {
    return {
      valid: false,
      reason: 'Check target must not be an absolute path.'
    };
  }

  const resolvedRepo = path.resolve(repoPath);

  if (spec.kind === 'script') {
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
    const cmd = target === 'test' ? 'npm test' : `npm run ${target}`;
    const gatekeeper = validateVerifyCommand(cmd, resolvedRepo);
    if (!gatekeeper.valid) {
      return {
        valid: false,
        reason: gatekeeper.reason || `Script '${target}' rejected by SEC-01 validator.`
      };
    }
    const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const args = target === 'test' ? ['test'] : ['run', target];
    return { valid: true, executable: npmBin, args, displayCommand: cmd };
  }

  if (spec.kind === 'rule') {
    if (!RULE_ID_RE.test(target)) {
      return {
        valid: false,
        reason: `Invalid UX rule ID '${target}'. Expected uppercase format UX-NNN.`
      };
    }
    return { valid: true, displayCommand: `playbook audit-ux --json (rule:${target})` };
  }

  if (spec.kind === 'gate') {
    if (!ALLOWED_GATES.has(target)) {
      return {
        valid: false,
        reason: `Unsupported gate '${target}'. Allowed gates: check-loc, qa.`
      };
    }
    return {
      valid: true,
      displayCommand: target === 'check-loc' ? 'playbook check-loc --json' : 'playbook gate-qa'
    };
  }

  // kind === 'test'
  if (!TEST_PATH_RE.test(target)) {
    return {
      valid: false,
      reason: `Invalid relative test path '${target}'. Allowed extensions: .js, .mjs, .cjs, .ts.`
    };
  }

  const fullPath = path.resolve(resolvedRepo, target);
  const rel = path.relative(resolvedRepo, fullPath);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return {
      valid: false,
      reason: `Test path '${target}' escapes the repository root.`
    };
  }

  if (!fs.existsSync(fullPath)) {
    return {
      valid: false,
      reason: `Test file '${target}' does not exist in repository.`
    };
  }

  try {
    const stat = fs.statSync(fullPath);
    if (!stat.isFile()) {
      return {
        valid: false,
        reason: `Test path '${target}' is not a regular file.`
      };
    }
    const realRepo = fs.realpathSync(resolvedRepo);
    const realTarget = fs.realpathSync(fullPath);
    const realRel = path.relative(realRepo, realTarget);
    if (realRel.startsWith('..') || path.isAbsolute(realRel)) {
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

  const args = target.endsWith('.ts') ? ['--experimental-strip-types', target] : [target];
  return {
    valid: true,
    executable: process.execPath,
    args,
    displayCommand: `node ${args.join(' ')}`
  };
}

function extractUxFindings(structured: Record<string, unknown> | null): Array<Record<string, unknown>> {
  if (!structured) return [];
  const list = Array.isArray(structured.findings)
    ? structured.findings
    : Array.isArray(structured.items)
      ? structured.items
      : Array.isArray(structured.violations)
        ? structured.violations
        : [];
  return list.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
}

function matchesRuleId(finding: Record<string, unknown>, ruleId: string): boolean {
  const candidates = [finding.ruleId, finding.rule, finding.id, finding.code];
  return candidates.some((c) => typeof c === 'string' && c.trim().toUpperCase() === ruleId);
}

/**
 * Explicitly executes a validated declarative AC check and persists its result
 * under `.gripm/evidence/<TASK-ID>.json` (`acChecks[acIndex]`).
 */
export async function runAcCheck(
  project: ProjectMeta,
  taskId: string,
  acIndex: number,
  options: RunAcCheckOptions = {}
): Promise<RunAcCheckOutcome> {
  const safeId = assertSafeTaskId(taskId);
  if (!Number.isInteger(acIndex) || acIndex < 1) {
    throw new AcCheckValidationError(
      `Invalid acIndex '${String(acIndex)}'. Must be a positive 1-indexed integer.`,
      400
    );
  }
  if (!project.repoPath) {
    throw new AcCheckValidationError('Project has no repository path configured.', 400);
  }
  const resolvedRepo = path.resolve(project.repoPath);

  let task: any;
  try {
    const lookup = BacklogService.getTask(project, safeId);
    task = lookup?.found ? lookup.task : null;
  } catch {
    task = null;
  }
  if (!task) {
    throw new AcCheckValidationError(`Task '${safeId}' not found.`, 404);
  }

  const acList: Array<{ index: number; text: string; checked: boolean; check?: AcCheckSpec }> =
    task.acceptanceCriteriaList || task.acceptanceCriteria || [];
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
    const reason = validation.reason || 'Disallowed check specification.';
    const rejectedRun: AcCheckRunResult = {
      acIndex,
      check: ac.check,
      status: 'error',
      exitCode: null,
      ranAt: new Date().toISOString(),
      durationMs: 0,
      command: ac.check.raw || `${ac.check.kind}:${ac.check.target}`,
      summary: `[SEC-01] Check rejected: ${reason}`,
      rawOutput: '',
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
  const claimedBy = typeof task.claimedBy === 'string' && task.claimedBy.trim() ? task.claimedBy.trim() : null;
  const startedAt = Date.now();
  let run: AcCheckRunResult;

  if (ac.check.kind === 'gate') {
    const gateName = ac.check.target === 'check-loc' ? 'check-loc' : 'gate-qa';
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
  } else if (ac.check.kind === 'rule') {
    const scriptPath = resolvePlaybookScript(resolvedRepo, 'audit-ux-code.cjs', options.disablePkgFallback);
    const displayCommand = validation.displayCommand || `playbook audit-ux --json (rule:${ac.check.target})`;
    if (!scriptPath) {
      run = {
        acIndex,
        check: ac.check,
        status: 'unavailable',
        exitCode: null,
        ranAt: new Date().toISOString(),
        durationMs: 0,
        command: displayCommand,
        summary: 'Playbook audit-ux script is not installed in node_modules/@gripm/playbook.',
        rawOutput: '',
        truncated: false,
        valid: true
      };
    } else {
      const execResult = await spawnCommandBounded(
        process.execPath,
        [scriptPath, '--json'],
        resolvedRepo,
        timeoutMs
      );
      const durationMs = Date.now() - startedAt;
      const structured = tryParseJsonObject(execResult.stdout);

      if (execResult.timedOut) {
        run = {
          acIndex,
          check: ac.check,
          status: 'error',
          exitCode: execResult.exitCode,
          ranAt: new Date().toISOString(),
          durationMs,
          command: displayCommand,
          summary: `Rule ${ac.check.target} timed out before completing.`,
          rawOutput: capOutput([execResult.stdout.trim(), execResult.stderr.trim()].filter(Boolean).join('\n')).text,
          truncated: execResult.truncated,
          valid: true
        };
      } else if (structured) {
        const allFindings = extractUxFindings(structured);
        const matching = allFindings.filter((f) => matchesRuleId(f, ac.check!.target));
        const status: AcCheckStatus = matching.length === 0 ? 'pass' : 'fail';
        const exitCode = matching.length === 0 ? 0 : 1;
        const formatted = matching.length > 0
          ? JSON.stringify(matching, null, 2)
          : `0 findings for ${ac.check.target} (${allFindings.length} total findings scanned).`;
        const capped = capOutput(formatted);
        run = {
          acIndex,
          check: ac.check,
          status,
          exitCode,
          ranAt: new Date().toISOString(),
          durationMs,
          command: displayCommand,
          summary: `Rule ${ac.check.target}: ${matching.length} finding(s) detected.`,
          rawOutput: capped.text,
          truncated: execResult.truncated || capped.truncated,
          valid: true
        };
      } else {
        const combined = [execResult.stdout.trim(), execResult.stderr.trim()].filter(Boolean).join('\n');
        const capped = capOutput(combined);
        run = {
          acIndex,
          check: ac.check,
          status: 'error',
          exitCode: execResult.exitCode,
          ranAt: new Date().toISOString(),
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
    // kind === 'script' | 'test'
    const execResult = await spawnCommandBounded(
      validation.executable!,
      validation.args!,
      resolvedRepo,
      timeoutMs
    );
    const durationMs = Date.now() - startedAt;
    const combined = [execResult.stdout.trim(), execResult.stderr.trim()].filter(Boolean).join('\n');
    const capped = capOutput(combined);
    const status: AcCheckStatus = execResult.timedOut || execResult.exitCode === null
      ? 'error'
      : execResult.exitCode === 0
        ? 'pass'
        : 'fail';
    const summary = execResult.timedOut
      ? `${ac.check.kind}:${ac.check.target} timed out before completing.`
      : status === 'pass'
        ? `${ac.check.kind}:${ac.check.target} passed (exit code 0).`
        : `${ac.check.kind}:${ac.check.target} failed (exit code ${execResult.exitCode ?? 'unknown'}).`;

    run = {
      acIndex,
      check: ac.check,
      status,
      exitCode: execResult.exitCode,
      ranAt: new Date().toISOString(),
      durationMs,
      command: validation.displayCommand || `${ac.check.kind}:${ac.check.target}`,
      summary,
      rawOutput: capped.text,
      truncated: execResult.truncated || capped.truncated,
      valid: true
    };
  }

  // Persist per-AC run in .gripm/evidence/<TASK-ID>.json without clobbering gates
  const existing = readCachedEvidence(resolvedRepo, safeId);
  const mergedAcChecks: Record<number, AcCheckRunResult> = {
    ...(existing?.acChecks || {}),
    [acIndex]: run
  };
  writeCachedEvidence(resolvedRepo, safeId, existing?.gates || {}, mergedAcChecks);

  // Invariant: NEVER mutate `- [ ]` unless caller explicitly requests autoCheck: true AND check passed.
  let acChecked = Boolean(ac.checked);
  if (options.autoCheck === true && run.status === 'pass' && run.exitCode === 0) {
    if (!ac.checked) {
      BacklogService.updateTask(project, safeId, { toggleAcIndex: acIndex });
    }
    acChecked = true;
  }

  const evidence = getTaskEvidence(resolvedRepo, safeId, claimedBy);
  return { run, evidence, acChecked };
}
