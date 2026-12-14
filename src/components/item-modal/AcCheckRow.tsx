import React from 'react';
import {
  Play,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  MinusCircle,
  Terminal,
  ChevronDown,
  Check,
  X,
} from 'lucide-react';
import type { AcCheckKind, AcCheckRunResult, AcCheckSpec } from '../../types';
import { useTranslation } from '../../utils/i18n';

export interface AcCheckRowProps {
  acIndex: number;
  acChecked: boolean;
  check?: AcCheckSpec;
  runResult?: AcCheckRunResult;
  isRunning: boolean;
  runError?: string | null;
  outputExpanded: boolean;
  editorOpen: boolean;
  canRun: boolean;
  onRunCheck: () => void;
  onToggleOutput: () => void;
  onMarkChecked: () => void;
  onUpdateCheck: (nextCheck?: AcCheckSpec) => void;
  onCloseEditor: () => void;
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export const AcCheckRow: React.FC<AcCheckRowProps> = ({
  acChecked,
  check,
  runResult,
  isRunning,
  runError,
  outputExpanded,
  editorOpen,
  canRun,
  onRunCheck,
  onToggleOutput,
  onMarkChecked,
  onUpdateCheck,
  onCloseEditor,
}) => {
  const { t } = useTranslation();

  const selectedKind: '' | AcCheckKind = check?.kind ?? '';
  const targetValue: string = check?.target ?? '';

  const getTargetPlaceholder = (kind: '' | AcCheckKind): string => {
    if (kind === 'script') return t('acCheck.placeholderScript');
    if (kind === 'rule') return t('acCheck.placeholderRule');
    if (kind === 'gate') return t('acCheck.placeholderGate');
    if (kind === 'test') return t('acCheck.placeholderTest');
    return '';
  };

  const handleKindChange = (nextKind: '' | AcCheckKind) => {
    if (!nextKind) {
      onUpdateCheck(undefined);
      return;
    }
    const nextTarget = nextKind === 'gate' && !targetValue ? 'check-loc' : targetValue;
    onUpdateCheck({
      kind: nextKind,
      target: nextTarget,
      raw: nextTarget ? `[check: ${nextKind}:${nextTarget}]` : '',
    });
  };

  const handleTargetChange = (nextTarget: string) => {
    if (!selectedKind) return;
    const trimmed = nextTarget.trim();
    onUpdateCheck({
      kind: selectedKind,
      target: nextTarget,
      raw: trimmed ? `[check: ${selectedKind}:${trimmed}]` : '',
    });
  };

  const renderStatusBadge = () => {
    if (!runResult) {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/10">
          <Clock className="w-3 h-3" />
          <span>{t('acCheck.statusPending')}</span>
        </span>
      );
    }
    if (runResult.status === 'pass') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-medium">
          <CheckCircle2 className="w-3 h-3" />
          <span>{t('acCheck.statusPass')}</span>
        </span>
      );
    }
    if (runResult.status === 'fail') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/25 font-medium">
          <XCircle className="w-3 h-3" />
          <span>{t('acCheck.statusFail')}</span>
        </span>
      );
    }
    if (runResult.status === 'unavailable') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/10">
          <MinusCircle className="w-3 h-3" />
          <span>{t('acCheck.statusUnavailable')}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 font-medium">
        <AlertTriangle className="w-3 h-3" />
        <span>{t('acCheck.statusError')}</span>
      </span>
    );
  };

  const hasConfiguredCheck = Boolean(check && check.kind && check.target.trim());

  if (!hasConfiguredCheck && !editorOpen) {
    return null;
  }

  return (
    <div className="pl-7 pr-1 pt-1 space-y-1.5 min-w-0">
      {hasConfiguredCheck && check && (
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-mono bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 max-w-full truncate">
            <Terminal className="w-3 h-3 shrink-0" />
            <span className="truncate">{`${check.kind}:${check.target.trim()}`}</span>
          </span>

          {renderStatusBadge()}

          {canRun && (
            <button
              type="button"
              onClick={onRunCheck}
              disabled={isRunning}
              className="min-h-[44px] sm:min-h-[28px] inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-indigo-600/15 hover:bg-indigo-600/25 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Play className="w-3 h-3 shrink-0" />
              <span>{isRunning ? t('acCheck.running') : t('acCheck.runBtn')}</span>
            </button>
          )}

          {runResult && runResult.status === 'pass' && !acChecked && (
            <button
              type="button"
              onClick={onMarkChecked}
              className="min-h-[44px] sm:min-h-[28px] inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <Check className="w-3 h-3 shrink-0" />
              <span>{t('acCheck.markChecked')}</span>
            </button>
          )}

          {runResult && (
            <button
              type="button"
              onClick={onToggleOutput}
              aria-expanded={outputExpanded}
              className="min-h-[44px] sm:min-h-[28px] inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <span>{outputExpanded ? t('acCheck.hideOutput') : t('acCheck.showOutput')}</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform duration-150 ${outputExpanded ? 'rotate-180' : ''}`}
              />
            </button>
          )}
        </div>
      )}

      {runError && (
        <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300 break-words">
          {runError}
        </div>
      )}

      {runResult && outputExpanded && (
        <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-black/30 border border-slate-200 dark:border-white/10 space-y-1.5 text-xs min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400 font-mono">
            <span>{`${t('acCheck.exitCode')}: ${runResult.exitCode ?? 'n/a'}`}</span>
            <span>{formatDuration(runResult.durationMs)}</span>
            <span className="truncate">{runResult.command}</span>
          </div>
          {runResult.summary && (
            <p className="text-xs text-slate-700 dark:text-slate-200 break-words">{runResult.summary}</p>
          )}
          {runResult.rawOutput && (
            <pre className="p-2 rounded bg-slate-900/95 text-slate-100 text-xs font-mono overflow-x-auto max-h-48 whitespace-pre-wrap break-words">
              {runResult.rawOutput}
            </pre>
          )}
        </div>
      )}

      {editorOpen && (
        <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] min-w-0">
          <select
            aria-label={t('acCheck.linkCheck')}
            value={selectedKind}
            onChange={(e) => handleKindChange(e.target.value as '' | AcCheckKind)}
            className="min-h-[44px] sm:min-h-[30px] px-2 py-1 rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <option value="">{t('acCheck.kindNone')}</option>
            <option value="script">{t('acCheck.kindScript')}</option>
            <option value="rule">{t('acCheck.kindRule')}</option>
            <option value="gate">{t('acCheck.kindGate')}</option>
            <option value="test">{t('acCheck.kindTest')}</option>
          </select>

          {selectedKind !== '' && (
            <input
              type="text"
              value={targetValue}
              onChange={(e) => handleTargetChange(e.target.value)}
              placeholder={getTargetPlaceholder(selectedKind)}
              className="min-h-[44px] sm:min-h-[30px] flex-1 min-w-[140px] px-2.5 py-1 rounded-md bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            />
          )}

          {selectedKind !== '' && (
            <button
              type="button"
              onClick={() => {
                onUpdateCheck(undefined);
                onCloseEditor();
              }}
              aria-label={t('acCheck.removeCheck')}
              title={t('acCheck.removeCheck')}
              className="min-h-[44px] min-w-[44px] sm:min-h-[30px] sm:min-w-[30px] flex items-center justify-center rounded-md text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
