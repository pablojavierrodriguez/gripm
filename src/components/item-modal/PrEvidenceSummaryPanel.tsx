import { useState, type FC } from 'react';
import { Check, Copy, ExternalLink, GitPullRequest, Loader2, Send } from 'lucide-react';
import { fetchPrEvidenceSummary, publishPrEvidenceComment } from '../../api';
import { useTranslation } from '../../utils/i18n';
import { getErrorMessage } from '../../utils/errors';
export interface PrEvidenceSummaryPanelProps {
  taskId: string;
  projectId?: string;
}

export const PrEvidenceSummaryPanel: FC<PrEvidenceSummaryPanelProps> = ({
  taskId,
  projectId
}) => {
  const { t } = useTranslation();
  const [isCopying, setIsCopying] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [showPublishForm, setShowPublishForm] = useState<boolean>(false);
  const [prRef, setPrRef] = useState<string>('');
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [canPublish, setCanPublish] = useState<boolean | null>(null);
  const [detectedRepo, setDetectedRepo] = useState<string | null>(null);

  const handleCopyMarkdown = async () => {
    setFeedbackError(null);
    setIsCopying(true);
    try {
      const summary = await fetchPrEvidenceSummary(taskId, projectId);
      setCanPublish(summary.canPublish);
      setDetectedRepo(summary.detectedRepo);
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summary.markdown);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch (err: unknown) {
      setFeedbackError(getErrorMessage(err, t('github.copyError')));
    } finally {
      setIsCopying(false);
    }
  };

  const handleTogglePublish = async () => {
    const next = !showPublishForm;
    setShowPublishForm(next);
    setFeedbackError(null);
    if (next && canPublish === null) {
      try {
        const summary = await fetchPrEvidenceSummary(taskId, projectId);
        setCanPublish(summary.canPublish);
        setDetectedRepo(summary.detectedRepo);
      } catch {
        setCanPublish(false);
      }
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prRef.trim()) return;
    setFeedbackError(null);
    setPublishedUrl(null);
    setIsPublishing(true);
    try {
      const result = await publishPrEvidenceComment(taskId, prRef.trim(), projectId);
      setPublishedUrl(result.commentUrl || `PR #${result.prNumber} (${result.repo})`);
      setPrRef('');
    } catch (err: unknown) {
      setFeedbackError(getErrorMessage(err, t('github.publishError')));
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <GitPullRequest className="w-3.5 h-3.5 text-indigo-500" />
          <span>{t('github.prBridgeTitle')}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopyMarkdown()}
            disabled={isCopying}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            {isCopying ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>
              {copied
                ? t('github.copiedMarkdown')
                : t('github.copyMarkdown')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleTogglePublish()}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{t('github.postToPr')}</span>
          </button>
        </div>
      </div>

      {showPublishForm && (
        <form onSubmit={(e) => void handlePublish(e)} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={prRef}
            onChange={(e) => setPrRef(e.target.value)}
            placeholder={
              detectedRepo
                ? `PR # or URL (origin: ${detectedRepo})`
                : 'PR URL or owner/repo#42'
            }
            className="flex-1 min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={isPublishing || !prRef.trim() || canPublish === false}
            className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
          >
            {isPublishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{t('github.publishNow')}</span>
          </button>
        </form>
      )}

      {showPublishForm && canPublish === false && (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          {t('github.offlinePublishHint')}
        </p>
      )}

      {publishedUrl && (
        <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
          <Check className="w-3.5 h-3.5 shrink-0" />
          {publishedUrl.startsWith('http') ? (
            <a href={publishedUrl} target="_blank" rel="noreferrer" className="underline inline-flex items-center gap-1">
              <span>{t('github.commentPosted')}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          ) : (
            <span>{t('github.commentPosted')} ({publishedUrl})</span>
          )}
        </div>
      )}

      {feedbackError && (
        <p className="text-xs text-rose-600 dark:text-rose-400">{feedbackError}</p>
      )}
    </div>
  );
};
