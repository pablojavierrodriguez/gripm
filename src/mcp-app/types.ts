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

export interface MiniTaskSummary {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  type?: string;
  milestone?: string;
  acDone: number;
  acTotal: number;
}

export interface MiniAcceptanceCriterion {
  index: number;
  text: string;
  checked: boolean;
}

export interface MiniTaskDetail extends MiniTaskSummary {
  description: string;
  implementationPlan: string;
  labels: string[];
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
  stats: MiniBoardStats;
  tasks: MiniTaskSummary[];
  truncated?: boolean;
}
