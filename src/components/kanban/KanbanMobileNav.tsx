import React from 'react';
import type { BacklogItem, ColumnConfig, ViewMode } from '../../types';
import { useTranslation } from '../../utils/i18n';

interface KanbanMobileTabsProps {
  columns: ColumnConfig[];
  activeMobileCol: ColumnConfig | undefined;
  scopedItems: BacklogItem[];
  showIdeas: boolean;
  showPreviousDone: boolean;
  viewMode: ViewMode;
  isItemHistoricalDone: (item: BacklogItem) => boolean;
  onSelectCol: (colId: string) => void;
}

export const KanbanMobileTabs: React.FC<KanbanMobileTabsProps> = ({
  columns,
  activeMobileCol,
  scopedItems,
  showIdeas,
  showPreviousDone,
  viewMode,
  isItemHistoricalDone,
  onSelectCol
}) => {
  const { t } = useTranslation();

  const getRenderColumnTitle = (c: ColumnConfig) => {
    if (c.id === 'col-ideas') return t('kanban.colTitleIdeas');
    if (c.id === 'col-draft') return t('kanban.colTitleDraft');
    if (c.id === 'col-doing') return t('kanban.colTitleDoing');
    if (c.id === 'col-review') return t('kanban.colTitleReview');
    if (c.id === 'col-ready') return t('kanban.colTitleReady');
    if (c.id === 'col-done') return t('kanban.colTitleDone');
    if (c.id === 'col-dismissed') return t('kanban.colTitleDismissed');
    return c.title;
  };

  return (
    <div className="md:hidden pb-3">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 scrollbar-none -mx-4 px-4 sm:-mx-6 sm:px-6">
        {columns.map((col) => {
          const isSelected = activeMobileCol?.id === col.id;
          const count = scopedItems.filter((item) => {
            if (col.id === 'col-ideas') return item.status === 'ideas' || item.labels?.includes('idea');
            if (col.id === 'col-draft') {
              if (showIdeas && (item.status === 'ideas' || item.labels?.includes('idea'))) return false;
              if (viewMode === 'simplificada' && !showIdeas && item.status === 'ideas') return false;
              return col.statuses.includes(item.status);
            }
            if ((col.id === 'col-done' || col.statuses.includes('done')) && !showPreviousDone) {
              if (isItemHistoricalDone(item)) return false;
            }
            return col.statuses.includes(item.status);
          }).length;

          return (
            <button
              key={col.id}
              onClick={() => onSelectCol(col.id)}
              className={`min-h-[44px] flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-all shrink-0 active:scale-95 ${
                isSelected
                  ? 'bg-white dark:bg-white/[0.08] text-slate-900 dark:text-white shadow-sm border border-slate-200 dark:border-white/10 ring-1 ring-indigo-500/30'
                  : 'bg-slate-100 dark:bg-white/[0.03] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${col.dotColor}`} />
              <span>{getRenderColumnTitle(col)}</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                isSelected
                  ? 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 font-bold'
                  : 'bg-black/5 dark:bg-white/10 text-slate-500 dark:text-slate-400'
              }`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface KanbanMobileFooterProps {
  columns: ColumnConfig[];
  activeMobileIndex: number;
  onSelectCol: (colId: string) => void;
}

export const KanbanMobileFooter: React.FC<KanbanMobileFooterProps> = ({
  columns,
  activeMobileIndex,
  onSelectCol
}) => {
  return (
    <div className="flex items-center justify-between gap-3 pt-4">
      <button
        onClick={() => {
          if (activeMobileIndex > 0) {
            onSelectCol(columns[activeMobileIndex - 1].id);
          }
        }}
        disabled={activeMobileIndex <= 0}
        className="flex-1 min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.04] text-xs font-medium text-slate-700 dark:text-slate-300 disabled:opacity-40 transition-all active:scale-95"
      >
        ← {activeMobileIndex > 0 ? columns[activeMobileIndex - 1].title : 'Inicio'}
      </button>

      <span className="text-[11px] font-mono text-slate-400 shrink-0">
        {activeMobileIndex + 1} de {columns.length}
      </span>

      <button
        onClick={() => {
          if (activeMobileIndex < columns.length - 1) {
            onSelectCol(columns[activeMobileIndex + 1].id);
          }
        }}
        disabled={activeMobileIndex >= columns.length - 1}
        className="flex-1 min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.04] text-xs font-medium text-slate-700 dark:text-slate-300 disabled:opacity-40 transition-all active:scale-95"
      >
        {activeMobileIndex < columns.length - 1 ? columns[activeMobileIndex + 1].title : 'Fin'} →
      </button>
    </div>
  );
};
