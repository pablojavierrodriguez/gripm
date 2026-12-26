/**
 * JSON format detectors and parsers (Jira JSON, Linear JSON, Generic JSON) for universalImporter.
 */

import {
  extractAcceptanceCriteria,
  extractAdfText,
  isRecord,
  mapUniversalPriority,
  mapUniversalStatus,
  mapUniversalType,
  type UniversalImportItem,
  type UniversalImportResult
} from './importerHelpers.ts';

function asStr(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

function asStrOrNum(v: unknown): string | number | undefined {
  return typeof v === 'string' || typeof v === 'number' ? v : undefined;
}

function getName(v: unknown): string | undefined {
  return isRecord(v) ? asStr(v.name) : undefined;
}

export function isJiraJson(obj: unknown): boolean {
  if (isRecord(obj) && Array.isArray(obj.issues) && obj.issues.length > 0) {
    const first = obj.issues[0];
    return isRecord(first) && Boolean(first.fields || first.key);
  }
  if (Array.isArray(obj) && obj.length > 0) {
    const first = obj[0];
    return isRecord(first) && Boolean(first.fields || (first.key && first.summary));
  }
  return false;
}

export function isLinearJson(obj: unknown): boolean {
  let list: unknown[] | null = null;
  if (Array.isArray(obj)) list = obj;
  else if (isRecord(obj) && isRecord(obj.data) && Array.isArray(obj.data.issues)) list = obj.data.issues;
  else if (isRecord(obj) && Array.isArray(obj.issues)) list = obj.issues;

  if (list && list.length > 0) {
    const first = list[0];
    return (
      isRecord(first) &&
      Boolean(
        first.identifier ||
          (first.title && (first.state || first.priorityLabel || first.cycle || first.project))
      )
    );
  }
  return false;
}

export function parseJiraJson(json: unknown, defaultMilestone?: string): UniversalImportResult {
  const rawIssues: unknown[] = Array.isArray(json)
    ? json
    : isRecord(json) && Array.isArray(json.issues)
      ? json.issues
      : [];
  let counter = 1;
  const items: UniversalImportItem[] = [];

  for (const rawIssue of rawIssues) {
    const issue = isRecord(rawIssue) ? rawIssue : {};
    const fields = isRecord(issue.fields) ? issue.fields : issue;
    const key = asStr(issue.key) || asStr(issue.id) || `JIRA-${counter}`;
    const rawSummary = asStr(fields.summary) || asStr(fields.title) || asStr(issue.summary) || 'Sin título';

    let rawDesc = '';
    if (typeof fields.description === 'string') {
      rawDesc = fields.description;
    } else if (fields.description && typeof fields.description === 'object') {
      rawDesc = extractAdfText(fields.description);
    }

    const { acs, cleanedDescription } = extractAcceptanceCriteria(rawDesc);

    const rawStatus = getName(fields.status) || getName(issue.status) || asStr(fields.status);
    const rawPriority = getName(fields.priority) || getName(issue.priority) || asStrOrNum(fields.priority);
    const rawType = getName(fields.issuetype) || getName(issue.issuetype) || asStr(fields.type);

    const module = Array.isArray(fields.components) ? getName(fields.components[0]) : undefined;
    const release = Array.isArray(fields.fixVersions) ? getName(fields.fixVersions[0]) : undefined;
    let sprint: string | undefined = getName(fields.sprint);
    if (!sprint && Array.isArray(fields.customfield_10020)) {
      sprint = getName(fields.customfield_10020[0]);
    }

    const estimate = asStrOrNum(
      fields.customfield_10016 ??
      fields.customfield_10026 ??
      fields.storyPoints ??
      fields.story_points
    );

    const labels = Array.isArray(fields.labels)
      ? fields.labels.filter((l): l is string => typeof l === 'string')
      : undefined;
    const assignee = isRecord(fields.assignee)
      ? asStr(fields.assignee.displayName) || asStr(fields.assignee.name)
      : undefined;

    items.push({
      tempId: `IMPORT-${String(counter++).padStart(3, '0')}`,
      originalKey: key,
      title: rawSummary.trim(),
      description: cleanedDescription || rawDesc.trim(),
      status: mapUniversalStatus(rawStatus),
      priority: mapUniversalPriority(rawPriority),
      type: mapUniversalType(rawType),
      milestone: release || defaultMilestone || undefined,
      module: module || undefined,
      sprint: sprint || undefined,
      release: release || undefined,
      targetSprint: sprint || undefined,
      targetRelease: release || undefined,
      estimate,
      labels,
      assignees: assignee ? [assignee] : undefined,
      acceptanceCriteria: acs.length > 0 ? acs : undefined,
      selected: true
    });
  }

  return {
    source: 'jira-json',
    label: `Jira JSON detectado: ${items.length} tareas`,
    totalFound: items.length,
    items
  };
}

export function parseLinearJson(json: unknown, defaultMilestone?: string): UniversalImportResult {
  const rawIssues: unknown[] = Array.isArray(json)
    ? json
    : isRecord(json) && isRecord(json.data) && Array.isArray(json.data.issues)
      ? json.data.issues
      : isRecord(json) && Array.isArray(json.issues)
        ? json.issues
        : [];
  let counter = 1;
  const items: UniversalImportItem[] = [];

  for (const rawIssue of rawIssues) {
    const issue = isRecord(rawIssue) ? rawIssue : {};
    const key = asStr(issue.identifier) || asStr(issue.id) || `LIN-${counter}`;
    const rawTitle = asStr(issue.title) || 'Sin título';
    const rawDesc = asStr(issue.description) || '';

    const { acs, cleanedDescription } = extractAcceptanceCriteria(rawDesc);

    const rawStatus =
      getName(issue.state) || getName(issue.status) || asStr(issue.state) || asStr(issue.status);
    const rawPriority = asStrOrNum(issue.priorityLabel ?? issue.priority);

    const cycle = isRecord(issue.cycle) ? issue.cycle : undefined;
    const sprint =
      asStr(cycle?.name) || (cycle?.number !== undefined ? `Cycle ${String(cycle.number)}` : undefined);
    const module = getName(issue.project) || getName(issue.team);

    let labels: string[] | undefined = undefined;
    if (Array.isArray(issue.labels)) {
      labels = issue.labels
        .map((l: unknown) => (typeof l === 'string' ? l : getName(l)))
        .filter((l): l is string => Boolean(l));
    }

    const assignee = isRecord(issue.assignee)
      ? asStr(issue.assignee.name) || asStr(issue.assignee.displayName)
      : undefined;

    items.push({
      tempId: `IMPORT-${String(counter++).padStart(3, '0')}`,
      originalKey: key,
      title: rawTitle.trim(),
      description: cleanedDescription || rawDesc.trim(),
      status: mapUniversalStatus(rawStatus),
      priority: mapUniversalPriority(rawPriority),
      type: 'feature',
      milestone: defaultMilestone || undefined,
      module: module || undefined,
      sprint: sprint || undefined,
      targetSprint: sprint || undefined,
      estimate: asStrOrNum(issue.estimate),
      labels,
      assignees: assignee ? [assignee] : undefined,
      acceptanceCriteria: acs.length > 0 ? acs : undefined,
      selected: true
    });
  }

  return {
    source: 'linear-json',
    label: `Linear JSON detectado: ${items.length} tareas`,
    totalFound: items.length,
    items
  };
}

export function parseGenericJson(array: unknown[], defaultMilestone?: string): UniversalImportResult {
  let counter = 1;
  const items: UniversalImportItem[] = [];

  for (const rawItem of array) {
    const item = isRecord(rawItem) ? rawItem : {};
    const title = item.title || item.summary || item.name || item.task || 'Sin título';
    const rawDesc = asStr(item.description) || asStr(item.details) || asStr(item.notes) || '';
    const { acs, cleanedDescription } = extractAcceptanceCriteria(rawDesc);

    items.push({
      tempId: `IMPORT-${String(counter++).padStart(3, '0')}`,
      originalKey: asStr(item.id) || asStr(item.code) || asStr(item.key) || undefined,
      title: String(title).trim(),
      description: cleanedDescription || String(rawDesc).trim(),
      status: mapUniversalStatus(asStr(item.status) || asStr(item.state)),
      priority: mapUniversalPriority(asStrOrNum(item.priority)),
      type: mapUniversalType(asStr(item.type)),
      milestone: asStr(item.milestone) || defaultMilestone || undefined,
      module: asStr(item.module) || undefined,
      sprint: asStr(item.sprint) || undefined,
      release: asStr(item.release) || undefined,
      targetSprint: asStr(item.sprint) || undefined,
      targetRelease: asStr(item.release) || undefined,
      estimate: asStrOrNum(item.estimate),
      acceptanceCriteria: acs.length > 0 ? acs : undefined,
      selected: true
    });
  }

  return {
    source: 'generic-csv',
    label: `JSON genérico detectado: ${items.length} tareas`,
    totalFound: items.length,
    items
  };
}
