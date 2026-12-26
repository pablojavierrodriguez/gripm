/**
 * server/services/backlog/taskMutationHelpers.ts
 *
 * Cohesive helper functions for task creation, update application,
 * acceptance criteria mutations, optimistic concurrency checks,
 * and Gatekeeper/Lifecycle audit response construction.
 */

import type { ProjectMeta } from '../../types.ts';
import {
  normalizeStatus,
  normalizePriority,
  type BacklogMdTask
} from '../../../scripts/backlogMdParser.ts';
import type {
  TaskMutationOptions,
  GatekeeperAudit,
  GatekeeperTransitionResult
} from './gatekeeperSecurity.ts';
import type { LifecycleGateResult } from './lifecycleGates.ts';
import { resolveLegibleSprint } from './backlogCycles.ts';
import { ConflictError, type NormalizedTaskUpdates } from './taskNormalizer.ts';

export interface AcceptanceCriterion {
  index: number;
  text: string;
  checked: boolean;
}

export interface TaskUpdateResponse {
  ok: boolean;
  updatedTask: unknown;
  filePath?: string;
  warning?: string;
  audit?: GatekeeperAudit;
  backlogSynced?: boolean;
  transition?: string;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

function asOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

export function buildInitialTaskData(
  project: ProjectMeta,
  data: Record<string, unknown>,
  code: string,
  today: string
): { taskData: BacklogMdTask; acList: AcceptanceCriterion[]; normalizedSt: string } {
  let acList: AcceptanceCriterion[] = [];
  if (Array.isArray(data.acceptanceCriteria)) {
    acList = data.acceptanceCriteria.map((item: unknown, i: number) => {
      if (typeof item === 'string') {
        return { index: i + 1, text: item, checked: false };
      }
      const rec = (item && typeof item === 'object') ? item as Record<string, unknown> : {};
      return {
        index: typeof rec.index === 'number' ? rec.index : i + 1,
        text: typeof rec.text === 'string' ? rec.text : '',
        checked: Boolean(rec.checked)
      };
    });
  } else if (Array.isArray(data.acceptanceCriteriaList)) {
    acList = data.acceptanceCriteriaList.map((item: unknown, i: number) => {
      const rec = (item && typeof item === 'object') ? item as Record<string, unknown> : {};
      return {
        index: typeof rec.index === 'number' ? rec.index : i + 1,
        text: typeof rec.text === 'string' ? rec.text : '',
        checked: Boolean(rec.checked)
      };
    });
  }

  let initialEstimate: string | number | undefined;
  if (data.estimate !== undefined && data.estimate !== null && data.estimate !== '') {
    const num = Number(data.estimate);
    if (!Number.isNaN(num) && typeof data.estimate !== 'boolean' && !String(data.estimate).includes(' ')) {
      initialEstimate = num;
    } else if (typeof data.estimate === 'string' || typeof data.estimate === 'number') {
      initialEstimate = data.estimate;
    }
  }

  const rawSprint = asOptionalString(data.sprint) || asOptionalString(data.targetSprint);
  const legSprint = rawSprint ? resolveLegibleSprint(project, rawSprint) : undefined;

  const firstRelease = Array.isArray(data.releases) && data.releases.length > 0
    ? String(data.releases[0] || '')
    : '';
  const rawRel = String(
    data.release || data.targetRelease || data.milestone || firstRelease || ''
  ).trim();
  const relArr = Array.isArray(data.releases)
    ? data.releases.filter(Boolean).map(String).filter(r => !r.toLowerCase().includes('sprint'))
    : (rawRel ? [rawRel] : []);

  const normalizedSt = normalizeStatus(typeof data.status === 'string' ? data.status : 'draft');
  const taskData: BacklogMdTask = {
    id: code,
    title: typeof data.title === 'string' && data.title ? data.title : 'Sin título',
    status: normalizedSt,
    priority: normalizePriority(typeof data.priority === 'string' ? data.priority : 'medium'),
    type: typeof data.type === 'string' && data.type ? data.type : 'feature',
    createdDate: today,
    updatedDate: today,
    startDate: asOptionalString(data.startDate) || asOptionalString(data.start_date),
    dueDate:
      asOptionalString(data.dueDate) ||
      asOptionalString(data.due_date) ||
      asOptionalString(data.targetDate) ||
      asOptionalString(data.target_date),
    milestone: rawRel || undefined,
    sprint: legSprint || undefined,
    targetSprint: legSprint || undefined,
    sprints: legSprint ? [legSprint] : asStringArray(data.sprints),
    releases: relArr,
    estimate: initialEstimate,
    description: typeof data.description === 'string' ? data.description : '',
    acceptanceCriteria: acList,
    implementationPlan: typeof data.implementationPlan === 'string' ? data.implementationPlan : '',
    implementationNotes:
      asOptionalString(data.implementationNotes) ||
      asOptionalString(data.notes) ||
      asOptionalString(data.fix),
    assignees: asStringArray(data.assignees),
    labels: asStringArray(data.labels),
    dependencies: asStringArray(data.dependencies),
    parentId: asOptionalString(data.parentId),
    blocks: asStringArray(data.blocks),
    blockedBy: asStringArray(data.blockedBy),
    blockedReason: asOptionalString(data.blockedReason),
    dismissedReason: asOptionalString(data.dismissedReason),
    relatedTo: asStringArray(data.relatedTo),
    module: asOptionalString(data.module),
    impactedFile: asOptionalString(data.impactedFile),
    risk: asOptionalString(data.risk),
    epic: asOptionalString(data.epic),
    category: asOptionalString(data.category),
    fix: asOptionalString(data.fix)
  };

  return { taskData, acList, normalizedSt };
}

export function assertNoOptimisticConflict(
  taskLabel: string,
  currentMtime: number,
  currentItem: unknown,
  options?: TaskMutationOptions
): void {
  if (!options?.force && typeof options?.expectedMtime === 'number') {
    if (currentMtime > options.expectedMtime) {
      throw new ConflictError(
        `Task "${taskLabel}" was modified on disk by another process or agent.`,
        currentMtime,
        currentItem
      );
    }
  }
}

export function applyAcceptanceCriteriaUpdates(
  acList: AcceptanceCriterion[] | undefined,
  norm: NormalizedTaskUpdates,
  taskLabel: string
): AcceptanceCriterion[] | undefined {
  if (norm.checkAllAcs !== undefined && acList) {
    return acList.map(ac => ({
      ...ac,
      checked: Boolean(norm.checkAllAcs)
    }));
  }
  if (norm.toggleAcIndex !== undefined) {
    if (typeof norm.toggleAcIndex !== 'number' || !Number.isInteger(norm.toggleAcIndex) || norm.toggleAcIndex < 1) {
      throw new Error(`[Validation] Invalid parameter 'toggleAcIndex': must be a positive integer (1-indexed), received '${norm.toggleAcIndex}'.`);
    }
    const list = acList || [];
    const foundAc = list.find(ac => ac.index === norm.toggleAcIndex);
    if (!foundAc) {
      throw new Error(`[Validation] Acceptance criterion #${norm.toggleAcIndex} not found in task '${taskLabel}'.`);
    }
    return list.map(ac =>
      ac.index === norm.toggleAcIndex ? { ...ac, checked: !ac.checked } : ac
    );
  }
  return acList;
}

export function applyMarkdownTaskUpdates(
  current: BacklogMdTask,
  norm: NormalizedTaskUpdates,
  updates: Record<string, unknown>,
  today: string
): void {
  if (norm.status) current.status = normalizeStatus(norm.status);
  if (norm.title !== undefined) current.title = norm.title;
  if (norm.description !== undefined) current.description = norm.description;
  if (norm.priority) current.priority = norm.priority;
  if (norm.type) current.type = norm.type;
  if (norm.implementationPlan !== undefined) current.implementationPlan = norm.implementationPlan;
  if (norm.implementationNotes !== undefined) {
    current.implementationNotes = norm.implementationNotes;
    if (!current.rawExtraFrontmatter) current.rawExtraFrontmatter = {};
    current.rawExtraFrontmatter.fix = norm.implementationNotes;
  }
  if (norm.milestone !== undefined) current.milestone = norm.milestone;
  if (norm.labels !== undefined) current.labels = norm.labels;
  if (norm.assignees !== undefined) current.assignees = norm.assignees;
  if (norm.parentId !== undefined) current.parentId = norm.parentId || undefined;
  if (norm.blocks !== undefined) current.blocks = norm.blocks;
  if (norm.blockedBy !== undefined) current.blockedBy = norm.blockedBy;
  if (norm.blockedReason !== undefined) current.blockedReason = norm.blockedReason || undefined;
  if (norm.dismissedReason !== undefined) current.dismissedReason = norm.dismissedReason || undefined;
  if (norm.relatedTo !== undefined) current.relatedTo = norm.relatedTo;
  if (norm.dependencies !== undefined) current.dependencies = norm.dependencies;
  if (norm.module !== undefined) current.module = norm.module || undefined;
  if (norm.epic !== undefined) current.epic = norm.epic || undefined;
  if (norm.category !== undefined) current.category = norm.category || undefined;
  if (norm.impactedFile !== undefined) current.impactedFile = norm.impactedFile || undefined;
  if (norm.risk !== undefined) current.risk = norm.risk || undefined;

  if (norm.clearSprint) {
    current.sprint = undefined;
    current.targetSprint = undefined;
    current.sprints = [];
    if (current.rawExtraFrontmatter) {
      delete current.rawExtraFrontmatter.sprint;
      delete current.rawExtraFrontmatter.targetSprint;
    }
  } else if (norm.sprint !== undefined) {
    current.sprint = norm.sprint;
    current.targetSprint = norm.sprint;
    current.sprints = norm.sprints || [norm.sprint];
    if (!current.rawExtraFrontmatter) current.rawExtraFrontmatter = {};
    current.rawExtraFrontmatter.sprint = norm.sprint;
    current.rawExtraFrontmatter.targetSprint = norm.sprint;
  } else if (norm.sprints !== undefined) {
    current.sprints = norm.sprints;
  }

  if (norm.estimate !== undefined) {
    if (norm.estimate === null) {
      current.estimate = undefined;
      if (current.rawExtraFrontmatter) delete current.rawExtraFrontmatter.estimate;
    } else {
      current.estimate = norm.estimate;
      if (current.rawExtraFrontmatter) current.rawExtraFrontmatter.estimate = String(norm.estimate);
    }
  }

  current.updatedDate = today;

  if (updates?.appendReviewFeedback && typeof updates.appendReviewFeedback === 'object') {
    const existingFeedback = Array.isArray(current.reviewFeedback) ? current.reviewFeedback : [];
    current.reviewFeedback = [...existingFeedback, updates.appendReviewFeedback as NonNullable<BacklogMdTask['reviewFeedback']>[number]];
  }

  current.acceptanceCriteria = applyAcceptanceCriteriaUpdates(
    current.acceptanceCriteria,
    norm,
    current.id
  );
}

export function applyJsonTaskUpdates(
  current: Record<string, unknown>,
  norm: NormalizedTaskUpdates,
  updates: Record<string, unknown>,
  now: string
): void {
  const wasDone = current.status === 'done';
  if (norm.status) current.status = normalizeStatus(norm.status);
  const isNowDone = current.status === 'done';

  if (norm.title !== undefined) current.title = norm.title;
  if (norm.description !== undefined) current.description = norm.description;
  if (norm.priority) current.priority = norm.priority;
  if (norm.type) current.type = norm.type;
  if (norm.implementationPlan !== undefined) current.implementationPlan = norm.implementationPlan;
  if (norm.implementationNotes !== undefined) {
    current.implementationNotes = norm.implementationNotes;
    current.fix = norm.implementationNotes;
  }
  if (norm.milestone !== undefined) {
    current.milestone = norm.milestone;
    current.release = norm.release;
    current.targetRelease = norm.targetRelease;
    current.releases = norm.releases;
  }
  if (norm.labels !== undefined) current.labels = norm.labels;
  if (norm.assignees !== undefined) current.assignees = norm.assignees;
  if (norm.parentId !== undefined) current.parentId = norm.parentId || undefined;
  if (norm.blocks !== undefined) current.blocks = norm.blocks;
  if (norm.blockedBy !== undefined) current.blockedBy = norm.blockedBy;
  if (norm.blockedReason !== undefined) current.blockedReason = norm.blockedReason || undefined;
  if (norm.dismissedReason !== undefined) current.dismissedReason = norm.dismissedReason || undefined;
  if (norm.relatedTo !== undefined) current.relatedTo = norm.relatedTo;
  if (norm.dependencies !== undefined) current.dependencies = norm.dependencies;
  if (norm.module !== undefined) current.module = norm.module || undefined;
  if (norm.epic !== undefined) current.epic = norm.epic || undefined;
  if (norm.category !== undefined) current.category = norm.category || undefined;
  if (norm.impactedFile !== undefined) current.impactedFile = norm.impactedFile || undefined;
  if (norm.risk !== undefined) current.risk = norm.risk || undefined;

  if (norm.clearSprint) {
    current.sprint = undefined;
    current.targetSprint = undefined;
    current.sprints = [];
  } else if (norm.sprint !== undefined) {
    current.sprint = norm.sprint;
    current.targetSprint = norm.sprint;
    current.sprints = norm.sprints || [norm.sprint];
  } else if (norm.sprints !== undefined) {
    current.sprints = norm.sprints;
  }

  if (norm.estimate !== undefined) {
    current.estimate = norm.estimate === null ? undefined : norm.estimate;
  }

  current.updatedAt = now;
  if (updates?.appendReviewFeedback && typeof updates.appendReviewFeedback === 'object') {
    const existingFeedback = Array.isArray(current.reviewFeedback) ? current.reviewFeedback : [];
    current.reviewFeedback = [...existingFeedback, updates.appendReviewFeedback];
  }
  if (isNowDone && !wasDone) {
    current.completedAt = now;
  } else if (!isNowDone) {
    current.completedAt = undefined;
  }

  const acList = Array.isArray(current.acceptanceCriteriaList)
    ? (current.acceptanceCriteriaList as AcceptanceCriterion[])
    : undefined;
  const updatedAcs = applyAcceptanceCriteriaUpdates(
    acList,
    norm,
    String(current.id || current.code || '')
  );
  if (updatedAcs !== undefined) {
    current.acceptanceCriteriaList = updatedAcs;
  }
}

export function attachUpdateAuditMetadata(params: {
  resp: TaskUpdateResponse;
  taskLabel: string;
  norm: NormalizedTaskUpdates;
  effectiveOptions: TaskMutationOptions;
  lifecycleResult: LifecycleGateResult;
  gateResult: GatekeeperTransitionResult | void;
  now: string;
}): TaskUpdateResponse {
  const { resp, taskLabel, norm, effectiveOptions, lifecycleResult, gateResult, now } = params;

  if (lifecycleResult.transition) {
    resp.transition = lifecycleResult.transition;
  }

  if (norm.usedUpdatesObject) {
    resp.warning = "Notice: Applied 'status' received inside 'updates' object. For maximum compatibility with AGENTS.md, passing 'status' as a top-level field is recommended.";
  }

  if (effectiveOptions?.force || lifecycleResult.bypassed) {
    const reason = effectiveOptions?.force ? 'force' : (lifecycleResult.bypassReason || 'manual-override');
    let forceWarning = reason === 'manual-override'
      ? `[MCP Gatekeeper Audit] Project automation is set to 'manual-override' in .gripm/config.json; bypassed Gatekeeper validations for task '${taskLabel}'.`
      : `[MCP Gatekeeper Audit] Used 'force: true' to force update task '${taskLabel}', bypassing Gatekeeper validations.`;
    if (gateResult && typeof gateResult === 'object' && gateResult.locViolations && gateResult.locViolations.length > 0) {
      forceWarning += ` Bypassed LOC ceiling guardrail: ${gateResult.locViolations.map(v => `${v.file} (${v.lines} lines)`).join(', ')}.`;
    }
    resp.warning = resp.warning ? `${resp.warning} ${forceWarning}` : forceWarning;
    resp.audit = {
      bypassedGatekeeper: true,
      reason,
      timestamp: now
    };
  }

  return resp;
}

export function applyMarkdownSoftDelete(raw: string, previousStatus: string, nowIso: string): string {
  let updated = raw;
  updated = updated.replace(/^[iI]s[dD]eleted:.*\r?\n?/gm, '');
  updated = updated.replace(/^[dD]eleted[aA]t:.*\r?\n?/gm, '');
  updated = updated.replace(/^[pP]revious[sS]tatus:.*\r?\n?/gm, '');

  if (/^status:.*$/m.test(updated)) {
    return updated.replace(
      /^(status:.*$)/m,
      `$1\nisDeleted: true\ndeletedAt: "${nowIso}"\npreviousStatus: "${previousStatus}"`
    );
  }
  return updated.replace(
    /^---\r?\n/,
    `---\nisDeleted: true\ndeletedAt: "${nowIso}"\npreviousStatus: "${previousStatus}"\n`
  );
}

export function applyMarkdownRestore(raw: string): string {
  const prevMatch = raw.match(/^[pP]revious[sS]tatus:\s*"?([^"\r\n]+)"?/m);
  const restoreStatus = prevMatch ? prevMatch[1].trim() : 'draft';
  let updated = raw;
  if (/^status:.*$/m.test(updated)) {
    updated = updated.replace(/^status:.*$/m, `status: ${restoreStatus}`);
  }
  updated = updated.replace(/^[iI]s[dD]eleted:.*\r?\n?/gm, '');
  updated = updated.replace(/^[dD]eleted[aA]t:.*\r?\n?/gm, '');
  updated = updated.replace(/^[pP]revious[sS]tatus:.*\r?\n?/gm, '');
  return updated;
}

