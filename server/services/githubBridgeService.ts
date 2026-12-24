/**
 * server/services/githubBridgeService.ts
 *
 * Lightweight local-first GitHub bridge (DEV-405):
 * - Hybrid transport detection: gh CLI (zero-token) -> GITHUB_TOKEN env -> offline
 * - Parse & strictly validate GitHub Issue and PR references
 * - Import GitHub Issue as a local draft task (no bidirectional state sync)
 * - Build deterministic Markdown PR evidence summary from task ACs + cached gates + diff
 * - Publish evidence summary comment to a GitHub PR on demand
 */

import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { BacklogService } from './backlogService.ts';
import { getTaskEvidence } from './evidenceService.ts';
import type { ProjectMeta } from '../types.ts';
import type { TaskEvidencePayload } from '../../src/types/evidence.ts';
import type {
  GithubBridgeStatus,
  GithubIssueMetadata,
  GithubTransportMode,
  ImportGithubIssueResult,
  PrEvidenceSummaryPayload,
  PublishPrCommentResult
} from '../../src/types/githubBridge.ts';

const OWNER_REPO_SEGMENT_RE = /^[A-Za-z0-9_.-]{1,100}$/;
const FULL_ISSUE_URL_RE = /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/issues\/(\d+)(?:[/?#].*)?$/i;
const FULL_PR_URL_RE = /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/pull\/(\d+)(?:[/?#].*)?$/i;
const SHORT_REF_RE = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)$/;
const NUMBER_ONLY_RE = /^#?(\d+)$/;
const CLI_TIMEOUT_MS = 10_000;

export class GithubBridgeError extends Error {
  public readonly statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'GithubBridgeError';
    this.statusCode = statusCode;
  }
}

export interface ParsedGithubRef {
  owner: string;
  repo: string;
  number: number;
  repoSlug: string;
}

export interface GithubBridgeDeps {
  execFile?: (cmd: string, args: string[], opts: { cwd?: string; timeout?: number }) => string;
  fetchFn?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}

function defaultExecFile(cmd: string, args: string[], opts: { cwd?: string; timeout?: number }): string {
  return execFileSync(cmd, args, {
    cwd: opts.cwd,
    encoding: 'utf8',
    timeout: opts.timeout ?? CLI_TIMEOUT_MS,
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function assertValidOwnerRepo(owner: string, repo: string): { owner: string; repo: string } {
  if (!OWNER_REPO_SEGMENT_RE.test(owner) || !OWNER_REPO_SEGMENT_RE.test(repo)) {
    throw new GithubBridgeError(`Invalid GitHub repository slug '${owner}/${repo}'.`, 400);
  }
  return { owner, repo };
}

function parsePositiveInt(raw: string, label: string): number {
  const num = Number.parseInt(raw, 10);
  if (!Number.isInteger(num) || num <= 0) {
    throw new GithubBridgeError(`Invalid GitHub ${label} number '${raw}'.`, 400);
  }
  return num;
}

export function detectGithubRepoFromGit(repoPath: string, deps?: GithubBridgeDeps): string | null {
  const run = deps?.execFile || defaultExecFile;
  try {
    const remoteUrl = run('git', ['remote', 'get-url', 'origin'], { cwd: repoPath, timeout: 3000 }).trim();
    const httpsMatch = /^https?:\/\/(?:[^@]+@)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/i.exec(remoteUrl);
    if (httpsMatch) return `${httpsMatch[1]}/${httpsMatch[2]}`;
    const sshMatch = /^git@github\.com:([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?$/i.exec(remoteUrl);
    if (sshMatch) return `${sshMatch[1]}/${sshMatch[2]}`;
    return null;
  } catch {
    return null;
  }
}

export function parseGithubRef(
  input: string,
  kind: 'issue' | 'pr',
  fallbackRepo?: string | null
): ParsedGithubRef {
  const trimmed = typeof input === 'string' ? input.trim() : '';
  if (!trimmed) {
    throw new GithubBridgeError(`GitHub ${kind} reference is required.`, 400);
  }

  const urlRe = kind === 'issue' ? FULL_ISSUE_URL_RE : FULL_PR_URL_RE;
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
    if (!fallbackRepo || !fallbackRepo.includes('/')) {
      throw new GithubBridgeError(
        `Numeric ${kind} reference '#${numMatch[1]}' requires a GitHub repository (owner/repo) or a git 'origin' remote pointing to github.com.`,
        400
      );
    }
    const [rawOwner, rawRepo] = fallbackRepo.split('/');
    const { owner, repo } = assertValidOwnerRepo(rawOwner, rawRepo);
    const number = parsePositiveInt(numMatch[1], kind);
    return { owner, repo, number, repoSlug: `${owner}/${repo}` };
  }

  throw new GithubBridgeError(
    `Unsupported GitHub ${kind} reference '${trimmed}'. Use a GitHub URL, 'owner/repo#123', or '#123'.`,
    400
  );
}

export function detectGithubTransport(repoPath: string, deps?: GithubBridgeDeps): GithubBridgeStatus {
  const run = deps?.execFile || defaultExecFile;
  const env = deps?.env || process.env;
  const detectedRepo = detectGithubRepoFromGit(repoPath, deps);

  let ghAvailable = false;
  let ghAuthenticated = false;
  try {
    run('gh', ['--version'], { cwd: repoPath, timeout: 3000 });
    ghAvailable = true;
    try {
      run('gh', ['auth', 'status'], { cwd: repoPath, timeout: 4000 });
      ghAuthenticated = true;
    } catch {
      ghAuthenticated = false;
    }
  } catch {
    ghAvailable = false;
  }

  const hasEnvToken = Boolean(env.GITHUB_TOKEN && env.GITHUB_TOKEN.trim().length > 0);
  let transport: GithubTransportMode = 'offline';
  if (ghAuthenticated) {
    transport = 'gh';
  } else if (hasEnvToken) {
    transport = 'token';
  }

  return {
    transport,
    canImport: transport !== 'offline',
    canPublish: transport !== 'offline',
    ghAvailable,
    ghAuthenticated,
    hasEnvToken,
    detectedRepo
  };
}

function formatGateStatusLabel(status?: string): string {
  if (status === 'pass') return 'PASS';
  if (status === 'fail') return 'FAIL';
  if (status === 'error') return 'ERROR';
  if (status === 'unavailable') return 'UNAVAILABLE';
  return 'NOT RUN';
}

export function buildPrEvidenceMarkdown(task: any, evidence: TaskEvidencePayload): string {
  const taskCode = task?.code || task?.id || evidence.taskId;
  const title = task?.title || taskCode;
  const status = task?.status || 'unknown';
  const claimedBy = evidence.claimedBy || task?.claimedBy || 'unassigned';
  const branch = evidence.git?.branch || 'n/a';

  const lines: string[] = [
    `## Gripm Verification Evidence - ${taskCode}`,
    '',
    `**Task:** ${title}`,
    `**Status:** \`${status}\` | **Agent / Owner:** \`${claimedBy}\` | **Branch:** \`${branch}\``,
    ''
  ];

  // Acceptance Criteria
  const acList: any[] = Array.isArray(task?.acceptanceCriteriaList) ? task.acceptanceCriteriaList : [];
  if (acList.length > 0) {
    const passedCount = acList.filter((c) => c.checked).length;
    lines.push(`### Acceptance Criteria (${passedCount}/${acList.length})`);
    for (const ac of acList) {
      const box = ac.checked ? '[x]' : '[ ]';
      const checkTag = ac.check?.raw ? ` \`[check: ${ac.check.raw}]\`` : '';
      lines.push(`- ${box} ${ac.text}${checkTag}`);
    }
    lines.push('');
  }

  // Verification Gates
  const gateNames = ['verifyCommand', 'gate-qa', 'audit-ux', 'check-loc'] as const;
  lines.push('### Verification Gates');
  lines.push('| Gate | Status | Exit | Summary |');
  lines.push('| :--- | :--- | :--- | :--- |');
  for (const gateName of gateNames) {
    const run = evidence.gates?.[gateName];
    const gateStatus = formatGateStatusLabel(run?.status);
    const exitCode = run && run.exitCode !== null && run.exitCode !== undefined ? String(run.exitCode) : '-';
    const summary = (run?.summary || 'Not executed yet')
      .replace(/\\/g, '\\\\')
      .replace(/\|/g, '\\|')
      .replace(/\r?\n/g, ' ');
    lines.push(`| \`${gateName}\` | **${gateStatus}** | ${exitCode} | ${summary} |`);
  }
  lines.push('');

  // Git diff summary
  if (evidence.git?.available) {
    lines.push(
      `### Diff Snapshot`,
      `- **Changed files:** ${evidence.git.totalFiles} (+${evidence.git.insertions} / -${evidence.git.deletions})`,
      ''
    );
  }

  lines.push('_Generated locally by `@gripm/board` (local-first verification evidence)._');
  return lines.join('\n');
}

async function fetchGithubIssueData(
  ref: ParsedGithubRef,
  status: GithubBridgeStatus,
  repoPath: string,
  deps?: GithubBridgeDeps
): Promise<GithubIssueMetadata> {
  if (status.transport === 'offline') {
    throw new GithubBridgeError(
      'GitHub transport is offline. Authenticate with `gh auth login` or set `GITHUB_TOKEN` in your environment.',
      412
    );
  }

  let rawJson: any;
  if (status.transport === 'gh') {
    const run = deps?.execFile || defaultExecFile;
    try {
      const stdout = run('gh', ['api', `repos/${ref.owner}/${ref.repo}/issues/${ref.number}`], {
        cwd: repoPath,
        timeout: CLI_TIMEOUT_MS
      });
      rawJson = JSON.parse(stdout);
    } catch (err: any) {
      throw new GithubBridgeError(`Failed to fetch GitHub issue via gh CLI: ${err?.message || 'unknown error'}`, 502);
    }
  } else {
    const fetchFn = deps?.fetchFn || fetch;
    const token = (deps?.env || process.env).GITHUB_TOKEN || '';
    const response = await fetchFn(`https://api.github.com/repos/${ref.owner}/${ref.repo}/issues/${ref.number}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'gripm-board'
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

  const labels: string[] = Array.isArray(rawJson?.labels)
    ? rawJson.labels
        .map((l: any) => (typeof l === 'string' ? l : l?.name))
        .filter((name: any): name is string => typeof name === 'string' && name.trim().length > 0)
    : [];

  return {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
    title: typeof rawJson?.title === 'string' && rawJson.title.trim() ? rawJson.title.trim() : `GitHub Issue #${ref.number}`,
    body: typeof rawJson?.body === 'string' ? rawJson.body.trim() : '',
    url: typeof rawJson?.html_url === 'string' ? rawJson.html_url : `https://github.com/${ref.owner}/${ref.repo}/issues/${ref.number}`,
    state: typeof rawJson?.state === 'string' ? rawJson.state : 'open',
    labels,
    author: typeof rawJson?.user?.login === 'string' ? rawJson.user.login : null
  };
}

export async function importGithubIssueToTask(
  project: ProjectMeta,
  issueRefInput: string,
  options?: { repoOverride?: string; priority?: 'low' | 'medium' | 'high'; deps?: GithubBridgeDeps }
): Promise<ImportGithubIssueResult> {
  const repoPath = path.resolve(project.repoPath || process.cwd());
  const bridgeStatus = detectGithubTransport(repoPath, options?.deps);
  const fallbackRepo = options?.repoOverride?.trim() || bridgeStatus.detectedRepo;
  const parsedRef = parseGithubRef(issueRefInput, 'issue', fallbackRepo);
  const issue = await fetchGithubIssueData(parsedRef, bridgeStatus, repoPath, options?.deps);

  const descriptionParts = [
    `Imported from GitHub Issue: ${issue.url}`,
    issue.author ? `Author: @${issue.author}` : null,
    '',
    issue.body || 'No description provided in the original GitHub Issue.'
  ].filter((part) => part !== null);

  const labels = Array.from(new Set(['github-import', ...issue.labels.slice(0, 6)]));
  const priority = options?.priority || (labels.some((l) => /urgent|critical|p0|high/i.test(l)) ? 'high' : 'medium');
  const taskType = labels.some((l) => /bug|defect/i.test(l)) ? 'bug' : 'feature';

  const created = BacklogService.createTask(project, {
    title: issue.title,
    description: descriptionParts.join('\n'),
    status: 'draft',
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

export function getPrEvidenceSummary(
  project: ProjectMeta,
  taskId: string,
  deps?: GithubBridgeDeps
): PrEvidenceSummaryPayload {
  const repoPath = path.resolve(project.repoPath || process.cwd());
  const lookup = BacklogService.getTask(project, taskId);
  if (!lookup?.found || !lookup.task) {
    throw new GithubBridgeError(`Task '${taskId}' not found.`, 404);
  }
  const task = lookup.task;
  const claimedBy = typeof task.claimedBy === 'string' && task.claimedBy.trim() ? task.claimedBy.trim() : null;
  const evidence = getTaskEvidence(repoPath, task.code || task.id || taskId, claimedBy);
  const markdown = buildPrEvidenceMarkdown(task, evidence);
  const bridgeStatus = detectGithubTransport(repoPath, deps);

  return {
    taskId: task.code || task.id || taskId,
    markdown,
    generatedAt: new Date().toISOString(),
    transport: bridgeStatus.transport,
    canPublish: bridgeStatus.canPublish,
    detectedRepo: bridgeStatus.detectedRepo
  };
}

export async function publishEvidenceToPr(
  project: ProjectMeta,
  taskId: string,
  prRefInput: string,
  options?: { repoOverride?: string; deps?: GithubBridgeDeps }
): Promise<PublishPrCommentResult> {
  const repoPath = path.resolve(project.repoPath || process.cwd());
  const summary = getPrEvidenceSummary(project, taskId, options?.deps);
  if (!summary.canPublish) {
    throw new GithubBridgeError(
      'GitHub transport is offline. Copy the Markdown summary locally or authenticate via `gh auth login` / `GITHUB_TOKEN`.',
      412
    );
  }

  const fallbackRepo = options?.repoOverride?.trim() || summary.detectedRepo;
  const parsedPr = parseGithubRef(prRefInput, 'pr', fallbackRepo);
  let commentUrl: string | null = null;

  if (summary.transport === 'gh') {
    const run = options?.deps?.execFile || defaultExecFile;
    try {
      const stdout = run(
        'gh',
        ['pr', 'comment', String(parsedPr.number), '--repo', parsedPr.repoSlug, '--body', summary.markdown],
        { cwd: repoPath, timeout: CLI_TIMEOUT_MS }
      ).trim();
      const urlMatch = /https:\/\/github\.com\/\S+/.exec(stdout);
      commentUrl = urlMatch ? urlMatch[0] : null;
    } catch (err: any) {
      throw new GithubBridgeError(`Failed to publish PR comment via gh CLI: ${err?.message || 'unknown error'}`, 502);
    }
  } else {
    const fetchFn = options?.deps?.fetchFn || fetch;
    const token = (options?.deps?.env || process.env).GITHUB_TOKEN || '';
    const response = await fetchFn(
      `https://api.github.com/repos/${parsedPr.owner}/${parsedPr.repo}/issues/${parsedPr.number}/comments`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'User-Agent': 'gripm-board'
        },
        body: JSON.stringify({ body: summary.markdown })
      }
    );
    if (!response.ok) {
      throw new GithubBridgeError(`GitHub REST API returned HTTP ${response.status} while posting PR comment.`, 502);
    }
    const json: any = await response.json();
    commentUrl = typeof json?.html_url === 'string' ? json.html_url : null;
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
