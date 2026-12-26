import type React from 'react';
import {
  Bug,
  Sparkles,
  Wrench,
  Palette,
  Layers,
  Zap,
  Flame,
  Search,
  CheckCircle2,
  HelpCircle,
  Clock,
  Target,
  FileCode,
  Shield,
  Activity,
  Award,
  Box,
  Cpu,
  Feather,
  GitBranch,
  Terminal,
  Tag,
  Star,
  Bookmark,
} from 'lucide-react';
import type { BacklogItem, CustomItemTypeConfig, Priority } from '../../types';

export const LUCIDE_ICONS_MAP: Record<string, React.FC<{ className?: string }>> = {
  Sparkles,
  Bug,
  Wrench,
  Palette,
  Layers,
  Zap,
  Flame,
  Search,
  CheckCircle2,
  HelpCircle,
  Clock,
  Target,
  FileCode,
  Shield,
  Activity,
  Award,
  Box,
  Cpu,
  Feather,
  GitBranch,
  Terminal,
  Tag,
  Star,
  Bookmark,
};

export const getIconByName = (name?: string): React.FC<{ className?: string }> => {
  if (!name) return Sparkles;
  return LUCIDE_ICONS_MAP[name] || Sparkles;
};

export const cleanParentTitle = (rawTitle: string): string => {
  if (!rawTitle) return '';
  return rawTitle
    .replace(/^(?:(?:[a-z]{2,8}-\d+)\s*[:\- - - ]\s*)?(?:épica|epica|iniciativa|epic|initiative)\s*[:\- - - ]\s*/i, '')
    .trim();
};

const BASE_TYPE_CONFIG: Record<string, { label: string; icon: React.FC<{ className?: string }>; color: string; badge: string }> = {
  bug: {
    label: 'Bug',
    icon: Bug,
    color: 'text-rose-500 dark:text-rose-400',
    badge: 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20 text-rose-600 dark:text-rose-300',
  },
  feature: {
    label: 'Feature',
    icon: Sparkles,
    color: 'text-violet-500 dark:text-violet-400',
    badge: 'bg-violet-50 dark:bg-violet-500/10 border-violet-200 dark:border-violet-500/20 text-violet-600 dark:text-violet-300',
  },
  tech_debt: {
    label: 'Tech Debt',
    icon: Wrench,
    color: 'text-amber-500 dark:text-amber-400',
    badge: 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20 text-amber-600 dark:text-amber-300',
  },
  ux: {
    label: 'UX/UI',
    icon: Palette,
    color: 'text-emerald-500 dark:text-emerald-400',
    badge: 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-300',
  },
  epic: {
    label: 'Epic',
    icon: Layers,
    color: 'text-indigo-500 dark:text-indigo-400',
    badge: 'bg-indigo-50 dark:bg-indigo-500/10 border-indigo-300 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300',
  },
  initiative: {
    label: 'Initiative',
    icon: Zap,
    color: 'text-purple-500 dark:text-purple-400',
    badge: 'bg-purple-50 dark:bg-purple-500/10 border-purple-300 dark:border-purple-500/30 text-purple-700 dark:text-purple-300',
  },
};

export const getItemTypeInfo = (
  type: string,
  customTypes?: CustomItemTypeConfig[]
): { label: string; icon: React.FC<{ className?: string }>; color: string; badge: string } => {
  if (customTypes && customTypes.length > 0) {
    const found = customTypes.find((c) => c.key === type);
    if (found) {
      return {
        label: found.label || found.key,
        icon: getIconByName(found.iconName),
        color: found.color || 'text-indigo-500 dark:text-indigo-400',
        badge: found.badge || 'bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/20 text-indigo-600 dark:text-indigo-300',
      };
    }
  }
  if (type in BASE_TYPE_CONFIG) {
    return BASE_TYPE_CONFIG[type];
  }
  return {
    label: type.charAt(0).toUpperCase() + type.slice(1).replace(/_/g, ' '),
    icon: Sparkles,
    color: 'text-indigo-500 dark:text-indigo-400',
    badge: 'bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/20 text-indigo-600 dark:text-indigo-300',
  };
};

export const typeConfig: Record<string, { label: string; icon: React.FC<{ className?: string }>; color: string; badge: string }> = new Proxy(
  BASE_TYPE_CONFIG,
  {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      return {
        label: String(prop).charAt(0).toUpperCase() + String(prop).slice(1).replace(/_/g, ' '),
        icon: Sparkles,
        color: 'text-indigo-500 dark:text-indigo-400',
        badge: 'bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/20 text-indigo-600 dark:text-indigo-300',
      };
    },
  }
);

export const priorityConfig: Record<Priority, { label: string; dot: string; text: string }> = {
  p0: { label: 'P0 Urgent', dot: 'bg-rose-500 animate-pulse', text: 'text-rose-600 dark:text-rose-400 font-semibold' },
  p1: { label: 'P1 High', dot: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400 font-medium' },
  p2: { label: 'P2 Medium', dot: 'bg-blue-500', text: 'text-blue-600 dark:text-blue-400' },
  p3: { label: 'P3 Low', dot: 'bg-slate-400', text: 'text-slate-500 dark:text-slate-400' },
};

export const buildAiPrompt = (item: BacklogItem): string => {
  let prompt = `# Tarea: [${item.code}] ${item.title}\n\n`;
  prompt += `**Proyecto:** ${item.projectId}\n`;
  prompt += `**Tipo:** ${item.type} | **Prioridad:** ${item.priority.toUpperCase()}\n`;
  const itemModules = (item.modules && item.modules.length > 0) ? item.modules : (item.module ? [item.module] : []);
  if (itemModules.length > 0) prompt += `**Módulo / Área:** ${itemModules.join(', ')}\n`;
  if (item.impactedFile) prompt += `**Archivo Impactado:** ${item.impactedFile}\n`;
  if (item.targetSprint) prompt += `**Sprint:** ${item.targetSprint}\n`;
  prompt += `\n## Descripción del Problema / Requerimiento\n${item.description || item.title}\n\n`;
  if (item.risk) prompt += `## Riesgo / Impacto\n${item.risk}\n\n`;
  if (item.fix) prompt += `## Criterio de Aceptación / Fix Propuesto\n${item.fix}\n\n`;
  prompt += `## Instrucción para el Agente\nAnaliza el código del repositorio, genera el plan de trabajo o implementa la solución paso a paso cumpliendo los criterios de aceptación descritos.`;
  return prompt;
};