export function applyLifecyclePostActions(
  task: BacklogMdTask,
  lifecycleResult: LifecycleGateResult
): void {
  if (lifecycleResult.stampedClaimedBy) {
    task.claimedBy = lifecycleResult.stampedClaimedBy;
    if (!task.rawExtraFrontmatter) task.rawExtraFrontmatter = {};
    task.rawExtraFrontmatter.claimed_by = lifecycleResult.stampedClaimedBy;
  }
  if (lifecycleResult.clearedBlockedReason) {
    task.blockedReason = undefined;
    if (task.rawExtraFrontmatter) {
      delete task.rawExtraFrontmatter.blocked_reason;
      delete task.rawExtraFrontmatter.blockedReason;
    }
  }
  // SEC-01: Eradicate persistence of verifyCommand in Markdown frontmatter
  if (task.rawExtraFrontmatter) {
    delete task.rawExtraFrontmatter.verifyCommand;
    delete task.rawExtraFrontmatter.verify_command;
    delete task.rawExtraFrontmatter.verifyCmd;
  }
}

export function buildBulkUpdateResponse(params: {
  project: ProjectMeta;
  updatedCount: number;
  updatedIds: string[];
  failedUpdates: Array<{ id: string; error: string }>;
  options?: TaskMutationOptions;
  locViolations?: Array<{ file: string; lines: number }>;
}): {
  ok: boolean;
  projectId: string;
  storageType: string;
  updatedCount: number;
  updatedIds: string[];
  failedUpdates?: Array<{ id: string; error: string }>;
  error?: string;
  warning?: string;
  audit?: GatekeeperAudit;
} {
  const { project, updatedCount, updatedIds, failedUpdates, options, locViolations } = params;
  const resp: {
    ok: boolean;
    projectId: string;
    storageType: string;
    updatedCount: number;
    updatedIds: string[];
    failedUpdates?: Array<{ id: string; error: string }>;
    error?: string;
    warning?: string;
    audit?: GatekeeperAudit;
  } = {
    ok: failedUpdates.length === 0,
    projectId: project.id,
    storageType: project.storageType || 'markdown',
    updatedCount,
    updatedIds,
    ...(failedUpdates.length > 0 ? { failedUpdates, error: `${failedUpdates.length} task(s) failed to update.` } : {})
  };

  if (options?.force) {
    let forceWarning = `[MCP Gatekeeper Audit] Used 'force: true' to force bulk task updates, bypassing Gatekeeper validations.`;
    if (locViolations && locViolations.length > 0) {
      forceWarning += ` Bypassed LOC ceiling guardrail: ${locViolations.map(v => `${v.file} (${v.lines} lines)`).join(', ')}.`;
    }
    resp.warning = forceWarning;
    resp.audit = {
      bypassedGatekeeper: true,
      timestamp: new Date().toISOString()
    };
  }

  return resp;
}
