import type { FC } from 'react';
import {
  Rocket,
  RefreshCw,
  CheckCircle2,
  Plus,
  Clock,
  Search
} from 'lucide-react';
import { useTranslation } from '../../utils/i18n';

export type ReleaseTabFilter = 'all' | 'unreleased' | 'released';

interface ReleaseHeaderBarProps {
  totalCount: number;
  unreleasedCount: number;
  releasedCount: number;
  tabFilter: ReleaseTabFilter;
  onChangeTabFilter: (tab: ReleaseTabFilter) => void;
  searchQuery: string;
  onChangeSearchQuery: (value: string) => void;
  isSyncingReleases: boolean;
  onOpenNewRelease: () => void;
  onSyncReleases: () => void;
}

export const ReleaseHeaderBar: FC<ReleaseHeaderBarProps> = ({
  totalCount,
  unreleasedCount,
  releasedCount,
  tabFilter,
  onChangeTabFilter,
  searchQuery,
  onChangeSearchQuery,
  isSyncingReleases,
  onOpenNewRelease,
  onSyncReleases
}) => {
  const { t } = useTranslation();

  return (
    <div className="glass-panel p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-slate-950/40 backdrop-blur-xl space-y-3.5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
              <Rocket className="w-5 h-5" />
            </span>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              {t('release.title')}
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {t('release.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={onOpenNewRelease}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-lg shadow-indigo-500/20 transition-all active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            <span>{t('release.newReleaseBtn')}</span>
          </button>

          <button
            onClick={onSyncReleases}
            disabled={isSyncingReleases}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.05] hover:bg-slate-200 dark:hover:bg-white/[0.08] text-slate-700 dark:text-slate-300 text-xs font-medium border border-slate-200 dark:border-white/[0.08] transition-all"
            title={t('release.syncBtn')}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingReleases ? 'animate-spin text-indigo-600 dark:text-indigo-400' : ''}`} />
            <span className="hidden sm:inline">{t('release.syncBtn')}</span>
          </button>
        </div>
      </div>

      {/* Tab Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-white/[0.06]">
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06] w-full sm:w-auto">
          <button
            onClick={() => onChangeTabFilter('all')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              tabFilter === 'all'
                ? 'bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span>{t('release.tabAll')}</span>
            <span className="px-1.5 py-0.5 rounded-full text-xs bg-slate-200 dark:bg-white/[0.08] text-slate-700 dark:text-slate-300 font-mono">
              {totalCount}
            </span>
          </button>

          <button
            onClick={() => onChangeTabFilter('unreleased')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              tabFilter === 'unreleased'
                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                : 'text-slate-600 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-300'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>{t('release.tabUnreleased')}</span>
            <span className="px-1.5 py-0.5 rounded-full text-xs bg-amber-500/20 text-amber-700 dark:text-amber-300 font-mono">
              {unreleasedCount}
            </span>
          </button>

          <button
            onClick={() => onChangeTabFilter('released')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              tabFilter === 'released'
                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                : 'text-slate-600 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{t('release.tabReleased')}</span>
            <span className="px-1.5 py-0.5 rounded-full text-xs bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-mono">
              {releasedCount}
            </span>
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-slate-500" />
          <input
            type="text"
            placeholder={t('release.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-800 dark:text-slate-200 placeholder-slate-500 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-500/50"
          />
        </div>
      </div>
    </div>
  );
};
