import React, { useState, useMemo, useRef, useCallback } from 'react';
import type { BacklogItem, ItemStatus, ViewMode, ColumnConfig, GripmConfig, ActiveTab, Sprint } from '../types';
import { useStatusMeta } from '../utils/useStatusMeta';
import { getKanbanColumnItems } from '../utils/kanbanColumnItems';
import { updateItem } from '../api';
import { getErrorMessage } from '../utils/errors';
import {
  IDEAS_COLUMN,
  SIMPLIFIED_BASE_COLUMNS,
  DISMISSED_COLUMN,
  SIMPLIFIED_COLUMNS,
  EXPANDED_COLUMNS,
  SUB_DROP_THEME
} from './kanban/kanbanConstants';
import { KanbanHeader } from './kanban/KanbanHeader';
import { KanbanColumn } from './kanban/KanbanColumn';
import { KanbanMobileTabs, KanbanMobileFooter } from './kanban/KanbanMobileNav';
import { useKanbanDragAndDrop } from './kanban/useKanbanDragAndDrop';
import { useKanbanBoardState } from './kanban/useKanbanBoardState';

// Re-export constants for external consumers
export {
  IDEAS_COLUMN,
  SIMPLIFIED_BASE_COLUMNS,
  DISMISSED_COLUMN,
  SIMPLIFIED_COLUMNS,
  EXPANDED_COLUMNS,
  SUB_DROP_THEME
};

export interface KanbanBoardProps {
  items: BacklogItem[];
  allItems?: BacklogItem[];
  viewMode: ViewMode;
  onChangeViewMode?: (mode: ViewMode) => void;
  onUpdateStatus: (id: string, newStatus: ItemStatus, targetColId?: string, targetIndex?: number, calculatedOrder?: number) => void;
  onUpdateColumnTitle?: (colId: string, newTitle: string) => void;
  onDeleteItem: (id: string) => void;
  onClickItem: (item: BacklogItem) => void;
  onQuickAddItem: (status: ItemStatus, defaultSprint?: string) => void;
  onShowToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  config?: GripmConfig;
  availableSprints?: string[];
  sprints?: Sprint[];
  onNavigateToTab?: (tab: ActiveTab) => void;
  includePreviousDone?: boolean;
  onTogglePreviousDone?: (include: boolean) => void;
  includeDismissedCancelled?: boolean;
  includeIdeas?: boolean;
  onToggleIdeas?: (include: boolean) => void;
  onAssignSprint?: (item: BacklogItem, targetSprint: string) => Promise<void>;
}

