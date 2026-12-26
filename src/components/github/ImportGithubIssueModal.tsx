import { useEffect, useState, type FC } from 'react';
import { CheckCircle2, ExternalLink, GitBranch, Import, Loader2, X } from 'lucide-react';
import type { GithubBridgeStatus, ImportGithubIssueResult } from '../../types/githubBridge';
import { Modal } from '../Modal';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useTranslation } from '../../utils/i18n';
import { getErrorMessage } from '../../utils/errors';
export interface ImportGithubIssueModalProps {
  isOpen: boolean;
  onClose: () => void;
  status: GithubBridgeStatus | null;
  isLoadingStatus: boolean;
  onImportIssue: (issueRef: string, priority?: 'low' | 'medium' | 'high') => Promise<ImportGithubIssueResult>;
}

export const ImportGithubIssueModal: FC<ImportGithubIssueModalProps> = ({
  isOpen,
  onClose,
  status,
  isLoadingStatus,
  onImportIssue
}) => {
  const { t } = useTranslation();
  const panelRef = useFocusTrap<HTMLDivElement>(isOpen, onClose);
  const [issueRef, setIssueRef] = useState<string>('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [imported, setImported] = useState<ImportGithubIssueResult | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setIssueRef('');
      setPriority('medium');
      setError(null);
      setImported(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const canImport = Boolean(status?.canImport);
  const transportLabel =
    status?.transport === 'gh'
      ? 'gh CLI (authenticated)'
      : status?.transport === 'token'
        ? 'GITHUB_TOKEN (env)'
        : t('github.transportOffline');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueRef.trim()) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await onImportIssue(issueRef.trim(), priority);
      setImported(result);
    } catch (err: unknown) {
      setError(getErrorMessage(err, t('github.importError')));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      panelRef={panelRef}
      maxWidth="max-w-lg"
      ariaLabel={t('github.importTitle')}
    >
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center shrink-0">
            <GitBranch className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {t('github.importTitle')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {t('github.importSubtitle')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-5 space-y-4">
        {/* Transport status pill */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            {t('github.transportLabel')}
          </span>
          <span
            className={`font-mono font-semibold ${
              canImport
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {isLoadingStatus ? t('common.loading') : transportLabel}
          </span>
        </div>

        {status?.detectedRepo && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t('github.detectedRepo')}{' '}
            <code className="font-mono text-slate-700 dark:text-slate-200">{status.detectedRepo}</code>
          </p>
        )}

        {imported ? (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold text-sm">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {t('github.importSuccess')}:{' '}
                <code className="font-mono">{imported.task?.code || imported.task?.id}</code>
              </span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-200">{imported.issue.title}</p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <a
                href={imported.issue.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                <span>{imported.issue.owner}/{imported.issue.repo}#{imported.issue.number}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="github-issue-ref"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {t('github.issueRefLabel')}
              </label>
              <input
                id="github-issue-ref"
                type="text"
                value={issueRef}
                onChange={(e) => setIssueRef(e.target.value)}
                placeholder={
                  status?.detectedRepo
                    ? `https://github.com/${status.detectedRepo}/issues/42 or #42`
                    : 'https://github.com/owner/repo/issues/42 or owner/repo#42'
                }
                className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="github-issue-priority"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {t('github.priorityLabel')}
              </label>
              <select
                id="github-issue-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
                className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="high">{t('priority.high')}</option>
                <option value="medium">{t('priority.medium')}</option>
                <option value="low">{t('priority.low')}</option>
              </select>
            </div>

            {!isLoadingStatus && !canImport && (
              <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 leading-relaxed">
                {t('github.offlineHint')}
              </p>
            )}

            {error && (
              <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !issueRef.trim() || !canImport}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Import className="w-4 h-4" />}
                <span>{t('github.importButton')}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};
