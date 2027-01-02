import { useMemo, useState } from 'react';
import { getTaskSprintLabel, groupTasksByStage } from './mcpAppHelpers';
import type { MiniBoardPayload, MiniTaskSummary, TaskStageKey } from './types';

interface TaskListViewProps {
  board: MiniBoardPayload | null;
  filteredTasks: MiniTaskSummary[];
  searchQuery: string;
  statusFilter: string;
  sprintFilter: string;
  sprintOptions: { sprints: string[]; hasUnassigned: boolean };
  viewMode: 'grouped' | 'flat';
  busy: boolean;
  onChangeSearch: (value: string) => void;
  onChangeStatusFilter: (value: string) => void;
  onChangeSprintFilter: (value: string) => void;
  onChangeViewMode: (mode: 'grouped' | 'flat') => void;
  onOpenTask: (taskId: string) => void;
}

function TaskCard({
  task,
  busy,
  onOpenTask
}: {
  task: MiniTaskSummary;
  busy: boolean;
  onOpenTask: (taskId: string) => void;
}) {
  const sprintLabel = getTaskSprintLabel(task);
  return (
    <button
      type="button"
      className="task-card"
      disabled={busy}
      onClick={() => onOpenTask(task.id)}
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
        <span>{sprintLabel || task.type || 'task'}</span>
        <span>{task.acTotal > 0 ? `${task.acDone}/${task.acTotal} AC` : '0 AC'}</span>
      </div>
    </button>
  );
}

export function TaskListView({
  board,
  filteredTasks,
  searchQuery,
  statusFilter,
  sprintFilter,
  sprintOptions,
  viewMode,
  busy,
  onChangeSearch,
  onChangeStatusFilter,
  onChangeSprintFilter,
  onChangeViewMode,
  onOpenTask
}: TaskListViewProps) {
  const [collapsed, setCollapsed] = useState<Record<TaskStageKey, boolean>>({
    pending: false,
    in_progress: false,
    completed: false
  });

  const stageGroups = useMemo(() => groupTasksByStage(filteredTasks), [filteredTasks]);

  const toggleGroup = (key: TaskStageKey) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <main className="task-list">
      <div className="controls-row">
        <input
          type="search"
          className="input"
          aria-label="Filter tasks"
          placeholder="Search code, title or sprint..."
          value={searchQuery}
          onChange={(e) => onChangeSearch(e.target.value)}
        />
        {sprintOptions.sprints.length > 0 && (
          <select
            aria-label="Filter by sprint"
            className="select"
            value={sprintFilter}
            onChange={(e) => onChangeSprintFilter(e.target.value)}
          >
            <option value="all">All sprints</option>
            {sprintOptions.sprints.map((sp) => (
              <option key={sp} value={sp}>
                {sp}
              </option>
            ))}
            {sprintOptions.hasUnassigned && <option value="__none__">No sprint</option>}
          </select>
        )}
      </div>

      <div className="controls-row">
        <select
          aria-label="Filter by status"
          className="select"
          value={statusFilter}
          onChange={(e) => onChangeStatusFilter(e.target.value)}
        >
          <option value="all">All statuses</option>
          <option value="open">Open only</option>
          <option value="draft">Draft</option>
          <option value="doing">Doing</option>
          <option value="review">Review</option>
          <option value="ready">Ready</option>
          <option value="done">Done</option>
          <option value="ideas">Ideas</option>
        </select>
        <button
          type="button"
          className="btn"
          aria-label="Toggle grouped or flat task view"
          onClick={() => onChangeViewMode(viewMode === 'grouped' ? 'flat' : 'grouped')}
        >
          {viewMode === 'grouped' ? 'View: Grouped' : 'View: Flat'}
        </button>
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
      ) : viewMode === 'flat' ? (
        filteredTasks.map((task) => (
          <TaskCard key={task.id} task={task} busy={busy} onOpenTask={onOpenTask} />
        ))
      ) : (
        stageGroups.map((group) => {
          const isCollapsed = collapsed[group.key];
          return (
            <section key={group.key} className="stage-group">
              <button
                type="button"
                className={`stage-group-header stage-group-${group.key}`}
                aria-expanded={!isCollapsed}
                onClick={() => toggleGroup(group.key)}
              >
                <span className="stage-group-title">
                  {isCollapsed ? '+' : '-'} {group.label}
                </span>
                <span className="stage-group-count">{group.tasks.length}</span>
              </button>
              {!isCollapsed &&
                (group.tasks.length === 0 ? (
                  <div className="stage-group-empty">No tasks in {group.label.toLowerCase()}.</div>
                ) : (
                  <div className="stage-group-body">
                    {group.tasks.map((task) => (
                      <TaskCard key={task.id} task={task} busy={busy} onOpenTask={onOpenTask} />
                    ))}
                  </div>
                ))}
            </section>
          );
        })
      )}
    </main>
  );
}
