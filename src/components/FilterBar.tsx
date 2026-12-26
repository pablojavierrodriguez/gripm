import { useState, useRef, useEffect, useMemo, type FC } from 'react';
import { Search, X, SlidersHorizontal } from 'lucide-react';
import type { FilterState, ItemType, Priority, CustomItemTypeConfig, EstimationConfig } from '../types';
import { AdvancedFiltersPopover } from './AdvancedFiltersPopover';
import { useTranslation } from '../utils/i18n';
import { itemMatchesModule } from '../utils/filterItems';
import {
  getActiveFilterChips,
  removeFilterFromState,
  countActiveFilters,
  type ActiveFilterChip,
  type ActiveFilterChipOptions,
} from './filter-bar/filterChips';
import { QuickFilterPills } from './filter-bar/QuickFilterPills';

export type { ActiveFilterChip, ActiveFilterChipOptions };
export { getActiveFilterChips, removeFilterFromState, itemMatchesModule };
export const itemMatchesModuleFilter = itemMatchesModule;
export const matchesModule = itemMatchesModule;

interface FilterBarProps {
  filters: FilterState;
  onChangeFilters: (newFilters: FilterState) => void;
  availableModules: string[];
  availableSprints?: string[];
  availableReleases?: string[];
  stats: {
    total: number;
    pending: number;
    inProgress: number;
    completed: number;
  };
  customItemTypes?: CustomItemTypeConfig[];
  showSprint?: boolean;
  estimationConfig?: EstimationConfig;
  showStats?: boolean;
}

