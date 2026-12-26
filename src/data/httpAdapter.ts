import type { GripmApi, FsBrowseResult, BoardEvent } from './types';
import type { BacklogItem } from '../types';
import { getStoredToken } from '../utils/token.ts';

export interface HttpConflictError extends Error {
  status: number;
  conflict: boolean;
  currentMtime?: number;
  currentItem?: BacklogItem;
}

export function isHttpConflictError(err: unknown): err is HttpConflictError {
  return (
    err instanceof Error &&
    'status' in err &&
    (err as { status?: unknown }).status === 409 &&
    'currentItem' in err &&
    Boolean((err as { currentItem?: unknown }).currentItem)
  );
}

const API_BASE = '/api';

const nativeFetch = globalThis.fetch;
function fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const token = getStoredToken();
  if (token) {
    const headers = new Headers(init?.headers || {});
    if (!headers.has('X-Gripm-Token')) {
      headers.set('X-Gripm-Token', token);
    }
    return nativeFetch(input, { ...init, headers });
  }
  return nativeFetch(input, init);
}

/**
 * DEV-222 - Implementación HTTP de la capa de datos.
 *
 * Es el código que vivía en `src/api.ts`, movido sin cambios de comportamiento:
 * esta es la ruta con daemon local y es la que debe seguir siendo la referencia.
 * El cuerpo se copió literal, incluidos los mensajes de error, para que extraer la
 * interfaz no separe en dos los textos que ve el usuario.
 */
