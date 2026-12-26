import type { McpToolResult, MiniTaskDetail, TaskStatus } from './types';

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
  return [
    `Task ${task.id}: ${task.title}`,
    `Status: ${task.status} | Priority: ${task.priority}${task.milestone ? ` | Milestone: ${task.milestone}` : ''}`,
    '',
    'Description:',
    task.description || 'No description.',
    '',
    'Acceptance Criteria:',
    acLines
  ].join('\n');
}