export const FilterBar: FC<FilterBarProps> = ({
  filters,
  onChangeFilters,
  availableModules,
  availableSprints = [],
  availableReleases = [],
  stats,
  customItemTypes = [],
  showSprint = true,
  estimationConfig,
  showStats = true,
}) => {
  const { t } = useTranslation();
  const [localSearch, setLocalSearch] = useState(filters.search);
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Sync if parent clears or changes search externally
  useEffect(() => {
    setLocalSearch(filters.search);
  }, [filters.search]);

  // Debounced search update to prevent keyboard typing lag
  useEffect(() => {
    const handler = setTimeout(() => {
      if (localSearch !== filters.search) {
        onChangeFilters({ ...filters, search: localSearch });
      }
    }, 150);
    return () => clearTimeout(handler);
  }, [localSearch, filters, onChangeFilters]);

  // Keyboard shortcut Cmd+K or Ctrl+K or / to focus search input (QW-2)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      const target = e.target as HTMLElement | null;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (e.key === '/' && !isInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const activeFiltersCount = countActiveFilters(filters, showSprint);

  const resetFilters = () => {
    setLocalSearch('');
    onChangeFilters({
      search: '',
      type: 'all',
      types: [],
      priority: 'all',
      priorities: [],
      statuses: [],
      includeIdeas: false,
      includePreviousDone: false,
      includeDismissedCancelled: false,
      module: 'all',
      modules: [],
      sprint: 'all',
      sprints: [],
      release: 'all',
      releases: [],
      estimates: [],
    });
  };

  const activeChips = useMemo(() => {
    return getActiveFilterChips(filters, {
      showSprint,
      customItemTypes,
      labels: {
        module: t('itemModal.moduleLabel') || 'Módulo',
        sprint: t('itemModal.sprintLabel') || 'Sprint',
        release: 'Release',
        status: t('itemModal.statusLabel') || 'Estado',
        include: t('filter.include') || 'Incluir',
        estimate: t('filter.estimation') || 'Estimación',
        type: t('itemModal.typeLabel') || 'Tipo',
        noSprint: t('filter.noSprint') || 'Sin Sprint',
        allActiveFlow: t('filter.allActiveFlow') || 'Estados activos',
        statusLabels: {
          ideas: t('status.ideas'),
          draft: t('status.draft'),
          doing: t('status.doing'),
          review: t('status.review'),
          ready: t('status.ready'),
          done: t('status.done'),
          dismissed: t('status.dismissed'),
          cancelled: t('status.cancelled'),
          active: t('filter.allActiveFlow') || 'Estados activos',
        },
      },
    });
  }, [filters, showSprint, customItemTypes, t]);

  // Quick type click
  const handleQuickType = (itemType: ItemType | 'all') => {
    if (itemType === 'all') {
      onChangeFilters({ ...filters, type: 'all', types: [] });
    } else {
      const current = filters.types && filters.types.length > 0
        ? [...filters.types]
        : filters.type !== 'all' ? [filters.type] : [];
      const idx = current.indexOf(itemType);
      if (idx >= 0) {
        current.splice(idx, 1);
      } else {
        current.push(itemType);
      }
      onChangeFilters({
        ...filters,
        types: current,
        type: current.length === 1 ? current[0] : 'all',
      });
    }
  };

  // Quick priority click
  const handleQuickPriority = (priority: Priority | 'all') => {
    if (priority === 'all') {
      onChangeFilters({ ...filters, priority: 'all', priorities: [] });
    } else {
      const current = filters.priorities && filters.priorities.length > 0
        ? [...filters.priorities]
        : filters.priority !== 'all' ? [filters.priority] : [];
      const idx = current.indexOf(priority);
      if (idx >= 0) {
        current.splice(idx, 1);
      } else {
        current.push(priority);
      }
      onChangeFilters({
        ...filters,
        priorities: current,
        priority: current.length === 1 ? current[0] : 'all',
      });
    }
  };

  const selectedTypes = new Set(
    filters.types && filters.types.length > 0
      ? filters.types
      : filters.type !== 'all' ? [filters.type] : []
  );

  const selectedPriorities = new Set(
    filters.priorities && filters.priorities.length > 0
      ? filters.priorities
      : filters.priority !== 'all' ? [filters.priority] : []
  );

  return (
    <div className={`w-full border-b border-slate-200 dark:border-white/[0.06] bg-white/70 dark:bg-[#0c111c]/60 backdrop-blur-sm py-2 transition-colors relative ${isPopoverOpen ? 'z-30' : 'z-20'}`}>
      <div className="max-w-[1680px] mx-auto px-4 sm:px-6 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3 min-w-0">
          {/* Left Fixed: Search + Advanced Filters Popover (no overflow clipping) */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Search Input */}
            <div className="relative w-36 sm:w-44 lg:w-52 xl:w-60 shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder={t('filter.searchPlaceholder')}
                className="w-full pl-8 pr-12 py-1.5 rounded-lg bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-colors"
              />
              {localSearch ? (
                <button
                  onClick={() => {
                    setLocalSearch('');
                    onChangeFilters({ ...filters, search: '' });
                  }}
                  aria-label={t('filters.clearSearch')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-white"
                >
                  <X className="w-3 h-3" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-flex items-center gap-0.5 absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-slate-200 dark:bg-white/[0.06] text-xs text-slate-500 dark:text-slate-400 font-mono border border-slate-300 dark:border-white/[0.06]">
                  ⌘K /
                </kbd>
              )}
            </div>

            {/* Advanced Filters Button (with Popover dropdown) */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsPopoverOpen(!isPopoverOpen)}
                className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors select-none shrink-0 ${
                  isPopoverOpen || activeFiltersCount > 0
                    ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>{t('filter.filters')}</span>
                {activeFiltersCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-600 text-white text-[10px] font-mono font-bold flex items-center justify-center shadow-xs ring-2 ring-white dark:ring-[#0c111c] animate-in zoom-in-75 duration-100">
                    {activeFiltersCount}
                  </span>
                )}
              </button>

              <AdvancedFiltersPopover
                filters={filters}
                onChangeFilters={onChangeFilters}
                availableModules={availableModules}
                availableSprints={availableSprints}
                availableReleases={availableReleases}
                isOpen={isPopoverOpen}
                onClose={() => setIsPopoverOpen(false)}
                activeFiltersCount={activeFiltersCount}
                onResetFilters={resetFilters}
                customItemTypes={customItemTypes}
                showSprint={showSprint}
                estimationConfig={estimationConfig}
              />
            </div>
          </div>

          {/* Center / Scrollable: Active Chips + Quick Filter Pills */}
          <QuickFilterPills
            activeChips={activeChips}
            activeFiltersCount={activeFiltersCount}
            customItemTypes={customItemTypes}
            selectedTypes={selectedTypes}
            selectedPriorities={selectedPriorities}
            onRemoveChip={(chip) => onChangeFilters(removeFilterFromState(filters, chip))}
            onQuickType={handleQuickType}
            onQuickPriority={handleQuickPriority}
            onResetFilters={resetFilters}
          />

          {/* Right: Stats Summary */}
          {showStats && (
            <div className="flex items-center gap-2.5 sm:gap-3 text-xs text-slate-500 dark:text-slate-400 font-mono shrink-0 pl-3 border-l border-slate-200 dark:border-white/10 tabular-nums">
              <span>{t('filter.pending', { count: stats.pending })}</span>
              <span className="text-slate-300 dark:text-white/20">•</span>
              <span>{t('filter.inProgress', { count: stats.inProgress })}</span>
              <span className="text-slate-300 dark:text-white/20">•</span>
              <span className="text-emerald-600 dark:text-emerald-400">{t('filter.completed', { count: stats.completed })}</span>
              <span className="text-slate-300 dark:text-white/20">•</span>
              <span className="text-slate-800 dark:text-slate-300 font-semibold">{t('filter.total', { count: stats.total })}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
