import React, { useState, useRef, memo } from 'react';
import { Zap } from 'lucide-react';
import { useTranslation, type TranslationKey } from '../utils/i18n';
import type { BacklogItem, ItemStatus, CustomItemTypeConfig, EstimationConfig, VisibleCardMetadata, GripmConfig } from '../types';
import { isSprintModuleActive, isReleaseModuleActive } from '../types';
import { ConfirmModal } from './ConfirmModal';
import {
  getItemTypeInfo,
  priorityConfig,
  buildAiPrompt,
} from './item-card/itemCardConfig';
import { ItemCardMenu } from './item-card/ItemCardMenu';
import { ItemCardMetaPills } from './item-card/ItemCardMetaPills';

export {
  LUCIDE_ICONS_MAP,
  getIconByName,
  cleanParentTitle,
  getItemTypeInfo,
  typeConfig,
  priorityConfig,
} from './item-card/itemCardConfig';

interface ItemCardProps {
  item: BacklogItem;
  parentItem?: BacklogItem;
  allItems?: BacklogItem[];
  isDragging?: boolean;
  onClick: (item: BacklogItem) => void;
  onUpdateStatus: (id: string, newStatus: ItemStatus) => void;
  onDelete: (id: string) => void;
  onDragStart: (e: React.DragEvent, item: BacklogItem) => void;
  onDragEnd: (e: React.DragEvent) => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
  // DEV-047: Progress rollup for epics/initiatives
  epicProgress?: { done: number; total: number };
  customItemTypes?: CustomItemTypeConfig[];
  density?: 'comfortable' | 'compact';
  estimationConfig?: EstimationConfig;
  visibleCardMetadata?: VisibleCardMetadata;
  config?: GripmConfig;
  /**
   * Keyboard-accessible reordering (DEV-173, AC #3). Without it, moving a card
   * inside its column is drag-and-drop only, which a keyboard cannot perform.
   * Omitted where the card is not rendered inside a column list.
   */
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  canMoveToTop?: boolean;
  canMoveToBottom?: boolean;
  onMoveWithinColumn?: (direction: 'up' | 'down' | 'top' | 'bottom') => void;
  onMoveItemWithinColumn?: (item: BacklogItem, direction: 'up' | 'down' | 'top' | 'bottom') => void;
  availableSprints?: string[];
  onAssignSprint?: (sprint: string) => void;
  onAssignItemSprint?: (item: BacklogItem, sprint: string) => void;
}

