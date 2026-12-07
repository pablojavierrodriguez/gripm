import React, { useState } from 'react';
import { CalendarOff, ChevronDown, ChevronUp } from 'lucide-react';
import type { BacklogItem } from '../../types';
import { useTranslation } from '../../utils/i18n';

interface TimelineUnscheduledPanelProps {
  items: BacklogItem[];
  onClickItem: (item: BacklogItem) => void;
}

export const TimelineUnscheduledPanel: React.FC<TimelineUnscheduledPanelProps> = ({
  items,
  onClickItem
}) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(true);

  if (items.length === 0) return null;

  const title = t('roadmap.unscheduledTitle');

  return (
    <section
      aria-label={title}
      className="shrink-0 border-t border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#090d15] z-20"
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-label={`${title} (${items.length})`}
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full min-h-[44px] px-4 py-2 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] active:bg-slate-100 dark:active:bg-white/[0.06] transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="p-1.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 shrink-0">
            <CalendarOff className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 shrink-0">
            {title}
          </span>
          <span className="px-2 py-0.5 rounded-full text-xs font-mono tabular-nums font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 shrink-0">
            {items.length}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 truncate hidden sm:inline">
            {t('roadmap.unscheduledHint')}
          </span>
        </div>

        <span className="text-slate-400 dark:text-slate-500 shrink-0">
          {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
        </span>
      </button>

      {isOpen && (
        <div className="max-h-44 overflow-y-auto px-4 pb-3 pt-1 border-t border-slate-100 dark:border-white/[0.04] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onClickItem(item)}
              className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] hover:bg-indigo-50/60 dark:hover:bg-indigo-500/[0.06] active:scale-[0.99] transition-all flex items-center justify-between gap-2 min-w-0 text-left"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {item.code && (
                  <span
                    className="text-xs font-mono font-medium text-slate-500 dark:text-slate-400 shrink-0 max-w-[96px] truncate"
                    title={item.code}
                  >
                    {item.code}
                  </span>
                )}
                <span
                  className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate min-w-0 flex-1"
                  title={item.title}
                >
                  {item.title}
                </span>
              </div>

              <span
                className={`px-1.5 py-0.5 rounded text-xs font-mono uppercase font-medium shrink-0 ${
                  item.status === 'ready' || item.status === 'done'
                    ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20'
                    : 'text-slate-500 dark:text-slate-400 bg-slate-200/70 dark:bg-white/[0.06]'
                }`}
              >
                {item.status}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
};
