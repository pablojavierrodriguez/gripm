import type { FC } from 'react';
import { Layers, Plus, X } from 'lucide-react';
import type { BacklogItem, Release } from '../../types';
import { typeConfig, priorityConfig } from '../ItemCard';
import { useTranslation } from '../../utils/i18n';

interface ReleaseDrawerTasksTabProps {
  activeRelease: Release;
  items: BacklogItem[];
  availableDoneTasks: BacklogItem[];
  editItemCodes: string[];
  onToggleTaskInRelease: (code: string) => void;
}

export const ReleaseDrawerTasksTab: FC<ReleaseDrawerTasksTabProps> = ({
  activeRelease,
  items,
  availableDoneTasks,
  editItemCodes,
  onToggleTaskInRelease
}) => {
  const { t } = useTranslation();

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between pb-1 border-b border-slate-200 dark:border-white/[0.06]">
        <div>
          <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            {t('release.tasksInPackage', { count: editItemCodes.length })}
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            {t('release.tasksInPackageDesc')}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {editItemCodes.length === 0 ? (
          <div className="py-8 text-center border border-dashed border-slate-200 dark:border-white/[0.08] rounded-xl bg-slate-50 dark:bg-white/[0.01]">
            <Layers className="w-6 h-6 text-slate-600 mx-auto mb-2" />
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {t('release.noTasksInPackage')}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-500 mt-0.5">
              {t('release.linkTasksHint')}
            </p>
          </div>
        ) : (
          editItemCodes.map((code) => {
            const item = items.find((it) => it.code === code);
            const pConf = item?.priority ? priorityConfig[item.priority] : null;
            const tConf = item?.type ? typeConfig[item.type] : null;

            return (
              <div
                key={code}
                className="group flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.06] hover:border-indigo-500/30 hover:bg-slate-100 dark:hover:bg-white/[0.04] transition-all"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400 shrink-0 bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20">
                    {code}
                  </span>
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                    {item?.title || t('release.registeredTask')}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {tConf && (
                    <span className={`text-xs px-2 py-0.5 rounded font-medium border ${tConf.badge}`}>
                      {tConf.label}
                    </span>
                  )}
                  {pConf && (
                    <span className={`text-xs px-1.5 py-0.5 rounded font-mono bg-slate-100 dark:bg-white/[0.05] ${pConf.text}`}>
                      {pConf.label}
                    </span>
                  )}
                  <span className={`text-xs px-2 py-0.5 rounded font-semibold border ${
                    item?.status === 'done'
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                      : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20'
                  }`}>
                    {item?.status === 'done' ? 'Done' : 'Ready'}
                  </span>

                  {activeRelease.status !== 'released' && (
                    <button
                      type="button"
                      onClick={() => onToggleTaskInRelease(code)}
                      className="p-1 rounded-lg text-slate-600 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      title={t('release.unlinkTask')}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {activeRelease.status !== 'released' && (
        <div className="pt-5 border-t border-slate-200 dark:border-white/[0.08] space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <span>{t('release.availableDoneTasks')}</span>
                <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-full border border-indigo-500/20">
                  {availableDoneTasks.length} {t('release.availableCount')}
                </span>
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-500 mt-0.5">
                {t('release.availableDoneTasksDesc')}
              </p>
            </div>
          </div>

          {availableDoneTasks.length === 0 ? (
            <div className="py-4 text-center rounded-xl bg-slate-50 dark:bg-white/[0.01] border border-white/[0.05] text-xs text-slate-600 dark:text-slate-500">
              {t('release.noDoneTasksAvailable')}
            </div>
          ) : (
            <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1.5">
              {availableDoneTasks.map((it) => (
                <div
                  key={it.code}
                  onClick={() => onToggleTaskInRelease(it.code)}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-black/20 hover:bg-indigo-500/10 border border-slate-200 dark:border-white/[0.04] hover:border-indigo-500/30 cursor-pointer transition-all group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 group-hover:text-indigo-700 dark:group-hover:text-indigo-300">
                      {it.code}
                    </span>
                    <span className="text-xs text-slate-700 dark:text-slate-300 truncate">
                      {it.title}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 hover:bg-indigo-500 hover:text-white border border-indigo-500/20 transition-all shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('release.linkTask')}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