export const KanbanBoard: React.FC<KanbanBoardProps> = ({
  items,
  allItems,
  viewMode,
  onChangeViewMode,
  onUpdateStatus,
  onUpdateColumnTitle,
  onDeleteItem,
  onClickItem,
  onQuickAddItem,
  onShowToast,
  config,
  availableSprints,
  sprints = [],
  onNavigateToTab,
  includePreviousDone,
  onTogglePreviousDone,
  includeDismissedCancelled,
  includeIdeas,
  onToggleIdeas,
  onAssignSprint,
}: KanbanBoardProps) => {
  const getStatusMeta = useStatusMeta();

  // Column inline title editing (DEV-036)
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [editColTitle, setEditColTitle] = useState<string>('');

  const {
    showIdeas,
    handleToggleIdeas,
    showPreviousDone,
    setShowPreviousDone,
    columns,
    orphanItems,
    availableSprintsList,
    isSprintActive,
    activeSprint,
    setActiveSprint,
    scopedItems,
    ideasCount,
    sprintStats,
    isItemHistoricalDone,
    totalHistoricalDoneCount,
    parentLookupMap,
    activeOrAvailableSprintNames
  } = useKanbanBoardState({
    items,
    allItems,
    viewMode,
    config,
    availableSprints,
    sprints,
    includePreviousDone,
    onTogglePreviousDone,
    includeDismissedCancelled,
    includeIdeas,
    onToggleIdeas
  });

  const handleCommitColTitle = (colId: string) => {
    const trimmed = editColTitle.trim();
    const currentCol = columns.find((c: ColumnConfig) => c.id === colId);
    if (trimmed && onUpdateColumnTitle && currentCol?.title !== trimmed) {
      onUpdateColumnTitle(colId, trimmed);
    }
    setEditingColId(null);
  };

  const dnd = useKanbanDragAndDrop({ items, onUpdateStatus });

  const handleAssignItemSprint = useCallback(async (item: BacklogItem, targetSprint: string) => {
    const curSprint = item.sprint || item.targetSprint || '';
    if (curSprint === targetSprint) return;
    if (onAssignSprint) {
      await onAssignSprint(item, targetSprint);
      return;
    }
    try {
      await updateItem(item.id, {
        sprint: targetSprint,
        targetSprint: targetSprint,
        sprints: targetSprint ? [targetSprint] : []
      });
      if (onShowToast) {
        onShowToast(targetSprint ? `Asignado a ${targetSprint}` : 'Devuelto al Backlog', 'success');
      }
    } catch (err: unknown) {
      if (onShowToast) {
        onShowToast(`Error al asignar sprint: ${getErrorMessage(err)}`, 'error');
      }
    }
  }, [onAssignSprint, onShowToast]);

  const itemsRef = useRef(items);
  itemsRef.current = items;
  const columnsRef = useRef(columns);
  columnsRef.current = columns;
  const viewModeRef = useRef(viewMode);
  viewModeRef.current = viewMode;
  const includeIdeasRef = useRef(includeIdeas);
  includeIdeasRef.current = includeIdeas;

  const handleMoveItemWithinColumn = useCallback((
    item: BacklogItem,
    direction: 'up' | 'down' | 'top' | 'bottom'
  ) => {
    const currentCols = columnsRef.current;
    const currentItems = itemsRef.current;
    const col = currentCols.find((c) => c.statuses.includes(item.status)) || currentCols[0];
    const colItems = getKanbanColumnItems(currentItems, col, { showIdeas: Boolean(includeIdeasRef.current), viewMode: viewModeRef.current });
    dnd.handleMoveWithinColumn(item, col, colItems, direction);
  }, [dnd]);

  const handleCardUpdateStatus = useCallback((id: string, newStatus: ItemStatus) => {
    onUpdateStatus(id, newStatus);
  }, [onUpdateStatus]);

  // Mobile state
  const [mobileColId, setMobileColId] = useState<string>('');
  const activeMobileCol = useMemo(() => {
    return columns.find((c) => c.id === mobileColId) || columns[0];
  }, [columns, mobileColId]);
  const activeMobileIndex = useMemo(() => {
    return columns.findIndex((c) => c.id === (activeMobileCol?.id || ''));
  }, [columns, activeMobileCol]);

  const renderColumnNode = (col: ColumnConfig, isMobile: boolean) => {
    const limit = config?.kanban?.wipLimits?.[col.id] ?? col.wipLimit ?? 0;
    const isDoneCol = col.id === 'col-done' || col.statuses.includes('done');
    const colRawItems = getKanbanColumnItems(scopedItems, col, { showIdeas, viewMode });

    const hiddenDoneCount = isDoneCol && !showPreviousDone
      ? colRawItems.filter(isItemHistoricalDone).length
      : 0;

    const colItems = isDoneCol && !showPreviousDone
      ? colRawItems.filter((item) => !isItemHistoricalDone(item))
      : colRawItems;

    const isDropActive = dnd.activeDropColumn === col.id;
    const isOverWip = limit > 0 && colItems.length > limit;
    const isAtWip = limit > 0 && colItems.length === limit;

    return (
      <KanbanColumn
        key={col.id}
        col={col}
        isMobile={isMobile}
        colItems={colItems}
        hiddenDoneCount={hiddenDoneCount}
        totalHistoricalDoneCount={totalHistoricalDoneCount}
        showPreviousDone={showPreviousDone}
        setShowPreviousDone={setShowPreviousDone}
        limit={limit}
        isOverWip={isOverWip}
        isAtWip={isAtWip}
        isDropActive={isDropActive}
        draggedItemId={dnd.draggedItemId}
        dropTarget={dnd.dropTarget}
        activeSubDropTargetStatus={dnd.activeSubDropTargetStatus}
        activeDropColumn={dnd.activeDropColumn}
        setActiveDropColumn={dnd.setActiveDropColumn}
        setActiveSubDropTargetStatus={dnd.setActiveSubDropTargetStatus}
        handleDragEnter={dnd.handleDragEnter}
        handleDragOver={dnd.handleDragOver}
        handleDragLeave={dnd.handleDragLeave}
        handleCardDragOver={dnd.handleCardDragOver}
        handleDrop={dnd.handleDrop}
        setDropTarget={dnd.setDropTarget}
        editingColId={editingColId}
        setEditingColId={setEditingColId}
        editColTitle={editColTitle}
        setEditColTitle={setEditColTitle}
        handleCommitColTitle={handleCommitColTitle}
        parentLookupMap={parentLookupMap}
        onClickItem={onClickItem}
        handleCardUpdateStatus={handleCardUpdateStatus}
        onDeleteItem={onDeleteItem}
        handleDragStart={dnd.handleDragStart}
        handleDragEnd={dnd.handleDragEnd}
        onShowToast={onShowToast}
        config={config}
        handleMoveItemWithinColumn={handleMoveItemWithinColumn}
        activeOrAvailableSprintNames={activeOrAvailableSprintNames}
        handleAssignItemSprint={handleAssignItemSprint}
        onQuickAddItem={onQuickAddItem}
        activeSprint={activeSprint}
        getStatusMeta={getStatusMeta}
        viewMode={viewMode}
      />
    );
  };

  return (
    <div className="w-full flex-1 flex flex-col p-4 sm:p-6 min-w-0 max-w-[1680px] mx-auto">
      <KanbanHeader
        isSprintActive={isSprintActive}
        items={items}
        allItems={allItems}
        scopedItems={scopedItems}
        config={config}
        activeSprint={activeSprint}
        setActiveSprint={setActiveSprint}
        availableSprintsList={availableSprintsList}
        sprints={sprints}
        onNavigateToTab={onNavigateToTab}
        viewMode={viewMode}
        onChangeViewMode={onChangeViewMode}
        showIdeas={showIdeas}
        onToggleIdeas={handleToggleIdeas}
        ideasCount={ideasCount}
        sprintStats={sprintStats}
        orphanItems={orphanItems}
        onQuickAddItem={onQuickAddItem}
      />

      <KanbanMobileTabs
        columns={columns}
        activeMobileCol={activeMobileCol}
        scopedItems={scopedItems}
        showIdeas={showIdeas}
        showPreviousDone={showPreviousDone}
        viewMode={viewMode}
        isItemHistoricalDone={isItemHistoricalDone}
        onSelectCol={setMobileColId}
      />

      <div className="md:hidden flex flex-col pb-6">
        {activeMobileCol && renderColumnNode(activeMobileCol, true)}
        <KanbanMobileFooter
          columns={columns}
          activeMobileIndex={activeMobileIndex}
          onSelectCol={setMobileColId}
        />
      </div>

      <div className="hidden md:block w-full flex-1 overflow-x-auto pb-6">
        <div
          className="grid gap-4 min-w-[960px]"
          style={{
            gridTemplateColumns: `repeat(${columns.length}, minmax(280px, 1fr))`
          }}
        >
          {columns.map((col) => renderColumnNode(col, false))}
        </div>
      </div>
    </div>
  );
};
