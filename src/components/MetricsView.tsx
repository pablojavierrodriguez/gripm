import { useState, type FC } from 'react';
import { BarChart2, Filter } from 'lucide-react';
import type { BacklogItem, Sprint, Release, GripmConfig } from '../types';
import { useTranslation } from '../utils/i18n';
import { useMetricsData } from './metrics/useMetricsData';
import { MetricsKpiGrid } from './metrics/MetricsKpiGrid';
import { MetricsDistributions } from './metrics/MetricsDistributions';
import { MetricsMilestoneHealth } from './metrics/MetricsMilestoneHealth';

interface MetricsViewProps {
  items: BacklogItem[];
  sprints?: Sprint[];
  releases?: Release[];
  config?: GripmConfig;
}

export const MetricsView: FC<MetricsViewProps> = ({
  items,
  sprints = [],
  releases = [],
}) => {
  const { t } = useTranslation();
  const [scopeFilter, setScopeFilter] = useState<'all' | 'sprint' | 'release'>('all');
  const [selectedSprintFilter, setSelectedSprintFilter] = useState<string>('');
  const [selectedReleaseFilter, setSelectedReleaseFilter] = useState<string>('');

  const {
    activeItems,
    throughputMetrics,
    cycleTimeMetrics,
    acHealthMetrics,
    wipMetrics,
    statusDistribution,
    typeDistribution,
    sprintAcStats,
    releaseAcStats,
  } = useMetricsData(
    items,
    sprints,
    releases,
    scopeFilter,
    selectedSprintFilter,
    selectedReleaseFilter
  );

  return (
    <div className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 py-4 sm:py-5 flex-1 flex flex-col min-h-0 space-y-4 sm:space-y-5">
      {/* Top Header & Scope Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-white/[0.06]">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/20 text-indigo-600 dark:text-indigo-400">
            <BarChart2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-slate-900 dark:text-white">
              {t('metrics.title')}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t('metrics.subtitle')}
            </p>
          </div>
        </div>

        {/* Scope Controls */}
        <div className="inline-flex rounded-lg p-1 bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] shrink-0 self-start sm:self-auto">
          <button
            onClick={() => {
              setScopeFilter('all');
              setSelectedSprintFilter('');
              setSelectedReleaseFilter('');
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors min-h-[36px] ${
              scopeFilter === 'all'
                ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t('common.all')}
          </button>
          {sprints.length > 0 && (
            <button
              onClick={() => {
                setScopeFilter('sprint');
                if (!selectedSprintFilter) setSelectedSprintFilter(sprints[0]?.name || '');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors min-h-[36px] ${
                scopeFilter === 'sprint'
                  ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t('metrics.sprintsSection')}
            </button>
          )}
          {releases.length > 0 && (
            <button
              onClick={() => {
                setScopeFilter('release');
                if (!selectedReleaseFilter) setSelectedReleaseFilter(releases[0]?.version || '');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors min-h-[36px] ${
                scopeFilter === 'release'
                  ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t('metrics.releasesSection')}
            </button>
          )}
        </div>
      </div>

      {/* Scope Milestone Sub-bar (DEV-229 / UX Zero-Layout-Shift) */}
      {scopeFilter !== 'all' && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.08] shadow-2xs animate-fade-in -mt-2">
          <div className="flex items-center gap-3 flex-wrap min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0">
              <Filter className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span>
                {scopeFilter === 'sprint' ? t('metrics.sprintsSection') : t('metrics.releasesSection')}:
              </span>
            </div>

            {scopeFilter === 'sprint' && sprints.length > 0 && (
              <select
                value={selectedSprintFilter}
                onChange={(e) => setSelectedSprintFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 shadow-2xs min-h-[34px]"
              >
                {sprints.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name} ({s.status})
                  </option>
                ))}
              </select>
            )}

            {scopeFilter === 'release' && releases.length > 0 && (
              <select
                value={selectedReleaseFilter}
                onChange={(e) => setSelectedReleaseFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 shadow-2xs min-h-[34px]"
              >
                {releases.map((r) => (
                  <option key={r.id} value={r.version}>
                    v{r.version} {r.title ? ` - ${r.title}` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 shrink-0">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span className="tabular-nums font-semibold text-slate-700 dark:text-slate-300">
              {activeItems.length}
            </span>
            <span>
              {t('metrics.itemsCount', { count: '' }).trim()}
            </span>
          </div>
        </div>
      )}

      {/* KPI Cards Grid */}
      <MetricsKpiGrid
        throughputMetrics={throughputMetrics}
        cycleTimeMetrics={cycleTimeMetrics}
        acHealthMetrics={acHealthMetrics}
        wipMetrics={wipMetrics}
      />

      {/* Main Charts: Status Distribution & Type Distribution */}
      <MetricsDistributions
        activeItemsCount={activeItems.length}
        statusDistribution={statusDistribution}
        typeDistribution={typeDistribution}
      />

      {/* Acceptance Criteria Health by Milestone (Sprints & Releases) */}
      <MetricsMilestoneHealth
        sprintAcStats={sprintAcStats}
        releaseAcStats={releaseAcStats}
      />
    </div>
  );
};
