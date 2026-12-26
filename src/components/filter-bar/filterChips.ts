import type { FilterState, ItemType, ItemStatus, CustomItemTypeConfig } from '../../types';

type FilterStateWithLegacyStatus = FilterState & { status?: string };

export interface ActiveFilterChip {
  id: string;
  dimension: string;
  value: string;
  type: 'module' | 'sprint' | 'release' | 'status' | 'estimate' | 'customType';
  rawKey?: string | number;
}

export interface ActiveFilterChipOptions {
  showSprint?: boolean;
  customItemTypes?: CustomItemTypeConfig[];
  labels?: {
    module?: string;
    sprint?: string;
    release?: string;
    status?: string;
    include?: string;
    estimate?: string;
    type?: string;
    noSprint?: string;
    allActiveFlow?: string;
    statusLabels?: Record<string, string>;
  };
}

export function getActiveFilterChips(
  filters: FilterState,
  options?: ActiveFilterChipOptions
): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];
  const labels = options?.labels;
  const showSprint = options?.showSprint ?? true;
  const customTypes = options?.customItemTypes || [];

  // 1. Status Filter Chips
  if (filters.includeIdeas) {
    chips.push({
      id: 'include-ideas',
      dimension: labels?.include || 'Incluir',
      value: labels?.statusLabels?.['ideas'] || 'Ideas',
      type: 'status',
      rawKey: 'ideas',
    });
  }
  if (filters.includeDismissedCancelled) {
    chips.push({
      id: 'include-dismissed',
      dimension: labels?.include || 'Incluir',
      value: labels?.statusLabels?.['dismissed'] || 'Descartados',
      type: 'status',
      rawKey: 'dismissed',
    });
  }

  // Explicit lifecycle status filter (if user selected specific statuses):
  const legacyStatus = (filters as FilterStateWithLegacyStatus).status;
  if (legacyStatus && legacyStatus !== 'all') {
    const isSpecialActive = legacyStatus === 'active' || legacyStatus === 'all_active';
    chips.push({
      id: `status-${legacyStatus}`,
      dimension: labels?.status || 'Estado',
      value: isSpecialActive
        ? (labels?.allActiveFlow || 'Estados activos')
        : (labels?.statusLabels?.[legacyStatus] || String(legacyStatus)),
      type: 'status',
      rawKey: legacyStatus,
    });
  }

  const explicitStatuses = (filters.statuses || []).filter(
    (st) => st !== 'ideas' && st !== 'dismissed' && String(st) !== 'cancelled'
  );

  const ACTIVE_FLOW_STATUSES: ItemStatus[] = ['draft', 'doing', 'review', 'ready'];
  const isExplicitActiveFlow =
    explicitStatuses.length === 4 &&
    ACTIVE_FLOW_STATUSES.every((st) => explicitStatuses.includes(st));

  if (isExplicitActiveFlow) {
    chips.push({
      id: 'statuses-multi',
      dimension: labels?.status || 'Estados',
      value: labels?.allActiveFlow || 'Estados activos',
      type: 'status',
      rawKey: '__all_custom__',
    });
  } else if (explicitStatuses.length === 1 || explicitStatuses.length === 2) {
    explicitStatuses.forEach((st) => {
      chips.push({
        id: `status-${st}`,
        dimension: labels?.status || 'Estado',
        value: labels?.statusLabels?.[st] || st,
        type: 'status',
        rawKey: st,
      });
    });
  } else if (explicitStatuses.length >= 3) {
    chips.push({
      id: 'statuses-multi',
      dimension: labels?.status || 'Estados',
      value: `${explicitStatuses.length} activos`,
      type: 'status',
      rawKey: '__all_custom__',
    });
  }

  // 2. Module
  const seenModules = new Set<string>();
  if (filters.modules && filters.modules.length > 0) {
    filters.modules.forEach((mod) => {
      if (mod && mod !== 'all') {
        seenModules.add(mod);
        chips.push({
          id: `mod-${mod}`,
          dimension: labels?.module || 'Módulo',
          value: mod,
          type: 'module',
          rawKey: mod,
        });
      }
    });
  }
  if (filters.module && filters.module !== 'all' && !seenModules.has(filters.module)) {
    chips.push({
      id: `mod-${filters.module}`,
      dimension: labels?.module || 'Módulo',
      value: filters.module,
      type: 'module',
      rawKey: filters.module,
    });
  }

  // 3. Sprint
  if (showSprint) {
    const seenSprints = new Set<string>();
    const formatSprintVal = (sp: string) =>
      sp === 'backlog' || sp === 'no_sprint' ? (labels?.noSprint || 'Sin Sprint') : sp;

    if (filters.sprints && filters.sprints.length > 0) {
      filters.sprints.forEach((sp) => {
        if (sp && sp !== 'all') {
          seenSprints.add(sp);
          chips.push({
            id: `sp-${sp}`,
            dimension: labels?.sprint || 'Sprint',
            value: formatSprintVal(sp),
            type: 'sprint',
            rawKey: sp,
          });
        }
      });
    }
    if (filters.sprint && filters.sprint !== 'all' && !seenSprints.has(filters.sprint)) {
      chips.push({
        id: `sp-${filters.sprint}`,
        dimension: labels?.sprint || 'Sprint',
        value: formatSprintVal(filters.sprint),
        type: 'sprint',
        rawKey: filters.sprint,
      });
    }
  }

  // 4. Release
  const seenReleases = new Set<string>();
  const formatReleaseVal = (rel: string) => (rel.startsWith('v') ? rel : `v${rel}`);

  if (filters.releases && filters.releases.length > 0) {
    filters.releases.forEach((rel) => {
      if (rel && rel !== 'all') {
        seenReleases.add(rel);
        chips.push({
          id: `rel-${rel}`,
          dimension: labels?.release || 'Release',
          value: formatReleaseVal(rel),
          type: 'release',
          rawKey: rel,
        });
      }
    });
  }
  if (filters.release && filters.release !== 'all' && !seenReleases.has(filters.release)) {
    chips.push({
      id: `rel-${filters.release}`,
      dimension: labels?.release || 'Release',
      value: formatReleaseVal(filters.release),
      type: 'release',
      rawKey: filters.release,
    });
  }

  // 5. Estimates
  if (filters.estimates && filters.estimates.length > 0) {
    filters.estimates.forEach((est) => {
      chips.push({
        id: `est-${est}`,
        dimension: labels?.estimate || 'Estimación',
        value: `${est}`,
        type: 'estimate',
        rawKey: est,
      });
    });
  }

  // 6. Non-standard types (e.g. epic, initiative)
  const standardTypes = new Set(['bug', 'feature', 'tech_debt', 'ux', ...customTypes.map((c) => c.key)]);
  const currentTypes = filters.types && filters.types.length > 0
    ? filters.types
    : filters.type !== 'all' ? [filters.type] : [];

  currentTypes.forEach((tId) => {
    if (!standardTypes.has(tId)) {
      chips.push({
        id: `type-${tId}`,
        dimension: labels?.type || 'Tipo',
        value: tId,
        type: 'customType',
        rawKey: tId,
      });
    }
  });

  return chips;
}

