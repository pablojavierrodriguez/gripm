import type React from 'react';
import { SearchX } from 'lucide-react';
import { useTranslation } from '../../utils/i18n';
import type { PaletteItem, PaletteSection } from './types';

interface PaletteResultsListProps {
  query: string;
  categorizedResults: PaletteSection[];
  flatResults: PaletteItem[];
  selectedIndex: number;
  itemRefs: React.MutableRefObject<Map<string, HTMLElement>>;
  onSelectIndex: (index: number) => void;
  onExecuteItem: (item: PaletteItem) => void;
}

export const PaletteResultsList: React.FC<PaletteResultsListProps> = ({
  query,
  categorizedResults,
  flatResults,
  selectedIndex,
  itemRefs,
  onSelectIndex,
  onExecuteItem,
}) => {
  const { t } = useTranslation();

  return (
    <div
      id="command-palette-results"
      role="listbox"
      aria-label={t('palette.title')}
      className="p-3 overflow-y-auto space-y-4 max-h-[380px] sm:max-h-[460px] scroll-smooth [mask-image:linear-gradient(to_bottom,#000_calc(100%-20px),#0000)]"
    >
      {flatResults.length === 0 ? (
        <div className="py-12 px-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <SearchX className="w-6 h-6" />
          </div>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {t('palette.empty', { query })}
          </p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
            {t('palette.emptyHint')}
          </p>
        </div>
      ) : (
        categorizedResults.map((group) => (
          <div key={group.category} className="space-y-1">
            {/* Category Header */}
            <div className="px-3 py-1 text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center justify-between min-w-0">
              <span>{group.title}</span>
              <span className="font-mono text-xs font-normal lowercase opacity-75 shrink-0 ml-2">
                {group.items.length}
              </span>
            </div>

            {/* Options List */}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const flatIndex = flatResults.indexOf(item);
                const isSelected = flatIndex === selectedIndex;
                const Icon = item.icon;

                return (
                  <div
                    key={item.id}
                    id={item.id}
                    role="option"
                    aria-selected={isSelected}
                    tabIndex={-1}
                    ref={(el) => {
                      if (el) itemRefs.current.set(item.id, el);
                      else itemRefs.current.delete(item.id);
                    }}
                    onClick={() => onExecuteItem(item)}
                    onMouseEnter={() => onSelectIndex(flatIndex)}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer transition-all min-h-[44px] active:scale-[0.98] ${
                      isSelected
                        ? 'bg-indigo-50/90 dark:bg-indigo-600/20 text-slate-900 dark:text-white border-l-2 border-indigo-600 dark:border-indigo-400 pl-3'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-white/[0.04] border-l-2 border-transparent pl-3'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {/* Item Icon or Task Badge */}
                      {item.type === 'task' ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-xs font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-300">
                            {item.task?.id}
                          </span>
                          {item.statusMeta && (
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-semibold border ${item.statusMeta.color}`}
                            >
                              {item.statusMeta.label}
                            </span>
                          )}
                        </div>
                      ) : (
                        Icon && (
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                              isSelected
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                        )
                      )}

                      {/* Titles and Context */}
                      <div className="min-w-0 flex-1">
                        {/* audit-ux:allow-ENV-002 Título de ítem en paleta de comandos: elemento de lista de una línea con elipsis */}
                        <div className="text-xs font-semibold truncate leading-tight">
                          {item.type === 'task' ? item.task?.title : item.title}
                        </div>
                        {item.subtitle && item.type !== 'task' && (
                          /* audit-ux:allow-ENV-002 Subtítulo descriptivo en paleta de comandos: elipsis en una sola línea */
                          <div className="text-xs text-slate-400 dark:text-slate-500 truncate mt-0.5">
                            {item.subtitle}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right side badge / hint */}
                    <div className="flex items-center gap-2 shrink-0 ml-3">
                      {item.badge && (
                        <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-xs font-mono font-semibold rounded bg-white dark:bg-white/[0.08] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 shadow-2xs">
                          {item.badge}
                        </kbd>
                      )}
                      {isSelected && (
                        <span className="hidden sm:inline-flex items-center text-xs text-indigo-500 font-mono font-bold">
                          ↵
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
};
