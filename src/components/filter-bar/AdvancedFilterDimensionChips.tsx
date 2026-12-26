import type React from 'react';
import { Check } from 'lucide-react';
import {
  type Priority,
  type EstimationConfig,
  DEFAULT_FIBONACCI,
  DEFAULT_TSHIRT,
} from '../../types';
import { useTranslation } from '../../utils/i18n';

interface AdvancedFilterDimensionChipsProps {
  priorityOptions: { id: Priority; label: string; dot: string }[];
  selectedPriorities: Set<Priority>;
  togglePriority: (p: Priority) => void;
  showSprint: boolean;
  availableSprints: string[];
  selectedSprints: Set<string>;
  toggleSprint: (s: string) => void;
  availableReleases: string[];
  selectedReleases: Set<string>;
  toggleRelease: (r: string) => void;
  availableModules: string[];
  selectedModules: Set<string>;
  toggleModule: (m: string) => void;
  estimationConfig?: EstimationConfig;
  selectedEstimates: Set<string | number>;
  toggleEstimate: (est: string | number) => void;
}

export const AdvancedFilterDimensionChips: React.FC<AdvancedFilterDimensionChipsProps> = ({
  priorityOptions,
  selectedPriorities,
  togglePriority,
  showSprint,
  availableSprints,
  selectedSprints,
  toggleSprint,
  availableReleases,
  selectedReleases,
  toggleRelease,
  availableModules,
  selectedModules,
  toggleModule,
  estimationConfig,
  selectedEstimates,
  toggleEstimate,
}) => {
  const { t } = useTranslation();

  return (
    <div className="space-y-3">
      {/* Section 3: Prioridad (Multiselect) */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          {t('filter.priority')}
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {priorityOptions.map((p) => {
            const isSelected = selectedPriorities.has(p.id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => togglePriority(p.id)}
                className={`flex items-center justify-between px-2 py-1.5 rounded-lg border text-[11px] font-medium transition-all ${
                  isSelected
                    ? 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 font-semibold'
                    : 'bg-white dark:bg-white/[0.02] border-slate-200 dark:border-white/[0.06] text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <span className={`w-1.5 h-1.5 rounded-full ${p.dot}`} />
                  <span>{p.label}</span>
                </span>
                {isSelected && <Check className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 4: Sprint & Release */}
      {(showSprint || availableReleases.length > 0) && (
        <div className="space-y-3 pt-1 border-t border-slate-100 dark:border-white/[0.06]">
          {/* Sprint */}
          {showSprint && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between min-w-0">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {t('itemModal.sprintLabel')}
                </span>
                {selectedSprints.size > 0 && (
                  <span className="text-[10px] text-slate-400 font-mono shrink-0">
                    {t('filter.selectedCount', { count: selectedSprints.size })}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                {availableSprints.map((s) => {
                  const isSelected = selectedSprints.has(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleSprint(s)}
                      className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-all ${
                        isSelected
                          ? 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 font-semibold'
                          : 'bg-white dark:bg-white/[0.02] border-slate-200 dark:border-white/[0.06] text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <span>{s}</span>
                      {isSelected && <Check className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => toggleSprint('backlog')}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-all ${
                    selectedSprints.has('backlog') || selectedSprints.has('no_sprint')
                      ? 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 font-semibold'
                      : 'bg-white dark:bg-white/[0.02] border-slate-200 dark:border-white/[0.06] text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <span>{t('filter.noSprint')}</span>
                  {(selectedSprints.has('backlog') || selectedSprints.has('no_sprint')) && (
                    <Check className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Release */}
          {availableReleases.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between min-w-0">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {t('filter.targetRelease')}
                </span>
                {selectedReleases.size > 0 && (
                  <span className="text-[10px] text-slate-400 font-mono shrink-0">
                    {t('filter.selectedCount', { count: selectedReleases.size })}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                {availableReleases.map((r) => {
                  const isSelected = selectedReleases.has(r);
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => toggleRelease(r)}
                      className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-all ${
                        isSelected
                          ? 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 font-semibold'
                          : 'bg-white dark:bg-white/[0.02] border-slate-200 dark:border-white/[0.06] text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <span>v{r}</span>
                      {isSelected && <Check className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Section 5: Módulo / Área */}
      {availableModules.length > 0 && (
        <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.06]">
          <div className="flex items-center justify-between min-w-0">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {t('filter.moduleArea')}
            </span>
            {selectedModules.size > 0 && (
              <span className="text-[10px] text-slate-400 font-mono shrink-0">
                {t('filter.selectedCount', { count: selectedModules.size })}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
            {availableModules.map((m) => {
              const isSelected = selectedModules.has(m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => toggleModule(m)}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-all ${
                    isSelected
                      ? 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 font-semibold'
                      : 'bg-white dark:bg-white/[0.02] border-slate-200 dark:border-white/[0.06] text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <span>{m}</span>
                  {isSelected && <Check className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Section 6: Estimación */}
      {estimationConfig?.enabled && (
        <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.06]">
          <div className="flex items-center justify-between min-w-0">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">
              {t('filter.estimation')}
            </span>
            {selectedEstimates.size > 0 && (
              <span className="text-xs text-slate-400 font-mono shrink-0">
                {t('filter.selectedCount', { count: selectedEstimates.size })}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(estimationConfig.method === 'tshirt'
              ? (estimationConfig.customTshirt || DEFAULT_TSHIRT)
              : (estimationConfig.customFibonacci || DEFAULT_FIBONACCI)
            ).map((val) => {
              const isSelected = selectedEstimates.has(val);
              return (
                <button
                  key={String(val)}
                  type="button"
                  onClick={() => toggleEstimate(val)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-medium transition-all ${
                    isSelected
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-400 font-semibold'
                      : 'bg-white dark:bg-white/[0.02] border-slate-200 dark:border-white/[0.06] text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {estimationConfig.method === 'fibonacci' ? `${val} pts` : val}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
