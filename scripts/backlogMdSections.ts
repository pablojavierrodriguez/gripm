/**
 * scripts/backlogMdSections.ts
 *
 * Types, normalizers, section markers, code fence parsers, and YAML scalar helpers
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

/**
 * DEV-132: Escapa marcadores de sección literales que aparezcan dentro de texto libre del usuario.
 */
export function escapeSectionMarkers(text: string): string {
  if (!text) return text;
  return text.replace(/<!--\s*(\/?(?:AC|SECTION:[A-Za-z0-9_-]+):(BEGIN|END))\s*-->/gi, '<!\\-- $1 -->');
}

/**
 * DEV-132: Desescapa marcadores literales que fueron neutralizados durante la serialización.
 */
export function unescapeSectionMarkers(text: string): string {
  if (!text) return text;
  return text.replace(/<!\\--\s*(\/?(?:AC|SECTION:[A-Za-z0-9_-]+):(BEGIN|END))\s*-->/gi, '<!-- $1 -->');
}

/**
 * DEV-300: Identifica todos los rangos de caracteres [start, end] correspondientes a bloques
 * de código cercados (fenced code blocks con ``` o ~~~) según la especificación CommonMark.
 */
export function getCodeFenceRanges(text: string): CodeFenceRange[] {
  const ranges: CodeFenceRange[] = [];
  if (!text) return ranges;

  const lineRegex = /([^\r\n]*)(\r?\n|$)/g;
  let match: RegExpExecArray | null;

  let inFence = false;
  let fenceChar = '';
  let fenceLength = 0;
  let fenceStart = -1;

  while ((match = lineRegex.exec(text)) !== null) {
    const line = match[1];
    const lineStart = match.index;
    const lineEnd = match.index + match[0].length;

    if (match[0].length === 0 && lineStart >= text.length) {
      break;
    }

    if (!inFence) {
      const openMatch = line.match(/^[ ]{0,3}(`{3,}|~{3,})/);
      if (openMatch) {
        const char = openMatch[1][0];
        const restOfLine = line.slice(openMatch.index! + openMatch[0].length);
        if (char === '`' && restOfLine.includes('`')) {
          continue;
        }
        inFence = true;
        fenceChar = char;
        fenceLength = openMatch[1].length;
        fenceStart = lineStart;
      }
    } else {
      const closeMatch = line.match(/^[ ]{0,3}(`{3,}|~{3,})\s*$/);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLength) {
        ranges.push({ start: fenceStart, end: lineEnd });
        inFence = false;
        fenceChar = '';
        fenceLength = 0;
        fenceStart = -1;
      }
    }
  }

  if (inFence && fenceStart !== -1) {
    ranges.push({ start: fenceStart, end: text.length });
  }

  return ranges;
}

/**
 * DEV-300: Determina si un offset de caracteres se encuentra dentro de alguno de los rangos de bloques de código cercados.
 */
export function isOffsetInFence(offset: number, fenceRanges: CodeFenceRange[]): boolean {
  for (const range of fenceRanges) {
    if (offset >= range.start && offset < range.end) {
      return true;
    }
  }
  return false;
}

/**
 * DEV-300: Extrae el contenido delimitado por marcadores HTML (e.g. <!-- AC:BEGIN --> ... <!-- AC:END -->),
 * ignorando rigurosamente cualquier marcador ubicado dentro de bloques de código cercados.
 */
