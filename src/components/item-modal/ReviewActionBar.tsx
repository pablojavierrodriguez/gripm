import React, { useState } from 'react';
import {
  CheckCircle2,
  RotateCcw,
  MessageSquare,
  AlertCircle,
  Clock,
  User,
} from 'lucide-react';
import type {
  AcceptanceCriterion,
  BacklogItem,
  ItemStatus,
  ReviewDecision,
  ReviewFeedbackEntry,
} from '../../types';
import { reviewTask } from '../../api';
import { useTranslation } from '../../utils/i18n';

export interface ReviewActionBarProps {
  taskId: string;
  projectId?: string;
  status: ItemStatus;
  expectedMtime?: number;
  acceptanceCriteria?: AcceptanceCriterion[];
  reviewFeedback?: ReviewFeedbackEntry[];
  onReviewSubmitted: (updatedItem: BacklogItem, decision: ReviewDecision) => void;
}

function formatReviewTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  } catch {
    return iso;
  }
}

export const ReviewActionBar: React.FC<ReviewActionBarProps> = ({
  taskId,
  projectId,
  status,
  expectedMtime,
  acceptanceCriteria = [],
  reviewFeedback = [],
  onReviewSubmitted,
}) => {
  const { t } = useTranslation();
  const isReview = status === 'review';
  const hasHistory = reviewFeedback.length > 0;

  const [activeMode, setActiveMode] = useState<ReviewDecision | null>(null);
  const [comment, setComment] = useState<string>('');
  const [reviewer, setReviewer] = useState<string>('');
  const [failedAcIndices, setFailedAcIndices] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [gatekeeperBlocked, setGatekeeperBlocked] = useState<boolean>(false);

  if (!taskId || (!isReview && !hasHistory)) {
    return null;
  }

  const resetForm = () => {
    setActiveMode(null);
    setComment('');
    setFailedAcIndices([]);
    setError(null);
    setGatekeeperBlocked(false);
  };

  const toggleAc = (index: number) => {
    setFailedAcIndices((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index].sort((a, b) => a - b)
    );
  };

  const handleSubmit = async (decision: ReviewDecision, force = false) => {
    if (decision === 'request_changes' && !comment.trim()) return;
    setSubmitting(true);
    setError(null);
    setGatekeeperBlocked(false);

    try {
      const res = await reviewTask(taskId, {
        decision,
        comment: comment.trim(),
        reviewer: reviewer.trim() || undefined,
        failedAcIndices: decision === 'request_changes' && failedAcIndices.length > 0 ? failedAcIndices : undefined,
        projectId,
        expectedMtime,
        force,
      });
      resetForm();
      onReviewSubmitted(res.task, decision);
    } catch (err: unknown) {
      const e = err as Error & { gatekeeperBlocked?: boolean };
      setError(e?.message || t('review.errorSubmit'));
      if (e?.gatekeeperBlocked) {
        setGatekeeperBlocked(true);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmitRequestChanges = comment.trim().length > 0 && !submitting;

  return (
    <div className="space-y-3 min-w-0">
      {isReview && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-500/[0.05] p-3 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {t('review.title')}
            </span>

            {activeMode === null && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveMode('approve');
                    setError(null);
                    setGatekeeperBlocked(false);
                  }}
                  disabled={submitting}
                  className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{t('review.approveBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveMode('request_changes');
                    setError(null);
                    setGatekeeperBlocked(false);
                  }}
                  disabled={submitting}
                  className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white shadow-sm transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>{t('review.requestChangesBtn')}</span>
                </button>
              </div>
            )}
          </div>

          {activeMode !== null && (
            <div className="space-y-2.5 pt-2 border-t border-indigo-200/70 dark:border-indigo-500/20 min-w-0">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {activeMode === 'approve'
                  ? t('review.approveConfirmTitle')
                  : t('review.requestChangesTitle')}
              </p>

              <div className="space-y-1">
                <label
                  htmlFor={`review-comment-${taskId}`}
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  {t('review.commentLabel')}
                  {activeMode === 'request_changes' && (
                    <span className="text-rose-500 ml-1">*</span>
                  )}
                </label>
                <textarea
                  id={`review-comment-${taskId}`}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={3}
                  placeholder={
                    activeMode === 'request_changes'
                      ? t('review.commentRequiredPlaceholder')
                      : t('review.commentOptionalPlaceholder')
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-white dark:bg-black/25 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 resize-y"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor={`review-reviewer-${taskId}`}
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  {t('review.reviewerLabel')}
                </label>
                <input
                  id={`review-reviewer-${taskId}`}
                  type="text"
                  value={reviewer}
                  onChange={(e) => setReviewer(e.target.value)}
                  placeholder={t('review.reviewerPlaceholder')}
                  className="w-full min-h-[44px] sm:min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-black/25 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                />
              </div>

              {activeMode === 'request_changes' && acceptanceCriteria.length > 0 && (
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t('review.failedAcsLabel')}
                  </span>
                  <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                    {acceptanceCriteria.map((ac) => {
                      const selected = failedAcIndices.includes(ac.index);
                      return (
                        <label
                          key={ac.index}
                          className={`min-h-[44px] sm:min-h-[34px] px-2.5 py-1.5 rounded-lg border flex items-center gap-2 text-xs cursor-pointer transition-colors ${
                            selected
                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-900 dark:text-amber-200'
                              : 'bg-white/80 dark:bg-white/[0.03] border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleAc(ac.index)}
                            className="w-4 h-4 rounded accent-amber-600 shrink-0"
                          />
                          <span className="break-words">
                            <span className="font-mono font-semibold mr-1">#{ac.index}</span>
                            {ac.text}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs leading-relaxed break-words space-y-2"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="whitespace-pre-wrap break-words">{error}</span>
                  </div>
                  {gatekeeperBlocked && activeMode === 'approve' && (
                    <button
                      type="button"
                      onClick={() => handleSubmit('approve', true)}
                      disabled={submitting}
                      className="min-h-[44px] sm:min-h-[34px] px-3 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      {t('review.forceApproveBtn')}
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={resetForm}
                  disabled={submitting}
                  className="min-h-[44px] px-3.5 rounded-lg text-xs font-medium bg-slate-200/80 dark:bg-white/[0.08] hover:bg-slate-200 dark:hover:bg-white/[0.14] text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  {t('review.cancel')}
                </button>
                {activeMode === 'approve' ? (
                  <button
                    type="button"
                    onClick={() => handleSubmit('approve', false)}
                    disabled={submitting}
                    className="min-h-[44px] px-4 inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{submitting ? t('review.submitting') : t('review.submitApprove')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSubmit('request_changes', false)}
                    disabled={!canSubmitRequestChanges}
                    className="min-h-[44px] px-4 inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    <span>{submitting ? t('review.submitting') : t('review.submitRequestChanges')}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {hasHistory && (
        <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.02] p-3 space-y-2.5 min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <MessageSquare className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            <span>{t('review.historyTitle')}</span>
            <span className="px-1.5 py-0.5 rounded-full text-xs font-mono bg-slate-200/70 dark:bg-white/[0.08] text-slate-600 dark:text-slate-300">
              {reviewFeedback.length}
            </span>
          </div>

          <ul className="space-y-2">
            {reviewFeedback.map((entry, idx) => {
              const isApproved = entry.decision === 'approve';
              return (
                <li
                  key={`${entry.timestamp}-${idx}`}
                  className="rounded-lg border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-black/20 p-2.5 space-y-1.5 min-w-0"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${
                        isApproved
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25'
                      }`}
                    >
                      {isApproved ? (
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                      ) : (
                        <RotateCcw className="w-3 h-3 shrink-0" />
                      )}
                      <span>
                        {isApproved ? t('review.badgeApproved') : t('review.badgeChangesRequested')}
                      </span>
                    </span>

                    <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>{formatReviewTimestamp(entry.timestamp)}</span>
                    </span>

                    {entry.reviewer && (
                      <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                        <User className="w-3 h-3 shrink-0" />
                        <span>{entry.reviewer}</span>
                      </span>
                    )}

                    {entry.failedAcIndices && entry.failedAcIndices.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        {entry.failedAcIndices.map((acIdx) => (
                          <span
                            key={acIdx}
                            className="px-1.5 py-0.5 rounded font-mono text-xs bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/25"
                          >
                            AC #{acIdx}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {entry.comment && (
                    <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200 break-words whitespace-pre-wrap">
                      {entry.comment}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};
