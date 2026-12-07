#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  addDays,
  formatDisplayDate,
  resolveTaskDates,
  computeTimeLimitsAndColumns,
  calculateItemCoordinates
} from '../src/components/timeline/dateEngine.ts';
import {
  buildHierarchyRows,
  buildTimelineHierarchy
} from '../src/components/timeline/buildHierarchy.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

console.log('Testing Timeline dateEngine & buildHierarchy (DEV-348 / DEV-350)...');

// 1. addDays tests
assert.equal(addDays('2026-03-01', 5), '2026-03-06', 'addDays positive offset');
assert.equal(addDays('2026-03-01', -5), '2026-02-24', 'addDays negative offset across month boundary');
assert.equal(addDays('2026-01-31', 1), '2026-02-01', 'addDays month rollover');
assert.equal(addDays('2026-12-31', 1), '2027-01-01', 'addDays year rollover');
assert.equal(addDays('2028-02-28', 1), '2028-02-29', 'addDays leap year handling');
assert.equal(addDays('invalid-date', 5), 'invalid-date', 'addDays invalid date fallback');
assert.equal(addDays('', 5), '', 'addDays empty date fallback');

// 2. formatDisplayDate tests
assert.equal(formatDisplayDate('2026-10-27'), '27/10/2026', 'formatDisplayDate DD/MM/YYYY');
assert.equal(formatDisplayDate('2026-01-05T12:00:00Z'), '05/01/2026', 'formatDisplayDate ISO string');
assert.equal(formatDisplayDate(''), '', 'formatDisplayDate empty string');
assert.equal(formatDisplayDate('invalid'), '', 'formatDisplayDate short string');

// 3. resolveTaskDates tests
const sprintsMap = new Map([
  ['sprint 1', { id: 'sp-1', projectId: 'p1', name: 'Sprint 1', startDate: '2026-03-01', endDate: '2026-03-14', status: 'completed', createdAt: '' }],
  ['sprint 2', { id: 'sp-2', projectId: 'p1', name: 'Sprint 2', startDate: '2026-03-15', endDate: '2026-03-28', status: 'active', createdAt: '' }]
]);

const releasesMap = new Map([
  ['v1.0.0', { id: 'rel-1', projectId: 'p1', version: 'v1.0.0', date: '2026-04-30', targetDate: '2026-04-30', title: '', summary: '', itemCodes: [], markdownContent: '', createdAt: '', status: 'unreleased' }]
]);

// 3.1 Explicit dates
const itemExplicit = {
  id: 'DEV-1',
  code: 'DEV-1',
  projectId: 'p1',
  title: 'Explicit Dates',
  description: '',
  priority: 'p1',
  status: 'doing',
  type: 'feature',
  order: 1,
  createdAt: '2026-02-01',
  updatedAt: '2026-02-01',
  startDate: '2026-03-10',
  dueDate: '2026-03-20'
};
const resExplicit = resolveTaskDates(itemExplicit, sprintsMap, releasesMap);
assert.equal(resExplicit.startDate, '2026-03-10');
assert.equal(resExplicit.dueDate, '2026-03-20');
assert.equal(resExplicit.isInherited, false);
assert.equal(resExplicit.isUnscheduled, undefined);

// 3.2 Due date only
const itemDueOnly = {
  ...itemExplicit,
  id: 'DEV-2',
  code: 'DEV-2',
  title: 'Due Only',
  startDate: undefined,
  dueDate: '2026-03-20'
};
const resDueOnly = resolveTaskDates(itemDueOnly, sprintsMap, releasesMap);
assert.equal(resDueOnly.startDate, '2026-03-06');
assert.equal(resDueOnly.dueDate, '2026-03-20');
assert.equal(resDueOnly.isInherited, false);

// 3.3 Start date only
const itemStartOnly = {
  ...itemExplicit,
  id: 'DEV-3',
  code: 'DEV-3',
  title: 'Start Only',
  startDate: '2026-03-10',
  dueDate: undefined
};
const resStartOnly = resolveTaskDates(itemStartOnly, sprintsMap, releasesMap);
assert.equal(resStartOnly.startDate, '2026-03-10');
assert.equal(resStartOnly.dueDate, '2026-03-24');
assert.equal(resStartOnly.isInherited, false);

// 3.4 Sprint inheritance
const itemSprint = {
  ...itemExplicit,
  id: 'DEV-4',
  code: 'DEV-4',
  title: 'Sprint Inherited',
  startDate: undefined,
  dueDate: undefined,
  sprint: 'Sprint 2'
};
const resSprint = resolveTaskDates(itemSprint, sprintsMap, releasesMap);
assert.equal(resSprint.startDate, '2026-03-15');
assert.equal(resSprint.dueDate, '2026-03-28');
assert.equal(resSprint.isInherited, true);
assert.equal(resSprint.inheritedFrom, 'Sprint 2');