export function extractMarkerContent(text: string, beginMarkerName: string, endMarkerName: string): string | null {
  if (!text) return null;

  const fenceRanges = getCodeFenceRanges(text);
  const escapedBeginMarker = beginMarkerName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedEndMarker = endMarkerName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const beginRegex = new RegExp(`<!--\\s*${escapedBeginMarker}\\s*-->`, 'gi');
  const endRegex = new RegExp(`<!--\\s*${escapedEndMarker}\\s*-->`, 'gi');

  let beginMatch: RegExpExecArray | null = null;
  while ((beginMatch = beginRegex.exec(text)) !== null) {
    if (!isOffsetInFence(beginMatch.index, fenceRanges)) {
      break;
    }
  }

  if (!beginMatch) {
    return null;
  }

  const payloadStart = beginMatch.index + beginMatch[0].length;
  endRegex.lastIndex = payloadStart;

  let endMatch: RegExpExecArray | null = null;
  while ((endMatch = endRegex.exec(text)) !== null) {
    if (!isOffsetInFence(endMatch.index, fenceRanges)) {
      break;
    }
  }

  if (!endMatch) {
    return text.slice(payloadStart);
  }

  return text.slice(payloadStart, endMatch.index);
}

/**
 * DEV-132 / DEV-289 / DEV-300: Extrae el bloque de contenido delimitado bajo un encabezado H2 específico (## HeaderName)
 * hasta el siguiente encabezado H2 fuera de bloques de código cercados (``` o ~~~) o el fin del documento.
 */
export function extractSectionBlock(body: string, headerName: string): string {
  if (!body) return '';

  const fenceRanges = getCodeFenceRanges(body);
  const escapedHeader = headerName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const targetHeaderRegex = new RegExp(`^[ ]{0,3}##\\s+${escapedHeader}\\b[^\r\n]*`, 'i');

  const lineRegex = /([^\r\n]*)(\r?\n|$)/g;
  let match: RegExpExecArray | null;

  let sectionFound = false;
  let startIndex = -1;
  let endIndex = body.length;

  while ((match = lineRegex.exec(body)) !== null) {
    const line = match[1];
    const lineStart = match.index;
    const lineEnd = match.index + match[0].length;

    if (match[0].length === 0 && lineStart >= body.length) {
      break;
    }

    if (!isOffsetInFence(lineStart, fenceRanges)) {
      const isH2 = /^[ ]{0,3}##\s+[^\r\n]*/.test(line);
      if (isH2) {
        if (!sectionFound) {
          if (targetHeaderRegex.test(line)) {
            sectionFound = true;
            startIndex = lineEnd;
          }
        } else {
          endIndex = lineStart;
          break;
        }
      }
    }
  }

  if (!sectionFound || startIndex === -1) {
    return '';
  }

  return body.slice(startIndex, endIndex);
}

/**
 * DEV-300: Desescapa y desentrecomilla de forma simétrica y determinista un escalar YAML.
 */
export function unquoteYamlScalar(raw: string | undefined | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      const escapeMap: Record<string, string> = {
        '"': '"',
        '\\': '\\',
        n: '\n',
        r: '\r',
        t: '\t',
      };
      return trimmed
        .slice(1, -1)
        .replace(/\\(["\\nrt])/g, (_, ch: string) => escapeMap[ch] ?? ch);
    }
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  return trimmed;
}

export function cleanItem(val: string): string {
  return unquoteYamlScalar(val);
}

/**
 * DEV-289: Parsea listas inline entre corchetes respetando comillas y comas internas.
 */
export function parseInlineList(raw: string): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return [];

  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return parsed.map(item => String(item).trim()).filter(Boolean);
    }
  } catch {}

  const inner = trimmed.slice(1, -1).trim();
  if (!inner) return [];

  const items: string[] = [];
  let currentToken = '';
  let inQuote: null | '"' | "'" = null;
  let escaped = false;

  for (let i = 0; i < inner.length; i++) {
    const char = inner[i];

    if (escaped) {
      currentToken += char;
      escaped = false;
      continue;
    }

    if (char === '\\') {
      escaped = true;
      currentToken += char;
      continue;
    }

    if (inQuote) {
      currentToken += char;
      if (char === inQuote) {
        inQuote = null;
      }
    } else {
      if (char === '"' || char === "'") {
        inQuote = char;
        currentToken += char;
      } else if (char === ',') {
        const item = cleanItem(currentToken);
        if (item) items.push(item);
        currentToken = '';
      } else {
        currentToken += char;
      }
    }
  }

  const lastItem = cleanItem(currentToken);
  if (lastItem) items.push(lastItem);

  return items;
}

