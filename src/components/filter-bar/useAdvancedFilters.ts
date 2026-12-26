import type { FilterState, ItemType, Priority, ItemStatus } from '../../types';

const ACTIVE_FLOW_STATUSES: ItemStatus[] = ['draft', 'doing', 'review', 'ready'];

export function useAdvancedFilters(
  filters: FilterState,
  onChangeFilters: (newFilters: FilterState) => void
) {
  const toggleType = (itemType: ItemType) => {
    const currentTypes = filters.types && filters.types.length > 0
      ? [...filters.types]
      : filters.type !== 'all' ? [filters.type] : [];
    const index = currentTypes.indexOf(itemType);
    if (index >= 0) {
      currentTypes.splice(index, 1);
    } else {
      currentTypes.push(itemType);
    }
    onChangeFilters({
      ...filters,
      types: currentTypes,
      type: currentTypes.length === 1 ? currentTypes[0] : 'all',
    });
  };

  const togglePriority = (priority: Priority) => {
    const currentPriorities = filters.priorities && filters.priorities.length > 0
      ? [...filters.priorities]
      : filters.priority !== 'all' ? [filters.priority] : [];
    const index = currentPriorities.indexOf(priority);
    if (index >= 0) {
      currentPriorities.splice(index, 1);
    } else {
      currentPriorities.push(priority);
    }
    onChangeFilters({
      ...filters,
      priorities: currentPriorities,
      priority: currentPriorities.length === 1 ? currentPriorities[0] : 'all',
    });
  };

  const toggleFlowStatus = (status: ItemStatus) => {
    const currentStatuses = filters.statuses ? [...filters.statuses] : [];
    const index = currentStatuses.indexOf(status);
    if (index >= 0) {
      currentStatuses.splice(index, 1);
    } else {
      currentStatuses.push(status);
    }
    onChangeFilters({
      ...filters,
      statuses: currentStatuses,
    });
  };

  const toggleEstimate = (est: string | number) => {
    const currentEstimates = filters.estimates ? [...filters.estimates] : [];
    const index = currentEstimates.indexOf(est);
    if (index >= 0) {
      currentEstimates.splice(index, 1);
    } else {
      currentEstimates.push(est);
    }
    onChangeFilters({
      ...filters,
      estimates: currentEstimates,
    });
  };

  const selectedEstimates = new Set(filters.estimates || []);

  const selectedTypes = new Set(
    filters.types && filters.types.length > 0
      ? filters.types
      : filters.type !== 'all' ? [filters.type] : []
  );

  const selectedPriorities = new Set(
    filters.priorities && filters.priorities.length > 0
      ? filters.priorities
      : filters.priority !== 'all' ? [filters.priority] : []
  );

  const selectedFlowStatuses = (filters.statuses || []).filter(
    (st) => st !== 'ideas' && st !== 'dismissed' && String(st) !== 'cancelled'
  );

  const isAllActiveFlow =
    selectedFlowStatuses.length === 0 ||
    (selectedFlowStatuses.length === 4 && ACTIVE_FLOW_STATUSES.every((st) => selectedFlowStatuses.includes(st)));

  const selectedSprints = new Set(
    filters.sprints && filters.sprints.length > 0
      ? filters.sprints
      : filters.sprint && filters.sprint !== 'all'
      ? [filters.sprint]
      : []
  );

  const toggleSprint = (sprint: string) => {
    const current = new Set(selectedSprints);
    if (current.has(sprint)) {
      current.delete(sprint);
    } else {
      current.add(sprint);
    }
    const arr = Array.from(current);
    onChangeFilters({
      ...filters,
      sprints: arr,
      sprint: arr.length === 1 ? arr[0] : (arr.length === 0 ? 'all' : filters.sprint || 'all'),
    });
  };

  const selectedReleases = new Set(
    filters.releases && filters.releases.length > 0
      ? filters.releases
      : filters.release && filters.release !== 'all'
      ? [filters.release]
      : []
  );

  const toggleRelease = (release: string) => {
    const current = new Set(selectedReleases);
    if (current.has(release)) {
      current.delete(release);
    } else {
      current.add(release);
    }
    const arr = Array.from(current);
    onChangeFilters({
      ...filters,
      releases: arr,
      release: arr.length === 1 ? arr[0] : (arr.length === 0 ? 'all' : filters.release || 'all'),
    });
  };

  const selectedModules = new Set(
    filters.modules && filters.modules.length > 0
      ? filters.modules
      : filters.module && filters.module !== 'all'
      ? [filters.module]
      : []
  );

  const toggleModule = (mod: string) => {
    const current = new Set(selectedModules);
    if (current.has(mod)) {
      current.delete(mod);
    } else {
      current.add(mod);
    }
    const arr = Array.from(current);
    onChangeFilters({
      ...filters,
      modules: arr,
      module: arr.length === 1 ? arr[0] : (arr.length === 0 ? 'all' : filters.module || 'all'),
    });
  };

  return {
    toggleType,
    togglePriority,
    toggleFlowStatus,
    toggleEstimate,
    toggleSprint,
    toggleRelease,
    toggleModule,
    selectedEstimates,
    selectedTypes,
    selectedPriorities,
    selectedFlowStatuses,
    isAllActiveFlow,
    selectedSprints,
    selectedReleases,
    selectedModules,
  };
}