export function removeFilterFromState(
  filters: FilterState,
  chip: ActiveFilterChip
): FilterState {
  const next: FilterStateWithLegacyStatus = { ...filters };

  switch (chip.type) {
    case 'module': {
      const mod = String(chip.rawKey ?? chip.value);
      if (next.modules && next.modules.length > 0) {
        const nextMods = next.modules.filter((m) => m !== mod);
        next.modules = nextMods;
        if (next.module === mod) {
          next.module = nextMods.length === 1 ? nextMods[0] : (nextMods.length === 0 ? 'all' : next.module);
        }
      } else {
        next.module = 'all';
      }
      break;
    }
    case 'sprint': {
      const sp = String(chip.rawKey ?? chip.value);
      if (next.sprints && next.sprints.length > 0) {
        const nextSprints = next.sprints.filter((s) => s !== sp);
        next.sprints = nextSprints;
        if (next.sprint === sp) {
          next.sprint = nextSprints.length === 1 ? nextSprints[0] : (nextSprints.length === 0 ? 'all' : next.sprint);
        }
      } else {
        next.sprint = 'all';
      }
      break;
    }
    case 'release': {
      const rel = String(chip.rawKey ?? chip.value);
      if (next.releases && next.releases.length > 0) {
        const nextReleases = next.releases.filter((r) => r !== rel);
        next.releases = nextReleases;
        if (next.release === rel) {
          next.release = nextReleases.length === 1 ? nextReleases[0] : (nextReleases.length === 0 ? 'all' : next.release);
        }
      } else {
        next.release = 'all';
      }
      break;
    }
    case 'status': {
      if (chip.rawKey === 'ideas') {
        next.includeIdeas = false;
        if (next.statuses) {
          next.statuses = next.statuses.filter((s) => s !== 'ideas');
        }
      } else if (chip.rawKey === 'dismissed') {
        next.includeDismissedCancelled = false;
        if (next.statuses) {
          next.statuses = next.statuses.filter((s) => s !== 'dismissed' && String(s) !== 'cancelled');
        }
      } else if (chip.rawKey === '__all_custom__') {
        next.statuses = [];
      } else {
        const st = (chip.rawKey ?? chip.value) as ItemStatus;
        if (next.status === st) {
          delete next.status;
        }
        if (next.statuses) {
          next.statuses = next.statuses.filter((s) => s !== st);
        }
      }
      break;
    }
    case 'estimate': {
      const est = chip.rawKey !== undefined ? chip.rawKey : chip.value;
      if (next.estimates) {
        next.estimates = next.estimates.filter((e) => String(e) !== String(est));
      }
      break;
    }
    case 'customType': {
      const tId = (chip.rawKey ?? chip.value) as ItemType;
      if (next.types && next.types.length > 0) {
        const nextTypes = next.types.filter((t) => t !== tId);
        next.types = nextTypes;
        if (next.type === tId) {
          next.type = nextTypes.length === 1 ? nextTypes[0] : 'all';
        }
      } else if (next.type === tId) {
        next.type = 'all';
      }
      break;
    }
  }

  return next;
}

