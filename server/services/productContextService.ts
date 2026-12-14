/**
 * server/services/productContextService.ts
 *
 * Living Product Context service (DEV-404):
 * Discovers and reads DOMAIN.md, business invariants/rules (.agents/rules/*.md),
 * and ADRs (docs/adr/*.md, backlog/decisions/*.md) with strict path containment
 * and safe DOMAIN.md scaffolding.
 */

import fs from 'node:fs';
import path from 'node:path';
import { atomicWriteFileSync } from './atomicWrite.ts';
import type {
  ProductContextDocument,
  ProductContextKind,
  ProductContextPayload,
  ScaffoldDomainResult
} from '../../src/types/productContext.ts';

const MAX_DOC_BYTES = 128 * 1024;
const IGNORED_ADR_BASENAMES = new Set(['readme.md', '0000-plantilla.md', '0000-template.md', 'template.md']);

export class ProductContextError extends Error {
  public readonly statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ProductContextError';
    this.statusCode = statusCode;
  }
}

export interface ProductContextQueryOptions {
  section?: 'all' | 'domain' | 'invariants' | 'adrs';
  query?: string;
  includeContent?: boolean;
  projectName?: string;
}

function assertContainedPath(repoRoot: string, targetPath: string): string {
  const resolvedRoot = path.resolve(repoRoot);
  const resolvedTarget = path.resolve(targetPath);
  const rel = path.relative(resolvedRoot, resolvedTarget);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new ProductContextError('Resolved product context path escapes repository root.', 400);
  }
  return resolvedTarget;
}

function isSafeContainedFile(repoRoot: string, targetPath: string): boolean {
  try {
    const resolvedRoot = fs.realpathSync(path.resolve(repoRoot));
    const resolvedTarget = fs.realpathSync(path.resolve(targetPath));
    const rel = path.relative(resolvedRoot, resolvedTarget);
    if (rel.startsWith('..') || path.isAbsolute(rel)) return false;
    const stat = fs.statSync(resolvedTarget);
    return stat.isFile();
  } catch {
    return false;
  }
}

function extractTitle(content: string, fallbackName: string): string {
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    const match = /^#\s+(.+?)\s*$/.exec(line.trim());
    if (match) return match[1].trim();
  }
  return fallbackName.replace(/\.md$/i, '');
}

function extractHeadings(content: string): string[] {
  const headings: string[] = [];
  const lines = content.split(/\r?\n/);
  let inCodeBlock = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;
    const match = /^#{2,3}\s+(.+?)\s*$/.exec(trimmed);
    if (match) {
      headings.push(match[1].trim());
      if (headings.length >= 24) break;
    }
  }
  return headings;
}

function extractSummary(content: string): string {
  const lines = content.split(/\r?\n/);
  let inFrontmatter = false;
  let inCodeBlock = false;
  const paragraphLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (i === 0 && trimmed === '---') {
      inFrontmatter = true;
      continue;
    }
    if (inFrontmatter) {
      if (trimmed === '---') inFrontmatter = false;
      continue;
    }
    if (trimmed.startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;
    if (!trimmed) {
      if (paragraphLines.length > 0) break;
      continue;
    }
    if (
      trimmed.startsWith('#') ||
      trimmed.startsWith('---') ||
      trimmed.startsWith('|') ||
      trimmed.startsWith('<!--')
    ) {
      if (paragraphLines.length > 0) break;
      continue;
    }
    paragraphLines.push(trimmed.replace(/^>\s*/, ''));
    if (paragraphLines.join(' ').length >= 220) break;
  }

  const summary = paragraphLines.join(' ').trim();
  return summary.length > 240 ? `${summary.slice(0, 237)}...` : summary;
}

function extractAdrStatus(content: string): string | undefined {
  const match = /^\s*(?:\*\*)?(?:status|estado)(?:\*\*)?\s*:\s*(?:\*\*)?([^\r\n*]+?)(?:\*\*)?\s*$/im.exec(content);
  if (match) return match[1].trim();
  const headingMatch = /^##\s+(?:Status|Estado)\s*$\r?\n+([^\r\n#]+)/im.exec(content);
  if (headingMatch) return headingMatch[1].trim();
  return undefined;
}