// 3.5 Release inheritance
const itemRelease = {
  ...itemExplicit,
  id: 'DEV-5',
  code: 'DEV-5',
  title: 'Release Inherited',
  startDate: undefined,
  dueDate: undefined,
  release: 'v1.0.0'
};
const resRelease = resolveTaskDates(itemRelease, sprintsMap, releasesMap);
assert.equal(resRelease.startDate, '2026-04-16');
assert.equal(resRelease.dueDate, '2026-04-30');
assert.equal(resRelease.isInherited, true);
assert.equal(resRelease.inheritedFrom, 'Release v1.0.0');

// 3.6 DEV-350 AC #4: Unscheduled items do NOT invent createdAt + 14d dates
const itemUnscheduled = {
  ...itemExplicit,
  id: 'DEV-6',
  code: 'DEV-6',
  title: 'Unscheduled Task',
  status: 'draft',
  startDate: undefined,
  dueDate: undefined,
  createdAt: '2026-02-01T10:00:00Z'
};
const resUnscheduled = resolveTaskDates(itemUnscheduled, sprintsMap, releasesMap);
assert.equal(resUnscheduled.isUnscheduled, true, 'Dateless item must be marked isUnscheduled: true');
assert.equal(resUnscheduled.startDate, '', 'Dateless item must not fabricate startDate from createdAt');
assert.equal(resUnscheduled.dueDate, '', 'Dateless item must not fabricate dueDate from createdAt');
assert.equal(resUnscheduled.isInherited, false);

// 4. computeTimeLimitsAndColumns tests (including 0 scheduled rows fallback)
const hierarchyRows = [
  {
    item: itemExplicit,
    range: resExplicit,
    isEpic: false,
    progressPercent: 0
  }
];
const sortedSprints = Array.from(sprintsMap.values());

const resMonths = computeTimeLimitsAndColumns('months', sortedSprints, hierarchyRows, 'es');
assert(resMonths.timeColumns.length > 0, 'months scale generates columns');
assert(resMonths.totalGridWidthPx >= 900, 'grid width has minimum');
assert(resMonths.pxPerDay > 0, 'pxPerDay is positive');

const resEmptySchedule = computeTimeLimitsAndColumns('months', sortedSprints, [], 'en');
assert(resEmptySchedule.timeColumns.length >= 4, 'empty schedule falls back cleanly around today');
assert(Number.isFinite(resEmptySchedule.pxPerDay) && resEmptySchedule.pxPerDay > 0);

const resQuarters = computeTimeLimitsAndColumns('quarters', sortedSprints, hierarchyRows, 'es');
assert(resQuarters.timeColumns.length > 0, 'quarters scale generates columns');
assert(resQuarters.timeColumns[0].label.startsWith('Q'), 'quarter column starts with Q');

const resSprints = computeTimeLimitsAndColumns('sprints', sortedSprints, hierarchyRows, 'es');
assert.equal(resSprints.timeColumns.length, 2, 'sprints scale generates 2 columns');
assert.equal(resSprints.timeColumns[0].label, 'Sprint 1');

// 5. calculateItemCoordinates tests
const coordsMonths = calculateItemCoordinates(
  'months',
  sortedSprints,
  resMonths.minGlobalDate,
  resMonths.pxPerDay,
  itemExplicit,
  resExplicit,
  false
);
assert(coordsMonths.leftPx >= 0, 'leftPx is non-negative');
assert(coordsMonths.widthPx >= 32, 'widthPx meets minimum');

const coordsSprintAssigned = calculateItemCoordinates(
  'sprints',
  sortedSprints,
  resSprints.minGlobalDate,
  resSprints.pxPerDay,
  itemSprint,
  resSprint,
  false
);
assert.equal(coordsSprintAssigned.leftPx, 280 * 1 + 8, 'sprint 2 positioned at column index 1');
assert.equal(coordsSprintAssigned.isUnassignedSprint, undefined);

const coordsSprintUnassigned = calculateItemCoordinates(
  'sprints',
  sortedSprints,
  resSprints.minGlobalDate,
  resSprints.pxPerDay,
  itemExplicit,
  resExplicit,
  false
);
assert.equal(coordsSprintUnassigned.isUnassignedSprint, true, 'unassigned item has isUnassignedSprint true');

