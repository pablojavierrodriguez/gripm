import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  MoreVertical,
  Check,
  ArchiveX,
  Ban,
  Trash2,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  ArrowUpToLine,
  ArrowDownToLine,
  Edit3,
  Bot,
  Target,
} from 'lucide-react';
import type { BacklogItem, ItemStatus } from '../../types';
import { useTranslation } from '../../utils/i18n';
import { useStatusMeta } from '../../utils/useStatusMeta';

/**
 * DEV-129: Constantes de posicionamiento del menú contextual.
 * `MENU_WIDTH` replica el ancho de `w-48` del panel; se usa para alinear a la
 * derecha y para clampear contra los bordes de la ventana antes de que el panel
 * se mida en el DOM.
 */
const MENU_WIDTH = 192;
const MENU_GAP = 6;
const VIEWPORT_MARGIN = 8;

interface MenuPosition {
  top: number;
  left: number;
}

interface ItemCardMenuProps {
  item: BacklogItem;
  isSprintActive: boolean;
  currentSprint: string;
  availableSprints?: string[];
  canMoveUp: boolean;
  canMoveDown: boolean;
  canMoveToTop?: boolean;
  canMoveToBottom?: boolean;
  onEdit: () => void;
  onCopyAiPrompt: () => void;
  onUpdateStatus: (id: string, newStatus: ItemStatus) => void;
  onMoveWithinColumn?: (direction: 'up' | 'down' | 'top' | 'bottom') => void;
  onMoveItemWithinColumn?: (item: BacklogItem, direction: 'up' | 'down' | 'top' | 'bottom') => void;
  onAssignSprint?: (sprint: string) => void;
  onAssignItemSprint?: (item: BacklogItem, sprint: string) => void;
  onRequestDelete: () => void;
}

