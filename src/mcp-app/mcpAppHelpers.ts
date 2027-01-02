import type { McpToolResult, MiniTaskDetail, MiniTaskSummary, TaskStageKey, TaskStatus } from './types';

export const STATUS_ORDER: Record<string, number> = {
  doing: 0,
  review: 1,
  ready: 2,
  draft: 3,
  ideas: 4,
  done: 5,
  dismissed: 6,
  cancelled: 7
};

export const PRIORITY_ORDER: Record<string, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3
};

export const EDITABLE_STATUSES: TaskStatus[] = [
  'ideas',
  'draft',
  'doing',
  'review',
  'ready',
  'done',
  'dismissed'
];

export function extractStructuredPayload<T>(result: McpToolResult | null | undefined): T | null {
  if (!result) return null;
  if (result.structuredContent) {
    return result.structuredContent as T;
  }
  const textBlock = Array.isArray(result.content)
    ? result.content.find((c): c is { type: string; text: string } => c?.type === 'text' && typeof c.text === 'string')
    : null;
  if (textBlock) {
    try {
      return JSON.parse(textBlock.text) as T;
    } catch {
      return null;
    }
  }
  return null;
}

export function extractErrorText(result: McpToolResult | null | undefined): string {
  const textBlock = Array.isArray(result?.content)
    ? result.content.find((c): c is { type: string; text: string } => c?.type === 'text' && typeof c.text === 'string')
    : null;
  return textBlock?.text || 'Operation failed.';
}

export function formatTaskContextText(task: MiniTaskDetail): string {
  const acLines =
    task.acceptanceCriteria.length > 0
      ? task.acceptanceCriteria
          .map((ac) => `- [${ac.checked ? 'x' : ' '}] #${ac.index} ${ac.text}`)
          .join('\n')
      : 'None specified';
  const lines = [
    `Task ${task.id}: ${task.title}`,
    `Status: ${task.status} | Priority: ${task.priority}${task.sprint || task.milestone ? ` | Sprint: ${task.sprint || task.milestone}` : ''}`,
    '',
    'Description:',
    task.description || 'No description.',
    '',
    'Acceptance Criteria:',
    acLines
  ];
  if (task.implementationPlan && task.implementationPlan.trim()) {
    lines.push('', 'Implementation Plan:', task.implementationPlan.trim());
  }
  return lines.join('\n');
}

export function getTaskSprintLabel(task: Pick<MiniTaskSummary, 'sprint' | 'milestone'>): string {
  return (task.sprint || task.milestone || '').trim();
}

export function compareSprintNamesDesc(a: string, b: string): number {
  const numA = a.match(/\d+/);
  const numB = b.match(/\d+/);
  if (numA && numB) {
    const diff = Number(numB[0]) - Number(numA[0]);
    if (diff !== 0) return diff;
  }
  return b.localeCompare(a, undefined, { numeric: true, sensitivity: 'base' });
}

export function extractSprintOptions(tasks: MiniTaskSummary[]): {
  sprints: string[];
  hasUnassigned: boolean;
} {
  const set = new Set<string>();
  let hasUnassigned = false;
  for (const task of tasks) {
    const label = getTaskSprintLabel(task);
    if (label) {
      set.add(label);
    } else {
      hasUnassigned = true;
    }
  }
  return {
    sprints: Array.from(set).sort(compareSprintNamesDesc),
    hasUnassigned
  };
}

export function classifyTaskStage(status: TaskStatus): TaskStageKey | null {
  if (status === 'draft' || status === 'ideas') return 'pending';
  if (status === 'doing' || status === 'review') return 'in_progress';
  if (status === 'ready' || status === 'done') return 'completed';
  return null;
}

export interface StageTaskGroup {
  key: TaskStageKey;
  label: string;
  tasks: MiniTaskSummary[];
}

export function groupTasksByStage(tasks: MiniTaskSummary[]): StageTaskGroup[] {
  const buckets: Record<TaskStageKey, MiniTaskSummary[]> = {
    pending: [],
    in_progress: [],
    completed: []
  };
  for (const task of tasks) {
    const stage = classifyTaskStage(task.status);
    if (stage) {
      buckets[stage].push(task);
    }
  }
  return [
    { key: 'pending', label: 'Pending', tasks: buckets.pending },
    { key: 'in_progress', label: 'In Progress', tasks: buckets.in_progress },
    { key: 'completed', label: 'Completed', tasks: buckets.completed }
  ];
}
