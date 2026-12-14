import React, { useEffect, useState, useCallback } from 'react';
import {
  ShieldCheck,
  GitBranch,
  FolderGit2,
  Bot,
  FileDiff,
  ChevronDown,
  RefreshCw,
  Play,
  Terminal,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  MinusCircle,
} from 'lucide-react';
import type {
  ItemStatus,
  EvidenceGateName,
  EvidenceGateRun,
  TaskEvidencePayload,
} from '../../types';
import { fetchTaskEvidence, runTaskEvidenceGate } from '../../api';
import { useTranslation } from '../../utils/i18n';
import { PrEvidenceSummaryPanel } from './PrEvidenceSummaryPanel';

export interface ReviewEvidencePanelProps {
  taskId: string;
  projectId?: string;
  status: ItemStatus;
  claimedBy?: string;
}

const PLAYBOOK_GATES: readonly EvidenceGateName[] = ['check-loc', 'audit-ux', 'gate-qa'];

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const ReviewEvidencePanel: React.FC<ReviewEvidencePanelProps> = ({
  taskId,
  projectId,
  status,
  claimedBy,
}) => {
  const { t } = useTranslation();
  const isReview = status === 'review';
  const isRelevantStatus = isReview || status === 'doing' || status === 'ready';

  const [expanded, setExpanded] = useState<boolean>(isReview);
  const [evidence, setEvidence] = useState<TaskEvidencePayload | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [diffOpen, setDiffOpen] = useState<boolean>(false);
  const [runningGate, setRunningGate] = useState<EvidenceGateName | null>(null);
  const [expandedOutputs, setExpandedOutputs] = useState<Record<string, boolean>>({});
  const [verifyCommand, setVerifyCommand] = useState<string>('');
  const [runError, setRunError] = useState<string | null>(null);

  useEffect(() => {
    if (isReview) {
      setExpanded(true);
    }
  }, [isReview, taskId]);

  const loadEvidence = useCallback(async () => {
    if (!taskId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTaskEvidence(taskId, projectId);
      setEvidence(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('evidence.errorFetch'));
    } finally {
      setLoading(false);
    }
  }, [taskId, projectId, t]);

  useEffect(() => {
    if (!expanded || !taskId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchTaskEvidence(taskId, projectId)
      .then((data) => {
        if (!cancelled) setEvidence(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t('evidence.errorFetch'));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [expanded, taskId, projectId, t]);

  if (!taskId || !isRelevantStatus) {
    return null;
  }

  const handleRunGate = async (gate: EvidenceGateName, customCmd?: string) => {
    setRunningGate(gate);
    setRunError(null);
    try {
      const res = await runTaskEvidenceGate(taskId, {
        gate,
        verifyCommand: customCmd,
        projectId,
      });
      setEvidence(res.evidence);
      if (res.run.rawOutput) {
        setExpandedOutputs((prev) => ({ ...prev, [gate]: true }));
      }
    } catch (err: unknown) {
      setRunError(err instanceof Error ? err.message : t('evidence.errorFetch'));
    } finally {
      setRunningGate(null);
    }
  };

  const toggleGateOutput = (gate: string) => {
    setExpandedOutputs((prev) => ({ ...prev, [gate]: !prev[gate] }));
  };

  const renderGateBadge = (run?: EvidenceGateRun) => {
    if (!run) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-400">
          <MinusCircle className="w-3 h-3" />
          <span>{t('evidence.gateNotRun')}</span>
        </span>
      );
    }
    if (run.status === 'pass') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-medium">
          <CheckCircle2 className="w-3 h-3" />
          <span>{t('evidence.gatePass')}</span>
        </span>
      );
    }
    if (run.status === 'fail') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/25 font-medium">
          <XCircle className="w-3 h-3" />
          <span>{t('evidence.gateFail')}</span>
        </span>
      );
    }
    if (run.status === 'unavailable') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/10">
          <MinusCircle className="w-3 h-3" />
          <span>{t('evidence.gateUnavailable')}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 font-medium">
        <AlertTriangle className="w-3 h-3" />
        <span>{t('evidence.gateError')}</span>
      </span>
    );
  };

  const effectiveClaimedBy = evidence?.claimedBy || claimedBy || null;
  const gatesMap = evidence?.gates || {};
  const recordedGateCount = Object.keys(gatesMap).length;
  const verifyRun = gatesMap.verifyCommand;

  return (
    <div
      className={`rounded-xl border overflow-hidden transition-all min-w-0 ${
        isReview
          ? 'bg-indigo-50/40 dark:bg-indigo-500/[0.04] border-indigo-200 dark:border-indigo-500/25'
          : 'bg-slate-50 dark:bg-white/[0.02] border-slate-200 dark:border-white/[0.08]'
      }`}
    >
      <div className="px-3 py-2 flex items-center justify-between gap-2 min-w-0">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="min-h-[44px] sm:min-h-[32px] flex-1 flex items-center gap-2 text-left min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
            {t('evidence.title')}
          </span>
          {evidence?.git.available && evidence.git.totalFiles > 0 && (
            <span className="px-1.5 py-0.5 rounded text-xs font-mono bg-slate-100 dark:bg-white/[0.07] text-slate-700 dark:text-slate-300 shrink-0">
              +{evidence.git.insertions} / -{evidence.git.deletions}
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 text-slate-400 shrink-0 ml-auto transition-transform duration-200 ${
              expanded ? 'rotate-0' : '-rotate-90'
            }`}
          />
        </button>

        {expanded && (
          <button
            type="button"
            onClick={loadEvidence}
            disabled={loading}
            aria-label={t('evidence.refresh')}
            title={t('evidence.refresh')}
            className="min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] px-2 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.08] disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {expanded && (
        <div className="p-3 border-t border-slate-200 dark:border-white/[0.06] space-y-3 bg-white/70 dark:bg-black/15 min-w-0">
          {loading && !evidence && (
            <p className="text-xs text-slate-600 dark:text-slate-400 py-1">{t('evidence.loading')}</p>
          )}

          {error && (
            <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-slate-300 break-words">
              {error}
            </div>
          )}

          {/* Identity & Git Context */}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 max-w-full min-w-0">
              <Bot className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span className="text-slate-500 dark:text-slate-400 shrink-0">{t('evidence.claimedBy')}:</span>
              <span className="font-mono truncate">
                {effectiveClaimedBy || t('evidence.unclaimed')}
              </span>
            </span>

            {evidence?.git.available ? (
              <>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 max-w-full min-w-0">
                  <GitBranch className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span className="font-mono truncate">{evidence.git.branch || 'HEAD'}</span>
                </span>
                {evidence.git.worktreePath && (
                  <span
                    title={evidence.git.worktreePath}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 max-w-full min-w-0"
                  >
                    <FolderGit2 className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    <span className="font-mono truncate">
                      {evidence.git.isLinkedWorktree
                        ? t('evidence.worktreeLinked')
                        : evidence.git.worktreePath.split(/[\\/]/).pop()}
                    </span>
                  </span>
                )}
              </>
            ) : (
              evidence && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-400">
                  <GitBranch className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('evidence.noGit')}</span>
                </span>
              )
            )}
          </div>

          {/* Git Diff Summary & Expandable Viewer */}
          {evidence?.git.available && (
            <div className="rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] p-2.5 space-y-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <FileDiff className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>{t('evidence.diffTitle')}</span>
                  {evidence.git.totalFiles > 0 && (
                    <span className="text-slate-500 dark:text-slate-400 font-mono text-xs">
                      {t('evidence.diffFiles', { count: evidence.git.totalFiles })} (
                      <span className="text-emerald-600 dark:text-emerald-400">+{evidence.git.insertions}</span>
                      {' / '}
                      <span className="text-rose-600 dark:text-rose-400">-{evidence.git.deletions}</span>)
                    </span>
                  )}
                </div>

                {evidence.git.diffSnippet && (
                  <button
                    type="button"
                    onClick={() => setDiffOpen((prev) => !prev)}
                    className="min-h-[44px] sm:min-h-[30px] px-2.5 rounded-md text-xs font-medium bg-slate-200/70 dark:bg-white/[0.07] hover:bg-slate-200 dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    {diffOpen ? t('evidence.diffHide') : t('evidence.diffShow')}
                  </button>
                )}
              </div>

              {evidence.git.totalFiles === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-400">{t('evidence.diffClean')}</p>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {evidence.git.files.map((f) => (
                    <span
                      key={f.path}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono bg-white dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 max-w-full break-all"
                    >
                      <span>{f.path}</span>
                      {(f.insertions > 0 || f.deletions > 0) && (
                        <span className="text-xs text-slate-500">
                          +{f.insertions}/-{f.deletions}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              )}

              {diffOpen && evidence.git.diffSnippet && (
                <div className="space-y-1 min-w-0">
                  {evidence.git.truncated && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('evidence.diffTruncated')}</p>
                  )}
                  <pre className="w-full max-w-full max-h-64 overflow-x-auto overflow-y-auto p-2.5 rounded-lg bg-slate-900 text-slate-100 text-xs leading-relaxed font-mono">
                    {evidence.git.diffSnippet}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* Gates List */}
          <div className="space-y-2 min-w-0">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                {t('evidence.gatesTitle')}
              </span>
              {recordedGateCount === 0 && (
                <span className="text-xs text-slate-500 dark:text-slate-400 truncate">{t('evidence.gatesEmpty')}</span>
              )}
            </div>

            {runError && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs break-words">
                {runError}
              </div>
            )}

            <div className="space-y-1.5">
              {PLAYBOOK_GATES.map((gate) => {
                const run = gatesMap[gate];
                const isRunning = runningGate === gate;
                const outputOpen = Boolean(expandedOutputs[gate]);
                return (
                  <div
                    key={gate}
                    className="rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] p-2 space-y-1.5 min-w-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-mono font-medium text-slate-800 dark:text-slate-200">
                          {gate}
                        </span>
                        {renderGateBadge(run)}
                        {run && (
                          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                            {formatDuration(run.durationMs)} - {formatShortTime(run.ranAt)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {run?.rawOutput && (
                          <button
                            type="button"
                            onClick={() => toggleGateOutput(gate)}
                            className="min-h-[44px] sm:min-h-[30px] px-2.5 rounded-md text-xs bg-slate-200/70 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                          >
                            {outputOpen ? t('evidence.gateHideOutput') : t('evidence.gateShowOutput')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRunGate(gate)}
                          disabled={runningGate !== null}
                          className="min-h-[44px] sm:min-h-[30px] px-2.5 inline-flex items-center gap-1 rounded-md text-xs font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                        >
                          <Play className="w-3 h-3" />
                          <span>{isRunning ? t('evidence.gateRunning') : t('evidence.gateRun')}</span>
                        </button>
                      </div>
                    </div>

                    {run?.summary && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 break-words">{run.summary}</p>
                    )}

                    {outputOpen && run?.rawOutput && (
                      <pre className="w-full max-w-full max-h-48 overflow-x-auto overflow-y-auto p-2 rounded bg-slate-900 text-slate-100 text-xs font-mono">
                        {run.rawOutput}
                      </pre>
                    )}
                  </div>
                );
              })}

              {/* Custom verifyCommand Runner (SEC-01) */}
              <div className="rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] p-2 space-y-2 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor={`evidence-verify-cmd-${taskId}`}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <Terminal className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <span>{t('evidence.verifyLabel')}</span>
                  </label>
                  {renderGateBadge(verifyRun)}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    id={`evidence-verify-cmd-${taskId}`}
                    type="text"
                    value={verifyCommand}
                    onChange={(e) => setVerifyCommand(e.target.value)}
                    placeholder={t('evidence.verifyPlaceholder')}
                    className="flex-1 min-w-0 min-h-[44px] sm:min-h-[34px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleRunGate('verifyCommand', verifyCommand)}
                    disabled={runningGate !== null || !verifyCommand.trim()}
                    className="min-h-[44px] sm:min-h-[34px] px-3 inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    <Play className="w-3 h-3" />
                    <span>
                      {runningGate === 'verifyCommand' ? t('evidence.gateRunning') : t('evidence.gateRun')}
                    </span>
                  </button>
                </div>

                {verifyRun && (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
                        <span className="font-mono">{verifyRun.command}</span> - {verifyRun.summary} (
                        {formatDuration(verifyRun.durationMs)})
                      </p>
                      {verifyRun.rawOutput && (
                        <button
                          type="button"
                          onClick={() => toggleGateOutput('verifyCommand')}
                          className="min-h-[44px] sm:min-h-[28px] px-2 rounded text-xs bg-slate-200/70 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                        >
                          {expandedOutputs.verifyCommand
                            ? t('evidence.gateHideOutput')
                            : t('evidence.gateShowOutput')}
                        </button>
                      )}
                    </div>
                    {expandedOutputs.verifyCommand && verifyRun.rawOutput && (
                      <pre className="w-full max-w-full max-h-48 overflow-x-auto overflow-y-auto p-2 rounded bg-slate-900 text-slate-100 text-xs font-mono">
                        {verifyRun.rawOutput}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <PrEvidenceSummaryPanel taskId={taskId} projectId={projectId} />
        </div>
      )}
    </div>
  );
};
