import { useCallback, useMemo, useState } from 'react';
import { useApp, useHostStyles } from '@modelcontextprotocol/ext-apps/react';
import type {
  MiniBoardPayload,
  MiniTaskDetail,
  MiniTaskSummary,
  TaskStatus
} from './types';
import { ReviewPanel } from './ReviewPanel';

const STATUS_ORDER: Record<string, number> = {
  doing: 0,
  review: 1,
  ready: 2,
  draft: 3,
  ideas: 4,
  done: 5,
  dismissed: 6,
  cancelled: 7
};

const PRIORITY_ORDER: Record<string, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3
};

const EDITABLE_STATUSES: TaskStatus[] = [
  'ideas',
  'draft',
  'doing',
  'review',
  'ready',
  'done',
  'dismissed'
];

function extractStructuredPayload<T>(result: any): T | null {
  if (!result) return null;
  if (result.structuredContent) {
    return result.structuredContent as T;
  }
  const textBlock = Array.isArray(result.content)
    ? result.content.find((c: any) => c?.type === 'text' && typeof c.text === 'string')
    : null;
  if (textBlock) {
    try {
      return JSON.parse(textBlock.text) as T;
    } catch {
      return null;
    }
  }
  return null;
}

function extractErrorText(result: any): string {
  const textBlock = Array.isArray(result?.content)
    ? result.content.find((c: any) => c?.type === 'text' && typeof c.text === 'string')
    : null;
  return textBlock?.text || 'Operation failed.';
}

function formatTaskContextText(task: MiniTaskDetail): string {
  const acLines =
    task.acceptanceCriteria.length > 0
      ? task.acceptanceCriteria
          .map((ac) => `- [${ac.checked ? 'x' : ' '}] #${ac.index} ${ac.text}`)
          .join('\n')
      : 'None specified';
  return [
    `Task ${task.id}: ${task.title}`,
    `Status: ${task.status} | Priority: ${task.priority}${task.milestone ? ` | Milestone: ${task.milestone}` : ''}`,
    '',
    'Description:',
    task.description || 'No description.',
    '',
    'Acceptance Criteria:',
    acLines
  ].join('\n');
}