function readContextDoc(
  repoRoot: string,
  absPath: string,
  kind: ProductContextKind,
  includeContent: boolean
): ProductContextDocument | null {
  if (!isSafeContainedFile(repoRoot, absPath)) return null;
  const stat = fs.statSync(absPath);
  const rawBuffer = fs.readFileSync(absPath);
  const truncated = rawBuffer.byteLength > MAX_DOC_BYTES;
  const content = (truncated ? rawBuffer.subarray(0, MAX_DOC_BYTES) : rawBuffer).toString('utf8');
  const relativePath = path.relative(path.resolve(repoRoot), path.resolve(absPath)).replace(/\\/g, '/');
  const baseName = path.basename(absPath);
  const lineCount = content.length === 0 ? 0 : content.split(/\r?\n/).length;

  return {
    id: `${kind}:${relativePath}`,
    kind,
    title: extractTitle(content, baseName),
    relativePath,
    summary: extractSummary(content),
    headings: extractHeadings(content),
    ...(kind === 'adr' ? { status: extractAdrStatus(content) } : {}),
    lineCount,
    updatedAt: stat.mtime.toISOString(),
    truncated,
    ...(includeContent ? { content } : {})
  };
}

function listMarkdownFiles(repoRoot: string, relativeDir: string, ignoreSet?: Set<string>): string[] {
  const dirPath = assertContainedPath(repoRoot, path.join(repoRoot, relativeDir));
  if (!fs.existsSync(dirPath)) return [];
  try {
    if (!fs.statSync(dirPath).isDirectory()) return [];
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    return entries
      .filter((entry) => {
        if (!entry.isFile() && !entry.isSymbolicLink()) return false;
        if (!entry.name.toLowerCase().endsWith('.md')) return false;
        if (ignoreSet && ignoreSet.has(entry.name.toLowerCase())) return false;
        return true;
      })
      .map((entry) => path.join(dirPath, entry.name))
      .sort((a, b) => path.basename(a).localeCompare(path.basename(b)));
  } catch {
    return [];
  }
}

function matchesQuery(doc: ProductContextDocument, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  if (doc.title.toLowerCase().includes(normalizedQuery)) return true;
  if (doc.relativePath.toLowerCase().includes(normalizedQuery)) return true;
  if (doc.summary.toLowerCase().includes(normalizedQuery)) return true;
  if (doc.headings.some((h) => h.toLowerCase().includes(normalizedQuery))) return true;
  if (doc.content && doc.content.toLowerCase().includes(normalizedQuery)) return true;
  return false;
}

