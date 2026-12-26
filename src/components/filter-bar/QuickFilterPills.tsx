import type { FC } from 'react';
import { X, RotateCcw } from 'lucide-react';
import type { CustomItemTypeConfig, ItemType, Priority } from '../../types';
import { useTranslation } from '../../utils/i18n';
import type { ActiveFilterChip } from './filterChips';

interface QuickFilterPillsProps {
  activeChips: ActiveFilterChip[];
  activeFiltersCount: number;
  customItemTypes: CustomItemTypeConfig[];
  selectedTypes: Set<ItemType>;
  selectedPriorities: Set<Priority>;
  onRemoveChip: (chip: ActiveFilterChip) => void;
  onQuickType: (t: ItemType | 'all') => void;
  onQuickPriority: (p: Priority | 'all') => void;
  onResetFilters: () => void;
}

const PRIORITY_PILLS = [
  { id: 'p0', label: 'P0', dot: 'bg-rose-500' },
  { id: 'p1', label: 'P1', dot: 'bg-amber-500' },
  { id: 'p2', label: 'P2', dot: 'bg-yellow-400' },
  { id: 'p3', label: 'P3', dot: 'bg-slate-400' },
] as const;

export const QuickFilterPills: FC<QuickFilterPillsProps> = ({
  activeChips,
  activeFiltersCount,
  customItemTypes,
  selectedTypes,
  selectedPriorities,
  onRemoveChip,
  onQuickType,
  onQuickPriority,
  onResetFilters,
}) => {
  const { t } = useTranslation();

  return (
    <div className="flex items-center gap-2 flex-1 min-w-0 overflow-x-auto scrollbar-none scroll-smooth">
      {/* Active Dismissible Filter Chips (DEV-272) */}
      {activeChips.length > 0 && (
        <div
          className="flex items-center gap-1.5 shrink-0"
          role="region"
          aria-label={t('filter.filters')}
        >
          {activeChips.map((chip) => (
            <span
              key={chip.id}
              className="inline-flex items-center gap-1.5 h-8 pl-2.5 pr-1.5 rounded-lg text-xs font-medium bg-indigo-500/10 dark:bg-indigo-500/15 border border-indigo-500/25 text-indigo-700 dark:text-indigo-300 animate-in fade-in zoom-in-95 duration-100 shrink-0 select-none group"
            >
              <span className="text-indigo-500/75 dark:text-indigo-400/75 font-normal">
                {chip.dimension}:
              </span>
              <span className="font-semibold">{chip.value}</span>
              <button
                type="button"
                onClick={() => onRemoveChip(chip)}
                aria-label={`${t('common.clear')} ${chip.dimension}: ${chip.value}`}
                title={`${t('common.clear')} ${chip.dimension}: ${chip.value}`}
                className="min-h-[22px] min-w-[22px] flex items-center justify-center p-0.5 ml-0.5 rounded-md text-indigo-400 hover:text-indigo-700 dark:hover:text-white hover:bg-indigo-500/20 active:bg-indigo-500/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 transition-colors cursor-pointer touch-manipulation"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="h-4 w-px bg-slate-200 dark:bg-white/10 hidden sm:block shrink-0" />

      {/* Quick Type Filter Pills */}
      <div className="hidden sm:flex items-center gap-1 bg-slate-100 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.06] p-0.5 rounded-lg text-xs shrink-0">
        <button
          type="button"
          onClick={() => onQuickType('all')}
          className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
            selectedTypes.size === 0
              ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          {t('common.all')}
        </button>
        {[
          { id: 'bug' as ItemType, label: '🐛 Bug' },
          { id: 'feature' as ItemType, label: '🚀 Feature' },
          { id: 'tech_debt' as ItemType, label: '🛠️ Tech' },
          { id: 'ux' as ItemType, label: '🎨 UX' },
          ...customItemTypes.map((c) => ({
            id: c.key as ItemType,
            label: `🏷️ ${c.label}`,
          })),
        ].map((tItem) => {
          const isSelected = selectedTypes.has(tItem.id);
          return (
            <button
              key={tItem.id}
              type="button"
              onClick={() => onQuickType(tItem.id)}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                isSelected
                  ? 'bg-white dark:bg-white/10 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {tItem.label}
            </button>
          );
        })}
      </div>

      {/* Quick Priority Filter Pills */}
      <div className="hidden 2xl:flex items-center gap-1 bg-slate-100 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.06] p-0.5 rounded-lg text-xs shrink-0">
        <button
          type="button"
          onClick={() => onQuickPriority('all')}
          className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
            selectedPriorities.size === 0
              ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          {t('filter.prioAll')}
        </button>
        {PRIORITY_PILLS.map((p) => {
          const isSelected = selectedPriorities.has(p.id);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onQuickPriority(p.id)}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                isSelected
                  ? 'bg-white dark:bg-white/10 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${p.dot}`} />
              <span>{p.label}</span>
            </button>
          );
        })}
      </div>

      {/* Reset Filters button */}
      {activeFiltersCount > 0 && (
        <button
          type="button"
          onClick={onResetFilters}
          className="flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 px-2 py-1 rounded-md hover:bg-rose-500/10 transition-colors shrink-0 animate-in fade-in duration-100"
          title="Restablecer todos los filtros"
        >
          <RotateCcw className="w-3 h-3" />
          <span>{t('filter.clear', { count: activeFiltersCount })}</span>
        </button>
      )}
    </div>
  );
};