const ItemCardComponent: React.FC<ItemCardProps> = ({
  item,
  parentItem: parentItemProp,
  allItems = [],
  isDragging = false,
  onClick,
  onUpdateStatus,
  onDelete,
  onDragStart,
  onDragEnd,
  onShowToast,
  epicProgress,
  customItemTypes,
  density = 'comfortable',
  estimationConfig,
  visibleCardMetadata,
  config,
  canMoveUp = false,
  canMoveDown = false,
  canMoveToTop,
  canMoveToBottom,
  onMoveWithinColumn,
  onMoveItemWithinColumn,
  availableSprints,
  onAssignSprint,
  onAssignItemSprint,
}) => {
  const { t } = useTranslation();
  const isCompact = density === 'compact';
  const isSprintActive = isSprintModuleActive(config);
  const isReleaseActive = isReleaseModuleActive(config);
  const isEstimationActive = Boolean(config?.estimation?.enabled ?? estimationConfig?.enabled);
  const currentSprint = item.sprint || item.targetSprint || '';
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const dragJustEndedRef = useRef(false);

  // DEV-282: Resolución O(1) de la tarea padre usando parentItem pre-indexado
  const parentItem = parentItemProp !== undefined
    ? parentItemProp
    : (item.parentId
      ? allItems.find((candidate) => candidate.id === item.parentId || candidate.code === item.parentId)
      : undefined);

  const typeInfo = getItemTypeInfo(item.type, customItemTypes);
  const priorityInfo = priorityConfig[item.priority] || priorityConfig.p2;
  const priorityLabel = t(`priority.${item.priority}` as TranslationKey) || priorityInfo.label;
  const TypeIcon = typeInfo.icon;

  const handleDragStartInternal = (e: React.DragEvent) => {
    dragJustEndedRef.current = false;
    onDragStart(e, item);
  };

  const handleDragEndInternal = (e: React.DragEvent) => {
    dragJustEndedRef.current = true;
    onDragEnd(e);
    // Suppress synthetic click fired by browser right after mouseup on drag
    window.setTimeout(() => {
      dragJustEndedRef.current = false;
    }, 200);
  };

  const handleClickInternal = (e: React.SyntheticEvent) => {
    if (dragJustEndedRef.current) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    onClick(item);
  };

  const handleCopyAiPrompt = () => {
    navigator.clipboard.writeText(buildAiPrompt(item));
    if (onShowToast) {
      onShowToast(`¡Prompt de ${item.code} copiado al portapapeles! 🤖`, 'success');
    }
  };

  return (
    <div
      draggable
      role="button"
      tabIndex={0}
      aria-label={item.title}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClickInternal(e);
        }
      }}
      onDragStart={handleDragStartInternal}
      onDragEnd={handleDragEndInternal}
      onClick={handleClickInternal}
      className={`group relative glass-card ${isCompact ? 'p-2' : 'p-3'} rounded-xl cursor-grab active:cursor-grabbing select-none transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
        isDragging ? 'is-dragging' : ''
      }`}
    >
      {/* Top row: Code + Type Badge + Estimate Badge + Priority + Menu */}
      <div className={`flex items-center justify-between gap-1.5 min-w-0 ${isCompact ? 'mb-1.5' : 'mb-2'}`}>
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* QW-1: Item Code with click-to-copy */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigator.clipboard.writeText(item.code || item.id);
              if (onShowToast) onShowToast(t('card.codeCopied', { code: item.code }), 'success');
            }}
            title={t('card.copyCode', { code: item.code })}
            aria-label={t('card.copyCode', { code: item.code })}
            className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 tracking-tight hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline cursor-pointer active:scale-95 transition-transform"
          >
            {item.code}
          </button>

          {/* Type Badge */}
          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium border ${typeInfo.badge}`}>
            <TypeIcon className="w-3 h-3" />
            <span>{typeInfo.label}</span>
          </span>

          {/* DEV-138: Estimation Badge */}
          {isEstimationActive && visibleCardMetadata?.estimate !== false && item.estimate !== undefined && item.estimate !== null && item.estimate !== '' && (
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-xs font-mono font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30 shrink-0"
              title={`${t('itemModal.estimateLabel')}: ${item.estimate}`}
            >
              <Zap className="w-2.5 h-2.5 text-indigo-500" />
              <span>{item.estimate}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Priority Pill (conditioned by visibleCardMetadata - DEV-203) */}
          {visibleCardMetadata?.priority !== false && (
            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.05] text-[10px] min-w-[70px] justify-center shrink-0">
              <span className={`w-1.5 h-1.5 rounded-full ${priorityInfo.dot} shrink-0`} />
              <span className={`${priorityInfo.text} truncate`}>{priorityLabel}</span>
            </div>
          )}

          {/* Context Menu Button */}
          <ItemCardMenu
            item={item}
            isSprintActive={isSprintActive}
            currentSprint={currentSprint}
            availableSprints={availableSprints}
            canMoveUp={canMoveUp}
            canMoveDown={canMoveDown}
            canMoveToTop={canMoveToTop}
            canMoveToBottom={canMoveToBottom}
            onEdit={() => onClick(item)}
            onCopyAiPrompt={handleCopyAiPrompt}
            onUpdateStatus={onUpdateStatus}
            onMoveWithinColumn={onMoveWithinColumn}
            onMoveItemWithinColumn={onMoveItemWithinColumn}
            onAssignSprint={onAssignSprint}
            onAssignItemSprint={onAssignItemSprint}
            onRequestDelete={() => setShowDeleteConfirm(true)}
          />
        </div>
      </div>

      {/* Item Title */}
      <h4 className={`${isCompact ? 'text-[11px] mb-1.5' : 'text-xs mb-2'} font-medium leading-snug line-clamp-2 transition-colors ${
        item.type === 'epic'
          ? 'text-indigo-900 dark:text-indigo-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-300'
          : item.type === 'initiative'
          ? 'text-purple-900 dark:text-purple-100 group-hover:text-purple-600 dark:group-hover:text-purple-300'
          : 'text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-200'
      }`}>
        {item.title}
      </h4>

      {/* DEV-047: Epic/Initiative Progress Rollup */}
      {(item.type === 'epic' || item.type === 'initiative') && epicProgress && epicProgress.total > 0 && (
        <div className="mb-2">
          <div className="flex items-center justify-between text-[10px] mb-1">
            <span className={`font-medium ${item.type === 'epic' ? 'text-indigo-600 dark:text-indigo-400' : 'text-purple-600 dark:text-purple-400'}`}>
              {t('card.progress')}
            </span>
            <span className="text-slate-500 dark:text-slate-400 font-mono">
              {epicProgress.done}/{epicProgress.total} · {Math.round((epicProgress.done / epicProgress.total) * 100)}%
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                item.type === 'epic' ? 'bg-indigo-500' : 'bg-purple-500'
              }`}
              style={{ width: `${Math.round((epicProgress.done / epicProgress.total) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Meta Pills (Module, Sprint, Release, ACs, Parent, Blocked) */}
      <ItemCardMetaPills
        item={item}
        parentItem={parentItem}
        isCompact={isCompact}
        isSprintActive={isSprintActive}
        isReleaseActive={isReleaseActive}
        visibleCardMetadata={visibleCardMetadata}
      />

      {showDeleteConfirm && (
        <ConfirmModal
          isOpen={showDeleteConfirm}
          title={t('card.moveToTrash')}
          message={t('itemModal.deletePrompt', { code: item.code })}
          detail={item.title}
          confirmText={t('card.moveToTrash')}
          variant="danger"
          onConfirm={() => onDelete(item.id)}
          onClose={() => setShowDeleteConfirm(false)}
        />
      )}
    </div>
  );
};

export const ItemCard = memo(ItemCardComponent);
