/**
 * scripts/mcpSchemasAppAndBridge.ts
 *
 * Embedded Mini-Board MCP App tool definitions, product context reader,
 * and GitHub bridge tool definitions.
 */

import { type McpToolDefinition, REPO_PATH_PROP } from './mcpSchemasTask.ts';

export const APP_AND_BRIDGE_TOOLS: McpToolDefinition[] = [
  {
    name: 'gripm_open_board',
    title: 'Gripm Board',
    description: 'Opens the embedded Gripm Mini-Board UI in the Antigravity side pane or sidebar. Accepts empty {} arguments.',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Optional Project ID.' },
        status: {
          type: 'string',
          description: 'Optional initial status filter (e.g. "doing", "review", "draft").'
        }
      }
    },
    _meta: {
      ui: {
        resourceUri: 'ui://gripm/board.html'
      },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'Gripm Board' },
          { type: 'global', title: 'Gripm Board' }
        ]
      }
    }
  },
  {
    name: 'gripm_app_list_tasks',
    description: 'App-only tool to fetch compact task list and stats for the embedded Gripm Mini-Board.',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Optional Project ID.' },
        openOnly: { type: 'boolean', description: 'If true, returns only open tasks.' },
        status: { type: 'string', description: 'Optional status filter.' },
        priority: { type: 'string', description: 'Optional priority filter.' },
        search: { type: 'string', description: 'Optional search term.' }
      }
    },
    _meta: {
      ui: {
        visibility: ['app']
      }
    }
  },
  {
    name: 'gripm_app_get_task',
    description: 'App-only tool to fetch full task detail and acceptance criteria for the embedded Gripm Mini-Board.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Task ID or code.' },
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Optional Project ID.' }
      },
      required: ['taskId']
    },
    _meta: {
      ui: {
        visibility: ['app']
      }
    }
  },
  {
    name: 'gripm_app_update_task',
    description: 'App-only tool to eagerly persist status or acceptance criterion toggles from the embedded Gripm Mini-Board.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Task ID or code.' },
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Optional Project ID.' },
        status: {
          type: 'string',
          enum: ['draft', 'doing', 'review', 'ready', 'done', 'dismissed', 'cancelled', 'ideas'],
          description: 'New task status.'
        },
        priority: {
          type: 'string',
          enum: ['urgent', 'high', 'medium', 'low'],
          description: 'New task priority.'
        },
        toggleAcIndex: {
          type: 'number',
          description: '1-indexed acceptance criterion to toggle.'
        }
      },
      required: ['taskId']
    },
    _meta: {
      ui: {
        visibility: ['app']
      }
    }
  },
  {
    name: 'gripm_app_get_evidence',
    description: 'App-only tool to fetch compact verifiable evidence (git diff stats, claimed_by, latest gates) for the embedded Gripm Mini-Board.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Task ID or code.' },
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Optional Project ID.' }
      },
      required: ['taskId']
    },
    _meta: {
      ui: {
        visibility: ['app']
      }
    }
  },
  {
    name: 'gripm_app_review_task',
    description: 'App-only tool to submit Approve (review -> ready) or Request Changes (review -> doing) with structured feedback from the embedded Gripm Mini-Board.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Task ID or code.' },
        decision: {
          type: 'string',
          enum: ['approve', 'request_changes'],
          description: 'Review decision.'
        },
        comment: { type: 'string', description: 'Review feedback comment (required for request_changes).' },
        reviewer: { type: 'string', description: 'Optional reviewer name or role.' },
        failedAcIndices: {
          type: 'array',
          items: { type: 'number' },
          description: 'Optional 1-indexed AC numbers requiring rework.'
        },
        force: { type: 'boolean', description: 'Optional Gatekeeper override.' },
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Optional Project ID.' }
      },
      required: ['taskId', 'decision']
    },
    _meta: {
      ui: {
        visibility: ['app']
      }
    }
  },
  {
    name: 'gripm_get_product_context',
    description: 'Reads living product context from the repository (DOMAIN.md glossary, .agents/rules/*.md business invariants, and docs/adr/*.md ADRs) so AI agents align with domain vocabulary and invariants before editing code.',
    inputSchema: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: ['all', 'domain', 'invariants', 'adrs'],
          description: 'Optional filter for which context section to return (default: all).'
        },
        query: {
          type: 'string',
          description: 'Optional case-insensitive keyword filter across titles, paths, headings, and content.'
        },
        includeContent: {
          type: 'boolean',
          description: 'Include full Markdown content (default: true). Set false for compact metadata summaries.'
        },
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Optional Project ID.' }
      }
    }
  },
  {
    name: 'gripm_import_github_issue',
    description: 'Imports a GitHub Issue as an independent local draft task (100% local-first, zero bidirectional state sync). Uses local gh CLI first, falling back to GITHUB_TOKEN.',
    inputSchema: {
      type: 'object',
      properties: {
        issueRef: {
          type: 'string',
          description: 'GitHub Issue URL (https://github.com/owner/repo/issues/123), owner/repo#123, or #123.'
        },
        repo: {
          type: 'string',
          description: 'Optional owner/repo fallback when passing only #number.'
        },
        priority: {
          type: 'string',
          enum: ['low', 'medium', 'high'],
          description: 'Optional initial task priority.'
        },
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Optional Project ID.' }
      },
      required: ['issueRef']
    }
  },
  {
    name: 'gripm_format_pr_evidence',
    description: 'Formats a verifiable Markdown PR evidence summary (ACs, cached gates, diff snapshot, claimed_by) for a task. Works 100% offline.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Task ID or code (e.g. DEV-405).' },
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Optional Project ID.' }
      },
      required: ['taskId']
    }
  },
  {
    name: 'gripm_publish_pr_evidence',
    description: 'Publishes a task verification evidence summary as a comment on a GitHub Pull Request using local gh CLI or GITHUB_TOKEN.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Task ID or code (e.g. DEV-405).' },
        prRef: {
          type: 'string',
          description: 'GitHub PR URL (https://github.com/owner/repo/pull/42), owner/repo#42, or #42.'
        },
        repo: {
          type: 'string',
          description: 'Optional owner/repo fallback when passing only #number.'
        },
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Optional Project ID.' }
      },
      required: ['taskId', 'prRef']
    }
  }
];
