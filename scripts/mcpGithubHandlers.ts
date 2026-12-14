/**
 * scripts/mcpGithubHandlers.ts
 *
 * Phase 3 MCP tool handlers for the lightweight local-first GitHub bridge (DEV-405):
 *  - gripm_import_github_issue
 *  - gripm_format_pr_evidence
 *  - gripm_publish_pr_evidence
 */

import {
  getPrEvidenceSummary,
  importGithubIssueToTask,
  publishEvidenceToPr
} from '../server/services/githubBridgeService.ts';
import { type RegistryData, resolveTargetProject } from './mcpWorkspaceResolver.ts';

const MCP_GITHUB_TOOL_NAMES = new Set([
  'gripm_import_github_issue',
  'gripm_format_pr_evidence',
  'gripm_publish_pr_evidence'
]);

export function isMcpGithubTool(name: string): boolean {
  return MCP_GITHUB_TOOL_NAMES.has(name);
}

export async function handleMcpGithubToolCall(
  name: string,
  args: any,
  registry: RegistryData
): Promise<any> {
  const targetProject = resolveTargetProject(registry, args);
  if (!targetProject) {
    throw new Error('[MCP Validation] No target project resolved for GitHub bridge operation.');
  }

  if (name === 'gripm_import_github_issue') {
    const issueRef = typeof args?.issueRef === 'string' ? args.issueRef.trim() : '';
    if (!issueRef) {
      throw new Error("[MCP Validation] Missing required parameter 'issueRef'.");
    }
    return importGithubIssueToTask(targetProject as any, issueRef, {
      repoOverride: typeof args?.repo === 'string' ? args.repo : undefined,
      priority: args?.priority
    });
  }

  if (name === 'gripm_format_pr_evidence') {
    const taskId = typeof args?.taskId === 'string' ? args.taskId.trim() : '';
    if (!taskId) {
      throw new Error("[MCP Validation] Missing required parameter 'taskId'.");
    }
    return getPrEvidenceSummary(targetProject as any, taskId);
  }

  if (name === 'gripm_publish_pr_evidence') {
    const taskId = typeof args?.taskId === 'string' ? args.taskId.trim() : '';
    const prRef = typeof args?.prRef === 'string' ? args.prRef.trim() : '';
    if (!taskId) {
      throw new Error("[MCP Validation] Missing required parameter 'taskId'.");
    }
    if (!prRef) {
      throw new Error("[MCP Validation] Missing required parameter 'prRef'.");
    }
    return publishEvidenceToPr(targetProject as any, taskId, prRef, {
      repoOverride: typeof args?.repo === 'string' ? args.repo : undefined
    });
  }

  throw new Error(`Unknown GitHub bridge tool: ${name}`);
}
