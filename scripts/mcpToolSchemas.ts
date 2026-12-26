/**
 * scripts/mcpToolSchemas.ts
 *
 * Canonical tool definitions and JSON schemas for the Gripm MCP server.
 */

export interface McpToolDefinition {
  name: string;
  title?: string;
  description: string;
  inputSchema: {
    type: string;
    properties: Record<string, any>;
    required?: string[];
  };
  _meta?: Record<string, any>;
}

const REPO_PATH_PROP = {
  type: 'string',
  description: 'Optional repository root path for multi-workspace resolution (overrides projectId, MCP roots, and --repo).'
};

export const CANONICAL_TOOLS: McpToolDefinition[] = [
  {
    name: 'gripm_list_projects',
    description: 'Lists registered projects in the gripm cockpit, their repository paths and storage engine (Markdown vs JSON).',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: REPO_PATH_PROP
      }
    }
  },
  {
    name: 'gripm_list_tasks',
    description: 'Lists backlog tasks with optional filters (openOnly, search, limit, compact format for minimal token usage).',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Project ID. If omitted, uses active project.' },
        status: { 
          type: 'string', 
          description: 'Filter by status: "draft", "doing", "review", "ready", "done", "dismissed", "cancelled".' 
        },
        openOnly: {
          type: 'boolean',
          description: 'If true, excludes closed/done/dismissed tasks, returning only active or backlog tasks.'
        },
        includeArchived: {
          type: 'boolean',
          description: 'If true, also loads archived historical tasks from backlog/archive/** (default: false, active backlog/tasks/ only).'
        },
        priority: { type: 'string', description: 'Filter by priority: "urgent", "high", "medium", "low".' },
        sprint: { type: 'string', description: 'Filter by assigned sprint (e.g. "Sprint 8").' },
        milestone: { type: 'string', description: 'Filter by milestone or release version.' },
        search: { type: 'string', description: 'Search term to match against task title, code, or labels.' },
        prefix: { type: 'string', description: 'Filter by task code prefix (e.g. "DEV-", "FEAT-").' },
        taskIds: { 
          type: 'array', 
          items: { type: 'string' }, 
          description: 'Explicit list of task IDs to query (e.g. ["DEV-001", "DEV-002"]).' 
        },
        limit: { type: 'number', description: 'Maximum number of tasks to return (recommended to prevent token saturation).' },
        offset: { type: 'number', description: 'Pagination offset (defaults to 0).' },
        format: { 
          type: 'string', 
          enum: ['detailed', 'compact'], 
          description: 'Output format. "compact" returns a 1-line summary per task (saves ~90% tokens).' 
        }
      }
    }
  },
  {
    name: 'gripm_archive_tasks',
    description: 'Archives closed done tasks (with release) from backlog/tasks/ into backlog/archive/vX.Y.Z/, and optionally dismissed tasks into backlog/archive/dismissed/.',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Project ID. If omitted, uses active project.' },
        release: { type: 'string', description: 'Optional release version filter (e.g. "v1.15.0" or "1.15.0").' },
        includeDismissed: { type: 'boolean', description: 'If true, also archive dismissed/cancelled tasks into backlog/archive/dismissed/.' },
        dryRun: { type: 'boolean', description: 'If true, preview archive moves without modifying files on disk.' }
      }
    }
  },
  {
    name: 'gripm_get_stats',
    description: 'Calculates aggregate backlog metrics: total tasks, open, closed, completion percentage, status/priority breakdown, and code prefix breakdown.',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Project ID. If omitted, analyzes active project.' }
      }
    }
  },
  {
    name: 'gripm_bulk_update_tasks',
    description: 'Performs atomic batch updates across multiple tasks simultaneously (by taskIds list or prefix/status filter).',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Project ID.' },
        taskIds: { 
          type: 'array', 
          items: { type: 'string' }, 
          description: 'Explicit list of task IDs to update (e.g. ["DEV-001", "DEV-002"]).' 
        },
        filterPrefix: { 
          type: 'string', 
          description: 'Code prefix to match for bulk update (e.g. "FEAT-", "BUG-").' 
        },
        filterStatus: {
          type: 'string',
          description: 'Filter by current status before applying update (e.g. "draft").'
        },
        updates: {
          type: 'object',
          description: 'Fields to update across all matching tasks.',
          properties: {
            status: { type: 'string', enum: ['draft', 'doing', 'review', 'ready', 'done', 'dismissed', 'cancelled', 'ideas'] },
            priority: { type: 'string', enum: ['urgent', 'high', 'medium', 'low'] },
            milestone: { type: 'string' },
            sprint: { type: 'string', description: 'Sprint to assign to matching tasks.' },
            implementationNotes: { type: 'string' },
            labels: { type: 'array', items: { type: 'string' } },
            estimate: { description: 'Estimation value (story points number or T-shirt size string).' }
          }
        }
      },
      required: ['updates']
    }
  },
  {
    name: 'gripm_get_task',
    description: 'Retrieves complete details of a task including Acceptance Criteria (AC), Implementation Plan, and Notes.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Task ID or code (e.g. "DEV-001").' },
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Project ID (optional if task code is unique).' }
      },
      required: ['taskId']
    }
  },
  {
    name: 'gripm_create_task',
    description: 'Creates a new task in the backlog, generating an individual Markdown file in backlog/tasks/.',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Project ID.' },
        title: { type: 'string', description: 'Descriptive title for the task.' },
        description: { type: 'string', description: 'Technical description or detailed requirements.' },
        type: { type: 'string', enum: ['feature', 'bug', 'tech_debt', 'ux'], description: 'Item type.' },
        priority: { type: 'string', enum: ['urgent', 'high', 'medium', 'low'], description: 'Priority level.' },
        status: { type: 'string', enum: ['draft', 'doing', 'review', 'ready', 'done', 'dismissed', 'cancelled', 'ideas'], description: 'Initial status.' },
        acceptanceCriteria: {
          type: 'array',
          items: { type: 'string' },
          description: 'Plain-text list of acceptance criteria.'
        },
        implementationPlan: { type: 'string', description: 'Step-by-step technical implementation plan.' },
        milestone: { type: 'string', description: 'Assigned sprint or milestone.' },
        estimate: { description: 'Estimation value (story points number or T-shirt size string).' }
      },
      required: ['title']
    }
  },
  {
    name: 'gripm_update_task',
    description: 'Updates task status (draft, doing, review, ready, done), acceptance criteria checkboxes, priority, or implementation plan.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Task ID or code to update.' },
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Project ID.' },
        status: { 
          type: 'string', 
          enum: ['draft', 'doing', 'blocked', 'review', 'ready', 'done', 'dismissed', 'cancelled', 'ideas'],
          description: 'Task status (canonical top-level field).'
        },
        updates: {
          type: 'object',
          description: 'Optional update object (supports status, title, description, priority, etc.).',
          properties: {
            status: { type: 'string', enum: ['draft', 'doing', 'blocked', 'review', 'ready', 'done', 'dismissed', 'cancelled', 'ideas'] },
            title: { type: 'string' },
            description: { type: 'string' },
            priority: { type: 'string', enum: ['urgent', 'high', 'medium', 'low'] },
            implementationPlan: { type: 'string' },
            milestone: { type: 'string' },
            sprint: { type: 'string' },
            estimate: { description: 'Estimation value (story points number or T-shirt size string).' },
            checkAllAcs: { type: 'boolean' }
          }
        },
        title: { type: 'string' },
        description: { type: 'string' },
        priority: { type: 'string', enum: ['urgent', 'high', 'medium', 'low'] },
        implementationPlan: { type: 'string', description: 'Technical plan update.' },
        sprint: { type: 'string', description: 'Sprint name to assign (e.g. "Sprint 8").' },
        estimate: { description: 'Estimation value (story points number or T-shirt size string).' },
        toggleAcIndex: { type: 'number', description: 'AC index (1-indexed) to toggle checked/unchecked.' },
        checkAllAcs: { type: 'boolean', description: 'If true, checks all ACs. If false, unchecks all ACs.' },
        verifyCommand: { type: 'string', description: 'Verification command to execute before certifying transition to ready/done.' },
        actorId: { type: 'string', description: 'Namespaced actor identity (e.g. "antigravity:dev-1", "qa:auditor-2") used to stamp claimed_by on T0 and enforce anti-self-certification on T2.' },
        force: { type: 'boolean', description: 'Force transition bypassing Gatekeeper checks (requires explicit authorization).' },
        milestone: { type: 'string' }
      },
      required: ['taskId']
    }
  },
  {
    name: 'gripm_export_backlog',
    description: 'Generates or updates the consolidated BACKLOG.md document at the repository root.',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Project ID to consolidate.' }
      }
    }
  },
  {
    name: 'gripm_list_releases',
    description: 'Lists all project releases, versions, changelog notes, and linked tasks (both released and in preparation).',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Project ID. If omitted, uses active project.' },
        version: { type: 'string', description: 'Specific version to query (e.g. "v1.0.0"). If omitted, returns all.' }
      }
    }
  },
  {
    name: 'gripm_sync_backlog',
    description: 'Audits and automatically reconciles tasks with acceptance criteria and regenerates BACKLOG.md without shell commands.',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Project ID. If omitted, uses active project.' },
        autoFix: { type: 'boolean', description: 'If true, auto-promotes completed tasks to Done and reconciles ACs.' }
      }
    }
  },
  {
    name: 'gripm_create_retro',
    description: 'Records and persists a structured sprint retrospective in Markdown inside backlog/retros/sprint-N-retro.md.',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Project ID. If omitted, uses active project.' },
        sprintId: { type: 'string', description: 'Sprint ID or number (e.g. "sprint-8").' },
        sprintName: { type: 'string', description: 'Human-readable sprint name (e.g. "Sprint 8").' },
        whatWentWell: { type: 'string', description: 'Strengths: What worked well and should be repeated?' },
        whatWentWrong: { type: 'string', description: 'Issues: What failed or took longer than expected?' },
        whatToImprove: { type: 'string', description: 'Efficiency: What could be improved for next iterations?' },
        actions: { 
          type: 'array', 
          items: { type: 'string' }, 
          description: 'Concrete action items for subsequent sprints.' 
        }
      },
      required: ['sprintId']
    }
  },
  {
    name: 'gripm_list_retros',
    description: 'Lists saved sprint retrospectives in backlog/retros/ with summaries and timestamps.',
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: REPO_PATH_PROP,
        projectId: { type: 'string', description: 'Project ID.' }
      }
    }
  },
  {
    name: 'gripm_get_repo_health',
    description: 'Returns static architecture and code health diagnostic (LOC budgets, suppressions, test framework, and TODOs)',
    inputSchema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          enum: ['all', 'loc', 'quality', 'suppressions', 'tests', 'todos'],
          description: 'Category of health data to retrieve'
        },
        limit: {
          type: 'number',
          description: 'Limit of items to return in lists'
        },
        repoPath: REPO_PATH_PROP,
        projectId: {
          type: 'string',
          description: 'Project ID or code to inspect (optional, defaults to active project).'
        }
      }
    }
  },
  {
    name: 'gripm_get_task_evidence',
    description: 'Returns verifiable evidence for a task: claimed_by identity, active git branch/worktree, diff summary and bounded snippet, plus cached gate runs from .gripm/evidence/<TASK-ID>.json.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: {
          type: 'string',
          description: 'Task ID or code (e.g. "DEV-401").'
        },
        repoPath: REPO_PATH_PROP,
        projectId: {
          type: 'string',
          description: 'Project ID (optional, defaults to active project).'
        }
      },
      required: ['taskId']
    }
  },
  {
    name: 'gripm_review_task',
    description: 'Submits an explicit review decision for a task in review status: approve (transitions review -> ready, never done) or request_changes (requires comment, transitions review -> doing), appending structured feedback to ## Review Feedback.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: {
          type: 'string',
          description: 'Task ID or code (e.g. "DEV-402"). Must currently be in review status.'
        },
        decision: {
          type: 'string',
          enum: ['approve', 'request_changes'],
          description: 'Review decision: "approve" moves review -> ready; "request_changes" moves review -> doing.'
        },
        comment: {
          type: 'string',
          description: 'Structured review feedback comment. Required for request_changes, optional for approve.'
        },
        reviewer: {
          type: 'string',
          description: 'Optional reviewer identifier or role (e.g. "Tech Lead", "PO").'
        },
        failedAcIndices: {
          type: 'array',
          items: { type: 'number' },
          description: 'Optional 1-indexed AC numbers that require rework.'
        },
        force: {
          type: 'boolean',
          description: 'Optional Gatekeeper override when approving with unchecked ACs.'
        },
        repoPath: REPO_PATH_PROP,
        projectId: {
          type: 'string',
          description: 'Project ID (optional, defaults to active project).'
        }
      },
      required: ['taskId', 'decision']
    }
  },
  {
    name: 'gripm_run_ac_check',
    description: 'Explicitly runs a declarative executable check attached to an Acceptance Criterion (SEC-01 allowlisted: script, rule, gate, test) and persists the result in .gripm/evidence/<TASK-ID>.json. Never mutates the AC checkbox unless autoCheck is true and exitCode === 0.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: {
          type: 'string',
          description: 'Task ID or code (e.g. "DEV-403").'
        },
        acIndex: {
          type: 'number',
          description: '1-indexed Acceptance Criterion number to execute.'
        },
        autoCheck: {
          type: 'boolean',
          description: 'If true, marks the AC as checked (- [x]) ONLY when the check passes with exitCode === 0. Defaults to false.'
        },
        repoPath: REPO_PATH_PROP,
        projectId: {
          type: 'string',
          description: 'Project ID (optional, defaults to active project).'
        }
      },
      required: ['taskId', 'acIndex']
    }
  },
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
