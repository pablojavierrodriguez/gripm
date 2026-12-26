import { useEffect, useState } from 'react';
import type {
  McpToolResult,
  MiniTaskDetail,
  MiniTaskEvidenceSummary
} from './types';
import { getErrorMessage } from '../utils/errors';

interface ReviewPanelProps {
  app: {
    callServerTool: (params: { name: string; arguments: Record<string, unknown> }) => Promise<McpToolResult>;
  } | null;
  task: MiniTaskDetail;
  repoPath?: string;
  projectId?: string;
  busy: boolean;
  onReviewed: (updated: MiniTaskDetail, message: string) => void;
  onError: (message: string) => void;
}

function extractPayload<T>(result: McpToolResult | null | undefined): T | null {
  if (!result) return null;
  if (result.structuredContent) return result.structuredContent as T;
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

function extractError(result: McpToolResult | null | undefined): string {
  const textBlock = Array.isArray(result?.content)
    ? result.content.find((c): c is { type: string; text: string } => c?.type === 'text' && typeof c.text === 'string')
    : null;
  return textBlock?.text || 'Review action failed.';
}

export function ReviewPanel({
  app,
  task,
  repoPath,
  projectId,
  busy,
  onReviewed,
  onError
}: ReviewPanelProps) {
  const isReview = task.status === 'review';
  const feedbackList = task.reviewFeedback || [];

  const [evidence, setEvidence] = useState<MiniTaskEvidenceSummary | null>(null);
  const [loadingEvidence, setLoadingEvidence] = useState<boolean>(false);
  const [mode, setMode] = useState<'approve' | 'request_changes' | null>(null);
  const [comment, setComment] = useState<string>('');
  const [failedAcIndices, setFailedAcIndices] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    setMode(null);
    setComment('');
    setFailedAcIndices([]);
  }, [task.id, task.status]);

  useEffect(() => {
    if (!app || !isReview) {
      setEvidence(null);
      return;
    }
    let cancelled = false;
    setLoadingEvidence(true);
    app
      .callServerTool({
        name: 'gripm_app_get_evidence',
        arguments: {
          taskId: task.id,
          repoPath: repoPath || undefined,
          projectId: projectId || undefined
        }
      })
      .then((res) => {
        if (cancelled || res?.isError) return;
        const payload = extractPayload<MiniTaskEvidenceSummary>(res);
        if (payload) setEvidence(payload);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingEvidence(false);
      });
    return () => {
      cancelled = true;
    };
  }, [app, isReview, projectId, repoPath, task.id]);

  if (!isReview && feedbackList.length === 0) {
    return null;
  }

  const toggleAc = (index: number) => {
    setFailedAcIndices((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index].sort((a, b) => a - b)
    );
  };

  const handleSubmit = async (decision: 'approve' | 'request_changes') => {
    if (!app) return;
    if (decision === 'request_changes' && !comment.trim()) return;
    setSubmitting(true);
    try {
      const res = await app.callServerTool({
        name: 'gripm_app_review_task',
        arguments: {
          taskId: task.id,
          decision,
          comment: comment.trim(),
          failedAcIndices: decision === 'request_changes' && failedAcIndices.length > 0 ? failedAcIndices : undefined,
          repoPath: repoPath || undefined,
          projectId: projectId || undefined
        }
      });
      if (res?.isError) {
        onError(extractError(res));
        return;
      }
      const updated = extractPayload<MiniTaskDetail>(res);
      if (updated && updated.id) {
        setMode(null);
        setComment('');
        setFailedAcIndices([]);
        onReviewed(
          updated,
          decision === 'approve'
            ? `${task.id} approved and moved to ready.`
            : `Changes requested for ${task.id} - moved back to doing.`
        );
      }
    } catch (err: unknown) {
      onError(getErrorMessage(err, 'Failed to submit review decision.'));
    } finally {
      setSubmitting(false);
    }
  };

  const disabled = busy || submitting;
  const gateEntries = evidence ? Object.entries(evidence.gates || {}).filter(([, v]) => Boolean(v)) : [];

  return (
    <>
      {isReview && (
        <section className="detail-section">
          <span className="section-label">Review & Evidence</span>

          {loadingEvidence && !evidence ? (
            <span className="app-subtitle">Loading evidence summary...</span>
          ) : evidence ? (
            <div className="evidence-pills">
              <span className="evidence-pill">
                agent: {evidence.claimedBy || task.claimedBy || 'unclaimed'}
              </span>
              {evidence.git.available && (
                <>
                  <span className="evidence-pill">
                    branch: {evidence.git.branch || 'HEAD'}
                  </span>
                  <span className="evidence-pill">
                    diff: {evidence.git.totalFiles}f (+{evidence.git.insertions}/-{evidence.git.deletions})
                  </span>
                </>
              )}
              {gateEntries.map(([gateName, run]) => (
                <span
                  key={gateName}
                  className={`evidence-pill ${
                    run?.status === 'pass' ? 'gate-pass' : run?.status === 'fail' ? 'gate-fail' : ''
                  }`}
                >
                  {gateName}: {run?.status}
                </span>
              ))}
            </div>
          ) : null}

          {mode === null ? (
            <div className="actions-bar">
              <button
                type="button"
                className="btn review-btn btn-approve"
                disabled={disabled}
                onClick={() => setMode('approve')}
              >
                Approve (Ready)
              </button>
              <button
                type="button"
                className="btn review-btn btn-changes"
                disabled={disabled}
                onClick={() => setMode('request_changes')}
              >
                Request Changes (Doing)
              </button>
            </div>
          ) : (
            <div className="ac-list">
              <textarea
                aria-label="Review feedback comment"
                className="review-textarea"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={
                  mode === 'request_changes'
                    ? 'Required: explain what needs to be changed...'
                    : 'Optional approval note...'
                }
              />

              {mode === 'request_changes' && task.acceptanceCriteria.length > 0 && (
                <div className="ac-list">
                  <span className="app-subtitle">Flag ACs needing work (optional):</span>
                  {task.acceptanceCriteria.map((ac) => (
                    <label key={ac.index} className="ac-item">
                      <input
                        type="checkbox"
                        checked={failedAcIndices.includes(ac.index)}
                        disabled={disabled}
                        onChange={() => toggleAc(ac.index)}
                      />
                      <span>#{ac.index} {ac.text}</span>
                    </label>
                  ))}
                </div>
              )}

              <div className="actions-bar">
                <button
                  type="button"
                  className="btn review-btn"
                  disabled={disabled}
                  onClick={() => {
                    setMode(null);
                    setComment('');
                    setFailedAcIndices([]);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={`btn review-btn ${mode === 'approve' ? 'btn-approve' : 'btn-changes'}`}
                  disabled={disabled || (mode === 'request_changes' && !comment.trim())}
                  onClick={() => handleSubmit(mode)}
                >
                  {submitting
                    ? 'Submitting...'
                    : mode === 'approve'
                      ? 'Confirm Approve'
                      : 'Send Changes'}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {feedbackList.length > 0 && (
        <section className="detail-section">
          <span className="section-label">Review Feedback ({feedbackList.length})</span>
          <div className="feedback-list">
            {feedbackList.map((entry, idx) => (
              <div key={`${entry.timestamp}-${idx}`} className="feedback-item">
                <div className="feedback-header">
                  <span
                    className={`badge ${
                      entry.decision === 'approve' ? 'badge-status-ready' : 'badge-status-review'
                    }`}
                  >
                    {entry.decision === 'approve' ? 'APPROVED' : 'CHANGES_REQUESTED'}
                  </span>
                  <span className="app-subtitle">{entry.timestamp.slice(0, 16).replace('T', ' ')}</span>
                  {entry.reviewer && <span className="app-subtitle">{entry.reviewer}</span>}
                  {entry.failedAcIndices && entry.failedAcIndices.length > 0 && (
                    <span className="badge">
                      ACs: {entry.failedAcIndices.map((i) => `#${i}`).join(', ')}
                    </span>
                  )}
                </div>
                {entry.comment && <p className="feedback-comment">{entry.comment}</p>}
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
