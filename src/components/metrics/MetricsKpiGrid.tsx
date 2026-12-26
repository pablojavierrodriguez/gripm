import type { FC } from 'react';
import { TrendingUp, Clock, ShieldCheck, Activity } from 'lucide-react';
import { useTranslation } from '../../utils/i18n';
import type {
  ThroughputMetrics,
  CycleTimeMetrics,
  AcHealthMetrics,
  WipMetrics,
} from './useMetricsData';

interface MetricsKpiGridProps {
  throughputMetrics: ThroughputMetrics;
  cycleTimeMetrics: CycleTimeMetrics;
  acHealthMetrics: AcHealthMetrics;
  wipMetrics: WipMetrics;
}

export const MetricsKpiGrid: FC<MetricsKpiGridProps> = ({
  throughputMetrics,
  cycleTimeMetrics,
  acHealthMetrics,
  wipMetrics,
}) => {
  const { t } = useTranslation();

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Card 1: Throughput */}
      <div className="p-4 rounded-xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] shadow-xs hover:border-slate-300 dark:hover:border-white/[0.15] transition-all">
        <div className="flex items-center justify-between min-w-0 text-slate-500 dark:text-slate-400">
          <span className="text-xs font-medium uppercase tracking-wider">{t('metrics.kpiThroughput')}</span>
          <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
            <TrendingUp className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-2xl font-bold text-slate-900 dark:text-white">
            {throughputMetrics.count}
          </span>
          <span className="text-xs text-slate-400 dark:text-slate-500">
            / {throughputMetrics.total} {t('metrics.itemsCount', { count: '' }).trim()}
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between min-w-0 text-xs text-slate-500 dark:text-slate-400">
          <span>{t('metrics.kpiThroughputDesc')}</span>
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
            {throughputMetrics.percentage}%
          </span>
        </div>
        <div className="mt-2 w-full h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full bg-emerald-500 rounded-full transition-all duration-500"
            style={{ width: `${throughputMetrics.percentage}%` }}
          />
        </div>
      </div>

      {/* Card 2: Cycle Time */}
      <div className="p-4 rounded-xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] shadow-xs hover:border-slate-300 dark:hover:border-white/[0.15] transition-all">
        <div className="flex items-center justify-between min-w-0 text-slate-500 dark:text-slate-400">
          <span className="text-xs font-medium uppercase tracking-wider">{t('metrics.kpiCycleTime')}</span>
          <div className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
            <Clock className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-2xl font-bold text-slate-900 dark:text-white">
            {cycleTimeMetrics.averageDays}
          </span>
          <span className="text-xs text-slate-400 dark:text-slate-500">
            {t('metrics.days')}
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between min-w-0 text-xs text-slate-500 dark:text-slate-400">
          <span>{t('metrics.kpiCycleTimeDesc')}</span>
          <span className="font-semibold text-indigo-600 dark:text-indigo-400">
            {cycleTimeMetrics.count} {t('common.completed').toLowerCase()}
          </span>
        </div>
        <div className="mt-2 w-full h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
          <div className="h-full bg-indigo-500 rounded-full w-full opacity-60" />
        </div>
      </div>

      {/* Card 3: AC Health */}
      <div className="p-4 rounded-xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] shadow-xs hover:border-slate-300 dark:hover:border-white/[0.15] transition-all">
        <div className="flex items-center justify-between min-w-0 text-slate-500 dark:text-slate-400">
          <span className="text-xs font-medium uppercase tracking-wider">{t('metrics.kpiAcHealth')}</span>
          <div className="p-1.5 rounded-lg bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-400 shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-2xl font-bold text-slate-900 dark:text-white">
            {acHealthMetrics.percentage}%
          </span>
          <span className="text-xs text-slate-400 dark:text-slate-500">
            {acHealthMetrics.checkedAc} / {acHealthMetrics.totalAc}
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between min-w-0 text-xs text-slate-500 dark:text-slate-400">
          <span>{t('metrics.kpiAcHealthDesc')}</span>
          <span className="font-semibold text-teal-600 dark:text-teal-400">
            {t('metrics.verified')}
          </span>
        </div>
        <div className="mt-2 w-full h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full bg-teal-500 rounded-full transition-all duration-500"
            style={{ width: `${acHealthMetrics.percentage}%` }}
          />
        </div>
      </div>

      {/* Card 4: Active WIP */}
      <div className="p-4 rounded-xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] shadow-xs hover:border-slate-300 dark:hover:border-white/[0.15] transition-all">
        <div className="flex items-center justify-between min-w-0 text-slate-500 dark:text-slate-400">
          <span className="text-xs font-medium uppercase tracking-wider">{t('metrics.kpiWip')}</span>
          <div className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 shrink-0">
            <Activity className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-2xl font-bold text-slate-900 dark:text-white">
            {wipMetrics.totalWip}
          </span>
          <span className="text-xs text-slate-400 dark:text-slate-500">
            {t('metrics.itemsCount', { count: '' }).trim()}
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between min-w-0 text-xs text-slate-500 dark:text-slate-400">
          <span>{t('metrics.kpiWipDesc')}</span>
          <span className="font-semibold text-amber-600 dark:text-amber-400">
            {wipMetrics.doing} doing · {wipMetrics.review} review
          </span>
        </div>
        <div className="mt-2 w-full h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden flex">
          <div
            className="h-full bg-amber-500"
            style={{
              width: `${wipMetrics.totalWip > 0 ? (wipMetrics.doing / wipMetrics.totalWip) * 100 : 0}%`,
            }}
          />
          <div
            className="h-full bg-purple-500"
            style={{
              width: `${wipMetrics.totalWip > 0 ? (wipMetrics.review / wipMetrics.totalWip) * 100 : 0}%`,
            }}
          />
        </div>
      </div>
    </div>
  );
};
