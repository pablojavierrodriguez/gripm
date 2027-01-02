import type { App as McpAppInstance } from '@modelcontextprotocol/ext-apps';
import type { MiniBoardPayload, MiniTaskDetail, TaskStatus } from './types';
import { EDITABLE_STATUSES } from './mcpAppHelpers';
import { ReviewPanel } from './ReviewPanel';

interface TaskDetailViewProps {
  app: McpAppInstance | null;
  board: MiniBoardPayload | null;
  task: MiniTaskDetail;
  busy: boolean;
  canUpdateContext: boolean;
  canMessage: boolean;
  onBack: () => void;
  onMutateTask: (taskId: string, patch: { status?: TaskStatus; toggleAcIndex?: number }) => void;
  onReviewed: (updated: MiniTaskDetail, message: string) => void;
  onError: (msg: string) => void;
  onAttachContext: () => void;
  onStartImplementing: () => void;
}

export function TaskDetailView({
  app,
  board,
  task,
  busy,
  canUpdateContext,
  canMessage,
  onBack,
  onMutateTask,
  onReviewed,
  onError,
  onAttachContext,
  onStartImplementing
}: TaskDetailViewProps) {
  return (
    <main className="detail-panel">
      <div className="actions-bar">
        <button
          type="button"
          className="btn"
          onClick={onBack}
        >
          Back to list
        </button>
        <select
          aria-label="Task status"
          className="select"
          value={task.status}
          disabled={busy}
          onChange={(e) =>
            onMutateTask(task.id, { status: e.target.value as TaskStatus })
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
          <span className="task-code">{task.id}</span>
          <div className="task-badges">
            <span className={`badge badge-status-${task.status}`}>
              {task.status}
            </span>
            <span className={`badge badge-prio-${task.priority}`}>
              {task.priority}
            </span>
          </div>
        </div>
        <div className="task-title">{task.title}</div>
        {(task.sprint || task.milestone) && (
          <span className="app-subtitle">Sprint: {task.sprint || task.milestone}</span>
        )}
        {task.description && (
          <p className="description-text">{task.description}</p>
        )}
      </section>

      <ReviewPanel
        app={app}
        task={task}
        repoPath={board?.repoPath}
        projectId={board?.projectId}
        busy={busy}
        onReviewed={onReviewed}
        onError={onError}
      />

      <section className="detail-section">
        <span className="section-label">
          Acceptance Criteria ({task.acDone}/{task.acTotal})
        </span>
        {task.acceptanceCriteria.length === 0 ? (
          <span className="app-subtitle">No acceptance criteria defined.</span>
        ) : (
          <div className="ac-list">
            {task.acceptanceCriteria.map((ac) => (
              <label key={ac.index} className="ac-item">
                <input
                  type="checkbox"
                  checked={ac.checked}
                  disabled={busy}
                  onChange={() =>
                    onMutateTask(task.id, { toggleAcIndex: ac.index })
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

      <section className="detail-section">
        <span className="section-label">Implementation Plan</span>
        {task.implementationPlan && task.implementationPlan.trim() ? (
          <p className="description-text">{task.implementationPlan.trim()}</p>
        ) : (
          <span className="app-subtitle">No implementation plan defined.</span>
        )}
      </section>

      {(canUpdateContext || canMessage) && (
        <section className="actions-bar">
          {canUpdateContext && (
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={onAttachContext}
            >
              Attach task to next prompt
            </button>
          )}
          {canMessage && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={onStartImplementing}
            >
              Start implementing this task
            </button>
          )}
        </section>
      )}
    </main>
  );
}
