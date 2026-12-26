/**
 * scripts/backlogMdSections.ts
 *
 * Section markers, code fence parsers, YAML scalar/list helpers, and review feedback
 * serializers/parsers for the Backlog.md format.
 */

import type { CodeFenceRange, ParsedReviewDecision, ParsedReviewFeedbackEntry } from './backlogMdTypes.ts';

export * from './backlogMdTypes.ts';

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
