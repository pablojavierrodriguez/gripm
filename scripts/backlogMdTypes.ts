/**
 * scripts/backlogMdTypes.ts
 *
 * Canonical types, AC check parsers, and status/priority/type normalizers
 * for the Backlog.md format.
 */

export type CanonicalStatus = 'draft' | 'doing' | 'review' | 'ready' | 'done' | 'dismissed' | 'cancelled' | 'ideas' | 'blocked';

export type AcCheckKind = 'script' | 'rule' | 'gate' | 'test';

export interface AcCheckSpec {
  kind: AcCheckKind;
  target: string;
  raw: string;
}

export interface ParsedAcceptanceCriteria {
  index: number;
  text: string;
  checked: boolean;
  check?: AcCheckSpec;
}

const AC_CHECK_TAG_RE = /\[check:\s*(script|rule|gate|test):([^\]]+)\]/i;

/**
 * Extracts an optional declarative `[check: <kind>:<target>]` tag from an AC line.
 * Pure parser: never executes anything (SEC-01). Plain ACs return `check: undefined`.
 */
export function parseAcCheckFromText(rawText: string): { text: string; check?: AcCheckSpec } {
  if (!rawText) return { text: '' };
  const match = rawText.match(AC_CHECK_TAG_RE);
  if (!match) {
    return { text: rawText.trim() };
  }
  const kind = match[1].toLowerCase() as AcCheckKind;
  const target = match[2].trim();
  const raw = match[0];
  if (!target) {
    return { text: rawText.trim() };
  }
  const before = rawText.slice(0, match.index ?? 0);
  const after = rawText.slice((match.index ?? 0) + raw.length);
  const cleanText = `${before} ${after}`.replace(/\s{2,}/g, ' ').trim();
  return {
    text: cleanText,
    check: { kind, target, raw }
  };
}

/**
 * Formats an optional declarative AC check into canonical `[check: <kind>:<target>]` syntax.
 */
export function formatAcCheckTag(check?: AcCheckSpec): string {
  if (!check || !check.kind || !check.target || !check.target.trim()) {
    return '';
  }
  const canonical = `[check: ${check.kind}:${check.target.trim()}]`;
  const raw = typeof check.raw === 'string' ? check.raw.trim() : '';
  if (raw && AC_CHECK_TAG_RE.test(raw)) {
    const parsed = raw.match(AC_CHECK_TAG_RE);
    if (parsed && parsed[1].toLowerCase() === check.kind && parsed[2].trim() === check.target.trim()) {
      return raw;
    }
  }
  return canonical;
}

export type ParsedReviewDecision = 'approve' | 'request_changes';

export interface ParsedReviewFeedbackEntry {
  id?: string;
  timestamp: string;
  decision: ParsedReviewDecision;
  comment: string;
  reviewer?: string;
  failedAcIndices?: number[];
}

export interface BacklogMdTask {
  id: string;
  title: string;
  status: CanonicalStatus;
  rawStatus?: string;
  type?: string;
  priority?: string;
  assignees?: string[];
  labels?: string[];
  dependencies?: string[];
  milestone?: string;
  sprint?: string;
  targetSprint?: string;
  parentId?: string;
  blocks?: string[];
  blockedBy?: string[];
  blockedReason?: string;
  dismissedReason?: string;
  relatedTo?: string[];
  sprints?: string[];
  releases?: string[];
  createdDate?: string;
  updatedDate?: string;
  description?: string;
  acceptanceCriteria?: ParsedAcceptanceCriteria[];
  implementationPlan?: string;
  implementationNotes?: string;
  finalSummary?: string;
  reviewFeedback?: ParsedReviewFeedbackEntry[];
  isDeleted?: boolean;
  deletedAt?: string;
  previousStatus?: string;
  module?: string;
  epic?: string;
  category?: string;
  impactedFile?: string;
  risk?: string;
  fix?: string;
  estimate?: string | number;
  startDate?: string;
  dueDate?: string;
  claimedBy?: string;
  rawExtraFrontmatter?: Record<string, any>;
}

export interface CodeFenceRange {
  start: number;
  end: number;
}

/**
 * Normaliza cualquier estado (legacy o comunidad) al estándar unificado:
 * 'draft' | 'doing' | 'review' | 'ready' | 'done' | 'dismissed' | 'cancelled' | 'ideas' | 'blocked'
 */
export function normalizeStatus(raw: string | undefined | null): CanonicalStatus {
  if (!raw) return 'draft';
  const clean = raw.trim().toLowerCase().replace(/[\s_-]+/g, '');

  switch (clean) {
    case 'ideas':
    case 'idea':
    case 'discovery':
      return 'ideas';

    case 'draft':
    case 'drafts':
    case 'backlog':
    case 'todo':
    case 'open':
      return 'draft';

    case 'doing':
    case 'inprogress':
    case 'wip':
    case 'inprog':
    case 'active':
    case 'started':
      return 'doing';

    case 'blocked':
    case 'impediment':
    case 'block':
    case 'hold':
    case 'onhold':
      return 'blocked';

    case 'review':
    case 'testing':
    case 'testingqa':
    case 'qa':
    case 'test':
    case 'inreview':
      return 'review';

    case 'ready':
    case 'finish':
    case 'readyfordeploy':
    case 'staged':
    case 'resolved':
      return 'ready';

    case 'done':
    case 'deployed':
    case 'closed':
    case 'completed':
    case 'shipped':
      return 'done';

    case 'dismissed':
    case 'cancelled':
    case 'canceled':
    case 'abandoned':
    case 'archived':
    case 'archive':
      return 'dismissed';

    default:
      return 'draft';
  }
}

/**
 * Convierte un estado canónico al formato legible para Backlog.md
 */
export function formatStatusForMd(status: CanonicalStatus | string): string {
  const norm = normalizeStatus(status);
  switch (norm) {
    case 'ideas':
      return 'ideas';
    case 'draft':
      return 'draft';
    case 'doing':
      return 'doing';
    case 'blocked':
      return 'blocked';
    case 'review':
      return 'review';
    case 'ready':
      return 'ready';
    case 'done':
      return 'done';
    case 'dismissed':
      return 'dismissed';
    default:
      return 'draft';
  }
}

/**
 * Normaliza prioridad hacia p0..p3
 */
export function normalizePriority(raw: string | undefined | null): 'p0' | 'p1' | 'p2' | 'p3' {
  if (!raw) return 'p2';
  const clean = raw.trim().toLowerCase();
  if (clean === 'p0' || clean === 'urgent' || clean === 'critical') return 'p0';
  if (clean === 'p1' || clean === 'high') return 'p1';
  if (clean === 'p2' || clean === 'medium' || clean === 'med') return 'p2';
  if (clean === 'p3' || clean === 'low') return 'p3';
  return 'p2';
}

/**
 * Formatea prioridad para Backlog.md frontmatter
 */
export function formatPriorityForMd(p: 'p0' | 'p1' | 'p2' | 'p3' | string): string {
  if (p === 'p0') return 'urgent';
  if (p === 'p1') return 'high';
  if (p === 'p2') return 'medium';
  if (p === 'p3') return 'low';
  return p || 'medium';
}

/**
 * Normaliza el tipo de tarea al vocabulario estándar de gripm
 * (bug, feature, tech_debt, ux, epic, initiative)
 */
export function normalizeType(raw: string | undefined | null): string {
  if (!raw) return 'feature';
  const clean = raw.trim().toLowerCase();
  if (clean === 'bugfix' || clean === 'defect' || clean === 'fix') return 'bug';
  return clean;
}
