/**
 * src/types/githubBridge.ts
 *
 * Shared types for the lightweight local-first GitHub bridge (DEV-405):
 * - Transport status (gh CLI -> GITHUB_TOKEN -> offline)
 * - Import GitHub Issue to local draft task
 * - Format and publish verifiable PR evidence summary
 */

import type { BacklogItem } from '../types';

export type GithubTransportMode = 'gh' | 'token' | 'offline';

export interface GithubBridgeStatus {
  transport: GithubTransportMode;
  canImport: boolean;
  canPublish: boolean;
  ghAvailable: boolean;
  ghAuthenticated: boolean;
  hasEnvToken: boolean;
  detectedRepo: string | null;
}

export interface GithubIssueMetadata {
  owner: string;
  repo: string;
  number: number;
  title: string;
  body: string;
  url: string;
  state: string;
  labels: string[];
  author: string | null;
}

export interface ImportGithubIssueResult {
  ok: true;
  task: BacklogItem;
  issue: GithubIssueMetadata;
  transport: GithubTransportMode;
}

export interface PrEvidenceSummaryPayload {
  taskId: string;
  markdown: string;
  generatedAt: string;
  transport: GithubTransportMode;
  canPublish: boolean;
  detectedRepo: string | null;
}

export interface PublishPrCommentResult {
  ok: true;
  taskId: string;
  prNumber: number;
  repo: string;
  commentUrl: string | null;
  transport: GithubTransportMode;
  markdown: string;
}
