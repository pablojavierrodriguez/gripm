import React, { useState, useEffect, useRef, type FC } from 'react';
import { Search, X } from 'lucide-react';
import { useTranslation } from '../utils/i18n';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { Modal } from './Modal';
import { usePaletteItems } from './command-palette/usePaletteItems';
import { PaletteResultsList } from './command-palette/PaletteResultsList';
import type {
  PaletteCategory,
  PaletteItem,
  CommandPaletteModalProps,
} from './command-palette/types';

export type { PaletteCategory, PaletteItem, CommandPaletteModalProps };

export const CommandPaletteModal: FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  items,
  projects,
  activeProjectId,
  onSelectProject,
  onSelectItem,
  onNewItem,
  onNewProject,
  onSelectTab,
  config,
  isDarkMode,
  onToggleTheme,
  onResyncDocs,
  onOpenShortcuts,
  onOpenProductContext,
  onOpenGithubImport,
  language,
  onToggleLanguage,
}) => {
  const { t } = useTranslation();
  // Order of hooks: useFocusTrap MUST be called before any early return (DEV-234)
  const panelRef = useFocusTrap<HTMLDivElement>(isOpen, onClose);

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Map<string, HTMLElement>>(new Map());

  // Reset state and focus input whenever palette is opened
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 30);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const { categorizedResults, flatResults } = usePaletteItems({
    query,
    items,
    projects,
    activeProjectId,
    onSelectProject,
    onSelectItem,
    onNewItem,
    onNewProject,
    onSelectTab,
    config,
    isDarkMode,
    onToggleTheme,
    onResyncDocs,
    onOpenShortcuts,
    onOpenProductContext,
    onOpenGithubImport,
    language,
    onToggleLanguage,
  });

  // Reset selectedIndex whenever query changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Keep selected index within bounds
  useEffect(() => {
    if (selectedIndex >= flatResults.length && flatResults.length > 0) {
      setSelectedIndex(0);
    }
  }, [flatResults.length, selectedIndex]);

  // Scroll active item into view
  useEffect(() => {
    const active = flatResults[selectedIndex];
    if (active) {
      const el = itemRefs.current.get(active.id);
      el?.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex, flatResults]);

  if (!isOpen) return null;

  const handleExecuteItem = (item: PaletteItem) => {
    item.onSelect();
    onClose();
  };

  // Keyboard navigation handler on input
  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (flatResults.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % flatResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + flatResults.length) % flatResults.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const selected = flatResults[selectedIndex];
      if (selected) {
        handleExecuteItem(selected);
      }
    }
  };

  const activeItemId = flatResults[selectedIndex]?.id;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      panelRef={panelRef}
      align="center"
      maxWidth="max-w-2xl"
      showMobileHandle={false}
      ariaLabel={t('palette.title')}
    >
      <div className="flex flex-col max-h-[85vh] sm:max-h-[80vh] overflow-hidden">
        {/* Search Input Bar (Combobox contract) */}
        <div className="flex items-center px-4 py-3.5 border-b border-slate-200 dark:border-white/10 shrink-0 bg-slate-50/50 dark:bg-white/[0.02]">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mr-3 border border-indigo-500/20">
            <Search className="w-4 h-4" />
          </div>

          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={flatResults.length > 0}
            aria-controls="command-palette-results"
            aria-activedescendant={activeItemId}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder={t('palette.placeholder')}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="flex-1 bg-transparent border-none outline-none text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-0 px-0 min-w-0"
          />

          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label={t('palette.clearSearch')}
              title={t('palette.clearSearch')}
              className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/[0.08] transition-colors mr-1.5 flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label={t('palette.footerClose')}
            title={`${t('palette.footerClose')} (Esc)`}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/50 shrink-0 ml-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Results Listbox */}
        <PaletteResultsList
          query={query}
          categorizedResults={categorizedResults}
          flatResults={flatResults}
          selectedIndex={selectedIndex}
          itemRefs={itemRefs}
          onSelectIndex={setSelectedIndex}
          onExecuteItem={handleExecuteItem}
        />

        {/* Modal Footer with Keyboard Shortcuts Guide */}
        <div className="px-4 py-2 border-t border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 shrink-0">
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1">
              <kbd className="hidden sm:inline-flex px-1 py-0.5 text-xs font-mono font-semibold rounded bg-white dark:bg-white/[0.08] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300">
                ↑
              </kbd>
              <kbd className="hidden sm:inline-flex px-1 py-0.5 text-xs font-mono font-semibold rounded bg-white dark:bg-white/[0.08] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300">
                ↓
              </kbd>
              <span className="ml-0.5">{t('palette.footerNavigate')}</span>
            </span>

            <span className="hidden sm:inline-flex items-center gap-1">
              <kbd className="hidden sm:inline-flex px-1.5 py-0.5 text-xs font-mono font-semibold rounded bg-white dark:bg-white/[0.08] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300">
                ↵
              </kbd>
              <span className="ml-0.5">{t('palette.footerSelect')}</span>
            </span>

            <span className="hidden sm:inline-flex items-center gap-1">
              <kbd className="hidden sm:inline-flex px-1 py-0.5 text-xs font-mono font-semibold rounded bg-white dark:bg-white/[0.08] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300">
                Esc
              </kbd>
              <span className="ml-0.5">{t('palette.footerClose')}</span>
            </span>
          </div>

          <div className="text-xs font-mono text-slate-400 dark:text-slate-500">
            {query.trim()
              ? t('palette.badgeResultsCount', { count: flatResults.length })
              : t('palette.badgeTasksCount', { count: items.length })}
          </div>
        </div>
      </div>
    </Modal>
  );
};
