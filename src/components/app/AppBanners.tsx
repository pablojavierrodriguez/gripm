import { AlertTriangle, Sparkles, Code2, Download } from 'lucide-react';
import type { Project } from '../../types';
import type { TranslationKey } from '../../utils/i18n';

interface AppLoadingScreenProps {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

export function AppLoadingScreen({ t }: AppLoadingScreenProps) {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080c14] flex flex-col items-center justify-center text-slate-600 dark:text-slate-300 gap-4 transition-colors">
      <div className="relative flex items-center justify-center">
        <div className="absolute -inset-2 rounded-2xl border border-indigo-500/25 border-t-indigo-500 dark:border-indigo-400/20 dark:border-t-indigo-400 animate-spin" />
        <div className="w-14 h-14 rounded-xl overflow-hidden flex items-center justify-center shadow-lg shadow-indigo-500/20 bg-[#080c14] border border-indigo-400/30">
          <img src="/logo.png" alt="gripm" className="w-full h-full object-cover" />
        </div>
      </div>
      <div className="flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-2">
          <span className="font-bold text-base tracking-tight text-slate-800 dark:text-white">gripm</span>
          <span className="text-xs font-mono font-semibold px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 uppercase tracking-wider">
            {t('app.badge')}
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
          <span>{t('app.loadingLocalPersistence')}</span>
        </div>
      </div>
    </div>
  );
}

interface SandboxBannerProps {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

export function SandboxBanner({ t }: SandboxBannerProps) {
  return (
    <div className="mx-4 sm:mx-6 lg:mx-8 mt-3 px-3.5 py-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/25 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
      <span className="flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300 font-medium">
        <Sparkles className="w-3.5 h-3.5 shrink-0" />
        {t('app.sandboxBannerTitle')}
      </span>
      <span className="text-slate-600 dark:text-slate-400 leading-relaxed min-w-0 flex-1">
        {t('app.sandboxBannerBody')}
      </span>
      <span className="flex items-center gap-1 shrink-0">
        <a
          href="https://github.com/pablojavierrodriguez/gripm"
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1.5 min-h-[44px] px-2.5 rounded-lg font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/15 transition-colors"
        >
          <Code2 className="w-3.5 h-3.5" />
          {t('app.sandboxBannerRepo')}
        </a>
        <a
          href="https://www.npmjs.com/package/@gripm/board"
          target="_blank"
          rel="noreferrer"
          title="npm install -g @gripm/board"
          className="flex items-center gap-1.5 min-h-[44px] px-2.5 rounded-lg font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/15 transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="font-mono">{t('app.sandboxBannerInstall')}</span>
        </a>
      </span>
    </div>
  );
}

interface ProjectErrorBannerProps {
  project: Project | undefined;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

export function ProjectErrorBanner({ project, t }: ProjectErrorBannerProps) {
  if (!project?.error) return null;
  return (
    <div className="mx-4 sm:mx-6 lg:mx-8 mt-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-900 dark:text-amber-200 flex items-start gap-3 text-xs leading-relaxed">
      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
      <div className="flex-1">
        <div className="font-semibold text-amber-800 dark:text-amber-300">
          {t('app.projectLoadError', { name: project.name })}
        </div>
        <div className="text-slate-600 dark:text-slate-400 mt-0.5">
          {t('app.viteAccessError')} <code className="px-1 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono text-xs">{project.repoPath}</code>
        </div>
        <div className="mt-1 text-slate-500 dark:text-slate-400">
          <span className="font-medium text-slate-700 dark:text-slate-300">{t('app.detail')}</span> {project.error}
        </div>
        <div className="mt-2 text-slate-700 dark:text-slate-300 bg-amber-500/5 p-2 rounded-lg border border-amber-500/15">
          💡 <strong>{t('app.solution')}</strong> {t('app.solutionHint')}
        </div>
      </div>
    </div>
  );
}