export const httpAdapter: GripmApi = {
  async fetchBoardData(options?: { includeArchived?: boolean }) {
    const query = options?.includeArchived ? '?includeArchived=true' : '';
    const res = await fetch(`${API_BASE}/data${query}`);
    if (!res.ok) {
      throw new Error(`Error fetching board data: ${res.statusText}`);
    }
    return res.json();
  },

  async createItem(item) {
    const res = await fetch(`${API_BASE}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
    });
    if (!res.ok) {
      throw new Error(`Error creating item: ${res.statusText}`);
    }
    const data = await res.json();
    return data.item;
  },

  async updateItem(id, updates) {
    const res = await fetch(`${API_BASE}/items/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (res.status === 409) {
      const errorData = await res.json().catch(() => ({}));
      const err: HttpConflictError = Object.assign(
        new Error(errorData.message || 'Conflict: item modificado en disco externamente'),
        {
          status: 409,
          conflict: true,
          currentMtime: errorData.currentMtime as number | undefined,
          currentItem: errorData.currentItem as BacklogItem | undefined,
        }
      );
      throw err;
    }
    if (!res.ok) {
      throw new Error(`Error updating item: ${res.statusText}`);
    }
    const data = await res.json();
    return data.item;
  },

  async deleteItem(id) {
    const res = await fetch(`${API_BASE}/items/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `Error deleting item: ${res.statusText}`);
    }
    return true;
  },

  // DEV-049: Restore a soft-deleted item to its previous status
  async restoreItem(id) {
    const res = await fetch(`${API_BASE}/items/${encodeURIComponent(id)}/restore`, {
      method: 'PATCH',
    });
    if (!res.ok) {
      throw new Error(`Error restoring item: ${res.statusText}`);
    }
    return true;
  },

  // DEV-049: Physically purge an item (irreversible, moves to archive/)
  async purgeItem(id) {
    const res = await fetch(`${API_BASE}/items/${encodeURIComponent(id)}?purge=true`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      throw new Error(`Error purging item: ${res.statusText}`);
    }
    return true;
  },

  async bulkUpdateItems(items) {
    const res = await fetch(`${API_BASE}/items/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    if (!res.ok) {
      throw new Error(`Error bulk updating items: ${res.statusText}`);
    }
    const data = await res.json();
    return data.count;
  },

  async createProject(project) {
    const res = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project),
    });
    if (!res.ok) {
      throw new Error(`Error creating project: ${res.statusText}`);
    }
    const data = await res.json();
    return data.project;
  },

  async updateProject(id, updates) {
    const res = await fetch(`${API_BASE}/projects/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      throw new Error(`Error updating project: ${res.statusText}`);
    }
    const data = await res.json();
    return data.project;
  },

  async deleteProject(id) {
    const res = await fetch(`${API_BASE}/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      throw new Error(`Error deleting project: ${res.statusText}`);
    }
    return true;
  },

  async createRelease(release, itemCodes) {
    const res = await fetch(`${API_BASE}/releases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...release, itemCodes }),
    });
    if (!res.ok) {
      throw new Error(`Error creating release: ${res.statusText}`);
    }
    const data = await res.json();
    return data.release;
  },

  async syncLegacyReleases(projectId) {
    const res = await fetch(`${API_BASE}/releases/sync-legacy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId }),
    });
    if (!res.ok) {
      throw new Error(`Error sincronizando releases: ${res.statusText}`);
    }
    return res.json();
  },

  async deleteReleaseApi(id) {
    const res = await fetch(`${API_BASE}/releases/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return res.ok;
  },

  async triggerResync(projectId) {
    const res = await fetch(`${API_BASE}/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `Error syncing docs: ${res.statusText}`);
    }
    return await res.json();
  },

  async convertProjectToMd(projectId) {
    const res = await fetch(`${API_BASE}/projects/${encodeURIComponent(projectId)}/convert-to-md`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `Error convirtiendo a Backlog.md: ${res.statusText}`);
    }
    return res.json();
  },

  async convertProjectToJson(projectId) {
    const res = await fetch(`${API_BASE}/projects/${encodeURIComponent(projectId)}/convert-to-json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `Error convirtiendo a JSON: ${res.statusText}`);
    }
    return res.json();
  },

  async exportProjectJson(projectId) {
    const res = await fetch(`${API_BASE}/projects/${encodeURIComponent(projectId)}/export-json`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `Error exportando JSON: ${res.statusText}`);
    }
    return res.json();
  },

  async exportMonolithicMd(projectId, save = false) {
    const res = await fetch(`${API_BASE}/projects/${encodeURIComponent(projectId)}/export-monolithic-md${save ? '?save=true' : ''}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `Error exportando BACKLOG.md: ${res.statusText}`);
    }
    return res.json();
  },

  async restoreDemoProject() {
    const res = await fetch(`${API_BASE}/projects/restore-demo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `Error restaurando demo: ${res.statusText}`);
    }
    return res.json();
  },

  async browseDirectory(dir): Promise<FsBrowseResult> {
    const query = dir ? `?dir=${encodeURIComponent(dir)}` : '';
    const res = await fetch(`${API_BASE}/fs/browse${query}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `Error explorando directorios: ${res.statusText}`);
    }
    return res.json();
  },

  async detectPathStorage(repoPath) {
    const res = await fetch(`${API_BASE}/projects/detect-path`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repoPath }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `Error detectando ruta: ${res.statusText}`);
    }
    return res.json();
  },

  subscribeToBoardEvents(onEvent) {
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let isClosed = false;

    function connect() {
      if (isClosed) return;
      try {
        const token = getStoredToken();
        const sseUrl = token ? `${API_BASE}/events?token=${encodeURIComponent(token)}` : `${API_BASE}/events`;
        es = new EventSource(sseUrl);

        es.onopen = () => {
          onEvent({ type: 'connected', data: null });
        };

        es.addEventListener('backlog_changed', (evt: Event) => {
          try {
            const raw = evt instanceof MessageEvent ? String(evt.data) : '';
            const data = raw ? JSON.parse(raw) : null;
            onEvent({ type: 'backlog_changed', data });
          } catch {
            onEvent({ type: 'backlog_changed', data: null });
          }
        });

        es.onerror = () => {
          if (es) {
            es.close();
            es = null;
          }
          onEvent({ type: 'disconnected', data: null });
          if (!isClosed) {
            reconnectTimer = setTimeout(connect, 3000);
          }
        };
      } catch {
        onEvent({ type: 'disconnected', data: null });
        if (!isClosed) {
          reconnectTimer = setTimeout(connect, 3000);
        }
      }
    }

    connect();

    return () => {
      isClosed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (es) {
        es.close();
        es = null;
      }
    };
  },

  async importLegacyBacklog(params) {
    const res = await fetch(`${API_BASE}/import/legacy-md`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Error importing legacy backlog: ${res.statusText}`);
    }
    return res.json();
  },

  async fetchSettings(projectId) {
    const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
    const res = await fetch(`${API_BASE}/settings${query}`);
    if (!res.ok) {
      throw new Error(`Error fetching settings: ${res.statusText}`);
    }
    const data = await res.json();
    return data.config;
  },

  async saveSettings(config, projectId) {
    const res = await fetch(`${API_BASE}/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config, projectId }),
    });
    if (!res.ok) {
      throw new Error(`Error saving settings: ${res.statusText}`);
    }
    const data = await res.json();
    return data.config;
  },

  async fetchRetros(projectId) {
    const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
    const res = await fetch(`${API_BASE}/retros${query}`);
    if (!res.ok) {
      throw new Error(`Error fetching retros: ${res.statusText}`);
    }
    return res.json();
  },

  async setActiveProjectApi(projectId) {
    try {
      const res = await fetch(`${API_BASE}/projects/active`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async fetchSprints(projectId) {
    const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
    const res = await fetch(`${API_BASE}/sprints${query}`);
    if (!res.ok) {
      throw new Error(`Error fetching sprints: ${res.statusText}`);
    }
    const data = await res.json();
    return data.sprints || [];
  },

  async createSprint(sprint) {
    const res = await fetch(`${API_BASE}/sprints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sprint),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Error creating sprint: ${res.statusText}`);
    }
    const data = await res.json();
    return data.sprint;
  },

  async updateSprint(id, updates) {
    const res = await fetch(`${API_BASE}/sprints/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Error updating sprint: ${res.statusText}`);
    }
    const data = await res.json();
    return data.sprint;
  },

  async deleteSprint(id, projectId) {
    const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
    const res = await fetch(`${API_BASE}/sprints/${encodeURIComponent(id)}${query}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Error deleting sprint: ${res.statusText}`);
    }
    return true;
  },

  // --- Auditoría de código (DEV-356) ---------------------------------------
  async fetchAudit(projectId?: string) {
    const query = projectId && projectId !== 'all' ? `?projectId=${encodeURIComponent(projectId)}` : '';
    const res = await fetch(`${API_BASE}/audit${query}`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Error fetching audit report: ${res.statusText}`);
    }
    const json = await res.json();
    return json.data;
  },

  async refreshAudit(projectId?: string) {
    const res = await fetch(`${API_BASE}/audit/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(projectId && projectId !== 'all' ? { projectId } : {}),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Error refreshing audit: ${res.statusText}`);
    }
    const json = await res.json();
    return json.data;
  },

  async importTodos(items, projectId?: string) {
    const res = await fetch(`${API_BASE}/audit/import-todos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items,
        ...(projectId && projectId !== 'all' ? { projectId } : {})
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Error importing todos: ${res.statusText}`);
    }
    return res.json();
  },

  // --- Evidencia verificable por tarjeta (DEV-401) -------------------------
  async fetchTaskEvidence(taskId: string, projectId?: string) {
    const query = projectId && projectId !== 'all' ? `?projectId=${encodeURIComponent(projectId)}` : '';
    const res = await fetch(`${API_BASE}/tasks/${encodeURIComponent(taskId)}/evidence${query}`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Error fetching task evidence: ${res.statusText}`);
    }
    const json = await res.json();
    return json.evidence;
  },

  async runTaskEvidenceGate(taskId: string, payload) {
    const res = await fetch(`${API_BASE}/tasks/${encodeURIComponent(taskId)}/evidence/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Error running evidence gate: ${res.statusText}`);
    }
    return res.json();
  },

  // --- Criterios de Aceptación ejecutables (DEV-403) -----------------------
  async runAcCheck(taskId: string, acIndex: number, payload = {}) {
    const res = await fetch(`${API_BASE}/tasks/${encodeURIComponent(taskId)}/ac/${acIndex}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Error running AC check: ${res.statusText}`);
    }
    return res.json();
  },

  // --- Revisión estructurada por tarjeta (DEV-402) -------------------------
  async reviewTask(taskId: string, payload) {
    const res = await fetch(`${API_BASE}/tasks/${encodeURIComponent(taskId)}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const err: Error & { gatekeeperBlocked?: boolean; status?: number } = new Error(
        data.error || `Error submitting task review: ${res.statusText}`
      );
      err.status = res.status;
      if (data.gatekeeperBlocked) err.gatekeeperBlocked = true;
      throw err;
    }
    return res.json();
  },

  // --- Contexto vivo de producto (DEV-404) ---------------------------------
  async fetchProductContext(projectId?: string) {
    const query = projectId && projectId !== 'all' ? `?projectId=${encodeURIComponent(projectId)}` : '';
    const res = await fetch(`${API_BASE}/product-context${query}`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Error fetching product context: ${res.statusText}`);
    }
    const json = await res.json();
    return json.data;
  },

  async scaffoldDomainMd(projectId?: string, projectName?: string) {
    const res = await fetch(`${API_BASE}/product-context/scaffold-domain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(projectId && projectId !== 'all' ? { projectId } : {}),
        ...(projectName ? { projectName } : {})
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Error creating DOMAIN.md: ${res.statusText}`);
    }
    return res.json();
  },

  // --- Puente liviano con GitHub (DEV-405) ---------------------------------
  async fetchGithubBridgeStatus(projectId?: string) {
    const query = projectId && projectId !== 'all' ? `?projectId=${encodeURIComponent(projectId)}` : '';
    const res = await fetch(`${API_BASE}/github/status${query}`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Error fetching GitHub bridge status: ${res.statusText}`);
    }
    const json = await res.json();
    return json.data;
  },

  async importGithubIssue(issueRef: string, options = {}) {
    const res = await fetch(`${API_BASE}/github/import-issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        issueRef,
        ...(options.projectId && options.projectId !== 'all' ? { projectId: options.projectId } : {}),
        ...(options.priority ? { priority: options.priority } : {}),
        ...(options.repo ? { repo: options.repo } : {})
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Error importing GitHub issue: ${res.statusText}`);
    }
    return res.json();
  },

  async fetchPrEvidenceSummary(taskId: string, projectId?: string) {
    const query = projectId && projectId !== 'all' ? `?projectId=${encodeURIComponent(projectId)}` : '';
    const res = await fetch(`${API_BASE}/tasks/${encodeURIComponent(taskId)}/pr-summary${query}`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Error building PR evidence summary: ${res.statusText}`);
    }
    const json = await res.json();
    return json.data;
  },

  async publishPrEvidenceComment(taskId: string, prRef: string, projectId?: string) {
    const res = await fetch(`${API_BASE}/tasks/${encodeURIComponent(taskId)}/pr-comment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prRef,
        ...(projectId && projectId !== 'all' ? { projectId } : {})
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Error publishing PR evidence comment: ${res.statusText}`);
    }
    return res.json();
  },
};

export type { BoardEvent };