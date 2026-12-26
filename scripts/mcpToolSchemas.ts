/**
 * scripts/mcpToolSchemas.ts
 *
 * Canonical tool definitions and JSON schemas for the Gripm MCP server.
 */

import { type McpToolDefinition, TASK_AND_PROJECT_TOOLS } from './mcpSchemasTask.ts';
import { APP_AND_BRIDGE_TOOLS } from './mcpSchemasAppAndBridge.ts';

export type { McpToolDefinition };

export const CANONICAL_TOOLS: McpToolDefinition[] = [
  ...TASK_AND_PROJECT_TOOLS,
  ...APP_AND_BRIDGE_TOOLS
];
