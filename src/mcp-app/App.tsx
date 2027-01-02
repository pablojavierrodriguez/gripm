import { useCallback, useMemo, useState } from 'react';
import { useApp, useHostStyles } from '@modelcontextprotocol/ext-apps/react';
import type {
  MiniBoardPayload,
  MiniTaskDetail,
  MiniTaskSummary,
  TaskStatus
} from './types';
import { getErrorMessage } from '../utils/errors';
import {
  STATUS_ORDER,
  PRIORITY_ORDER,
  extractStructuredPayload,
  extractErrorText,
  extractSprintOptions,
  formatTaskContextText,
  getTaskSprintLabel
} from './mcpAppHelpers';
import { TaskDetailView } from './TaskDetailView';
import { TaskListView } from './TaskListView';

export function App() {
  const [board, setBoard] = useState<MiniBoardPayload | null>(null);
  const [selectedTask, setSelectedTask] = useState<MiniTaskDetail | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sprintFilter, setSprintFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grouped' | 'flat'>('grouped');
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
    async (
      nextStatusFilter?: string,
      targetProject?: { projectId: string; repoPath: string }
    ) => {
      if (!app) return;
      const filterToUse = nextStatusFilter ?? statusFilter;
      setBusy(true);
      setBanner(null);
      try {
        const args: Record<string, unknown> = {
          repoPath: targetProject ? targetProject.repoPath || undefined : board?.repoPath || undefined,
          projectId: targetProject ? targetProject.projectId : board?.projectId || undefined
        };
        if (filterToUse === 'open') {
          args.openOnly = true;
        } else if (filterToUse === 'all') {
          args.openOnly = false;
        } else {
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
      } catch (err: unknown) {
        setBanner({ kind: 'error', text: getErrorMessage(err, 'Failed to refresh tasks.') });
      } finally {
        setBusy(false);
      }
    },
    [app, board?.projectId, board?.repoPath, statusFilter]
  );

  const handleSelectProject = useCallback(
    (nextProjectId: string) => {
      const target = board?.projects?.find((p) => p.id === nextProjectId);
      if (!target) return;
      setSelectedTask(null);
      setSprintFilter('all');
      setSearchQuery('');
      refreshBoard(statusFilter, { projectId: target.id, repoPath: target.repoPath });
    },
    [board?.projects, refreshBoard, statusFilter]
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
      } catch (err: unknown) {
        setBanner({ kind: 'error', text: getErrorMessage(err, 'Failed to load task details.') });
      } finally {
        setBusy(false);
      }
    },
    [app, board?.projectId, board?.repoPath]
  );

  const updateBoardTaskSummary = useCallback((updated: MiniTaskDetail) => {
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
  }, []);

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
          updateBoardTaskSummary(updated);
        }
      } catch (err: unknown) {
        setBanner({ kind: 'error', text: getErrorMessage(err, 'Failed to update task.') });
      } finally {
        setBusy(false);
      }
    },
    [app, board?.projectId, board?.repoPath, updateBoardTaskSummary]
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
    } catch (err: unknown) {
      setBanner({ kind: 'error', text: getErrorMessage(err, 'Could not update model context.') });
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
    } catch (err: unknown) {
      setBanner({ kind: 'error', text: getErrorMessage(err, 'Could not send message.') });
    } finally {
      setBusy(false);
    }
  }, [app, canMessage, selectedTask]);

  const sprintOptions = useMemo(() => extractSprintOptions(board?.tasks || []), [board?.tasks]);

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
        const taskSprint = getTaskSprintLabel(t);
        if (sprintFilter === '__none__') {
          if (taskSprint) return false;
        } else if (sprintFilter !== 'all' && taskSprint !== sprintFilter) {
          return false;
        }
        if (!q) return true;
        return (
          t.id.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          taskSprint.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const sDiff = (STATUS_ORDER[a.status] ?? 99) - (STATUS_ORDER[b.status] ?? 99);
        if (sDiff !== 0) return sDiff;
        return (PRIORITY_ORDER[a.priority] ?? 99) - (PRIORITY_ORDER[b.priority] ?? 99);
      });
  }, [board?.tasks, searchQuery, sprintFilter, statusFilter]);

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
          {board?.projects && board.projects.length > 1 ? (
            <select
              aria-label="Select project"
              className="select project-select"
              disabled={busy}
              value={board.projectId}
              onChange={(e) => handleSelectProject(e.target.value)}
            >
              {board.projects.map((proj) => (
                <option key={proj.id} value={proj.id}>
                  {proj.name}
                </option>
              ))}
            </select>
          ) : (
            <h1 className="app-title">{board?.projectName || 'Gripm Mini-Board'}</h1>
          )}
          <span className="app-subtitle">
            {board
              ? `${board.stats.open} open / ${board.stats.done} done / ${board.stats.total} total`
              : 'Waiting for board data'}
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
        <TaskDetailView
          app={app}
          board={board}
          task={selectedTask}
          busy={busy}
          canUpdateContext={canUpdateContext}
          canMessage={canMessage}
          onBack={() => setSelectedTask(null)}
          onMutateTask={mutateTask}
          onReviewed={(updated, message) => {
            updateBoardTaskSummary(updated);
            setBanner({ kind: 'success', text: message });
          }}
          onError={(msg) => setBanner({ kind: 'error', text: msg })}
          onAttachContext={handleAttachContext}
          onStartImplementing={handleStartImplementing}
        />
      ) : (
        <TaskListView
          board={board}
          filteredTasks={filteredTasks}
          searchQuery={searchQuery}
          statusFilter={statusFilter}
          sprintFilter={sprintFilter}
          sprintOptions={sprintOptions}
          viewMode={viewMode}
          busy={busy}
          onChangeSearch={setSearchQuery}
          onChangeStatusFilter={(next) => {
            setStatusFilter(next);
            refreshBoard(next);
          }}
          onChangeSprintFilter={setSprintFilter}
          onChangeViewMode={setViewMode}
          onOpenTask={openTaskDetail}
        />
      )}
    </div>
  );
}
