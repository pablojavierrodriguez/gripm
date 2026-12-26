import type { FC } from 'react';
import { Kanban, Target, Rocket, Calendar, BarChart2 } from 'lucide-react';
import { useTranslation } from '../../utils/i18n';
import type { HeaderActiveTab } from '../Header';

interface HeaderNavTabsProps {
  activeTab: HeaderActiveTab;
  onSelectTab: (tab: HeaderActiveTab) => void;
  isKanbanEnabled: boolean;
  isSprintEnabled: boolean;
  isReleaseEnabled: boolean;
  isTimelineEnabled: boolean;
  isMetricsEnabled: boolean;
}

export const HeaderNavTabs: FC<HeaderNavTabsProps> = ({
  activeTab,
  onSelectTab,
  isKanbanEnabled,
  isSprintEnabled,
  isReleaseEnabled,
  isTimelineEnabled,
  isMetricsEnabled,
}) => {
  const { t } = useTranslation();

  return (
    <nav className="hidden md:flex items-center gap-1 bg-slate-100 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06] p-1 rounded-xl shrink-0 mx-auto">
      {isKanbanEnabled && (
        <button
          onClick={() => onSelectTab('kanban')}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-w-[70px] lg:min-w-[74px] xl:min-w-[78px] rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
            activeTab === 'kanban'
              ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-white/[0.04]'
          }`}
        >
          <Kanban className="w-3.5 h-3.5 shrink-0" />
          <span className="whitespace-nowrap">{t('header.kanban')}</span>
        </button>
      )}

      {isSprintEnabled && (
        <button
          onClick={() => onSelectTab('sprint')}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-w-[70px] lg:min-w-[74px] xl:min-w-[78px] rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
            activeTab === 'sprint'
              ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-white/[0.04]'
          }`}
        >
          <Target className="w-3.5 h-3.5 shrink-0" />
          <span className="whitespace-nowrap">{t('header.sprints')}</span>
        </button>
      )}

      {isReleaseEnabled && (
        <button
          onClick={() => onSelectTab('release')}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-w-[70px] lg:min-w-[74px] xl:min-w-[78px] rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
            activeTab === 'release'
              ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-white/[0.04]'
          }`}
        >
          <Rocket className="w-3.5 h-3.5 shrink-0" />
          <span className="whitespace-nowrap">{t('header.releases')}</span>
        </button>
      )}

      {isTimelineEnabled && (
        <button
          onClick={() => onSelectTab('timeline')}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-w-[70px] lg:min-w-[74px] xl:min-w-[78px] rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
            activeTab === 'timeline'
              ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-white/[0.04]'
          }`}
        >
          <Calendar className="w-3.5 h-3.5 shrink-0" />
          <span className="whitespace-nowrap">{t('header.timeline') || 'Roadmap'}</span>
        </button>
      )}

      {isMetricsEnabled && (
        <button
          onClick={() => onSelectTab('metrics')}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-w-[70px] lg:min-w-[74px] xl:min-w-[78px] rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
            activeTab === 'metrics'
              ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-white/[0.04]'
          }`}
        >
          <BarChart2 className="w-3.5 h-3.5 shrink-0" />
          <span className="whitespace-nowrap">{t('header.metrics')}</span>
        </button>
      )}
    </nav>
  );
};
