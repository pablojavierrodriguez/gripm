import type { BacklogItem, Sprint, Release } from '../../types';
import type { TimelineRow, TimelineSortMode } from './types';
import { resolveTaskDates } from './dateEngine.ts';

export interface TimelineHierarchyResult {
  hierarchyRows: TimelineRow[];
  unscheduledItems: BacklogItem[];
}

function getParentRef(item: BacklogItem): string {
  return (item.parentId || item.epic || '').trim();
}

function isCompletedStatus(status: BacklogItem['status']): boolean {
  return status === 'ready' || status === 'done';
}

/**
 * Builds the hierarchical timeline row tree and separates unscheduled items (DEV-350):
 * - When groupByParent is true:
 *   - Any item in `items` with type 'epic' | 'initiative' OR referenced as parentId/epic by at least
 *     one item becomes a direct parent container (never duplicated in standaloneTasks).
 *   - Parents found only in `allItems` are included once with `isContextParent: true`.
 *   - Orphan/virtual parent references synthesize a deterministic `__group__:<key>` container.
 *   - Consolidated parent spans derive exclusively from scheduled ranges and mark `hasDerivedChildDates`.
 *   - Items without explicit/inherited dates are routed to `unscheduledItems` rather than inventing dates.
 * - When groupByParent is false:
 *   - Scheduled items render as flat task rows (`isEpic: false`); unscheduled items go to `unscheduledItems`.
 */
