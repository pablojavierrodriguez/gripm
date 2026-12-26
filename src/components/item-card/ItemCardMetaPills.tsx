import React from 'react';
import { Layers } from 'lucide-react';
import type { BacklogItem, VisibleCardMetadata } from '../../types';
import { useTranslation } from '../../utils/i18n';
import { cleanParentTitle } from './itemCardConfig';

interface ItemCardMetaPillsProps {
  item: BacklogItem;
  parentItem?: BacklogItem;
  isCompact: boolean;
  isSprintActive: boolean;
  isReleaseActive: boolean;
  visibleCardMetadata?: VisibleCardMetadata;
}

export const ItemCardMetaPills: React.FC<ItemCardMetaPillsProps> = ({
  item,
  parentItem,
  isCompact,
  isSprintActive,
  isReleaseActive,
  visibleCardMetadata,
}) => {
  const { t } = useTranslation();

  return (
    <div className={`flex items-center gap-1.5 flex-wrap ${isCompact ? 'pt-0.5' : 'pt-1'} border-t border-slate-100 dark:border-white/[0.04] text-[10px] text-slate-500 dark:text-slate-400`}>
      {visibleCardMetadata?.acProgress !== false && item.acceptanceCriteriaList && item.acceptanceCriteriaList.length > 0 && (() => {
        const totalAcs = item.acceptanceCriteriaList.length;
        const checkedAcs = item.acceptanceCriteriaList.filter((ac) => ac.checked).length;
        const allCompleted = totalAcs > 0 && checkedAcs === totalAcs;
        return (
          <span
            className={`px-1.5 py-0.5 rounded font-mono text-xs flex items-center gap-1 font-medium transition-colors ${
              allCompleted
                ? 'bg-emerald-100 dark:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40 font-semibold shadow-xs'
                : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20'
            }`}
          >
            ✓ {checkedAcs}/{totalAcs} AC
          </span>
        );
      })()}

      {visibleCardMetadata?.module !== false && (() => {
        const itemModules = (item.modules && item.modules.length > 0) ? item.modules : (item.module ? [item.module] : []);
        if (itemModules.length === 0) return null;
        return itemModules.map((mod) => (
          <span
            key={mod}
            title={`Módulo: ${mod}`}
            className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.05] text-slate-700 dark:text-slate-300 truncate max-w-[130px]"
          >
            {mod}
          </span>
        ));
      })()}

      {isSprintActive && visibleCardMetadata?.sprint !== false && (item.sprint || item.targetSprint) && (
        <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-300/90 border border-indigo-200 dark:border-indigo-500/20 truncate max-w-[120px]">
          {item.sprint || item.targetSprint}
        </span>
      )}

      {isReleaseActive && visibleCardMetadata?.release !== false && (() => {
        const rel = item.release || item.targetRelease;
        if (!rel || rel.toLowerCase().includes('sprint')) return null;
        return (
          <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-300/90 border border-emerald-200 dark:border-emerald-500/20 font-mono">
            {rel.startsWith('v') ? rel : `v${rel}`}
          </span>
        );
      })()}

      {visibleCardMetadata?.parent !== false && (parentItem || item.parentId || item.epic) && (
        <span
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.04] text-slate-600 dark:text-slate-400 border border-slate-200/80 dark:border-white/[0.07] text-xs flex items-center gap-1 min-w-0 max-w-full"
          title={parentItem ? `${parentItem.code || parentItem.id}: ${parentItem.title}` : t('card.parentTask', { id: item.parentId || item.epic || '' })}
        >
          <Layers className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-500" />
          {parentItem ? (
            <span className="truncate flex items-center gap-1 min-w-0">
              <span className="font-mono opacity-80 shrink-0">{parentItem.code || parentItem.id}</span>
              <span className="opacity-40 shrink-0">·</span>
              <span className="truncate">{cleanParentTitle(parentItem.title)}</span>
            </span>
          ) : (
            <span className="truncate font-mono">
              {cleanParentTitle(item.parentId || item.epic || '')}
            </span>
          )}
        </span>
      )}

      {item.status === 'blocked' && (
        <span
          className="px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20 font-medium text-xs flex items-center gap-1"
          title={item.blockedReason ? t('card.blockedReason', { reason: item.blockedReason }) : t('status.blocked')}
        >
          ⛔ {t('status.blocked')}{item.blockedReason ? `: ${item.blockedReason}` : ''}
        </span>
      )}

      {visibleCardMetadata?.blocked !== false && item.blockedBy && item.blockedBy.length > 0 && (
        <span className="px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20 font-medium text-xs flex items-center gap-1" title={t('card.blockedBy', { tasks: item.blockedBy.join(', ') })}>
          ⛔ {t('card.blockedBy', { tasks: item.blockedBy.join(', ') })}
        </span>
      )}

      {visibleCardMetadata?.blocked !== false && item.blocks && item.blocks.length > 0 && (
        <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20 font-medium text-xs flex items-center gap-1" title={t('card.blocks', { tasks: item.blocks.join(', ') })}>
          ⚠️ {t('card.blocks', { tasks: item.blocks.join(', ') })}
        </span>
      )}
    </div>
  );
};
