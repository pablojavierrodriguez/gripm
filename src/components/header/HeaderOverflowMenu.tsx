import { useState, useRef, useEffect, type FC } from 'react';
import {
  Sun,
  Moon,
  Trash2,
  Globe,
  Keyboard,
  Command,
  MoreHorizontal,
  ShieldCheck,
} from 'lucide-react';
import type { ActiveTab, RepoHealthReport } from '../../types';
import { useTranslation, type Language } from '../../utils/i18n';
import type { HeaderActiveTab } from '../Header';

interface HeaderOverflowMenuProps {
  activeTab: HeaderActiveTab;
  defaultView?: ActiveTab;
  isDarkMode: boolean;
  language: Language;
  setLanguage: (lang: Language) => void;
  trashedCount?: number;
  archivedCount: number;
  auditReport?: RepoHealthReport | null;
  onSelectTab: (tab: HeaderActiveTab) => void;
  onToggleTheme: () => void;
  onOpenCommandPalette?: () => void;
  onOpenShortcuts?: () => void;
  onOpenAudit?: () => void;
}

export const HeaderOverflowMenu: FC<HeaderOverflowMenuProps> = ({
  activeTab,
  defaultView,
  isDarkMode,
  language,
  setLanguage,
  trashedCount,
  archivedCount,
  auditReport,
  onSelectTab,
  onToggleTheme,
  onOpenCommandPalette,
  onOpenShortcuts,
  onOpenAudit,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const { t } = useTranslation();

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (moreRef.current && !moreRef.current.contains(event.target as Node)) {
        setMoreOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMoreOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  return (
    <div className="relative hidden md:block 2xl:hidden" ref={moreRef}>
      <button
        onClick={() => setMoreOpen(!moreOpen)}
        title={t('header.moreActions')}
        aria-label={t('header.moreActions')}
        aria-haspopup="menu"
        aria-expanded={moreOpen}
        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 transition-all active:scale-90"
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {moreOpen && (
        <div role="menu" className="absolute right-0 mt-1.5 w-60 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/10 shadow-2xl p-1.5 z-50 text-xs">
          <button role="menuitem" onClick={() => { setMoreOpen(false); onOpenCommandPalette?.(); }} className="w-full min-h-[40px] flex items-center gap-3 px-3 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors">
            <Command className="w-4 h-4 text-indigo-500" />
            <span className="flex-1 text-left">{t('palette.title')}</span>
            <span className="text-xs text-slate-400 font-mono">⌘K</span>
          </button>
          <button role="menuitem" onClick={() => { setMoreOpen(false); onOpenShortcuts?.(); }} className="w-full min-h-[40px] flex items-center gap-3 px-3 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors">
            <Keyboard className="w-4 h-4 text-indigo-500" />
            <span className="flex-1 text-left">{t('shortcuts.title')}</span>
            <span className="text-xs text-slate-400 font-mono">?</span>
          </button>
          {onOpenAudit && (
            <button role="menuitem" onClick={() => { setMoreOpen(false); onOpenAudit(); }} className="w-full min-h-[40px] flex items-center gap-3 px-3 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span className="flex-1 text-left">{t('audit.healthScore')}</span>
              {auditReport && (
                <span className="text-xs text-slate-400 font-mono font-semibold">{Math.round(auditReport.score)}/100</span>
              )}
            </button>
          )}
          <button role="menuitem" onClick={() => setLanguage(language === 'es' ? 'en' : 'es')} className="w-full min-h-[40px] flex items-center gap-3 px-3 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors">
            <Globe className="w-4 h-4 text-indigo-500" />
            <span className="flex-1 text-left">{t('header.switchLang')}</span>
            <span className="text-xs text-slate-400 font-mono font-semibold">{language.toUpperCase()}</span>
          </button>
          <button role="menuitem" onClick={onToggleTheme} className="w-full min-h-[40px] flex items-center gap-3 px-3 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors">
            {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-500" />}
            <span className="flex-1 text-left">{isDarkMode ? t('header.themeLight') : t('header.themeDark')}</span>
          </button>
          <div className="h-px bg-slate-100 dark:bg-white/[0.08] my-1" />
          <button role="menuitem" onClick={() => { setMoreOpen(false); onSelectTab(activeTab === 'trash' ? (defaultView || 'kanban') : 'trash'); }} className="w-full min-h-[40px] flex items-center gap-3 px-3 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors">
            <Trash2 className="w-4 h-4 text-rose-500" />
            <span className="flex-1 text-left">{t('header.trash')}</span>
            {(trashedCount ?? archivedCount) > 0 && (
              <span className="px-1.5 min-w-[18px] h-4 text-xs font-mono font-bold rounded-full bg-rose-500 text-white flex items-center justify-center">{trashedCount ?? archivedCount}</span>
            )}
          </button>
        </div>
      )}
    </div>
  );
};
