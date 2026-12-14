export type EvidenceGateName = 'verifyCommand' | 'gate-qa' | 'audit-ux' | 'check-loc';

export type EvidenceGateStatus = 'pass' | 'fail' | 'error' | 'unavailable';

export interface EvidenceGateRun {
  gate: EvidenceGateName;
  status: EvidenceGateStatus;
  exitCode: number | null;
  ranAt: string;
  durationMs: number;
  command: string;
  summary: string;
  structured: Record<string, unknown> | null;
  rawOutput: string;
  truncated: boolean;
}

export interface EvidenceGitFileStat {
  path: string;
  status: 'modified' | 'added' | 'deleted' | 'renamed' | 'untracked';
  insertions: number;
  deletions: number;
}

export interface EvidenceWorktreeInfo {
  path: string;
  branch: string | null;
  head: string | null;
  isCurrent: boolean;
}

export interface EvidenceGitSummary {
  available: boolean;
  branch: string | null;
  worktreePath: string | null;
  isLinkedWorktree: boolean;
  worktrees: EvidenceWorktreeInfo[];
  files: EvidenceGitFileStat[];
  totalFiles: number;
  insertions: number;
  deletions: number;
  diffSnippet: string;
  truncated: boolean;
}

export type AcCheckKind = 'script' | 'rule' | 'gate' | 'test';

export interface AcCheckSpec {
  kind: AcCheckKind;
  target: string;
  raw: string;
}

export type AcCheckStatus = 'pass' | 'fail' | 'error' | 'unavailable';

export interface AcCheckRunResult {
  acIndex: number;
  check: AcCheckSpec;
  status: AcCheckStatus;
  exitCode: number | null;
  ranAt: string;
  durationMs: number;
  command: string;
  summary: string;
  rawOutput: string;
  truncated: boolean;
  valid?: boolean;
  rejected?: boolean;
  reason?: string;
}

export interface RunAcCheckRequest {
  autoCheck?: boolean;
  projectId?: string;
}

export interface RunAcCheckResponse {
  ok: boolean;
  data: {
    run: AcCheckRunResult;
    evidence: TaskEvidencePayload;
    acChecked: boolean;
  };
}

export interface TaskEvidencePayload {
  taskId: string;
  repoPath: string;
  claimedBy: string | null;
  git: EvidenceGitSummary;
  gates: Partial<Record<EvidenceGateName, EvidenceGateRun>>;
  acChecks?: Record<number, AcCheckRunResult>;
  cacheUpdatedAt: string | null;
  collectedAt: string;
}

export interface RunEvidenceGateRequest {
  gate: EvidenceGateName;
  verifyCommand?: string;
  projectId?: string;
}

export interface RunEvidenceGateResponse {
  ok: boolean;
  run: EvidenceGateRun;
  evidence: TaskEvidencePayload;
}

export type ReviewDecision = 'approve' | 'request_changes';

export interface ReviewFeedbackEntry {
  id?: string;
  timestamp: string;
  decision: ReviewDecision;
  comment: string;
  reviewer?: string;
  failedAcIndices?: number[];
}

export interface SubmitTaskReviewRequest {
  decision: ReviewDecision;
  comment?: string;
  reviewer?: string;
  failedAcIndices?: number[];
  projectId?: string;
  expectedMtime?: number;
  force?: boolean;
}

export interface SubmitTaskReviewResponse {
  ok: boolean;
  task: import('../types').BacklogItem;
  entry: ReviewFeedbackEntry;
  warning?: string;
}