const REVIEW_FEEDBACK_LINE_RE =
  /^-\s+\[([^\]]+)\]\s+\*\*(APPROVED|CHANGES_REQUESTED)\*\*(?:\s+\(reviewer:\s*([^)]+)\))?(?:\s+\[ACs:\s*([^\]]+)\])?(?::\s*(.*))?$/;

export function formatReviewFeedbackEntry(entry: ParsedReviewFeedbackEntry): string {
  const ts = String(entry.timestamp || new Date().toISOString()).replace(/[\r\n\]]+/g, '').trim();
  const badge = entry.decision === 'approve' ? 'APPROVED' : 'CHANGES_REQUESTED';
  const parts: string[] = [`- [${ts}] **${badge}**`];

  if (entry.reviewer && entry.reviewer.trim()) {
    const cleanReviewer = escapeSectionMarkers(
      entry.reviewer.replace(/[\r\n()]+/g, ' ').replace(/\s+/g, ' ').trim()
    );
    if (cleanReviewer) {
      parts.push(`(reviewer: ${cleanReviewer})`);
    }
  }

  if (Array.isArray(entry.failedAcIndices) && entry.failedAcIndices.length > 0) {
    const normalized = Array.from(
      new Set(
        entry.failedAcIndices
          .map((n) => Number(n))
          .filter((n) => Number.isInteger(n) && n >= 1)
      )
    ).sort((a, b) => a - b);
    if (normalized.length > 0) {
      parts.push(`[ACs: ${normalized.map((n) => `#${n}`).join(', ')}]`);
    }
  }

  const cleanComment = typeof entry.comment === 'string'
    ? escapeSectionMarkers(entry.comment.replace(/\r?\n+/g, ' ').trim())
    : '';

  return cleanComment ? `${parts.join(' ')}: ${cleanComment}` : parts.join(' ');
}

export function parseReviewFeedbackText(text: string): ParsedReviewFeedbackEntry[] {
  if (!text) return [];
  const fenceRanges = getCodeFenceRanges(text);
  const lineRegex = /([^\r\n]*)(\r?\n|$)/g;
  const entries: ParsedReviewFeedbackEntry[] = [];
  let match: RegExpExecArray | null;

  while ((match = lineRegex.exec(text)) !== null) {
    const line = match[1];
    const lineStart = match.index;
    if (match[0].length === 0 && lineStart >= text.length) break;

    if (isOffsetInFence(lineStart, fenceRanges)) continue;
    const trimmed = line.trim();
    if (!trimmed) continue;

    const lineMatch = trimmed.match(REVIEW_FEEDBACK_LINE_RE);
    if (!lineMatch) continue;

    const timestamp = lineMatch[1].trim();
    const decision: ParsedReviewDecision = lineMatch[2] === 'APPROVED' ? 'approve' : 'request_changes';
    const reviewer = lineMatch[3] ? unescapeSectionMarkers(lineMatch[3].trim()) : undefined;
    const rawAcs = lineMatch[4];
    const failedAcIndices = rawAcs
      ? Array.from(
          new Set(
            rawAcs
              .split(',')
              .map((token) => parseInt(token.replace(/[^0-9]/g, ''), 10))
              .filter((n) => Number.isInteger(n) && n >= 1)
          )
        ).sort((a, b) => a - b)
      : undefined;
    const comment = lineMatch[5] !== undefined ? unescapeSectionMarkers(lineMatch[5].trim()) : '';

    const entry: ParsedReviewFeedbackEntry = {
      timestamp,
      decision,
      comment,
      ...(reviewer ? { reviewer } : {}),
      ...(failedAcIndices && failedAcIndices.length > 0 ? { failedAcIndices } : {})
    };
    entries.push(entry);
  }

  return entries;
}
