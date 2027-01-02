/**
 * scripts/mcpSchemasSlim.ts
 *
 * Default slim MCP tool catalog (DEV-426): 6 high-level action-dispatched tools
 * that cut context overhead by ~80% while preserving full runtime backwards compatibility
 * with all 27 classic tools.
 */

import { type McpToolDefinition, REPO_PATH_PROP } from './mcpSchemasTask.ts';
import { APP_AND_BRIDGE_TOOLS } from './mcpSchemasAppAndBridge.ts';

const OPEN_BOARD_TOOL = APP_AND_BRIDGE_TOOLS.find(t => t.name === 'gripm_open_board');
if (!OPEN_BOARD_TOOL) {
  throw new Error('Missing canonical gripm_open_board definition in APP_AND_BRIDGE_TOOLS.');
}

export const SLIM_APP_ONLY_TOOLS: McpToolDefinition[] = APP_AND_BRIDGE_TOOLS.filter(
  (t) => Array.isArray((t as { _meta?: { ui?: { visibility?: unknown } } })._meta?.ui?.visibility)
    && ((t as { _meta?: { ui?: { visibility?: string[] } } })._meta?.ui?.visibility ?? []).includes('app')
);

export const SLIM_TOOL_NAMES = [
  'gripm_open_board',
  'gripm_task',
  'gripm_review',
  'gripm_context',
  'gripm_release',
  'gripm_retro'
] as const;

