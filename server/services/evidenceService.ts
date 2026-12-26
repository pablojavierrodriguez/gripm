/**
 * server/services/evidenceService.ts
 *
 * Verifiable task evidence service (DEV-401):
 * - Collects live git branch, worktree, diff summary, and bounded diff snippet
 * - Persists and reloads cached gate runs in <repoPath>/.gripm/evidence/<TASK-ID>.json
 * - Executes verifiable gates on demand with SEC-01 validation, timeouts, and output caps
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { atomicWriteFileSync } from './atomicWrite.ts';
import { validateVerifyCommand } from './backlog/gatekeeperSecurity.ts';
import { PKG_ROOT } from './registry.ts';
import { collectGitEvidence } from './evidenceGitHelpers.ts';
import type {
  AcCheckRunResult,
  EvidenceGateName,
  EvidenceGateRun,
  EvidenceGateStatus,
  TaskEvidencePayload
} from '../../src/types/evidence.ts';

export { collectGitEvidence } from './evidenceGitHelpers.ts';

export const ALLOWED_EVIDENCE_GATES: readonly EvidenceGateName[] = [
  'verifyCommand',
  'gate-qa',
  'audit-ux',
  'check-loc'
];

const SAFE_TASK_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
export const MAX_RAW_OUTPUT_BYTES = 16 * 1024;
const VERIFY_CMD_TIMEOUT_MS = 15_000;
const PLAYBOOK_GATE_TIMEOUT_MS = 25_000;

export interface CachedEvidenceFile {
  version: 1;
  taskId: string;
  updatedAt: string;
  gates: Partial<Record<EvidenceGateName, EvidenceGateRun>>;
  acChecks?: Record<number, AcCheckRunResult>;
}

export class EvidenceValidationError extends Error {
  public readonly statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'EvidenceValidationError';
  }
}

export interface RunGateOptions {
  gate: EvidenceGateName;
  verifyCommand?: string;
  claimedBy?: string | null;
  timeoutMs?: number;
  disablePkgFallback?: boolean;
}

export function isEvidenceGateName(value: unknown): value is EvidenceGateName {
  return typeof value === 'string' && (ALLOWED_EVIDENCE_GATES as readonly string[]).includes(value);
}

// Invariant: taskId used for evidence cache filenames never escapes <repoPath>/.gripm/evidence/.
export function assertSafeTaskId(taskId: string): string {
  if (typeof taskId !== 'string' || !SAFE_TASK_ID_PATTERN.test(taskId.trim())) {
    throw new EvidenceValidationError(
      `Invalid taskId '${String(taskId)}'. Only alphanumeric characters, hyphens, and underscores are allowed.`
    );
  }
  return taskId.trim();
}

export function resolveEvidenceFilePath(repoPath: string, taskId: string): string {
  const safeId = assertSafeTaskId(taskId);
  const evidenceDir = path.resolve(repoPath, '.gripm', 'evidence');
  const targetPath = path.resolve(evidenceDir, `${safeId}.json`);
  const rel = path.relative(evidenceDir, targetPath);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new EvidenceValidationError('Resolved evidence path escapes .gripm/evidence directory.');
  }
  return targetPath;
}

export function readCachedEvidence(repoPath: string, taskId: string): CachedEvidenceFile | null {
  const filePath = resolveEvidenceFilePath(repoPath, taskId);
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<CachedEvidenceFile>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.gates !== 'object' || !parsed.gates) {
      return null;
    }
    const acChecks =
      parsed.acChecks && typeof parsed.acChecks === 'object' && !Array.isArray(parsed.acChecks)
        ? (parsed.acChecks as Record<number, AcCheckRunResult>)
        : undefined;
    return {
      version: 1,
      taskId: assertSafeTaskId(taskId),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      gates: parsed.gates,
      ...(acChecks ? { acChecks } : {})
    };
  } catch {
    return null;
  }
}

export function writeCachedEvidence(
  repoPath: string,
  taskId: string,
  gates: Partial<Record<EvidenceGateName, EvidenceGateRun>>,
  acChecks?: Record<number, AcCheckRunResult>
): CachedEvidenceFile {
  const safeId = assertSafeTaskId(taskId);
  const filePath = resolveEvidenceFilePath(repoPath, safeId);
  const payload: CachedEvidenceFile = {
    version: 1,
    taskId: safeId,
    updatedAt: new Date().toISOString(),
    gates,
    ...(acChecks && Object.keys(acChecks).length > 0 ? { acChecks } : {})
  };
  atomicWriteFileSync(filePath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  return payload;
}

export function getTaskEvidence(
  repoPath: string,
  taskId: string,
  claimedBy: string | null = null
): TaskEvidencePayload {
  const safeId = assertSafeTaskId(taskId);
  const resolvedRepo = path.resolve(repoPath);
  const cached = readCachedEvidence(resolvedRepo, safeId);
  const git = collectGitEvidence(resolvedRepo);

  return {
    taskId: safeId,
    repoPath: resolvedRepo,
    claimedBy: claimedBy || null,
    git,
    gates: cached?.gates || {},
    ...(cached?.acChecks ? { acChecks: cached.acChecks } : {}),
    cacheUpdatedAt: cached?.updatedAt || null,
    collectedAt: new Date().toISOString()
  };
}

export function resolvePlaybookScript(
  repoPath: string,
  scriptName: string,
  disablePkgFallback = false
): string | null {
  const localCandidate = path.join(repoPath, 'node_modules', '@gripm', 'playbook', 'scripts', scriptName);
  if (fs.existsSync(localCandidate)) return localCandidate;
  if (!disablePkgFallback) {
    const pkgCandidate = path.join(PKG_ROOT, 'node_modules', '@gripm', 'playbook', 'scripts', scriptName);
    if (fs.existsSync(pkgCandidate)) return pkgCandidate;
  }
  return null;
}

export function spawnCommandBounded(
  executable: string,
  args: string[],
  cwd: string,
  timeoutMs: number
): Promise<{ exitCode: number | null; stdout: string; stderr: string; timedOut: boolean; truncated: boolean }> {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let truncated = false;
    let timedOut = false;
    let settled = false;

    const isWinCmd = process.platform === 'win32' && /\.(cmd|bat)$/i.test(executable);
    const child = spawn(executable, args, {
      cwd,
      shell: isWinCmd,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        CI: 'true',
        NO_COLOR: '1',
        GIT_TERMINAL_PROMPT: '0'
      }
    });

    const appendBounded = (current: string, chunk: Buffer): string => {
      const next = current + chunk.toString('utf8');
      if (Buffer.byteLength(next, 'utf8') > MAX_RAW_OUTPUT_BYTES) {
        truncated = true;
        return Buffer.from(next, 'utf8').subarray(0, MAX_RAW_OUTPUT_BYTES).toString('utf8');
      }
      return next;
    };

    child.stdout?.on('data', (chunk: Buffer) => {
      stdout = appendBounded(stdout, chunk);
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      stderr = appendBounded(stderr, chunk);
    });

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill('SIGTERM');
        setTimeout(() => {
          try { child.kill('SIGKILL'); } catch {}
        }, 1000).unref();
      } catch {}
    }, timeoutMs);
    timer.unref();

    const finish = (exitCode: number | null, errMsg?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (errMsg && !stderr) stderr = errMsg;
      resolve({ exitCode, stdout, stderr, timedOut, truncated });
    };

    child.on('error', (err) => finish(null, err.message));
    child.on('close', (code) => finish(code));
  });
}

export function tryParseJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    if (Array.isArray(parsed)) {
      return { items: parsed };
    }
    return null;
  } catch {
    return null;
  }
}

function buildGateSummary(
  gate: EvidenceGateName,
  status: EvidenceGateStatus,
  exitCode: number | null,
  structured: Record<string, unknown> | null,
  timedOut: boolean
): string {
  if (timedOut) return `${gate} timed out before completing.`;
  if (status === 'unavailable') return `${gate} script is not installed in this repository.`;

  if (gate === 'check-loc' && structured) {
    const violations = Array.isArray(structured.violations) ? structured.violations.length : 0;
    const warnings = Array.isArray(structured.warnings) ? structured.warnings.length : 0;
    return `LOC check: ${violations} violation(s), ${warnings} warning(s).`;
  }
  if (gate === 'audit-ux' && structured) {
    const total = typeof structured.total === 'number'
      ? structured.total
      : (Array.isArray(structured.findings) ? structured.findings.length : 0);
    return `UX audit: ${total} finding(s) reported.`;
  }
  if (status === 'pass') return `${gate} passed (exit code 0).`;
  return `${gate} failed (exit code ${exitCode ?? 'unknown'}).`;
}

export async function runEvidenceGate(
  repoPath: string,
  taskId: string,
  options: RunGateOptions
): Promise<{ run: EvidenceGateRun; evidence: TaskEvidencePayload }> {
  const safeId = assertSafeTaskId(taskId);
  const resolvedRepo = path.resolve(repoPath);

  if (!isEvidenceGateName(options.gate)) {
    throw new EvidenceValidationError(
      `Unsupported gate '${String(options.gate)}'. Allowed: ${ALLOWED_EVIDENCE_GATES.join(', ')}.`
    );
  }

  let executable = '';
  let args: string[] = [];
  let displayCommand = '';
  let timeoutMs = options.timeoutMs ?? PLAYBOOK_GATE_TIMEOUT_MS;
  let unavailableReason: string | null = null;

  if (options.gate === 'verifyCommand') {
    const cmd = options.verifyCommand || '';
    const validation = validateVerifyCommand(cmd, resolvedRepo);
    if (!validation.valid || !validation.command) {
      throw new EvidenceValidationError(
        `[SEC-01] Verification command rejected: ${validation.reason || 'Unauthorized command.'}`
      );
    }
    const tokens = validation.command.split(/\s+/);
    const baseBin = tokens[0];
    executable =
      process.platform === 'win32' && ['npm', 'npx', 'pnpm', 'yarn'].includes(baseBin.toLowerCase())
        ? `${baseBin}.cmd`
        : baseBin;
    args = tokens.slice(1);
    displayCommand = validation.command;
    timeoutMs = options.timeoutMs ?? VERIFY_CMD_TIMEOUT_MS;
  } else if (options.gate === 'check-loc') {
    const scriptPath = resolvePlaybookScript(resolvedRepo, 'check-loc.mjs', options.disablePkgFallback);
    displayCommand = 'playbook check-loc --json';
    if (!scriptPath) {
      unavailableReason = 'Playbook check-loc script is not installed in node_modules/@gripm/playbook.';
    } else {
      executable = process.execPath;
      args = [scriptPath, '--json'];
    }
  } else if (options.gate === 'audit-ux') {
    const scriptPath = resolvePlaybookScript(resolvedRepo, 'audit-ux-code.cjs', options.disablePkgFallback);
    displayCommand = 'playbook audit-ux --json';
    if (!scriptPath) {
      unavailableReason = 'Playbook audit-ux script is not installed in node_modules/@gripm/playbook.';
    } else {
      executable = process.execPath;
      args = [scriptPath, '--json'];
    }
  } else if (options.gate === 'gate-qa') {
    const scriptPath = resolvePlaybookScript(resolvedRepo, 'gate-qa.mjs', options.disablePkgFallback);
    displayCommand = `playbook gate-qa ${safeId}`;
    if (!scriptPath) {
      unavailableReason = 'Playbook gate-qa script is not installed in node_modules/@gripm/playbook.';
    } else {
      executable = process.execPath;
      args = [scriptPath, safeId];
    }
  }

  const startedAt = Date.now();
  let run: EvidenceGateRun;

  if (unavailableReason) {
    run = {
      gate: options.gate,
      status: 'unavailable',
      exitCode: null,
      ranAt: new Date().toISOString(),
      durationMs: 0,
      command: displayCommand,
      summary: unavailableReason,
      structured: null,
      rawOutput: '',
      truncated: false
    };
  } else {
    const execResult = await spawnCommandBounded(executable, args, resolvedRepo, timeoutMs);
    const durationMs = Date.now() - startedAt;
    const structured = tryParseJsonObject(execResult.stdout);
    const rawCombined = [execResult.stdout.trim(), execResult.stderr.trim()].filter(Boolean).join('\n');
    const rawOutput =
      Buffer.byteLength(rawCombined, 'utf8') > MAX_RAW_OUTPUT_BYTES
        ? Buffer.from(rawCombined, 'utf8').subarray(0, MAX_RAW_OUTPUT_BYTES).toString('utf8')
        : rawCombined;

    const status: EvidenceGateStatus = execResult.timedOut || execResult.exitCode === null
      ? 'error'
      : execResult.exitCode === 0
        ? 'pass'
        : 'fail';

    run = {
      gate: options.gate,
      status,
      exitCode: execResult.exitCode,
      ranAt: new Date().toISOString(),
      durationMs,
      command: displayCommand,
      summary: buildGateSummary(options.gate, status, execResult.exitCode, structured, execResult.timedOut),
      structured,
      rawOutput,
      truncated: execResult.truncated || rawOutput.length < rawCombined.length
    };
  }

  const existing = readCachedEvidence(resolvedRepo, safeId);
  const mergedGates: Partial<Record<EvidenceGateName, EvidenceGateRun>> = {
    ...(existing?.gates || {}),
    [options.gate]: run
  };
  writeCachedEvidence(resolvedRepo, safeId, mergedGates, existing?.acChecks);

  const evidence = getTaskEvidence(resolvedRepo, safeId, options.claimedBy ?? null);
  return { run, evidence };
}
