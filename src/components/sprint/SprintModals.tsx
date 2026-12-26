import type { FC, RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Check, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { BacklogItem, Sprint } from '../../types';
import { ConfirmModal } from '../ConfirmModal';
import { SprintModal } from '../SprintModal';
import { CompleteSprintModal, type RetroData } from '../CompleteSprintModal';
import { useTranslation } from '../../utils/i18n';
import { SprintRowMenu } from './SprintRowMenu';
import { RetrospectiveModal } from './RetrospectiveModal';
import type { RowMenuState } from './useSprintRowMenu';

interface SprintModalsProps {
  items: BacklogItem[];
  sprints: Sprint[];
  activeSprints: string[];
  suggestedSprintName: string;
  rankingEnabled: boolean;
  isEs: boolean;
  itemToDelete: BacklogItem | null;
  setItemToDelete: (item: BacklogItem | null) => void;
  onDeleteItem: (id: string) => void;
  rowMenuState: RowMenuState | null;
  targetRowMenuItem: BacklogItem | null;
  rowMenuRef: RefObject<HTMLDivElement>;
  onCloseRowMenu: () => void;
  onMoveItemToTop: (item: BacklogItem, group: { key: string; items: BacklogItem[] }) => void;
  onMoveItemToBottom: (item: BacklogItem, group: { key: string; items: BacklogItem[] }) => void;
  onTransferSprint: (itemId: string, newSprint: string) => void;
  onClickItem: (item: BacklogItem) => void;
  sprintModalOpen: boolean;
  editingSprint: Sprint | null;
  onCloseSprintModal: () => void;
  onCreateSprint?: (sprintData: Partial<Sprint>) => Promise<void>;
  onUpdateSprintMeta?: (id: string, sprintData: Partial<Sprint>) => Promise<void>;
  completingSprint: Sprint | null;
  setCompletingSprint: (sprint: Sprint | null) => void;
  onCompleteSprint?: (sprint: Sprint, destinationSprintName: string, retroData?: RetroData) => Promise<void>;
  onCreateTaskFromAction?: (title: string) => Promise<void>;
  sprintToDelete: Sprint | null;
  setSprintToDelete: (sprint: Sprint | null) => void;
  onDeleteSprint?: (id: string) => Promise<void>;
  selectedRetro: { title: string; date: string; content: string; sprintName: string } | null;
  retroPanelRef: RefObject<HTMLDivElement>;
  onCloseRetro: () => void;
  confirmBulkDeleteOpen: boolean;
  setConfirmBulkDeleteOpen: (open: boolean) => void;
  selectedItemIds: Set<string>;
  onBulkDelete: () => void;
  localToast: { message: string; type: 'success' | 'info' | 'error' } | null;
}

export const SprintModals: FC<SprintModalsProps> = ({
  items,
  sprints,
  activeSprints,
  suggestedSprintName,
  rankingEnabled,
  isEs,
  itemToDelete,
  setItemToDelete,
  onDeleteItem,
  rowMenuState,
  targetRowMenuItem,
  rowMenuRef,
  onCloseRowMenu,
  onMoveItemToTop,
  onMoveItemToBottom,
  onTransferSprint,
  onClickItem,
  sprintModalOpen,
  editingSprint,
  onCloseSprintModal,
  onCreateSprint,
  onUpdateSprintMeta,
  completingSprint,
  setCompletingSprint,
  onCompleteSprint,
  onCreateTaskFromAction,
  sprintToDelete,
  setSprintToDelete,
  onDeleteSprint,
  selectedRetro,
  retroPanelRef,
  onCloseRetro,
  confirmBulkDeleteOpen,
  setConfirmBulkDeleteOpen,
  selectedItemIds,
  onBulkDelete,
  localToast,
}) => {
  const { t } = useTranslation();

  return (
    <>
      <ConfirmModal
        isOpen={!!itemToDelete}
        title="Mover a la Papelera"
        message={`¿Estás seguro de que deseas mover la tarea ${itemToDelete?.code} a la papelera? Podrás restaurarla desde allí en cualquier momento.`}
        detail={itemToDelete?.title}
        confirmText="Mover a la Papelera"
        variant="danger"
        onConfirm={() => {
          if (itemToDelete) onDeleteItem(itemToDelete.id);
        }}
        onClose={() => setItemToDelete(null)}
      />

      {rowMenuState && targetRowMenuItem && (
        <SprintRowMenu
          item={targetRowMenuItem}
          group={rowMenuState.group}
          rowIdx={rowMenuState.rowIdx}
          top={rowMenuState.top}
          left={rowMenuState.left}
          menuRef={rowMenuRef}
          rankingEnabled={rankingEnabled}
          activeSprints={activeSprints}
          onMoveToTop={onMoveItemToTop}
          onMoveToBottom={onMoveItemToBottom}
          onTransferSprint={onTransferSprint}
          onEditItem={onClickItem}
          onDeleteItem={(it) => setItemToDelete(it)}
          onClose={onCloseRowMenu}
        />
      )}

      {/* Sprint Modal (Create & Edit) */}
      <SprintModal
        isOpen={sprintModalOpen}
        onClose={onCloseSprintModal}
        sprint={editingSprint}
        suggestedName={suggestedSprintName}
        onSave={async (data) => {
          if (editingSprint && onUpdateSprintMeta) {
            await onUpdateSprintMeta(editingSprint.id, data);
          } else if (onCreateSprint) {
            await onCreateSprint(data);
          }
          onCloseSprintModal();
        }}
      />

      {/* Complete Sprint Modal */}
      {completingSprint && (
        <CompleteSprintModal
          isOpen={!!completingSprint}
          onClose={() => setCompletingSprint(null)}
          sprint={completingSprint}
          sprintItems={items.filter(
            (i) => i.sprint === completingSprint.name || i.targetSprint === completingSprint.name
          )}
          availablePlannedSprints={sprints.filter(
            (s) => s.status === 'planned' && s.id !== completingSprint.id
          )}
          onCreateTaskFromAction={onCreateTaskFromAction}
          onConfirm={async (destinationSprintName, retroData) => {
            if (onCompleteSprint) {
              await onCompleteSprint(completingSprint, destinationSprintName, retroData);
            }
            setCompletingSprint(null);
          }}
        />
      )}

      {/* Delete Sprint Confirmation Modal */}
      {sprintToDelete && (
        <ConfirmModal
          isOpen={!!sprintToDelete}
          title={t('sprintView.deleteSprintTitle')}
          message={t('sprintView.deleteSprintMessage', { name: sprintToDelete.name })}
          detail={t('sprintView.deleteSprintDetail')}
          confirmText={t('sprintView.deleteSprintConfirm')}
          variant="danger"
          onConfirm={async () => {
            if (onDeleteSprint && sprintToDelete) {
              await onDeleteSprint(sprintToDelete.id);
              setSprintToDelete(null);
            }
          }}
          onClose={() => setSprintToDelete(null)}
        />
      )}

      {/* Retrospective View Modal */}
      <RetrospectiveModal
        retro={selectedRetro}
        panelRef={retroPanelRef}
        onClose={onCloseRetro}
      />

      {/* Confirmation modal for bulk delete */}
      <ConfirmModal
        isOpen={confirmBulkDeleteOpen}
        title={isEs ? 'Mover a la Papelera' : 'Move to Trash'}
        message={
          isEs
            ? `¿Estás seguro de que deseas mover ${selectedItemIds.size} tareas a la papelera? Podrás restaurarlas desde allí en cualquier momento.`
            : `Are you sure you want to move ${selectedItemIds.size} tasks to the trash? You can restore them anytime.`
        }
        detail={
          items
            .filter((it) => selectedItemIds.has(it.id))
            .slice(0, 5)
            .map((it) => `${it.code}: ${it.title}`)
            .join('\n') +
          (selectedItemIds.size > 5 ? `\n... y ${selectedItemIds.size - 5} más` : '')
        }
        confirmText={
          isEs
            ? `Mover ${selectedItemIds.size} a la Papelera`
            : `Move ${selectedItemIds.size} to Trash`
        }
        variant="danger"
        onConfirm={onBulkDelete}
        onClose={() => setConfirmBulkDeleteOpen(false)}
      />

      {/* Floating local feedback notification */}
      {localToast &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-xl shadow-2xl border text-xs font-medium flex items-center gap-2 backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 bg-slate-900/95 text-white border-slate-700"
          >
            {localToast.type === 'success' && <Check className="w-4 h-4 text-emerald-400" />}
            {localToast.type === 'error' && <AlertTriangle className="w-4 h-4 text-rose-400" />}
            {localToast.type === 'info' && <CheckCircle2 className="w-4 h-4 text-indigo-400" />}
            <span>{localToast.message}</span>
          </div>,
          document.body
        )}
    </>
  );
};