// 6. DEV-350 AC #1, #4, #5: Hierarchical grouping for non-epic parents, context parents, virtual groups, unscheduled separation, and derived dates
const nonEpicParent = {
  ...itemExplicit,
  id: 'FEAT-100',
  code: 'FEAT-100',
  title: 'Feature Acting As Parent Container',
  type: 'feature',
  status: 'doing',
  startDate: undefined,
  dueDate: undefined,
  order: 1
};
const child1 = {
  ...itemExplicit,
  id: 'DEV-101',
  code: 'DEV-101',
  title: 'Child One Scheduled',
  type: 'bug',
  status: 'ready',
  parentId: 'FEAT-100',
  startDate: '2026-03-05',
  dueDate: '2026-03-12',
  order: 2
};
const child2CaseInsensitive = {
  ...itemExplicit,
  id: 'DEV-102',
  code: 'DEV-102',
  title: 'Child Two Scheduled via lowercase code',
  type: 'feature',
  status: 'doing',
  epic: 'feat-100',
  startDate: '2026-03-10',
  dueDate: '2026-03-22',
  order: 3
};
const child3Unscheduled = {
  ...itemExplicit,
  id: 'DEV-103',
  code: 'DEV-103',
  title: 'Child Three Unscheduled',
  type: 'feature',
  status: 'draft',
  parentId: 'FEAT-100',
  startDate: undefined,
  dueDate: undefined,
  order: 4
};
const contextParentInAll = {
  ...itemExplicit,
  id: 'EPIC-200',
  code: 'EPIC-200',
  title: 'Filtered-Out Context Epic',
  type: 'epic',
  status: 'done',
  startDate: undefined,
  dueDate: undefined,
  order: 5
};
const childOfContext = {
  ...itemExplicit,
  id: 'DEV-201',
  code: 'DEV-201',
  title: 'Active Child Under Context Epic',
  type: 'feature',
  status: 'doing',
  parentId: 'EPIC-200',
  startDate: '2026-04-01',
  dueDate: '2026-04-10',
  order: 6
};
const orphanVirtualChild1 = {
  ...itemExplicit,
  id: 'DEV-301',
  code: 'DEV-301',
  title: 'Virtual Group Task A',
  type: 'feature',
  status: 'doing',
  epic: 'Platform Modernization',
  startDate: '2026-05-01',
  dueDate: '2026-05-08',
  order: 7
};
const orphanVirtualChild2 = {
  ...itemExplicit,
  id: 'DEV-302',
  code: 'DEV-302',
  title: 'Virtual Group Task B',
  type: 'bug',
  status: 'done',
  epic: 'platform modernization',
  startDate: '2026-05-05',
  dueDate: '2026-05-15',
  order: 8
};
const datelessEpic = {
  ...itemExplicit,
  id: 'EPIC-400',
  code: 'EPIC-400',
  title: 'Completely Unscheduled Epic',
  type: 'epic',
  status: 'draft',
  startDate: undefined,
  dueDate: undefined,
  order: 9
};
const datelessEpicChild = {
  ...itemExplicit,
  id: 'DEV-401',
  code: 'DEV-401',
  title: 'Unscheduled Child of Dateless Epic',
  type: 'feature',
  status: 'draft',
  parentId: 'EPIC-400',
  startDate: undefined,
  dueDate: undefined,
  order: 10
};
const childlessScheduledEpic = {
  ...itemExplicit,
  id: 'EPIC-500',
  code: 'EPIC-500',
  title: 'Standalone Scheduled Epic',
  type: 'epic',
  status: 'doing',
  startDate: '2026-06-01',
  dueDate: '2026-06-14',
  order: 11
};

const groupedInput = [
  nonEpicParent,
  child1,
  child2CaseInsensitive,
  child3Unscheduled,
  childOfContext,
  orphanVirtualChild1,
  orphanVirtualChild2,
  datelessEpic,
  datelessEpicChild,
  childlessScheduledEpic,
  itemUnscheduled
];
const allItemsInput = [...groupedInput, contextParentInAll];

const groupedResult = buildTimelineHierarchy(
  groupedInput,
  true,
  sprintsMap,
  releasesMap,
  allItemsInput,
  'natural'
);

// Non-epic parent FEAT-100 appears ONCE as container and NEVER duplicated as standalone
const feat100Matches = groupedResult.hierarchyRows.filter((r) => r.item.id === 'FEAT-100');
assert.equal(feat100Matches.length, 1, 'Non-epic parent FEAT-100 must appear exactly once');
assert.equal(feat100Matches[0].isEpic, true);
assert.equal(feat100Matches[0].isContextParent, false);
assert.equal(feat100Matches[0].children?.length, 2, 'Only scheduled children stay on the timeline grid');
assert.equal(feat100Matches[0].range.startDate, '2026-03-05');
assert.equal(feat100Matches[0].range.dueDate, '2026-03-22');
assert.equal(feat100Matches[0].range.hasDerivedChildDates, true, 'Parent with scheduled children must flag hasDerivedChildDates');
assert.equal(feat100Matches[0].progressPercent, 33, '1 of 3 total children completed equals 33%');

