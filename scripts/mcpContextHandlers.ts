/**
 * scripts/mcpContextHandlers.ts
 *
 * Phase 3 MCP tool handler for Living Product Context (DEV-404):
 * Exposes DOMAIN.md, business invariants/rules, and ADRs to AI agents before editing code.
 */

import path from 'node:path';
import { getProductContext } from '../server/services/productContextService.ts';
import { type RegistryData, resolveTargetProject } from './mcpWorkspaceResolver.ts';

const MCP_CONTEXT_TOOL_NAMES = new Set([
  'gripm_get_product_context'
]);

export function isMcpContextTool(name: string): boolean {
  return MCP_CONTEXT_TOOL_NAMES.has(name);
}

export async function handleMcpContextToolCall(
  name: string,
  args: any,
  registry: RegistryData
): Promise<any> {
  if (name === 'gripm_get_product_context') {
    const targetProject = resolveTargetProject(registry, args);
    const repoPath = args?.repoPath
      ? path.resolve(args.repoPath)
      : (targetProject?.repoPath ? path.resolve(targetProject.repoPath) : path.resolve(process.cwd()));

    const section =
      args?.section === 'domain' || args?.section === 'invariants' || args?.section === 'adrs'
        ? args.section
        : 'all';
    const query = typeof args?.query === 'string' ? args.query : undefined;
    const includeContent = args?.includeContent !== false;

    return getProductContext(repoPath, {
      section,
      query,
      includeContent,
      projectName: targetProject?.name
    });
  }

  throw new Error(`Unknown context tool: ${name}`);
}