export function getProductContext(
  repoPath: string,
  options: ProductContextQueryOptions = {}
): ProductContextPayload {
  const resolvedRoot = path.resolve(repoPath);
  const section = options.section || 'all';
  const includeContent = options.includeContent !== false;
  const normalizedQuery = (options.query || '').trim().toLowerCase();
  const projectName = (options.projectName || path.basename(resolvedRoot) || 'Project').trim();

  // 1. DOMAIN.md (root preferred, docs/DOMAIN.md fallback)
  let domainDoc: ProductContextDocument | null = null;
  if (section === 'all' || section === 'domain') {
    const domainCandidates = [
      path.join(resolvedRoot, 'DOMAIN.md'),
      path.join(resolvedRoot, 'docs', 'DOMAIN.md')
    ];
    for (const candidate of domainCandidates) {
      if (fs.existsSync(candidate)) {
        const parsed = readContextDoc(resolvedRoot, candidate, 'domain', includeContent);
        if (parsed && matchesQuery(parsed, normalizedQuery)) {
          domainDoc = parsed;
        }
        break;
      }
    }
  }

  // 2. Business invariants & rules (.agents/rules/*.md + optional INVARIANTS.md)
  const invariants: ProductContextDocument[] = [];
  if (section === 'all' || section === 'invariants') {
    const invariantCandidates = [
      path.join(resolvedRoot, 'INVARIANTS.md'),
      path.join(resolvedRoot, 'docs', 'INVARIANTS.md'),
      ...listMarkdownFiles(resolvedRoot, path.join('.agents', 'rules'))
    ];
    const seen = new Set<string>();
    for (const filePath of invariantCandidates) {
      if (!fs.existsSync(filePath)) continue;
      const key = path.resolve(filePath);
      if (seen.has(key)) continue;
      seen.add(key);
      const doc = readContextDoc(resolvedRoot, filePath, 'invariant', includeContent);
      if (doc && matchesQuery(doc, normalizedQuery)) {
        invariants.push(doc);
      }
    }
  }

  // 3. ADRs (docs/adr/*.md + backlog/decisions/*.md)
  const adrs: ProductContextDocument[] = [];
  if (section === 'all' || section === 'adrs') {
    const adrCandidates = [
      ...listMarkdownFiles(resolvedRoot, path.join('docs', 'adr'), IGNORED_ADR_BASENAMES),
      ...listMarkdownFiles(resolvedRoot, path.join('backlog', 'decisions'), IGNORED_ADR_BASENAMES)
    ];
    const seen = new Set<string>();
    for (const filePath of adrCandidates) {
      const key = path.resolve(filePath);
      if (seen.has(key)) continue;
      seen.add(key);
      const doc = readContextDoc(resolvedRoot, filePath, 'adr', includeContent);
      if (doc && matchesQuery(doc, normalizedQuery)) {
        adrs.push(doc);
      }
    }
  }

  const total = (domainDoc ? 1 : 0) + invariants.length + adrs.length;

  return {
    repoPath: resolvedRoot,
    projectName,
    domain: domainDoc,
    invariants,
    adrs,
    counts: {
      hasDomain: Boolean(domainDoc),
      invariants: invariants.length,
      adrs: adrs.length,
      total
    },
    collectedAt: new Date().toISOString()
  };
}

export function buildDomainMdTemplate(projectName: string): string {
  const safeName = (projectName || 'Project').trim();
  return [
    `# Domain Glossary - ${safeName}`,
    '',
    'Canonical business vocabulary, core entities, and non-negotiable invariants for humans and AI agents.',
    'Consult this document before naming new modules, API endpoints, database fields, or UI copy.',
    '',
    '## Core Concepts',
    '',
    '| Term | Canonical Meaning | Avoid / Synonyms |',
    '| :--- | :--- | :--- |',
    '| **Task** | Unit of work tracked in `backlog/tasks/` from `draft` to `done`. | Ticket, story (unless explicitly adopted) |',
    '| **Ready** | Verified deliverable certified by QA; waiting for release packaging. | Done, deployed |',
    '| **Done** | Verified deliverable physically deployed in production. | Merged, finished |',
    '',
    '## Critical User Flows',
    '',
    '1. **Flow 1:** Describe the primary happy path and its observable outcome.',
    '2. **Flow 2:** Describe the main recovery or edge-case path.',
    '',
    '## Business Invariants',
    '',
    '- **INV-01:** State an invariant that must never be violated across code or UI.',
    '- **INV-02:** State authorization, state-transition, or data-integrity boundaries.',
    ''
  ].join('\n');
}

export function scaffoldDomainMd(repoPath: string, projectName?: string): ScaffoldDomainResult {
  const resolvedRoot = path.resolve(repoPath);
  if (!fs.existsSync(resolvedRoot) || !fs.statSync(resolvedRoot).isDirectory()) {
    throw new ProductContextError(`Repository path does not exist: ${resolvedRoot}`, 404);
  }
  const targetPath = assertContainedPath(resolvedRoot, path.join(resolvedRoot, 'DOMAIN.md'));
  if (fs.existsSync(targetPath)) {
    throw new ProductContextError('DOMAIN.md already exists in this repository.', 409);
  }

  const resolvedName = (projectName || path.basename(resolvedRoot) || 'Project').trim();
  const content = buildDomainMdTemplate(resolvedName);
  atomicWriteFileSync(targetPath, content);

  const document = readContextDoc(resolvedRoot, targetPath, 'domain', true);
  if (!document) {
    throw new ProductContextError('Failed to read newly created DOMAIN.md.', 500);
  }

  return {
    ok: true,
    createdPath: targetPath,
    relativePath: 'DOMAIN.md',
    document
  };
}
