import type { FC } from 'react';
import { PieChart, Layers } from 'lucide-react';
import { useTranslation } from '../../utils/i18n';
import type { DistributionEntry, StatusLabelKey, TypeLabelKey } from './useMetricsData';

interface MetricsDistributionsProps {
  activeItemsCount: number;
  statusDistribution: DistributionEntry<StatusLabelKey>[];
  typeDistribution: DistributionEntry<TypeLabelKey>[];
}

export const MetricsDistributions: FC<MetricsDistributionsProps> = ({
  activeItemsCount,
  statusDistribution,
  typeDistribution,
}) => {
  const { t } = useTranslation();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Status Distribution */}
      <div className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] shadow-xs flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between min-w-0 pb-3 border-b border-slate-100 dark:border-white/[0.06]">
            <div className="flex items-center gap-2 min-w-0">
              <PieChart className="w-4 h-4 text-indigo-500 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {t('metrics.stateDistribution')}
              </h2>
            </div>
            <span className="text-xs text-slate-400 dark:text-slate-500 shrink-0">
              {activeItemsCount} {t('metrics.itemsCount', { count: '' }).trim()}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            {t('metrics.stateDistributionDesc')}
          </p>

          {/* Segmented Proportional Progress Bar */}
          <div className="mt-5 w-full h-3 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden flex shadow-inner">
            {statusDistribution.map((st) =>
              st.count > 0 ? (
                <div
                  key={st.id}
                  className={`h-full ${st.color} transition-all duration-300 hover:opacity-85`}
                  style={{ width: `${(st.count / (activeItemsCount || 1)) * 100}%` }}
                  title={`${t(st.labelKey)}: ${st.count} (${st.pct}%)`}
                />
              ) : null
            )}
          </div>

          {/* Legend & Count Details */}
          <div className="mt-5 space-y-2.5">
            {statusDistribution.map((st) => (
              <div key={st.id} className="flex items-center justify-between min-w-0 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-2.5 h-2.5 rounded-full ${st.color} shrink-0`} />
                  <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                    {t(st.labelKey)}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {st.count}
                  </span>
                  <span className="w-10 text-right font-semibold text-slate-700 dark:text-slate-200">
                    {st.pct}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Type Distribution */}
      <div className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] shadow-xs flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between min-w-0 pb-3 border-b border-slate-100 dark:border-white/[0.06]">
            <div className="flex items-center gap-2 min-w-0">
              <Layers className="w-4 h-4 text-violet-500 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {t('metrics.typeDistribution')}
              </h2>
            </div>
            <span className="text-xs text-slate-400 dark:text-slate-500 shrink-0">
              {activeItemsCount} {t('metrics.itemsCount', { count: '' }).trim()}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            {t('metrics.typeDistributionDesc')}
          </p>

          {/* Horizontal Bar Breakdown */}
          <div className="mt-5 space-y-3">
            {typeDistribution.map((tp) => (
              <div key={tp.id} className="space-y-1">
                <div className="flex items-center justify-between min-w-0 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full ${tp.color} shrink-0`} />
                    <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                      {t(tp.labelKey)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      {tp.count}
                    </span>
                    <span className="w-10 text-right font-semibold text-slate-700 dark:text-slate-200">
                      {tp.pct}%
                    </span>
                  </div>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                  <div
                    className={`h-full ${tp.color} rounded-full transition-all duration-500`}
                    style={{ width: `${tp.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