export const ItemCardMenu: React.FC<ItemCardMenuProps> = ({
  item,
  isSprintActive,
  currentSprint,
  availableSprints,
  canMoveUp,
  canMoveDown,
  canMoveToTop,
  canMoveToBottom,
  onEdit,
  onCopyAiPrompt,
  onUpdateStatus,
  onMoveWithinColumn,
  onMoveItemWithinColumn,
  onAssignSprint,
  onAssignItemSprint,
  onRequestDelete,
}) => {
  const { t } = useTranslation();
  const getStatusMeta = useStatusMeta();
  const [menuOpen, setMenuOpen] = useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [sprintMenuOpen, setSprintMenuOpen] = useState(false);
  // DEV-129: el menú se renderiza en un portal sobre document.body, así que
  // necesita su propio ref: el de `menuRef` cubre sólo el disparador.
  const menuRef = useRef<HTMLDivElement>(null);
  const menuPanelRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);

  useEffect(() => {
    if (!menuOpen && !statusMenuOpen && !sprintMenuOpen) return;
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      const insideTrigger = menuRef.current?.contains(target) ?? false;
      const insidePanel = menuPanelRef.current?.contains(target) ?? false;
      if (!insideTrigger && !insidePanel) {
        setMenuOpen(false);
        setStatusMenuOpen(false);
        setSprintMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen, statusMenuOpen, sprintMenuOpen]);

  /**
   * DEV-129: calcula la posición del menú a partir del rect del disparador.
   *
   * No se puede resolver subiendo el z-index: `.glass-card:hover` aplica
   * `transform`, que crea un stacking context y encierra el menú dentro de la
   * tarjeta, sin poder superar nunca a la tarjeta siguiente en orden
   * de documento. La única salida es sacar el menú del árbol de la tarjeta.
   */
  const computeMenuPosition = useCallback(() => {
    const trigger = menuRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    // El panel ya está montado en este punto, así que su alto real es conocido.
    const panelHeight = menuPanelRef.current?.getBoundingClientRect().height ?? 0;

    const spaceBelow = window.innerHeight - rect.bottom;
    const flipUp = panelHeight > 0 && spaceBelow < panelHeight + MENU_GAP + VIEWPORT_MARGIN;

    const top = flipUp
      ? Math.max(VIEWPORT_MARGIN, rect.top - panelHeight - MENU_GAP)
      : rect.bottom + MENU_GAP;

    const preferredLeft = rect.right - MENU_WIDTH;
    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(preferredLeft, window.innerWidth - MENU_WIDTH - VIEWPORT_MARGIN)
    );

    // Bail-out por igualdad: devuelve la MISMA referencia cuando las coordenadas
    // no cambian, así React no re-renderiza. Es lo que permite que el efecto de
    // posicionamiento corra dos pasadas (medir → decidir flip) sin entrar en loop.
    setMenuPos((prev) => (prev && prev.top === top && prev.left === left ? prev : { top, left }));
  }, []);

  // useLayoutEffect (no useEffect) para que la posición esté resuelta antes del
  // primer paint del menú, evitando un frame visible en una posición obsoleta.
  useLayoutEffect(() => {
    if (!menuOpen) {
      setMenuPos(null);
      return;
    }

    computeMenuPosition();

    const handleViewportChange = () => computeMenuPosition();
    // capture: true es necesario para recibir el scroll de las columnas del
    // Kanban, que ocurre en contenedores con overflow-y-auto y no en window.
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);
    return () => {
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [menuOpen, statusMenuOpen, sprintMenuOpen, computeMenuPosition]);

  // Segunda pasada: recién ahora el panel está montado y se puede medir su alto
  // real, que es lo que decide si el menú se abre hacia abajo o hacia arriba.
  useLayoutEffect(() => {
    if (!menuOpen || !menuPos) return;
    computeMenuPosition();
  }, [menuOpen, menuPos, computeMenuPosition]);

  return (
    <div className="relative" ref={menuRef} onClick={(e) => e.stopPropagation()}>
      <button
        onClick={() => {
          setMenuOpen(!menuOpen);
          setStatusMenuOpen(false);
        }}
        aria-label={t('card.openMenu')}
        className="p-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors"
      >
        <MoreVertical className="w-3.5 h-3.5" />
      </button>

      {menuOpen && menuPos && createPortal(
        <div
          ref={menuPanelRef}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setMenuOpen(false);
              setStatusMenuOpen(false);
              setSprintMenuOpen(false);
            }
          }}
          style={{ top: menuPos.top, left: menuPos.left }}
          className="fixed w-48 rounded-xl bg-white dark:bg-[#0e1626] border border-slate-200 dark:border-white/10 shadow-2xl p-1 z-[100] text-xs animate-in fade-in zoom-in-95"
        >
          <button
            onClick={() => {
              setMenuOpen(false);
              onEdit();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white text-left"
          >
            <Edit3 className="w-3.5 h-3.5 text-slate-400" />
            <span>{t('card.editDetail')}</span>
          </button>

          {/* Copy AI Prompt Button */}
          <button
            onClick={() => {
              onCopyAiPrompt();
              setMenuOpen(false);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-600/20 text-left font-medium"
          >
            <Bot className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
            <span>{t('card.copyAiPrompt')}</span>
          </button>

          <div className="relative">
            <button
              onClick={() => {
                setStatusMenuOpen(!statusMenuOpen);
                setSprintMenuOpen(false);
              }}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white text-left"
            >
              <span className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-indigo-500" />
                <span>{t('card.changeStatus')}</span>
              </span>
              <ChevronRight className="w-3 h-3 text-slate-400" />
            </button>

            {statusMenuOpen && (
              <div className={`absolute ${menuPos && menuPos.left < 180 ? 'left-full ml-1' : 'right-full mr-1'} top-0 w-44 rounded-xl bg-white dark:bg-[#0e1626] border border-slate-200 dark:border-white/10 shadow-2xl p-1 z-50 text-xs`}>
                {(['ideas', 'draft', 'doing', 'blocked', 'review', 'ready', 'done'] as ItemStatus[]).map((s) => (
                  <button
                    key={s}
                    onClick={() => {
                      onUpdateStatus(item.id, s);
                      setMenuOpen(false);
                      setStatusMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left text-xs ${
                      item.status === s
                        ? 'bg-indigo-50 dark:bg-indigo-600/20 text-indigo-600 dark:text-indigo-300 font-medium'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{getStatusMeta(s).label}</span>
                    {item.status === s && <Check className="w-3 h-3 text-indigo-500 dark:text-indigo-400" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Submenú Asignar a Sprint (DEV-276 / DEV-303) */}
          {isSprintActive && (onAssignSprint || onAssignItemSprint) && (
            <div className="relative">
              <button
                onClick={() => {
                  setSprintMenuOpen(!sprintMenuOpen);
                  setStatusMenuOpen(false);
                }}
                className="w-full flex items-center justify-between min-w-0 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white text-left"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Target className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400 shrink-0" />
                  <span className="truncate">{t('card.assignSprint')}</span>
                </span>
                <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
              </button>

              {sprintMenuOpen && (
                <div className={`absolute ${menuPos && menuPos.left < 180 ? 'left-full ml-1' : 'right-full mr-1'} top-0 w-48 max-h-56 overflow-y-auto rounded-xl bg-white dark:bg-[#0e1626] border border-slate-200 dark:border-white/10 shadow-2xl p-1 z-50 text-xs`}>
                  <button
                    onClick={() => {
                      onAssignSprint?.('');
                      onAssignItemSprint?.(item, '');
                      setMenuOpen(false);
                      setSprintMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between min-w-0 px-2 py-1.5 rounded-lg text-left text-xs ${
                      !currentSprint
                        ? 'bg-indigo-50 dark:bg-indigo-600/20 text-indigo-600 dark:text-indigo-300 font-medium'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="truncate">{t('card.returnToBacklog')}</span>
                    {!currentSprint && <Check className="w-3 h-3 text-indigo-500 dark:text-indigo-400 shrink-0" />}
                  </button>

                  {availableSprints && availableSprints.length > 0 && (
                    <div className="h-px bg-slate-100 dark:bg-white/[0.08] my-1" />
                  )}

                  {availableSprints?.map((sp) => (
                    <button
                      key={sp}
                      onClick={() => {
                        onAssignSprint?.(sp);
                        onAssignItemSprint?.(item, sp);
                        setMenuOpen(false);
                        setSprintMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between min-w-0 px-2 py-1.5 rounded-lg text-left text-xs ${
                        currentSprint === sp
                          ? 'bg-indigo-50 dark:bg-indigo-600/20 text-indigo-600 dark:text-indigo-300 font-medium'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="truncate">{sp}</span>
                      {currentSprint === sp && <Check className="w-3 h-3 text-indigo-500 dark:text-indigo-400 shrink-0" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="h-px bg-slate-100 dark:bg-white/[0.08] my-1" />

          {/* DEV-173 & DEV-276: reordering without a pointer. Disabled at the
              column edges rather than hidden, so the position in the menu
              stays stable while arrowing through it. */}
          {(onMoveWithinColumn || onMoveItemWithinColumn) && (canMoveUp || canMoveDown || canMoveToTop || canMoveToBottom) && (
            <>
              <button
                onClick={() => {
                  onMoveWithinColumn?.('top');
                  onMoveItemWithinColumn?.(item, 'top');
                  setMenuOpen(false);
                }}
                disabled={canMoveToTop !== undefined ? !canMoveToTop : !canMoveUp}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] disabled:opacity-40 disabled:hover:bg-transparent disabled:cursor-not-allowed text-left"
              >
                <ArrowUpToLine className="w-3.5 h-3.5" />
                <span>{t('card.moveToTop')}</span>
              </button>

              <button
                onClick={() => {
                  onMoveWithinColumn?.('up');
                  onMoveItemWithinColumn?.(item, 'up');
                  setMenuOpen(false);
                }}
                disabled={!canMoveUp}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] disabled:opacity-40 disabled:hover:bg-transparent disabled:cursor-not-allowed text-left"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                <span>{t('card.moveUp')}</span>
              </button>

              <button
                onClick={() => {
                  onMoveWithinColumn?.('down');
                  onMoveItemWithinColumn?.(item, 'down');
                  setMenuOpen(false);
                }}
                disabled={!canMoveDown}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] disabled:opacity-40 disabled:hover:bg-transparent disabled:cursor-not-allowed text-left"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                <span>{t('card.moveDown')}</span>
              </button>

              <button
                onClick={() => {
                  onMoveWithinColumn?.('bottom');
                  onMoveItemWithinColumn?.(item, 'bottom');
                  setMenuOpen(false);
                }}
                disabled={canMoveToBottom !== undefined ? !canMoveToBottom : !canMoveDown}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] disabled:opacity-40 disabled:hover:bg-transparent disabled:cursor-not-allowed text-left"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
                <span>{t('card.moveToBottom')}</span>
              </button>

              <div className="h-px bg-slate-100 dark:bg-white/[0.08] my-1" />
            </>
          )}

          <button
            onClick={() => {
              onUpdateStatus(item.id, 'dismissed');
              setMenuOpen(false);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-amber-600 dark:text-amber-300/90 hover:bg-amber-50 dark:hover:bg-amber-500/10 text-left"
          >
            <ArchiveX className="w-3.5 h-3.5" />
            <span>{t('status.dismissed')}</span>
          </button>

          <button
            onClick={() => {
              onUpdateStatus(item.id, 'cancelled');
              setMenuOpen(false);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] text-left"
          >
            <Ban className="w-3.5 h-3.5" />
            <span>{t('status.cancelled')}</span>
          </button>

          {item.status === 'done' ? (
            <div
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-300 dark:text-slate-600 cursor-not-allowed text-left"
              title={t('card.doneProtected')}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t('common.delete')}</span>
              <span className="ml-auto text-[9px] bg-slate-100 dark:bg-white/[0.06] px-1 py-0.5 rounded font-medium text-slate-400 dark:text-slate-500">{t('card.protected')}</span>
            </div>
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(false);
                onRequestDelete();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-rose-600 dark:text-rose-400/90 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-left"
              title={t('card.sendToTrash')}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t('header.trash')}</span>
            </button>
          )}
        </div>,
        document.body
      )}
    </div>
  );
};
