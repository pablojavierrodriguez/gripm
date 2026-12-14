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
import { execFileSync, spawn } from 'node:child_process';
import { atomicWriteFileSync } from './atomicWrite.ts';
import { validateVerifyCommand } from './backlog/gatekeeperSecurity.ts';
import { PKG_ROOT } from './registry.ts';
import type {
  AcCheckRunResult,
  EvidenceGateName,
  EvidenceGateRun,
  EvidenceGateStatus,
  EvidenceGitFileStat,
  EvidenceGitSummary,
  EvidenceWorktreeInfo,
  TaskEvidencePayload
} from '../../src/types/evidence.ts';

export const ALLOWED_EVIDENCE_GATES: readonly EvidenceGateName[] = [
  'verifyCommand',
  'gate-qa',
  'audit-ux',
  'check-loc'
];

const SAFE_TASK_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const MAX_DIFF_BYTES = 24 * 1024;
const MAX_DIFF_LINES = 400;
export const MAX_RAW_OUTPUT_BYTES = 16 * 1024;
const VERIFY_CMD_TIMEOUT_MS = 15_000;
const PLAYBOOK_GATE_TIMEOUT_MS = 25_000;
const GIT_CMD_TIMEOUT_MS = 5_000;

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

function runGit(repoPath: string, args: string[]): string | null {
  try {
    return execFileSync('git', args, {
      cwd: repoPath,
      encoding: 'utf8',
      timeout: GIT_CMD_TIMEOUT_MS,
      maxBuffer: 4 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: '0',
        GIT_ASKPASS: 'echo',
        GIT_PAGER: 'cat'
      }
    });
  } catch {
    return null;
  }
}

function parseWorktreeList(raw: string | null, currentTopLevel: string | null): EvidenceWorktreeInfo[] {
  if (!raw) return [];
  const blocks = raw.trim().split(/\r?\n\r?\n/);
  const normalizedCurrent = currentTopLevel ? path.resolve(currentTopLevel) : null;
  const list: EvidenceWorktreeInfo[] = [];

  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    let wtPath: string | null = null;
    let head: string | null = null;
    let branch: string | null = null;

    for (const line of lines) {
      if (line.startsWith('worktree ')) {
        wtPath = line.slice('worktree '.length).trim();
      } else if (line.startsWith('HEAD ')) {
        head = line.slice('HEAD '.length).trim().slice(0, 12);
      } else if (line.startsWith('branch ')) {
        branch = line.slice('branch '.length).trim().replace(/^refs\/heads\//, '');
      }
    }

    if (wtPath) {
      list.push({
        path: wtPath,
        branch,
        head,
        isCurrent: normalizedCurrent !== null && path.resolve(wtPath) === normalizedCurrent
      });
    }
  }
  return list;
}

function parseNumstatIntoMap(
  raw: string | null,
  map: Map<string, EvidenceGitFileStat>
): void {
  if (!raw) return;
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    const ins = parts[0] === '-' ? 0 : Number.parseInt(parts[0], 10) || 0;
    const del = parts[1] === '-' ? 0 : Number.parseInt(parts[1], 10) || 0;
    const filePath = parts.slice(2).join('\t').trim();
    if (!filePath) continue;

    const existing = map.get(filePath);
    if (existing) {
      existing.insertions += ins;
      existing.deletions += del;
    } else {
      map.set(filePath, {
        path: filePath,
        status: 'modified',
        insertions: ins,
        deletions: del
      });
    }
  }
}

function mapPorcelainStatus(xy: string): EvidenceGitFileStat['status'] {
  if (xy === '??') return 'untracked';
  if (xy.includes('R')) return 'renamed';
  if (xy.includes('D')) return 'deleted';
  if (xy.includes('A')) return 'added';
  return 'modified';
}

function capDiffSnippet(rawDiff: string): { snippet: string; truncated: boolean } {
  if (!rawDiff) return { snippet: '', truncated: false };
  let truncated = false;
  let text = rawDiff;

  const lines = text.split(/\r?\n/);
  if (lines.length > MAX_DIFF_LINES) {
    text = lines.slice(0, MAX_DIFF_LINES).join('\n');
    truncated = true;
  }

  if (Buffer.byteLength(text, 'utf8') > MAX_DIFF_BYTES) {
    text = Buffer.from(text, 'utf8').subarray(0, MAX_DIFF_BYTES).toString('utf8');
    truncated = true;
  }

  return { snippet: text, truncated };
}

export function collectGitEvidence(repoPath: string): EvidenceGitSummary {
  const empty: EvidenceGitSummary = {
    available: false,
    branch: null,
    worktreePath: null,
    isLinkedWorktree: false,
    worktrees: [],
    files: [],
    totalFiles: 0,
    insertions: 0,
    deletions: 0,
    diffSnippet: '',
    truncated: false
  };

  if (!repoPath || !fs.existsSync(repoPath)) return empty;
  const inside = runGit(repoPath, ['rev-parse', '--is-inside-work-tree']);
  if (!inside || inside.trim() !== 'true') return empty;

  const topLevelRaw = runGit(repoPath, ['rev-parse', '--show-toplevel']);
  const worktreePath = topLevelRaw ? topLevelRaw.trim() : path.resolve(repoPath);

  let branch = runGit(repoPath, ['rev-parse', '--abbrev-ref', 'HEAD'])?.trim() || null;
  if (!branch) {
    const sym = runGit(repoPath, ['symbolic-ref', '--short', 'HEAD'])?.trim();
    if (sym) branch = sym;
  }

  const worktrees = parseWorktreeList(runGit(repoPath, ['worktree', 'list', '--porcelain']), worktreePath);
  const gitDotPath = path.join(worktreePath, '.git');
  let isLinkedWorktree = false;
  try {
    isLinkedWorktree = fs.existsSync(gitDotPath) && fs.statSync(gitDotPath).isFile();
  } catch {}

  const fileMap = new Map<string, EvidenceGitFileStat>();
  parseNumstatIntoMap(runGit(repoPath, ['diff', '--cached', '--numstat']), fileMap);
  parseNumstatIntoMap(runGit(repoPath, ['diff', '--numstat']), fileMap);

  const porcelain = runGit(repoPath, ['status', '--porcelain']);
  if (porcelain) {
    for (const line of porcelain.split(/\r?\n/)) {
      if (line.length < 4) continue;
      const xy = line.slice(0, 2);
      const rawFile = line.slice(3).trim();
      const arrowIdx = rawFile.indexOf(' -> ');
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

  const stagedDiff = runGit(repoPath, ['diff', '--cached', '--no-color']) || '';
  const unstagedDiff = runGit(repoPath, ['diff', '--no-color']) || '';
  const combinedDiff = [stagedDiff.trim(), unstagedDiff.trim()].filter(Boolean).join('\n');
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