// Context parent EPIC-200 included once with isContextParent: true
const ctxRow = groupedResult.hierarchyRows.find((r) => r.item.id === 'EPIC-200');
assert.ok(ctxRow, 'Context parent EPIC-200 must be resolved from allItems');
assert.equal(ctxRow.isEpic, true);
assert.equal(ctxRow.isContextParent, true);
assert.equal(ctxRow.range.hasDerivedChildDates, true);

// Virtual group synthesized deterministically for orphan epic reference
const virtualRow = groupedResult.hierarchyRows.find((r) => r.item.id === '__group__:platform modernization');
assert.ok(virtualRow, 'Orphan parent reference must synthesize deterministic virtual container');
assert.equal(virtualRow.isEpic, true);
assert.equal(virtualRow.isVirtualGroup, true);
assert.equal(virtualRow.children?.length, 2);
assert.equal(virtualRow.range.startDate, '2026-05-01');
assert.equal(virtualRow.range.dueDate, '2026-05-15');
assert.equal(virtualRow.range.hasDerivedChildDates, true);

// Childless scheduled epic has hasDerivedChildDates: false
const standaloneEpicRow = groupedResult.hierarchyRows.find((r) => r.item.id === 'EPIC-500');
assert.ok(standaloneEpicRow);
assert.equal(standaloneEpicRow.isEpic, true);
assert.equal(standaloneEpicRow.range.hasDerivedChildDates, false);

// Dateless epic + dateless children + unscheduled child + standalone unscheduled routed to unscheduledItems
const unscheduledIds = groupedResult.unscheduledItems.map((i) => i.id);
assert.deepEqual(
  unscheduledIds,
  ['DEV-103', 'EPIC-400', 'DEV-401', 'DEV-6'],
  'All dateless items must be routed to unscheduledItems without inventing grid bars'
);
assert.ok(
  !groupedResult.hierarchyRows.some((r) => r.item.id === 'EPIC-400' || r.item.id === 'DEV-6'),
  'Dateless items must not appear in hierarchyRows'
);

// Backwards-compatible buildHierarchyRows returns same scheduled rows
assert.equal(
  buildHierarchyRows(groupedInput, true, sprintsMap, releasesMap, allItemsInput, 'natural').length,
  groupedResult.hierarchyRows.length
);

// 7. DEV-350 AC #2: Flat mode (groupByParent === false) sets isEpic: false on ALL rows
const flatResult = buildTimelineHierarchy(
  groupedInput,
  false,
  sprintsMap,
  releasesMap,
  allItemsInput,
  'natural'
);
assert.ok(flatResult.hierarchyRows.length > 0);
for (const row of flatResult.hierarchyRows) {
  assert.equal(row.isEpic, false, `Flat mode row ${row.item.id} must have isEpic: false`);
  assert.equal(row.children, undefined, 'Flat mode rows must not nest children');
}
assert.ok(flatResult.unscheduledItems.some((i) => i.id === 'EPIC-400'));
assert.ok(flatResult.unscheduledItems.some((i) => i.id === 'DEV-6'));

// 8. DEV-350 AC #3 & #5: Verify UI ergonomics & drag warning guard contracts in source
const sidebarSrc = fs.readFileSync(path.join(ROOT, 'src/components/timeline/TimelineSidebar.tsx'), 'utf8');
const canvasSrc = fs.readFileSync(path.join(ROOT, 'src/components/timeline/TimelineCanvas.tsx'), 'utf8');
const unscheduledSrc = fs.readFileSync(path.join(ROOT, 'src/components/timeline/TimelineUnscheduledPanel.tsx'), 'utf8');
const dragSrc = fs.readFileSync(path.join(ROOT, 'src/components/timeline/useTimelineDrag.ts'), 'utf8');

assert.ok(sidebarSrc.includes('aria-expanded={isExpanded}') && sidebarSrc.includes('aria-label='), 'Sidebar chevron must expose aria-expanded and aria-label');
assert.ok(sidebarSrc.includes('max-w-[96px] truncate'), 'Sidebar must constrain long item codes');
assert.ok(canvasSrc.includes('max-w-[96px] truncate'), 'Canvas must constrain long item codes');
assert.ok(canvasSrc.includes("dragState.mode === 'resize-start'"), 'Canvas must handle resize-start preview geometry');
assert.ok(unscheduledSrc.includes('max-w-[96px] truncate'), 'Unscheduled panel must constrain long item codes');
assert.ok(dragSrc.includes('originalRange.hasDerivedChildDates') && dragSrc.includes("roadmap.epicDerivedDatesWarning"), 'Drag hook must block moving derived-date epics with explanatory warning');

console.log('✔ All Timeline dateEngine & buildHierarchy tests passed successfully!');
