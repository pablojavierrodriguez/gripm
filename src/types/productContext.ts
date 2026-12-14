/**
 * src/types/productContext.ts
 *
 * Shared types for Living Product Context (DEV-404):
 * DOMAIN.md glossary, business invariants/rules, and ADRs.
 */

export type ProductContextKind = 'domain' | 'invariant' | 'adr';

export interface ProductContextDocument {
  id: string;
  kind: ProductContextKind;
  title: string;
  relativePath: string;
  summary: string;
  headings: string[];
  status?: string;
  lineCount: number;
  updatedAt: string;
  truncated: boolean;
  content?: string;
}

export interface ProductContextCounts {
  hasDomain: boolean;
  invariants: number;
  adrs: number;
  total: number;
}

export interface ProductContextPayload {
  repoPath: string;
  projectName: string;
  domain: ProductContextDocument | null;
  invariants: ProductContextDocument[];
  adrs: ProductContextDocument[];
  counts: ProductContextCounts;
  collectedAt: string;
}

export interface ScaffoldDomainResult {
  ok: true;
  createdPath: string;
  relativePath: string;
  document: ProductContextDocument;
}
