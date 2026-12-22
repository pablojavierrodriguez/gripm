/**
 * server/services/backlog/lifecycleGates.ts
 *
 * Native lifecycle transition gates (DEV-362):
 *  - T0 (draft|ideas -> doing): Gate R1 (non-empty ACs, resolved deps) + automatic claimed_by stamp
 *  - T1 (doing -> review): 100% ACs checked + resolved deps
 *  - T2 (review -> ready): anti-self-certification (actorId !== claimed_by), diff anti-slop, auto-sync BACKLOG.md
 *  - T_unblock (blocked -> doing|draft): resolved deps + automatic blocked_reason cleanup
 */

import fs from 'node:fs';
import path from 'node:path';
import { normalizeStatus } from '../../../scripts/backlogMdParser.ts';
import { checkDiffAntiSlop } from '@gripm/playbook/scripts/lib/anti-slop.mjs';
import type { TaskMutationOptions } from './gatekeeperSecurity.ts';

export type LifecycleTransitionCode = 'T0' | 'T1' | 'T2' | 'T_unblock';

export interface LifecycleGateResult {
  transition?: LifecycleTransitionCode;
  bypassed: boolean;
  bypassReason?: 'force' | 'manual-override';
  stampedClaimedBy?: string;
  clearedBlockedReason?: boolean;
  shouldAutoSyncBacklog?: boolean;
}

export interface UnresolvedDependency {
  id: string;
  status: string;
}

const RESOLVED_DEP_STATUSES = new Set(['ready', 'done']);

/**
 * Reads .gripm/config.json safely from a repository root.
 */
