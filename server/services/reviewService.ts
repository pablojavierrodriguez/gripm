/**
 * server/services/reviewService.ts
 *
 * Domain service for explicit task review decisions (DEV-402):
 *  - approve         : transitions review -> ready (NEVER done)
 *  - request_changes : requires non-empty feedback comment, transitions review -> doing
 * Persists structured ReviewFeedbackEntry chronologically in `## Review Feedback`.
 */

import type { ProjectMeta } from '../types.ts';
import type { ReviewDecision, ReviewFeedbackEntry } from '../../src/types/evidence.ts';
import { normalizeStatus } from '../../scripts/backlogMdParser.ts';
import { BacklogService } from './backlogService.ts';

export class ReviewValidationError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ReviewValidationError';
    this.statusCode = statusCode;
  }
}

export interface SubmitReviewInput {
  decision: unknown;
  comment?: unknown;
  reviewer?: unknown;
  failedAcIndices?: unknown;
  expectedMtime?: unknown;
  force?: unknown;
}

export interface SubmitReviewResult {
  ok: true;
  task: any;
  entry: ReviewFeedbackEntry;
  warning?: string;
}

export function isReviewDecision(value: unknown): value is ReviewDecision {
  return value === 'approve' || value === 'request_changes';
}

function normalizeFailedAcIndices(raw: unknown): number[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) {
    throw new ReviewValidationError("Parameter 'failedAcIndices' must be an array of positive integers.", 400);
  }
  const normalized: number[] = [];
  for (const item of raw) {
    const num = Number(item);
    if (!Number.isInteger(num) || num < 1) {
      throw new ReviewValidationError(
        `Invalid AC index '${item}' in 'failedAcIndices': expected positive integers (1-indexed).`,
        400
      );
    }
    normalized.push(num);
  }
  const unique = Array.from(new Set(normalized)).sort((a, b) => a - b);
  return unique.length > 0 ? unique : undefined;
}

// Invariant: Review actions only apply to tasks in `review` status and can only
// transition to `ready` (approve) or `doing` (request_changes), never `done`.
export function submitTaskReview(
  project: ProjectMeta,
  taskId: string,
  input: SubmitReviewInput
): SubmitReviewResult {
  const cleanTaskId = typeof taskId === 'string' ? taskId.trim() : '';
  if (!cleanTaskId) {
    throw new ReviewValidationError("Parameter 'taskId' is required and must be a non-empty string.", 400);
  }

  if (!isReviewDecision(input?.decision)) {
    throw new ReviewValidationError(
      "Invalid or missing 'decision'. Expected 'approve' or 'request_changes'.",
      400
    );
  }

  const comment = typeof input.comment === 'string' ? input.comment.trim() : '';
  if (input.decision === 'request_changes' && !comment) {
    throw new ReviewValidationError(
      "A non-empty 'comment' is required when requesting changes.",
      400
    );
  }

  const reviewer =
    typeof input.reviewer === 'string' && input.reviewer.trim()
      ? input.reviewer.trim()
      : undefined;

  const failedAcIndices = normalizeFailedAcIndices(input.failedAcIndices);

  const lookup = BacklogService.getTask(project, cleanTaskId);
  if (!lookup?.found || !lookup.task) {
    throw new ReviewValidationError(`Task '${cleanTaskId}' not found.`, 404);
  }

  const currentStatus = normalizeStatus(lookup.task.status);
  if (currentStatus !== 'review') {
    throw new ReviewValidationError(
      `Task '${lookup.task.code || lookup.task.id}' is in '${currentStatus}' status. Only tasks in 'review' can be approved or sent back for changes.`,
      400
    );
  }

  const targetStatus: 'ready' | 'doing' = input.decision === 'approve' ? 'ready' : 'doing';

  const entry: ReviewFeedbackEntry = {
    timestamp: new Date().toISOString(),
    decision: input.decision,
    comment,
    ...(reviewer ? { reviewer } : {}),
    ...(failedAcIndices ? { failedAcIndices } : {})
  };

  const expectedMtime = typeof input.expectedMtime === 'number' ? input.expectedMtime : undefined;
  const force = Boolean(input.force);

  const updateRes = BacklogService.updateTask(
    project,
    cleanTaskId,
    {
      status: targetStatus,
      appendReviewFeedback: entry
    },
    {
      expectedMtime,
      force,
      actorId: reviewer || 'human:reviewer'
    }
  );

  return {
    ok: true,
    task: updateRes.updatedTask,
    entry,
    ...(updateRes.warning ? { warning: updateRes.warning } : {})
  };
}