export function App() {
  const [board, setBoard] = useState<MiniBoardPayload | null>(null);
  const [selectedTask, setSelectedTask] = useState<MiniTaskDetail | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('open');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [banner, setBanner] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);

  const { app, isConnected, error } = useApp({
    appInfo: { name: 'gripm-mini-board', version: '1.0.0' },
    capabilities: {},
    onAppCreated: (instance) => {
      instance.ontoolinput = (input) => {
        const args = (input?.arguments || {}) as Record<string, unknown>;
        if (typeof args.status === 'string' && args.status.trim()) {
          setStatusFilter(args.status.trim());
        }
      };
      instance.ontoolresult = (result) => {
        if (result?.isError) {
          setBanner({ kind: 'error', text: extractErrorText(result) });
          return;
        }
        const payload = extractStructuredPayload<MiniBoardPayload>(result);
        if (payload && Array.isArray(payload.tasks)) {
          setBoard(payload);
          setBanner(null);
        }
      };
      instance.ontoolcancelled = () => {
        setBusy(false);
      };
      instance.onerror = (err) => {
        setBanner({ kind: 'error', text: err?.message || 'Host communication error' });
      };
    }
  });

  useHostStyles(app, app?.getHostContext());

  const hostCapabilities = app?.getHostCapabilities();
  const canMessage = Boolean(hostCapabilities?.message);
  const canUpdateContext = Boolean(hostCapabilities?.updateModelContext);

  const refreshBoard = useCallback(
    async (nextStatusFilter?: string) => {
      if (!app) return;
      const filterToUse = nextStatusFilter ?? statusFilter;
      setBusy(true);
      setBanner(null);
      try {
        const args: Record<string, unknown> = {
          repoPath: board?.repoPath || undefined,
          projectId: board?.projectId || undefined
        };
        if (filterToUse === 'open') {
          args.openOnly = true;
        } else if (filterToUse !== 'all') {
          args.status = filterToUse;
        }
        const res = await app.callServerTool({
          name: 'gripm_app_list_tasks',
          arguments: args
        });
        if (res.isError) {
          setBanner({ kind: 'error', text: extractErrorText(res) });
          return;
        }
        const payload = extractStructuredPayload<MiniBoardPayload>(res);
        if (payload && Array.isArray(payload.tasks)) {
          setBoard(payload);
        }
      } catch (err: any) {
        setBanner({ kind: 'error', text: err?.message || 'Failed to refresh tasks.' });
      } finally {
        setBusy(false);
      }
    },
    [app, board?.projectId, board?.repoPath, statusFilter]
  );

  const openTaskDetail = useCallback(
    async (taskId: string) => {
      if (!app) return;
      setBusy(true);
      setBanner(null);
      try {
        const res = await app.callServerTool({
          name: 'gripm_app_get_task',
          arguments: {
            taskId,
            repoPath: board?.repoPath || undefined,
            projectId: board?.projectId || undefined
          }
        });
        if (res.isError) {
          setBanner({ kind: 'error', text: extractErrorText(res) });
          return;
        }
        const detail = extractStructuredPayload<MiniTaskDetail>(res);
        if (detail && detail.id) {
          setSelectedTask(detail);
        }
      } catch (err: any) {
        setBanner({ kind: 'error', text: err?.message || 'Failed to load task details.' });
      } finally {
        setBusy(false);
      }
    },
    [app, board?.projectId, board?.repoPath]
  );

  const mutateTask = useCallback(
    async (taskId: string, patch: { status?: TaskStatus; toggleAcIndex?: number }) => {
      if (!app) return;
      setBusy(true);
      setBanner(null);
      try {
        const res = await app.callServerTool({
          name: 'gripm_app_update_task',
          arguments: {
            taskId,
            repoPath: board?.repoPath || undefined,
            projectId: board?.projectId || undefined,
            ...patch
          }
        });
        if (res.isError) {
          setBanner({ kind: 'error', text: extractErrorText(res) });
          return;
        }
        const updated = extractStructuredPayload<MiniTaskDetail>(res);
        if (updated && updated.id) {
          setSelectedTask(updated);
          setBoard((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              tasks: prev.tasks.map((t) =>
                t.id === updated.id
                  ? {
                      ...t,
                      status: updated.status,
                      priority: updated.priority,
                      acDone: updated.acDone,
                      acTotal: updated.acTotal
                    }
                  : t
              )
            };
          });
        }
      } catch (err: any) {
        setBanner({ kind: 'error', text: err?.message || 'Failed to update task.' });
      } finally {
        setBusy(false);
      }
    },
    [app, board?.projectId, board?.repoPath]
  );

  const handleAttachContext = useCallback(async () => {
    if (!app || !selectedTask || !canUpdateContext) return;
    setBusy(true);
    setBanner(null);
    try {
      await app.updateModelContext({
        content: [
          {
            type: 'text',
            text: formatTaskContextText(selectedTask)
          }
        ]
      });
      setBanner({
        kind: 'success',
        text: `Attached ${selectedTask.id} to your next prompt context.`
      });
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Could not update model context.' });
    } finally {
      setBusy(false);
    }
  }, [app, canUpdateContext, selectedTask]);

  const handleStartImplementing = useCallback(async () => {
    if (!app || !selectedTask || !canMessage) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await app.sendMessage({
        role: 'user',
        content: [
          {
            type: 'text',
            text: `Start implementing ${selectedTask.id}: ${selectedTask.title}. Move it to doing and verify all Acceptance Criteria.`
          }
        ]
      });
      if (res?.isError) {
        setBanner({ kind: 'error', text: 'Host rejected message dispatch.' });
      } else {
        setBanner({ kind: 'success', text: `Dispatched prompt for ${selectedTask.id}.` });
      }
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Could not send message.' });
    } finally {
      setBusy(false);
    }
  }, [app, canMessage, selectedTask]);

  const filteredTasks = useMemo(() => {
    const raw = board?.tasks || [];
    const q = searchQuery.trim().toLowerCase();
    return raw
      .filter((t: MiniTaskSummary) => {
        if (statusFilter === 'open') {
          if (t.status === 'done' || t.status === 'dismissed' || t.status === 'cancelled') {
            return false;
          }
        } else if (statusFilter !== 'all' && t.status !== statusFilter) {
          return false;
        }
        if (!q) return true;
        return (
          t.id.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          (t.milestone || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const sDiff = (STATUS_ORDER[a.status] ?? 99) - (STATUS_ORDER[b.status] ?? 99);
        if (sDiff !== 0) return sDiff;
        return (PRIORITY_ORDER[a.priority] ?? 99) - (PRIORITY_ORDER[b.priority] ?? 99);
      });
  }, [board?.tasks, searchQuery, statusFilter]);

  if (error) {
    return (
      <div className="app-shell">
        <div className="banner">Connection error: {error.message}</div>
      </div>
    );
  }

  if (!isConnected) {
    return (
      <div className="app-shell">
        <div className="empty-state">Connecting to Antigravity host...</div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-title-group">
          <h1 className="app-title">{board?.projectName || 'Gripm Mini-Board'}</h1>
          <span className="app-subtitle">
            {board ? `${board.stats.open} open / ${board.stats.total} total` : 'Waiting for board data'}
          </span>
        </div>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => refreshBoard()}
        >
          Refresh
        </button>
      </header>

      {banner && (
        <div className={`banner ${banner.kind === 'success' ? 'banner-success' : ''}`} role="status">
          <span>{banner.text}</span>
          <button
            type="button"
            className="btn"
            style={{ minHeight: '26px', padding: '2px 8px' }}
            onClick={() => setBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {selectedTask ? (
        <main className="detail-panel">
          <div className="actions-bar">
            <button
              type="button"
              className="btn"
              onClick={() => setSelectedTask(null)}
            >
              Back to list
            </button>
            <select
              aria-label="Task status"
              className="select"
              value={selectedTask.status}
              disabled={busy}
              onChange={(e) =>
                mutateTask(selectedTask.id, { status: e.target.value as TaskStatus })
              }
            >
              {EDITABLE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <section className="detail-section">
            <div className="task-card-top">
              <span className="task-code">{selectedTask.id}</span>
              <div className="task-badges">
                <span className={`badge badge-status-${selectedTask.status}`}>
                  {selectedTask.status}
                </span>
                <span className={`badge badge-prio-${selectedTask.priority}`}>
                  {selectedTask.priority}
                </span>
              </div>
            </div>
            <div className="task-title">{selectedTask.title}</div>
            {selectedTask.description && (
              <p className="description-text">{selectedTask.description}</p>
            )}
          </section>

          <ReviewPanel
            app={app}
            task={selectedTask}
            repoPath={board?.repoPath}
            projectId={board?.projectId}
            busy={busy}
            onReviewed={(updated, message) => {
              setSelectedTask(updated);
              setBoard((prev) => {
                if (!prev) return prev;
                return {
                  ...prev,
                  tasks: prev.tasks.map((t) =>
                    t.id === updated.id
                      ? { ...t, status: updated.status, priority: updated.priority, acDone: updated.acDone, acTotal: updated.acTotal }
                      : t
                  )
                };
              });
              setBanner({ kind: 'success', text: message });
            }}
            onError={(msg) => setBanner({ kind: 'error', text: msg })}
          />

          <section className="detail-section">
            <span className="section-label">
              Acceptance Criteria ({selectedTask.acDone}/{selectedTask.acTotal})
            </span>
            {selectedTask.acceptanceCriteria.length === 0 ? (
              <span className="app-subtitle">No acceptance criteria defined.</span>
            ) : (
              <div className="ac-list">
                {selectedTask.acceptanceCriteria.map((ac) => (
                  <label key={ac.index} className="ac-item">
                    <input
                      type="checkbox"
                      checked={ac.checked}
                      disabled={busy}
                      onChange={() =>
                        mutateTask(selectedTask.id, { toggleAcIndex: ac.index })
                      }
                    />
                    <span className={ac.checked ? 'ac-checked' : ''}>
                      #{ac.index} {ac.text}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </section>

          {(canUpdateContext || canMessage) && (
            <section className="actions-bar">
              {canUpdateContext && (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={handleAttachContext}
                >
                  Attach task to next prompt
                </button>
              )}
              {canMessage && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={handleStartImplementing}
                >
                  Start implementing this task
                </button>
              )}
            </section>
          )}
        </main>
      ) : (
        <main className="task-list">
          <div className="controls-row">
            <input
              type="search"
              className="input"
              aria-label="Filter tasks"
              placeholder="Search code or title..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <select
              aria-label="Filter by status"
              className="select"
              value={statusFilter}
              onChange={(e) => {
                const next = e.target.value;
                setStatusFilter(next);
                refreshBoard(next);
              }}
            >
              <option value="open">Open</option>
              <option value="doing">Doing</option>
              <option value="review">Review</option>
              <option value="ready">Ready</option>
              <option value="draft">Draft</option>
              <option value="ideas">Ideas</option>
              <option value="all">All</option>
            </select>
          </div>

          {board?.stats?.byStatus && (
            <div className="stats-strip">
              {Object.entries(board.stats.byStatus)
                .filter(([, count]) => count > 0)
                .map(([st, count]) => (
                  <span key={st} className="stat-pill">
                    {st}: {count}
                  </span>
                ))}
            </div>
          )}

          {filteredTasks.length === 0 ? (
            <div className="empty-state">
              {board ? 'No tasks match the current filter.' : 'Loading backlog...'}
            </div>
          ) : (
            filteredTasks.map((task) => (
              <button
                key={task.id}
                type="button"
                className="task-card"
                disabled={busy}
                onClick={() => openTaskDetail(task.id)}
              >
                <div className="task-card-top">
                  <span className="task-code">{task.id}</span>
                  <div className="task-badges">
                    <span className={`badge badge-status-${task.status}`}>{task.status}</span>
                    <span className={`badge badge-prio-${task.priority}`}>{task.priority}</span>
                  </div>
                </div>
                <div className="task-title">{task.title}</div>
                <div className="task-meta">
                  <span>{task.milestone || task.type || 'task'}</span>
                  <span>
                    {task.acTotal > 0 ? `${task.acDone}/${task.acTotal} AC` : '0 AC'}
                  </span>
                </div>
              </button>
            ))
          )}
        </main>
      )}
    </div>
  );
}