export function readGripmConfig(repoPath?: string): Record<string, any> | null {
  if (!repoPath) return null;
  try {
    const configPath = path.join(repoPath, '.gripm', 'config.json');
    if (!fs.existsSync(configPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Returns true when .gripm/config.json explicitly sets "automation": "manual-override".
 */
export function isManualOverrideAutomation(repoPath?: string): boolean {
  const cfg = readGripmConfig(repoPath);
  return cfg?.automation === 'manual-override';
}

/**
 * Resolves an optional verification command configured in .gripm/config.json.
 */
export function getConfiguredVerifyCommand(repoPath?: string): string | undefined {
  const cfg = readGripmConfig(repoPath);
  const cmd = cfg?.verification?.command || cfg?.guardrails?.verifyCommand;
  return typeof cmd === 'string' && cmd.trim() ? cmd.trim() : undefined;
}

/**
 * Checks whether all dependencies declared on `task` (dependencies + blockedBy) are in ready or done.
 */
export function findUnresolvedDependencies(task: any, allTasks: any[] = []): UnresolvedDependency[] {
  const rawDeps: string[] = [];
  if (Array.isArray(task?.dependencies)) {
    for (const d of task.dependencies) {
      if (typeof d === 'string' && d.trim()) rawDeps.push(d.trim());
    }
  }
  if (Array.isArray(task?.blockedBy)) {
    for (const d of task.blockedBy) {
      if (typeof d === 'string' && d.trim()) rawDeps.push(d.trim());
    }
  }

  if (rawDeps.length === 0) return [];

  const uniqueDeps = Array.from(new Set(rawDeps.map(d => d.toUpperCase())));
  const statusById = new Map<string, string>();
  for (const t of allTasks) {
    const idKey = String(t?.code || t?.id || '').trim().toUpperCase();
    if (idKey) {
      statusById.set(idKey, normalizeStatus(t.status));
    }
  }

  const unresolved: UnresolvedDependency[] = [];
  for (const depId of uniqueDeps) {
    const depStatus = statusById.get(depId);
    if (!depStatus || !RESOLVED_DEP_STATUSES.has(depStatus)) {
      unresolved.push({ id: depId, status: depStatus || 'missing' });
    }
  }
  return unresolved;
}

function formatUnresolvedDeps(deps: UnresolvedDependency[]): string {
  return deps.map(d => ` - ${d.id} (status: ${d.status})`).join('\n');
}

function getTaskAcs(task: any): Array<{ index: number; text: string; checked: boolean }> {
  const list = task?.acceptanceCriteriaList || task?.acceptanceCriteria || [];
  return Array.isArray(list) ? list : [];
}

function resolveTransitionCode(prev: string, next: string): LifecycleTransitionCode | undefined {
  if (prev === next) return undefined;
  if ((prev === 'draft' || prev === 'ideas') && next === 'doing') return 'T0';
  if (prev === 'doing' && next === 'review') return 'T1';
  if (prev === 'review' && next === 'ready') return 'T2';
  if (prev === 'blocked' && (next === 'doing' || next === 'draft')) return 'T_unblock';
  return undefined;
}

export function validateLifecycleTransition(params: {
  task: any;
  previousStatus: string;
  targetStatus: string;
  previousClaimedBy?: string;
  allTasks?: any[];
  options?: TaskMutationOptions;
  repoPath?: string;
}): LifecycleGateResult {
  const { task, options, repoPath } = params;
  const prev = normalizeStatus(params.previousStatus || 'draft');
  const next = normalizeStatus(params.targetStatus || prev);
  const transition = resolveTransitionCode(prev, next);

  const manualOverride = isManualOverrideAutomation(repoPath);
  const isBypass = Boolean(options?.force || manualOverride);
  const bypassReason: 'force' | 'manual-override' | undefined = options?.force
    ? 'force'
    : (manualOverride ? 'manual-override' : undefined);

  if (!transition) {
    return { bypassed: isBypass, bypassReason };
  }

  const taskId = task?.code || task?.id || 'unknown';
  const actorId = typeof options?.actorId === 'string' && options.actorId.trim()
    ? options.actorId.trim()
    : undefined;
  const existingClaimedBy = (
    params.previousClaimedBy ||
    task?.claimedBy ||
    task?.rawExtraFrontmatter?.claimed_by ||
    ''
  ).trim() || undefined;

  const result: LifecycleGateResult = {
    transition,
    bypassed: isBypass,
    bypassReason
  };

  // Side effects that apply even when bypassed (for state cleanliness)
  if (transition === 'T0') {
    result.stampedClaimedBy = actorId || existingClaimedBy || 'mcp:agent';
  }
  if (transition === 'T_unblock') {
    result.clearedBlockedReason = true;
    if (next === 'doing') {
      result.stampedClaimedBy = actorId || existingClaimedBy || 'mcp:agent';
    }
  }
  if (transition === 'T2') {
    result.shouldAutoSyncBacklog = true;
  }

  if (isBypass) {
    return result;
  }

  const acs = getTaskAcs(task);

  // T0: draft|ideas -> doing (Gate R1: non-empty ACs + resolved dependencies)
  if (transition === 'T0') {
    if (acs.length === 0) {
      throw new Error(
        `[MCP Gatekeeper] Transition rejected (T0 / Gate R1): Cannot move task '${taskId}' from '${prev}' to 'doing' because it has no Acceptance Criteria.\n\n` +
        `Corrective action: Define at least one testable Acceptance Criterion before starting work, or pass 'force: true' if explicitly authorized by the Product Owner.`
      );
    }
    const unresolved = findUnresolvedDependencies(task, params.allTasks);
    if (unresolved.length > 0) {
      throw new Error(
        `[MCP Gatekeeper] Transition rejected (T0 / Gate R1): Cannot move task '${taskId}' to 'doing' because ${unresolved.length} dependency(ies) are not resolved (must be 'ready' or 'done'):\n` +
        `${formatUnresolvedDeps(unresolved)}\n\n` +
        `Corrective action: Complete blocking dependencies first, or pass 'force: true' if explicitly authorized by the Product Owner.`
      );
    }
    return result;
  }

  // T1: doing -> review (100% ACs checked + resolved dependencies)
  if (transition === 'T1') {
    const unchecked = acs.filter(ac => !ac.checked);
    if (unchecked.length > 0) {
      const uncheckedList = unchecked.map(ac => ` - [ ] #${ac.index} ${ac.text}`).join('\n');
      throw new Error(
        `[MCP Gatekeeper] Transition rejected (T1): Cannot move task '${taskId}' from 'doing' to 'review' because it has ${unchecked.length} uncompleted acceptance criteria:\n` +
        `${uncheckedList}\n\n` +
        `Corrective action: Complete and check (- [x]) every pending criterion before submitting to review.`
      );
    }
    const unresolved = findUnresolvedDependencies(task, params.allTasks);
    if (unresolved.length > 0) {
      throw new Error(
        `[MCP Gatekeeper] Transition rejected (T1): Cannot move task '${taskId}' from 'doing' to 'review' because ${unresolved.length} dependency(ies) are not resolved:\n` +
        `${formatUnresolvedDeps(unresolved)}\n\n` +
        `Corrective action: Ensure all declared dependencies are in 'ready' or 'done' before submitting to review.`
      );
    }
    return result;
  }

  // T2: review -> ready (anti-self-certification + anti-slop diff check)
  if (transition === 'T2') {
    if (existingClaimedBy) {
      if (!actorId) {
        throw new Error(
          `[MCP Gatekeeper] Transition rejected (T2 / Anti-Self-Certification): Task '${taskId}' is claimed by '${existingClaimedBy}' and requires a distinct 'actorId' to certify to 'ready'.\n\n` +
          `Corrective action: Certify from an isolated QA actor passing 'actorId' different from '${existingClaimedBy}', or pass 'force: true' if explicitly authorized by the Product Owner.`
        );
      }
      if (actorId.toLowerCase() === existingClaimedBy.toLowerCase()) {
        throw new Error(
          `[MCP Gatekeeper] Transition rejected (T2 / Anti-Self-Certification): Actor '${actorId}' cannot self-certify task '${taskId}' claimed by '${existingClaimedBy}'.\n\n` +
          `Corrective action: Hand off QA certification to an independent clean-context QA actor with a distinct 'actorId'.`
        );
      }
    }

    if (repoPath) {
      const slopRes = checkDiffAntiSlop(repoPath);
      if (!slopRes.passed && slopRes.failures.length > 0) {
        throw new Error(
          `[MCP Gatekeeper] Transition rejected (T2 / Anti-Slop): Cannot certify task '${taskId}' to 'ready' due to anti-slop violations in git diff:\n` +
          `${slopRes.failures.map(f => ` - ${f}`).join('\n')}\n\n` +
          `Corrective action: Remove chained type casts (SLOP-001) from production code and retry certification.`
        );
      }
    }

    return result;
  }

  // T_unblock: blocked -> doing|draft (resolved dependencies + clean blocked_reason)
  if (transition === 'T_unblock') {
    const unresolved = findUnresolvedDependencies(task, params.allTasks);
    if (unresolved.length > 0) {
      throw new Error(
        `[MCP Gatekeeper] Transition rejected (T_unblock): Cannot unblock task '${taskId}' to '${next}' because ${unresolved.length} dependency(ies) are still unresolved:\n` +
        `${formatUnresolvedDeps(unresolved)}\n\n` +
        `Corrective action: Wait until all blocking dependencies reach 'ready' or 'done', or pass 'force: true' if explicitly authorized by the Product Owner.`
      );
    }
    if (next === 'doing' && acs.length === 0) {
      throw new Error(
        `[MCP Gatekeeper] Transition rejected (T_unblock / Gate R1): Cannot unblock task '${taskId}' directly to 'doing' because it has no Acceptance Criteria.\n\n` +
        `Corrective action: Define testable Acceptance Criteria or unblock to 'draft' first.`
      );
    }
    return result;
  }

  return result;
}