export const SLIM_TOOLS: McpToolDefinition[] = [
  OPEN_BOARD_TOOL,
  {
    name: 'gripm_task',
    description: 'Manage backlog tasks (action: list | next | get | create | update | bulk_update | archive).',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'next', 'get', 'create', 'update', 'bulk_update', 'archive'],
          description: 'Task operation to execute.'
        },
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Optional Project ID.' },
        taskId: { type: 'string', description: 'Task ID or code (for get, update).' },
        taskIds: { type: 'array', items: { type: 'string' }, description: 'Task IDs (for list, bulk_update).' },
        title: { type: 'string', description: 'Task title (for create, update).' },
        description: { type: 'string', description: 'Task description (for create, update).' },
        status: {
          type: 'string',
          enum: ['draft', 'doing', 'blocked', 'review', 'ready', 'done', 'dismissed', 'cancelled', 'ideas'],
          description: 'Task status filter or new status.'
        },
        priority: {
          type: 'string',
          enum: ['urgent', 'high', 'medium', 'low'],
          description: 'Task priority filter or new priority.'
        },
        type: { type: 'string', enum: ['feature', 'bug', 'tech_debt', 'ux'], description: 'Item type.' },
        sprint: { type: 'string', description: 'Sprint name.' },
        milestone: { type: 'string', description: 'Milestone or release version.' },
        search: { type: 'string', description: 'Search text (for list).' },
        prefix: { type: 'string', description: 'Task ID prefix filter (for list).' },
        openOnly: { type: 'boolean', description: 'Return only open tasks (for list).' },
        includeArchived: { type: 'boolean', description: 'Include archived tasks (for list).' },
        format: { type: 'string', enum: ['detailed', 'compact'], description: 'Output format (for list).' },
        limit: { type: 'number', description: 'Max tasks to return (for list, next).' },
        offset: { type: 'number', description: 'Pagination offset (for list).' },
        acceptanceCriteria: { type: 'array', items: { type: 'string' }, description: 'AC list (for create).' },
        implementationPlan: { type: 'string', description: 'Implementation plan (for create, update).' },
        estimate: { description: 'Story points or T-shirt size.' },
        toggleAcIndex: { type: 'number', description: '1-indexed AC to toggle (for update).' },
        checkAllAcs: { type: 'boolean', description: 'Check/uncheck all ACs (for update).' },
        verifyCommand: { type: 'string', description: 'Allowed verification command (for update).' },
        actorId: { type: 'string', description: 'Namespaced actor ID for claimed_by / anti-self-certification.' },
        force: { type: 'boolean', description: 'Bypass Gatekeeper checks (for update, bulk_update).' },
        filterPrefix: { type: 'string', description: 'Prefix filter (for bulk_update).' },
        filterStatus: { type: 'string', description: 'Current status filter (for bulk_update).' },
        updates: { type: 'object', description: 'Field updates object (for update, bulk_update).' },
        release: { type: 'string', description: 'Release version filter (for archive).' },
        includeDismissed: { type: 'boolean', description: 'Also archive dismissed tasks (for archive).' },
        dryRun: { type: 'boolean', description: 'Preview without mutating disk (for archive).' }
      },
      required: ['action']
    }
  },
  {
    name: 'gripm_review',
    description: 'Inspect evidence, run AC checks, submit review decisions, and bridge GitHub PRs/issues (action: evidence | check_ac | approve | request_changes | format_pr | publish_pr | import_github_issue).',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['evidence', 'check_ac', 'approve', 'request_changes', 'format_pr', 'publish_pr', 'import_github_issue'],
          description: 'Review or GitHub bridge action.'
        },
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Optional Project ID.' },
        taskId: { type: 'string', description: 'Task ID or code.' },
        acIndex: { type: 'number', description: '1-indexed AC number (for check_ac).' },
        autoCheck: { type: 'boolean', description: 'Auto-check AC on exitCode 0 (for check_ac).' },
        comment: { type: 'string', description: 'Review feedback comment (required for request_changes).' },
        reviewer: { type: 'string', description: 'Optional reviewer name or role.' },
        failedAcIndices: { type: 'array', items: { type: 'number' }, description: 'Failed 1-indexed AC numbers.' },
        force: { type: 'boolean', description: 'Optional Gatekeeper override (for approve).' },
        prRef: { type: 'string', description: 'GitHub PR URL, owner/repo#N, or #N (for publish_pr).' },
        issueRef: { type: 'string', description: 'GitHub Issue URL, owner/repo#N, or #N (for import_github_issue).' },
        repo: { type: 'string', description: 'Optional owner/repo fallback.' },
        priority: { type: 'string', enum: ['low', 'medium', 'high'], description: 'Initial priority (for import_github_issue).' }
      },
      required: ['action']
    }
  },
  {
    name: 'gripm_context',
    description: 'Read living domain context, repository code health, backlog stats, or registered projects (action: domain | health | stats | projects).',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['domain', 'health', 'stats', 'projects'],
          description: 'Context query to execute.'
        },
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Optional Project ID.' },
        section: { type: 'string', enum: ['all', 'domain', 'invariants', 'adrs'], description: 'Context section (for domain).' },
        query: { type: 'string', description: 'Keyword filter (for domain).' },
        includeContent: { type: 'boolean', description: 'Include full Markdown content (for domain).' },
        category: { type: 'string', enum: ['all', 'loc', 'quality', 'suppressions', 'tests', 'todos'], description: 'Health category (for health).' },
        limit: { type: 'number', description: 'Item limit (for health).' }
      },
      required: ['action']
    }
  },
  {
    name: 'gripm_release',
    description: 'Inspect releases, sync backlog integrity, or export BACKLOG.md (action: list | sync | export).',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'sync', 'export'],
          description: 'Release or backlog sync action.'
        },
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Optional Project ID.' },
        version: { type: 'string', description: 'Specific release version (for list).' },
        autoFix: { type: 'boolean', description: 'Auto-reconcile tasks (for sync, default: false).' }
      },
      required: ['action']
    }
  },
  {
    name: 'gripm_retro',
    description: 'List or create sprint retrospectives in backlog/retros/ (action: list | create).',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'create'],
          description: 'Retrospective action.'
        },
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Optional Project ID.' },
        sprintId: { type: 'string', description: 'Sprint ID (for create).' },
        sprintName: { type: 'string', description: 'Sprint name (for create).' },
        whatWentWell: { type: 'string', description: 'What went well (for create).' },
        whatWentWrong: { type: 'string', description: 'What went wrong (for create).' },
        whatToImprove: { type: 'string', description: 'What to improve (for create).' },
        actions: { type: 'array', items: { type: 'string' }, description: 'Action items (for create).' }
      },
      required: ['action']
    }
  }
];

/**
 * Runtime tools/list catalog for slim mode: the 6 model-visible tools plus
 * the 5 app-only UI tools (`_meta.ui.visibility: ['app']`) required by MCP App
 * hosts (e.g. Antigravity) so embedded Mini-Board tool calls pass host allowlists
 * without adding extra tools to the LLM prompt.
 */
export const SLIM_SERVER_TOOLS: McpToolDefinition[] = [
  ...SLIM_TOOLS,
  ...SLIM_APP_ONLY_TOOLS
];
