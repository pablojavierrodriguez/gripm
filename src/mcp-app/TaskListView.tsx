import type { MiniBoardPayload, MiniTaskSummary } from './types';

interface TaskListViewProps {
  board: MiniBoardPayload | null;
  filteredTasks: MiniTaskSummary[];
  searchQuery: string;
  statusFilter: string;
  busy: boolean;
  onChangeSearch: (value: string) => void;
  onChangeStatusFilter: (value: string) => void;
  onOpenTask: (taskId: string) => void;
}

export function TaskListView({
  board,
  filteredTasks,
  searchQuery,
  statusFilter,
  busy,
  onChangeSearch,
  onChangeStatusFilter,
  onOpenTask
}: TaskListViewProps) {
  return (
    <main className="task-list">
      <div className="controls-row">
        <input
          type="search"
          className="input"
          aria-label="Filter tasks"
          placeholder="Search code or title..."
          value={searchQuery}
          onChange={(e) => onChangeSearch(e.target.value)}
        />
        <select
          aria-label="Filter by status"
          className="select"
          value={statusFilter}
          onChange={(e) => onChangeStatusFilter(e.target.value)}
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
              <span>{task.milestone || task.type || 'task'}</span>
              <span>
                {task.acTotal > 0 ? `${task.acDone}/${task.acTotal} AC` : '0 AC'}
              </span>
            </div>
          </button>
        ))
      )}
    </main>
  );
}
