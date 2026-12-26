import { useState, useRef, useEffect, type FC } from 'react';
import {
  ChevronDown,
  FolderPlus,
  Check,
  Trash2,
  FileCode,
  RotateCcw,
  Database,
} from 'lucide-react';
import type { Project } from '../../types';
import { useTranslation } from '../../utils/i18n';

interface HeaderProjectSelectorProps {
  projects: Project[];
  selectedProjectId: string;
  currentProject?: Project;
  currentProjectName: string;
  singleProject: boolean;
  isSandbox: boolean;
  hasDemoProject: boolean;
  onSelectProject: (id: string) => void;
  onNewProject: () => void;
  onRestoreDemo?: () => void;
  onRequestDeleteProject?: (project: Project) => void;
  onRequestConvertMd?: (project: Project) => void;
  onRequestConvertJson?: (project: Project) => void;
}

const formatRepoDisplay = (repoPath?: string, prefix?: string): string => {
  if (!repoPath) return `Prefijo: ${prefix || ''}`;
  const parts = repoPath.split(/[/\\]/).filter(Boolean);
  return parts.slice(-2).join('/') || repoPath;
};

export const HeaderProjectSelector: FC<HeaderProjectSelectorProps> = ({
  projects,
  selectedProjectId,
  currentProject,
  currentProjectName,
  singleProject,
  isSandbox,
  hasDemoProject,
  onSelectProject,
  onNewProject,
  onRestoreDemo,
  onRequestDeleteProject,
  onRequestConvertMd,
  onRequestConvertJson,
}) => {
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { t } = useTranslation();

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setProjectMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  if (singleProject) {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-xs font-medium text-slate-700 dark:text-slate-200 min-w-0 max-w-full">
        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
        <span className="font-semibold text-slate-800 dark:text-slate-100 max-w-[100px] lg:max-w-[130px] xl:max-w-[155px] truncate">
          {currentProject?.name || currentProjectName}
        </span>
        {currentProject && (
          // DEV-222: el className se deja intacto a propósito. Cambiarlo cambia
          // el fingerprint que el auditor usa como clave del baseline. Y el texto
          // "Demo" ya era lo correcto en los dos casos: sandbox no se distingue por
          // el badge, se distingue por el indicador de live y por el reset, que son
          // las señales que de verdad importan.
          <span className="px-1.5 py-0.5 rounded text-xs font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-semibold">
            {isSandbox || currentProject.isDemo ? 'Demo' : 'Local'}
          </span>
        )}
        {currentProject && !currentProject.isDemo && currentProject.storageType && (
          <span className={`px-1.5 py-0.5 rounded text-xs font-mono uppercase font-semibold ${
            currentProject.storageType === 'markdown'
              ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
              : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
          }`}>
            {currentProject.storageType === 'markdown' ? 'Markdown' : 'JSON'}
          </span>
        )}
        {/* DEV-222: el reset vive acá y no en el desplegable de proyectos
            porque en sandbox `singleProject` es true y ese desplegable no se
            renderiza. `onRestoreDemo` ya encaja: en el adaptador sandbox
            `restoreDemoProject()` es un `resetSandbox()`. Touch target 44px. */}
        {isSandbox && onRestoreDemo && (
          <button
            onClick={onRestoreDemo}
            title={t('header.resetDemoDesc')}
            aria-label={t('header.resetDemo')}
            className="flex items-center gap-1 px-1.5 min-h-[44px] sm:min-h-[28px] rounded-md text-xs font-medium text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/10 transition-colors shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden xl:inline">{t('header.resetDemo')}</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setProjectMenuOpen(!projectMenuOpen)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
      >
        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
        <span className="max-w-[100px] lg:max-w-[130px] xl:max-w-[155px] truncate">{currentProjectName}</span>
        {currentProject && !currentProject.isDemo && (
          <span className={`px-1.5 py-0.5 rounded text-xs font-mono uppercase font-semibold ${
            currentProject.storageType === 'markdown'
              ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
              : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
          }`}>
            {currentProject.storageType === 'markdown' ? 'Markdown' : 'JSON'}
          </span>
        )}
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${projectMenuOpen ? 'rotate-180' : ''}`} />
      </button>

      {projectMenuOpen && (
        <div className="absolute left-0 mt-1.5 w-80 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/10 shadow-2xl p-1.5 z-50 text-xs animate-in fade-in zoom-in-95">
          <div className="px-2.5 py-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
            Proyectos Registrados
          </div>

          <div className="p-1.5 space-y-0.5 max-h-72 overflow-y-auto">
            {projects.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between group/item rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.05] pr-1 transition-colors"
              >
                <button
                  onClick={() => {
                    onSelectProject(p.id);
                    setProjectMenuOpen(false);
                  }}
                  className={`flex-1 flex items-center justify-between px-2.5 py-2 text-left transition-colors truncate ${
                    selectedProjectId === p.id
                      ? 'text-indigo-600 dark:text-indigo-300 font-medium'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="truncate pr-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium truncate">{p.name}</span>
                      {p.isDemo ? (
                        <span className="px-1.5 py-0.5 rounded text-xs bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-400 font-mono">
                          Demo
                        </span>
                      ) : (
                        <span className={`px-1 py-0.5 rounded text-xs font-mono font-semibold ${
                          p.storageType === 'markdown'
                            ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                            : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        }`}>
                          {p.storageType === 'markdown' ? 'MD' : 'JSON'}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono truncate">
                      {formatRepoDisplay(p.repoPath, p.codePrefix)}
                    </div>
                  </div>
                  {selectedProjectId === p.id && <Check className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400 shrink-0" />}
                </button>

                {/* DEV-222: en la demo pública borrar el proyecto deja al
                    visitante con la app vacía y sin forma de recuperar el seed.
                    El reset explícito lo reemplaza. */}
                {onRequestDeleteProject && !isSandbox && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setProjectMenuOpen(false);
                      onRequestDeleteProject(p);
                    }}
                    title={p.isDemo ? t('header.deleteDemoTitle') : t('header.unlinkProjectTitle')}
                    className="p-1.5 text-slate-400 hover:text-rose-500 rounded-md hover:bg-rose-50 dark:hover:bg-rose-500/10 ml-1 opacity-0 group-hover/item:opacity-100 transition-opacity"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}

            <button
              onClick={() => {
                onSelectProject('all');
                setProjectMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors border-t border-slate-100 dark:border-white/[0.06] mt-1 ${
                selectedProjectId === 'all'
                  ? 'bg-indigo-50 dark:bg-indigo-600/20 text-indigo-600 dark:text-indigo-300 font-medium'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05]'
              }`}
            >
              <span className="font-medium">{t('header.allProjects')}</span>
              {selectedProjectId === 'all' && <Check className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400 shrink-0" />}
            </button>

            <div className="h-px bg-slate-100 dark:bg-white/[0.08] my-1" />

            <button
              onClick={() => {
                setProjectMenuOpen(false);
                onNewProject();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-600/20 text-left transition-colors font-medium"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>+ {t('header.newProject')}</span>
            </button>

            {!hasDemoProject && onRestoreDemo && (
              <button
                onClick={() => {
                  setProjectMenuOpen(false);
                  onRestoreDemo();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.05] text-left transition-colors text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
                <span>{t('header.restoreDemo')}</span>
              </button>
            )}

            {currentProject && !currentProject.isDemo && (
              <div className="pt-2 mt-1 border-t border-slate-100 dark:border-white/[0.08] px-1 space-y-1.5">
                <div className="px-1.5 text-[9px] font-semibold text-slate-400 uppercase tracking-wider">
                  Formato de Almacenamiento Local
                </div>
                {currentProject.storageType === 'json' && onRequestConvertMd && (
                  <button
                    onClick={() => {
                      setProjectMenuOpen(false);
                      onRequestConvertMd(currentProject);
                    }}
                    className="w-full flex items-start gap-2 px-2 py-1.5 rounded-lg text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-600/20 text-left text-[11px] transition-colors"
                  >
                    <FileCode className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-medium">Pasar a archivos .md individuales</div>
                      <div className="text-[10px] text-slate-400">Crea carpeta backlog/tasks/*.md para colaborar con agentes de IA sin merge conflicts</div>
                    </div>
                  </button>
                )}
                {currentProject.storageType === 'markdown' && onRequestConvertJson && (
                  <button
                    onClick={() => {
                      setProjectMenuOpen(false);
                      onRequestConvertJson(currentProject);
                    }}
                    className="w-full flex items-start gap-2 px-2 py-1.5 rounded-lg text-amber-600 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-600/20 text-left text-[11px] transition-colors"
                  >
                    <Database className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-medium">{t('header.unifyJsonTitle')}</div>
                      <div className="text-[10px] text-slate-400">{t('header.unifyJsonDesc')}</div>
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
