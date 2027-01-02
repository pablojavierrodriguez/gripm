export type TaskStatus =
  | 'ideas'
  | 'draft'
  | 'doing'
  | 'review'
  | 'ready'
  | 'done'
  | 'dismissed'
  | 'cancelled';

export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low';

export interface MiniProjectOption {
  id: string;
  name: string;
  repoPath: string;
}

export type TaskStageKey = 'pending' | 'in_progress' | 'completed';

export interface MiniTaskSummary {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  type?: string;
  sprint?: string;
  milestone?: string;
  acDone: number;
  acTotal: number;
}

export interface MiniAcceptanceCriterion {
  index: number;
  text: string;
  checked: boolean;
}

export interface MiniReviewFeedbackEntry {
  timestamp: string;
  decision: 'approve' | 'request_changes';
  comment: string;
  reviewer?: string;
  failedAcIndices?: number[];
}

export interface MiniEvidenceGateSummary {
  gate: string;
  status: 'pass' | 'fail' | 'error' | 'unavailable';
  summary: string;
  ranAt: string;
  durationMs: number;
}

export interface MiniTaskEvidenceSummary {
  taskId: string;
  claimedBy: string | null;
  git: {
    available: boolean;
    branch: string | null;
    isLinkedWorktree: boolean;
    totalFiles: number;
    insertions: number;
    deletions: number;
  };
  gates: Record<string, MiniEvidenceGateSummary | null>;
  collectedAt: string;
}

export interface MiniTaskDetail extends MiniTaskSummary {
  description: string;
  implementationPlan: string;
  labels: string[];
  claimedBy?: string;
  reviewFeedback?: MiniReviewFeedbackEntry[];
  acceptanceCriteria: MiniAcceptanceCriterion[];
}

export interface MiniBoardStats {
  total: number;
  open: number;
  done: number;
  completionRate: string | number;
  byStatus?: Record<string, number>;
}

export interface MiniBoardPayload {
  projectId: string;
  projectName: string;
  repoPath: string;
  projects?: MiniProjectOption[];
  stats: MiniBoardStats;
  tasks: MiniTaskSummary[];
  truncated?: boolean;
}

export interface McpToolResult {
  content?: Array<{ type?: string; text?: string }>;
  structuredContent?: unknown;
  isError?: boolean;
}