export function buildTimelineHierarchy(
  items: BacklogItem[],
  groupByParent: boolean,
  sprintsMap: Map<string, Sprint>,
  releasesMap: Map<string, Release>,
  allItems: BacklogItem[] = [],
  sortMode: TimelineSortMode = 'natural'
): TimelineHierarchyResult {
  const itemsOrderIndex = new Map<string, number>();
  items.forEach((it, idx) => {
    itemsOrderIndex.set(it.id, idx);
  });

  const compareRows = (a: TimelineRow, b: TimelineRow): number => {
    if (sortMode === 'chronological') {
      const startCmp = a.range.startDate.localeCompare(b.range.startDate);
      if (startCmp !== 0) return startCmp;
      const dueCmp = a.range.dueDate.localeCompare(b.range.dueDate);
      if (dueCmp !== 0) return dueCmp;
    }
    const orderA = a.item.order ?? itemsOrderIndex.get(a.item.id) ?? 0;
    const orderB = b.item.order ?? itemsOrderIndex.get(b.item.id) ?? 0;
    if (orderA !== orderB) return orderA - orderB;
    return a.item.id.localeCompare(b.item.id);
  };

  const rows: TimelineRow[] = [];
  const unscheduledItems: BacklogItem[] = [];
  const seenUnscheduledIds = new Set<string>();

  const pushUnscheduled = (item: BacklogItem) => {
    if (!seenUnscheduledIds.has(item.id)) {
      seenUnscheduledIds.add(item.id);
      unscheduledItems.push(item);
    }
  };

  if (!groupByParent) {
    items.forEach((it) => {
      const range = resolveTaskDates(it, sprintsMap, releasesMap);
      if (range.isUnscheduled) {
        pushUnscheduled(it);
        return;
      }
      rows.push({
        item: it,
        range,
        isEpic: false,
        progressPercent: isCompletedStatus(it.status) ? 100 : 0
      });
    });
    rows.sort(compareRows);
    return { hierarchyRows: rows, unscheduledItems };
  }

  // Index direct items by id and code (case-insensitive)
  const directByKey = new Map<string, BacklogItem>();
  items.forEach((it) => {
    directByKey.set(it.id.toLowerCase(), it);
    if (it.code) directByKey.set(it.code.trim().toLowerCase(), it);
  });

  // Index all project items for context parent lookup
  const allByKey = new Map<string, BacklogItem>();
  allItems.forEach((it) => {
    allByKey.set(it.id.toLowerCase(), it);
    if (it.code) allByKey.set(it.code.trim().toLowerCase(), it);
  });

  // Detect any item in `items` that is referenced as a parent by another item in `items`
  const referencedDirectParentIds = new Set<string>();
  items.forEach((it) => {
    const ref = getParentRef(it);
    if (!ref) return;
    const refLower = ref.toLowerCase();
    const target = directByKey.get(refLower);
    if (target && target.id !== it.id) {
      referencedDirectParentIds.add(target.id);
    }
  });

  // Partition `items` strictly into directParents vs candidateTasks (zero duplication)
  const directParents: BacklogItem[] = [];
  const directParentIds = new Set<string>();
  const candidateTasks: BacklogItem[] = [];

  items.forEach((it) => {
    const isContainer =
      it.type === 'epic' ||
      it.type === 'initiative' ||
      referencedDirectParentIds.has(it.id);
    if (isContainer) {
      directParents.push(it);
      directParentIds.add(it.id);
    } else {
      candidateTasks.push(it);
    }
  });

  interface ParentDescriptor {
    parent: BacklogItem;
    isContextParent: boolean;
    isVirtualGroup: boolean;
    children: BacklogItem[];
  }

  const descriptorById = new Map<string, ParentDescriptor>();
  const orderedDescriptors: ParentDescriptor[] = [];

  const registerDescriptor = (
    parent: BacklogItem,
    isContextParent: boolean,
    isVirtualGroup: boolean
  ): ParentDescriptor => {
    const existing = descriptorById.get(parent.id);
    if (existing) return existing;
    const created: ParentDescriptor = {
      parent,
      isContextParent,
      isVirtualGroup,
      children: []
    };
    descriptorById.set(parent.id, created);
    orderedDescriptors.push(created);
    return created;
  };

  directParents.forEach((p) => {
    registerDescriptor(p, false, false);
  });

  const standaloneTasks: BacklogItem[] = [];

  candidateTasks.forEach((task) => {
    const ref = getParentRef(task);
    if (!ref) {
      standaloneTasks.push(task);
      return;
    }

    const refLower = ref.toLowerCase();
    const directMatch = directByKey.get(refLower);
    if (directMatch && directParentIds.has(directMatch.id)) {
      registerDescriptor(directMatch, false, false).children.push(task);
      return;
    }

    const contextMatch = allByKey.get(refLower);
    if (contextMatch && contextMatch.id !== task.id) {
      registerDescriptor(contextMatch, true, false).children.push(task);
      return;
    }

    const virtualId = `__group__:${refLower}`;
    const virtualExisting = descriptorById.get(virtualId);
    if (virtualExisting) {
      virtualExisting.children.push(task);
      return;
    }

    const virtualParent: BacklogItem = {
      id: virtualId,
      code: ref,
      projectId: task.projectId || '',
      title: ref,
      description: '',
      type: 'epic',
      priority: 'p2',
      status: 'draft',
      order: task.order ?? itemsOrderIndex.get(task.id) ?? 0,
      createdAt: '',
      updatedAt: ''
    };
    registerDescriptor(virtualParent, false, true).children.push(task);
  });

  orderedDescriptors.forEach(({ parent, isContextParent, isVirtualGroup, children }) => {
    const parentOwnRange = isVirtualGroup
      ? { startDate: '', dueDate: '', isInherited: false, isUnscheduled: true }
      : resolveTaskDates(parent, sprintsMap, releasesMap);

    let totalCompletedChildren = 0;
    const scheduledChildRows: TimelineRow[] = [];
    const unscheduledChildren: BacklogItem[] = [];

    children.forEach((ch) => {
      const isDone = isCompletedStatus(ch.status);
      if (isDone) totalCompletedChildren++;

      const chRange = resolveTaskDates(ch, sprintsMap, releasesMap);
      if (chRange.isUnscheduled) {
        unscheduledChildren.push(ch);
      } else {
        scheduledChildRows.push({
          item: ch,
          range: chRange,
          isEpic: false,
          progressPercent: isDone ? 100 : 0
        });
      }
    });

    if (scheduledChildRows.length === 0 && parentOwnRange.isUnscheduled) {
      if (!isVirtualGroup && !isContextParent) {
        pushUnscheduled(parent);
      }
      unscheduledChildren.forEach(pushUnscheduled);
      return;
    }

    unscheduledChildren.forEach(pushUnscheduled);

    let minStart = parentOwnRange.isUnscheduled ? '9999-12-31' : parentOwnRange.startDate;
    let maxDue = parentOwnRange.isUnscheduled ? '0000-01-01' : parentOwnRange.dueDate;

    scheduledChildRows.forEach((chRow) => {
      if (chRow.range.startDate < minStart) minStart = chRow.range.startDate;
      if (chRow.range.dueDate > maxDue) maxDue = chRow.range.dueDate;
    });

    scheduledChildRows.sort(compareRows);

    const progressPercent = children.length > 0
      ? Math.round((totalCompletedChildren / children.length) * 100)
      : (isCompletedStatus(parent.status) ? 100 : 0);

    const hasDerivedChildDates = scheduledChildRows.length > 0;

    rows.push({
      item: parent,
      range: {
        startDate: minStart,
        dueDate: maxDue,
        isInherited: parentOwnRange.isUnscheduled ? true : parentOwnRange.isInherited,
        inheritedFrom: parentOwnRange.isUnscheduled ? undefined : parentOwnRange.inheritedFrom,
        hasDerivedChildDates
      },
      isEpic: true,
      isContextParent,
      isVirtualGroup,
      children: scheduledChildRows,
      progressPercent
    });
  });

  standaloneTasks.forEach((st) => {
    const stRange = resolveTaskDates(st, sprintsMap, releasesMap);
    if (stRange.isUnscheduled) {
      pushUnscheduled(st);
      return;
    }
    rows.push({
      item: st,
      range: stRange,
      isEpic: false,
      progressPercent: isCompletedStatus(st.status) ? 100 : 0
    });
  });

  rows.sort(compareRows);

  return { hierarchyRows: rows, unscheduledItems };
}

/**
 * Backwards-compatible helper returning scheduled timeline rows.
 */
export function buildHierarchyRows(
  items: BacklogItem[],
  groupByParent: boolean,
  sprintsMap: Map<string, Sprint>,
  releasesMap: Map<string, Release>,
  allItems: BacklogItem[] = [],
  sortMode: TimelineSortMode = 'natural'
): TimelineRow[] {
  return buildTimelineHierarchy(items, groupByParent, sprintsMap, releasesMap, allItems, sortMode).hierarchyRows;
}