export function countActiveFilters(filters: FilterState, showSprint: boolean): number {
  const legacyStatus = (filters as FilterStateWithLegacyStatus).status;
  const hasSingularStatus = Boolean(legacyStatus && legacyStatus !== 'all');
  const hasIdeas = Boolean(filters.includeIdeas);
  const hasDismissed = Boolean(filters.includeDismissedCancelled);
  const explicitStatuses = (filters.statuses || []).filter(
    (st) => st !== 'ideas' && st !== 'dismissed' && String(st) !== 'cancelled'
  );
  const statusFilterCount = explicitStatuses.length >= 3 ? 1 : explicitStatuses.length;

  return (
    (filters.search ? 1 : 0) +
    (filters.types && filters.types.length > 0 ? filters.types.length : filters.type !== 'all' ? 1 : 0) +
    (filters.priorities && filters.priorities.length > 0 ? filters.priorities.length : filters.priority !== 'all' ? 1 : 0) +
    (hasIdeas ? 1 : 0) +
    (hasDismissed ? 1 : 0) +
    (hasSingularStatus ? 1 : 0) +
    statusFilterCount +
    (showSprint && ((filters.sprint && filters.sprint !== 'all') || (filters.sprints && filters.sprints.length > 0)) ? (filters.sprints?.length || 1) : 0) +
    ((filters.release && filters.release !== 'all') || (filters.releases && filters.releases.length > 0) ? (filters.releases?.length || 1) : 0) +
    ((filters.module && filters.module !== 'all') || (filters.modules && filters.modules.length > 0) ? (filters.modules?.length || 1) : 0) +
    (filters.estimates && filters.estimates.length > 0 ? filters.estimates.length : 0)
  );
}
