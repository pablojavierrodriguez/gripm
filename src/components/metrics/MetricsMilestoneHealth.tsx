import type { FC } from 'react';
import { CheckCircle2, Target, Rocket } from 'lucide-react';
import { useTranslation } from '../../utils/i18n';
import type { SprintAcStat, ReleaseAcStat } from './useMetricsData';

interface MetricsMilestoneHealthProps {
  sprintAcStats: SprintAcStat[];
  releaseAcStats: ReleaseAcStat[];
}

export const MetricsMilestoneHealth: FC<MetricsMilestoneHealthProps> = ({
  sprintAcStats,
  releaseAcStats,
}) => {
  const { t } = useTranslation();

  return (
    <div className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] shadow-xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between min-w-0 gap-2 pb-3 border-b border-slate-100 dark:border-white/[0.06]">
        <div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-teal-500 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t('metrics.acHealthOverview')}
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t('metrics.acHealthOverviewDesc')}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Sprints AC Health */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Target className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            <span>{t('metrics.sprintsSection')}</span>
          </div>

          {sprintAcStats.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.05] text-xs text-slate-400 text-center">
              {t('metrics.noSprints')}
            </div>
          ) : (
            <div className="space-y-2">
              {sprintAcStats.map((sp) => (
                <div
                  key={sp.id}
                  className="p-3 rounded-xl bg-slate-50/60 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/[0.06] flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between min-w-0 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {sp.name}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-xs font-mono capitalize shrink-0 ${
                          sp.status === 'active'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                            : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {sp.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 font-mono shrink-0">
                      <span>
                        {sp.checkedAc}/{sp.totalAc} AC
                      </span>
                      <span className="font-bold text-slate-700 dark:text-slate-200 w-10 text-right">
                        {sp.pct}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-teal-500 rounded-full transition-all duration-300"
                      style={{ width: `${sp.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Releases AC Health */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Rocket className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            <span>{t('metrics.releasesSection')}</span>
          </div>

          {releaseAcStats.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.05] text-xs text-slate-400 text-center">
              {t('metrics.noReleases')}
            </div>
          ) : (
            <div className="space-y-2">
              {releaseAcStats.map((rel) => (
                <div
                  key={rel.id}
                  className="p-3 rounded-xl bg-slate-50/60 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/[0.06] flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between min-w-0 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        v{rel.version}
                      </span>
                      {rel.title && (
                        <span className="text-slate-400 truncate max-w-[140px]">
                          {rel.title}
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded text-xs font-mono capitalize shrink-0 ${
                          rel.status === 'released'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                            : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20'
                        }`}
                      >
                        {rel.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 font-mono shrink-0">
                      <span>
                        {rel.checkedAc}/{rel.totalAc} AC
                      </span>
                      <span className="font-bold text-slate-700 dark:text-slate-200 w-10 text-right">
                        {rel.pct}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-indigo-500 rounded-full transition-all duration-300"
                      style={{ width: `${rel.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
