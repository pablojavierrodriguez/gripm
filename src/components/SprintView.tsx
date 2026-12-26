import { useState, type FC } from 'react';
import type { BacklogItem, ItemStatus, Priority, Sprint, GripmConfig } from '../types';
import type { RetroData } from './CompleteSprintModal';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useTranslation } from '../utils/i18n';
import { updateItem } from '../api';
import { SprintHeaderControls, type GroupBy } from './sprint/SprintHeaderControls';
import { SprintGroupCard } from './sprint/SprintGroupCard';
import { SprintBulkActionBar } from './sprint/SprintBulkActionBar';
import { SprintModals } from './sprint/SprintModals';
import { useSprintGrouping } from './sprint/useSprintGrouping';
import { useSprintBulkActions } from './sprint/useSprintBulkActions';
import { useSprintRowMenu } from './sprint/useSprintRowMenu';
import { useSprintDragAndDrop } from './sprint/useSprintDragAndDrop';
import { useSprintViewPreferences } from './sprint/useSprintViewPreferences';

interface SprintViewProps {
  items: BacklogItem[];
  allItems?: BacklogItem[];
  sprints?: Sprint[];
  onClickItem: (item: BacklogItem) => void;
  onUpdateStatus: (id: string, newStatus: ItemStatus) => void;
  onUpdatePriority: (id: string, newPriority: Priority) => void;
  onUpdateSprint?: (id: string, newSprint: string) => void;
  onReorderItem?: (draggedId: string, targetSprint: string, targetIndex: number) => void;
  onCreateSprint?: (sprintData: Partial<Sprint>) => Promise<void>;
  onUpdateSprintMeta?: (id: string, sprintData: Partial<Sprint>) => Promise<void>;
  onDeleteSprint?: (id: string) => Promise<void>;
  onStartSprint?: (sprint: Sprint) => Promise<void>;
  onCompleteSprint?: (sprint: Sprint, destinationSprintName: string, retroData?: RetroData) => Promise<void>;
  onCreateTaskFromAction?: (title: string) => Promise<void>;
  onDeleteItem: (id: string) => void;
  availableSprints?: string[];
  availableReleases?: string[];
  rankingEnabled?: boolean;
  projectId?: string;
  config?: GripmConfig;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const SprintView: FC<SprintViewProps> = ({
  items,
  allItems,
  sprints = [],
  onClickItem,
  onUpdateStatus,
  onUpdatePriority,
  onUpdateSprint,
  onReorderItem,
  onCreateSprint,
  onUpdateSprintMeta,
  onDeleteSprint,
  onStartSprint,
  onCompleteSprint,
  onCreateTaskFromAction,
  onDeleteItem,
  availableSprints = [],
  availableReleases = [],
  rankingEnabled = true,
  projectId,
  config,
  onShowToast,
}) => {
  const { t, isEs } = useTranslation();
  const hierarchyItems = allItems || items;
  const isEstimationEnabled = config?.estimation?.enabled !== false;
  const [groupBy, setGroupBy] = useState<GroupBy>('sprint');
  const [collapsedKeys, setCollapsedKeys] = useState<Set<string>>(new Set());
  const [itemToDelete, setItemToDelete] = useState<BacklogItem | null>(null);
  const [selectedRetro, setSelectedRetro] = useState<{ title: string; date: string; content: string; sprintName: string } | null>(null);
  const retroPanelRef = useFocusTrap<HTMLDivElement>(Boolean(selectedRetro), () => setSelectedRetro(null));

  const {
    sortBy,
    setSortBy,
    sortAsc,
    setSortAsc,
    toggleSort,
    localToast,
    showNotification,
    retros,
    showCompletedSprints,
    setShowCompletedSprints,
    visibleCols,
    setVisibleCols,
    toggleCol,
    containerRef,
  } = useSprintViewPreferences({ projectId, onShowToast });

  // Grouping and sorting
  const {
    allAvailableSprints,
    activeSprints,
    allAvailableReleases,
    suggestedSprintName,
    completedSprintsCount,
    groupedData,
  } = useSprintGrouping({
    items,
    hierarchyItems,
    groupBy,
    sortBy,
    sortAsc,
    sprints,
    showCompletedSprints,
    availableSprints,
    availableReleases,
  });

  // Modals state
  const [sprintModalOpen, setSprintModalOpen] = useState(false);
  const [editingSprint, setEditingSprint] = useState<Sprint | null>(null);
  const [completingSprint, setCompletingSprint] = useState<Sprint | null>(null);
  const [sprintToDelete, setSprintToDelete] = useState<Sprint | null>(null);

  const hasOpenModals = Boolean(
    itemToDelete || sprintModalOpen || completingSprint || sprintToDelete || selectedRetro
  );

  // Bulk actions & selection
  const {
    selectedItemIds,
    isBulkProcessing,
    confirmBulkDeleteOpen,
    setConfirmBulkDeleteOpen,
    handleToggleSelectItem,
    handleRowShiftClick,
    handleToggleSelectGroup,
    handleDeselectAll,
    handleBulkMoveTop,
    handleBulkMoveBottom,
    handleBulkAssignSprint,
    handleBulkAssignRelease,
    handleBulkChangeStatus,
    handleBulkChangePriority,
    handleBulkDelete,
  } = useSprintBulkActions({
    items,
    groupedData,
    isEs,
    showNotification,
    onReorderItem,
    onUpdateSprint,
    onUpdateStatus,
    onUpdatePriority,
    onDeleteItem,
    setSortBy,
    setSortAsc,
    hasOpenModals,
  });

  // Row menu portal
  const {
    rowMenuState,
    setRowMenuState,
    rowMenuRef,
    handleOpenRowMenu,
    targetRowMenuItem,
  } = useSprintRowMenu({ items, groupedData });

  // Drag and drop
  const {
    draggedItemId,
    dropTargetRow,
    activeDropGroup,
    handleGroupDragOver,
    handleGroupDragLeave,
    handleGroupDrop,
    handleRowDragStart,
    handleRowDragEnd,
    handleRowDragOver,
    handleRowDragLeave,
    handleRowDrop,
  } = useSprintDragAndDrop({ groupBy, onUpdateSprint, onReorderItem, setSortBy });

  const handleTransferSprint = (itemId: string, newSprint: string) => {
    const existing = items.find((it) => it.id === itemId);
    const curSprint = existing ? (existing.sprint || existing.targetSprint || '') : '';
    if (curSprint === newSprint) return;
    if (onUpdateSprint) {
      onUpdateSprint(itemId, newSprint);
    } else {
      updateItem(itemId, {
        sprint: newSprint,
        targetSprint: newSprint,
        sprints: newSprint ? [newSprint] : [],
      });
    }
  };

  const handleMoveItemToTop = (item: BacklogItem, group: { key: string; items: BacklogItem[] }) => {
    const targetSprintVal =
      group.key === 'Backlog' || group.key.includes('Sin Sprint') || group.key === 'Sin Asignar'
        ? ''
        : group.key;
    if (onReorderItem) {
      onReorderItem(item.id, targetSprintVal, 0);
      setSortBy('order');
    } else {
      const firstOrder = group.items[0]?.order ?? 10;
      updateItem(item.id, { order: firstOrder - 10 });
    }
  };

  const handleMoveItemToBottom = (item: BacklogItem, group: { key: string; items: BacklogItem[] }) => {
    const targetSprintVal =
      group.key === 'Backlog' || group.key.includes('Sin Sprint') || group.key === 'Sin Asignar'
        ? ''
        : group.key;
    if (onReorderItem) {
      onReorderItem(item.id, targetSprintVal, group.items.length);
      setSortBy('order');
    } else {
      const lastOrder = group.items[group.items.length - 1]?.order ?? group.items.length * 10;
      updateItem(item.id, { order: lastOrder + 10 });
    }
  };

  const toggleCollapse = (key: string) => {
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const expandAll = () => setCollapsedKeys(new Set());
  const collapseAll = () => setCollapsedKeys(new Set(groupedData.map((g) => g.key)));

  const handleOpenRetroModal = (sp: Sprint) => {
    const match = retros.find(
      (r) =>
        r.sprintId === sp.id ||
        r.sprintId.includes(sp.name.toLowerCase().replace(/[^a-z0-9]/g, '-')) ||
        (r.title && r.title.toLowerCase().includes(sp.name.toLowerCase())) ||
        (r.content && r.content.toLowerCase().includes(sp.name.toLowerCase()))
    );
    if (match) {
      setSelectedRetro({ ...match, sprintName: sp.name });
    } else {
      setSelectedRetro({
        title: t('sprintView.retroModalTitle', { name: sp.name }),
        date: sp.completedAt || '',
        content: t('sprintView.noRetroRecorded', { name: sp.name }),
        sprintName: sp.name,
      });
    }
  };

  return (
    <div
      ref={containerRef}
      className="w-full flex-1 p-3.5 sm:p-5 max-w-[1680px] mx-auto"
      style={{ overflowAnchor: 'none' }}
    >
      <div className="mb-3">
        <SprintHeaderControls
          groupBy={groupBy}
          setGroupBy={setGroupBy}
          expandAll={expandAll}
          collapseAll={collapseAll}
          completedSprintsCount={completedSprintsCount}
          showCompletedSprints={showCompletedSprints}
          setShowCompletedSprints={setShowCompletedSprints}
          onCreateSprint={
            onCreateSprint
              ? () => {
                  setEditingSprint(null);
                  setSprintModalOpen(true);
                }
              : undefined
          }
          visibleCols={visibleCols}
          toggleCol={toggleCol}
          setVisibleCols={setVisibleCols}
          totalItemsCount={items.length}
        />
      </div>

      {/* Tables by Group */}
      <div className="space-y-4">
        {groupedData.map((group) => (
          <SprintGroupCard
            key={group.key}
            group={group}
            groupBy={groupBy}
            sprints={sprints}
            projectId={projectId}
            isEstimationEnabled={isEstimationEnabled}
            isCollapsed={collapsedKeys.has(group.key)}
            isDropTarget={activeDropGroup === group.key}
            selectedItemIds={selectedItemIds}
            draggedItemId={draggedItemId}
            dropTargetRow={dropTargetRow}
            rankingEnabled={rankingEnabled}
            hierarchyItems={hierarchyItems}
            visibleCols={visibleCols}
            allAvailableSprints={allAvailableSprints}
            sortBy={sortBy}
            isEs={isEs}
            activeRowMenuItemId={rowMenuState?.itemId}
            onToggleCollapse={toggleCollapse}
            onToggleSelectGroup={handleToggleSelectGroup}
            onStartSprint={onStartSprint}
            onCompleteSprint={(sp) => setCompletingSprint(sp)}
            onOpenRetroModal={handleOpenRetroModal}
            onEditSprint={
              onUpdateSprintMeta
                ? (sp) => {
                    setEditingSprint(sp);
                    setSprintModalOpen(true);
                  }
                : undefined
            }
            onDeleteSprint={onDeleteSprint ? (sp) => setSprintToDelete(sp) : undefined}
            onGroupDragOver={handleGroupDragOver}
            onGroupDragLeave={() => handleGroupDragLeave(group.key)}
            onGroupDrop={handleGroupDrop}
            onRowDragStart={handleRowDragStart}
            onRowDragEnd={handleRowDragEnd}
            onRowDragOver={handleRowDragOver}
            onRowDragLeave={handleRowDragLeave}
            onRowDrop={handleRowDrop}
            onClickItem={onClickItem}
            onToggleSelectItem={handleToggleSelectItem}
            onRowShiftClick={handleRowShiftClick}
            onUpdatePriority={onUpdatePriority}
            onUpdateStatus={onUpdateStatus}
            onUpdateSprint={onUpdateSprint}
            onToggleSort={toggleSort}
            onOpenRowMenu={handleOpenRowMenu}
            canReorderOrMoveSprint={Boolean(onReorderItem || onUpdateSprint)}
          />
        ))}
      </div>

      {/* Floating Bulk Action Bar */}
      <SprintBulkActionBar
        selectedItemIds={selectedItemIds}
        isEs={isEs}
        isBulkProcessing={isBulkProcessing}
        allAvailableSprints={allAvailableSprints}
        allAvailableReleases={allAvailableReleases}
        onDeselectAll={handleDeselectAll}
        onBulkMoveTop={handleBulkMoveTop}
        onBulkMoveBottom={handleBulkMoveBottom}
        onBulkAssignSprint={handleBulkAssignSprint}
        onBulkAssignRelease={handleBulkAssignRelease}
        onBulkChangeStatus={handleBulkChangeStatus}
        onBulkChangePriority={handleBulkChangePriority}
        onConfirmBulkDelete={() => setConfirmBulkDeleteOpen(true)}
      />

      <SprintModals
        items={items}
        sprints={sprints}
        activeSprints={activeSprints}
        suggestedSprintName={suggestedSprintName}
        rankingEnabled={rankingEnabled}
        isEs={isEs}
        itemToDelete={itemToDelete}
        setItemToDelete={setItemToDelete}
        onDeleteItem={onDeleteItem}
        rowMenuState={rowMenuState}
        targetRowMenuItem={targetRowMenuItem}
        rowMenuRef={rowMenuRef}
        onCloseRowMenu={() => setRowMenuState(null)}
        onMoveItemToTop={handleMoveItemToTop}
        onMoveItemToBottom={handleMoveItemToBottom}
        onTransferSprint={handleTransferSprint}
        onClickItem={onClickItem}
        sprintModalOpen={sprintModalOpen}
        editingSprint={editingSprint}
        onCloseSprintModal={() => {
          setSprintModalOpen(false);
          setEditingSprint(null);
        }}
        onCreateSprint={onCreateSprint}
        onUpdateSprintMeta={onUpdateSprintMeta}
        completingSprint={completingSprint}
        setCompletingSprint={setCompletingSprint}
        onCompleteSprint={onCompleteSprint}
        onCreateTaskFromAction={onCreateTaskFromAction}
        sprintToDelete={sprintToDelete}
        setSprintToDelete={setSprintToDelete}
        onDeleteSprint={onDeleteSprint}
        selectedRetro={selectedRetro}
        retroPanelRef={retroPanelRef}
        onCloseRetro={() => setSelectedRetro(null)}
        confirmBulkDeleteOpen={confirmBulkDeleteOpen}
        setConfirmBulkDeleteOpen={setConfirmBulkDeleteOpen}
        selectedItemIds={selectedItemIds}
        onBulkDelete={handleBulkDelete}
        localToast={localToast}
      />
    </div>
  );
};
