import type React from 'react';
import {
  FileText,
  CheckSquare,
  Square,
  Sparkles,
  AlertCircle,
  Layers,
} from 'lucide-react';
import type { Project } from '../../types';
import type { UniversalImportItem } from '../../utils/universalImporter';
import { useTranslation } from '../../utils/i18n';

interface ImportPreviewPanelProps {
  items: UniversalImportItem[];
  selectedCount: number;
  detectedLabel: string;
  currentProj?: Project;
  errorMessage: string | null;
  onToggleSelectAll: () => void;
  onToggleSelectItem: (tempId: string) => void;
  onUpdateItemField: (tempId: string, field: keyof UniversalImportItem, value: unknown) => void;
}

export const ImportPreviewPanel: React.FC<ImportPreviewPanelProps> = ({
  items,
  selectedCount,
  detectedLabel,
  currentProj,
  errorMessage,
  onToggleSelectAll,
  onToggleSelectItem,
  onUpdateItemField,
}) => {
  const { t } = useTranslation();

  return (
    <div className="lg:col-span-7 flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950/40">
      {/* Table Action Bar */}
      <div className="px-5 py-3 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between bg-slate-50 dark:bg-white/[0.02]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleSelectAll}
            className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {items.length > 0 && items.every((i) => i.selected) ? (
              <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            ) : (
              <Square className="w-4 h-4 text-slate-600 dark:text-slate-500" />
            )}
            <span>{t('import.selectAll')}</span>
          </button>

          <span className="text-xs text-slate-600 dark:text-slate-500">|</span>

          <span className="text-xs text-slate-600 dark:text-slate-400">
            {t('import.detectedCount', { count: selectedCount, total: items.length })}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-lg text-xs font-medium bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{detectedLabel}</span>
          </span>

          {currentProj && (
            <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
              <Layers className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
              <span>
                {t('import.prefixLabel')}{' '}
                <strong className="text-indigo-700 dark:text-indigo-300 font-mono">
                  {currentProj.codePrefix}
                </strong>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Error Message if any */}
      {errorMessage && (
        <div className="m-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Table List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {items.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-slate-600 dark:text-slate-500 text-xs gap-2">
            <FileText className="w-8 h-8 text-slate-600" />
            <span>{t('import.noTasksDetected')}</span>
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.tempId}
              className={`p-3 rounded-xl border transition-all ${
                item.selected
                  ? 'bg-slate-50 dark:bg-white/[0.03] border-indigo-500/40 shadow-sm'
                  : 'bg-slate-50 dark:bg-white/[0.01] border-white/[0.04] opacity-60'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <button
                  type="button"
                  onClick={() => onToggleSelectItem(item.tempId)}
                  className="mt-0.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  {item.selected ? (
                    <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-600" />
                  )}
                </button>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center gap-2">
                    {item.originalKey && (
                      <span className="px-1.5 py-0.5 rounded text-xs font-mono font-semibold bg-slate-200 dark:bg-white/[0.08] text-slate-700 dark:text-slate-300">
                        {item.originalKey}
                      </span>
                    )}
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) => onUpdateItemField(item.tempId, 'title', e.target.value)}
                      className="w-full bg-transparent text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-b border-indigo-500"
                    />
                  </div>

                  {item.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>
                  )}

                  <div className="flex items-center gap-2 flex-wrap pt-0.5">
                    {/* Status Badge */}
                    <select
                      value={item.status}
                      onChange={(e) => onUpdateItemField(item.tempId, 'status', e.target.value)}
                      className="appearance-none px-2 py-0.5 rounded text-xs font-medium bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 focus:outline-none"
                    >
                      <option value="draft" className="bg-white dark:bg-slate-900">{t('status.draft')}</option>
                      <option value="doing" className="bg-white dark:bg-slate-900">{t('status.doing')}</option>
                      <option value="review" className="bg-white dark:bg-slate-900">{t('status.review')}</option>
                      <option value="ready" className="bg-white dark:bg-slate-900">{t('status.ready')}</option>
                      <option value="done" className="bg-white dark:bg-slate-900">{t('status.done')}</option>
                      <option value="cancelled" className="bg-white dark:bg-slate-900">{t('status.cancelled')}</option>
                    </select>

                    {/* Priority Badge */}
                    <select
                      value={item.priority}
                      onChange={(e) => onUpdateItemField(item.tempId, 'priority', e.target.value)}
                      className="appearance-none px-2 py-0.5 rounded text-xs font-medium bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 focus:outline-none"
                    >
                      <option value="p0" className="bg-white dark:bg-slate-900">{t('priority.urgent')}</option>
                      <option value="p1" className="bg-white dark:bg-slate-900">{t('priority.high')}</option>
                      <option value="p2" className="bg-white dark:bg-slate-900">{t('priority.medium')}</option>
                      <option value="p3" className="bg-white dark:bg-slate-900">{t('priority.low')}</option>
                    </select>

                    {/* Type Badge */}
                    <select
                      value={item.type}
                      onChange={(e) => onUpdateItemField(item.tempId, 'type', e.target.value)}
                      className="appearance-none px-2 py-0.5 rounded text-xs font-medium bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 focus:outline-none"
                    >
                      <option value="feature" className="bg-white dark:bg-slate-900">{t('type.feature')}</option>
                      <option value="bug" className="bg-white dark:bg-slate-900">{t('type.bug')}</option>
                      <option value="tech_debt" className="bg-white dark:bg-slate-900">{t('type.tech_debt')}</option>
                      <option value="ux" className="bg-white dark:bg-slate-900">{t('type.ux')}</option>
                      <option value="epic" className="bg-white dark:bg-slate-900">Epic</option>
                    </select>

                    {item.estimate !== undefined && item.estimate !== '' && (
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                        {item.estimate} pts
                      </span>
                    )}

                    {item.acceptanceCriteria && item.acceptanceCriteria.length > 0 && (
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                        {item.acceptanceCriteria.length} AC
                      </span>
                    )}

                    {item.milestone && (
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
                        {item.milestone}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
