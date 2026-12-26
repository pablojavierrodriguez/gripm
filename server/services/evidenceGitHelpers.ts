/**
 * server/services/evidenceGitHelpers.ts
 *
 * Git inspection helpers for evidenceService.ts:
 * - Collects live git branch, worktrees, porcelain status, numstat, and bounded diff snippets
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import type {
  EvidenceGitFileStat,
  EvidenceGitSummary,
  EvidenceWorktreeInfo
} from '../../src/types/evidence.ts';

const MAX_DIFF_BYTES = 24 * 1024;
const MAX_DIFF_LINES = 400;
const GIT_CMD_TIMEOUT_MS = 5_000;

function runGit(repoPath: string, args: string[]): string | null {
  try {
    return execFileSync('git', args, {
      cwd: repoPath,
      encoding: 'utf8',
      timeout: GIT_CMD_TIMEOUT_MS,
      maxBuffer: 4 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: '0',
        GIT_ASKPASS: 'echo',
        GIT_PAGER: 'cat'
      }
    });
  } catch {
    return null;
  }
}

function parseWorktreeList(raw: string | null, currentTopLevel: string | null): EvidenceWorktreeInfo[] {
  if (!raw) return [];
  const blocks = raw.trim().split(/\r?\n\r?\n/);
  const normalizedCurrent = currentTopLevel ? path.resolve(currentTopLevel) : null;
  const list: EvidenceWorktreeInfo[] = [];

  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    let wtPath: string | null = null;
    let head: string | null = null;
    let branch: string | null = null;

    for (const line of lines) {
      if (line.startsWith('worktree ')) {
        wtPath = line.slice('worktree '.length).trim();
      } else if (line.startsWith('HEAD ')) {
        head = line.slice('HEAD '.length).trim().slice(0, 12);
      } else if (line.startsWith('branch ')) {
        branch = line.slice('branch '.length).trim().replace(/^refs\/heads\//, '');
      }
    }

    if (wtPath) {
      list.push({
        path: wtPath,
        branch,
        head,
        isCurrent: normalizedCurrent !== null && path.resolve(wtPath) === normalizedCurrent
      });
    }
  }
  return list;
}

function parseNumstatIntoMap(
  raw: string | null,
  map: Map<string, EvidenceGitFileStat>
): void {
  if (!raw) return;
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    const ins = parts[0] === '-' ? 0 : Number.parseInt(parts[0], 10) || 0;
    const del = parts[1] === '-' ? 0 : Number.parseInt(parts[1], 10) || 0;
    const filePath = parts.slice(2).join('\t').trim();
    if (!filePath) continue;

    const existing = map.get(filePath);
    if (existing) {
      existing.insertions += ins;
      existing.deletions += del;
    } else {
      map.set(filePath, {
        path: filePath,
        status: 'modified',
        insertions: ins,
        deletions: del
      });
    }
  }
}

function mapPorcelainStatus(xy: string): EvidenceGitFileStat['status'] {
  if (xy === '??') return 'untracked';
  if (xy.includes('R')) return 'renamed';
  if (xy.includes('D')) return 'deleted';
  if (xy.includes('A')) return 'added';
  return 'modified';
}

function capDiffSnippet(rawDiff: string): { snippet: string; truncated: boolean } {
  if (!rawDiff) return { snippet: '', truncated: false };
  let truncated = false;
  let text = rawDiff;

  const lines = text.split(/\r?\n/);
  if (lines.length > MAX_DIFF_LINES) {
    text = lines.slice(0, MAX_DIFF_LINES).join('\n');
    truncated = true;
  }

  if (Buffer.byteLength(text, 'utf8') > MAX_DIFF_BYTES) {
    text = Buffer.from(text, 'utf8').subarray(0, MAX_DIFF_BYTES).toString('utf8');
    truncated = true;
  }

  return { snippet: text, truncated };
}

export function collectGitEvidence(repoPath: string): EvidenceGitSummary {
  const empty: EvidenceGitSummary = {
    available: false,
    branch: null,
    worktreePath: null,
    isLinkedWorktree: false,
    worktrees: [],
    files: [],
    totalFiles: 0,
    insertions: 0,
    deletions: 0,
    diffSnippet: '',
    truncated: false
  };

  if (!repoPath || !fs.existsSync(repoPath)) return empty;
  const inside = runGit(repoPath, ['rev-parse', '--is-inside-work-tree']);
  if (!inside || inside.trim() !== 'true') return empty;

  const topLevelRaw = runGit(repoPath, ['rev-parse', '--show-toplevel']);
  const worktreePath = topLevelRaw ? topLevelRaw.trim() : path.resolve(repoPath);

  let branch = runGit(repoPath, ['rev-parse', '--abbrev-ref', 'HEAD'])?.trim() || null;
  if (!branch) {
    const sym = runGit(repoPath, ['symbolic-ref', '--short', 'HEAD'])?.trim();
    if (sym) branch = sym;
  }

  const worktrees = parseWorktreeList(runGit(repoPath, ['worktree', 'list', '--porcelain']), worktreePath);
  const gitDotPath = path.join(worktreePath, '.git');
  let isLinkedWorktree = false;
  try {
    isLinkedWorktree = fs.existsSync(gitDotPath) && fs.statSync(gitDotPath).isFile();
  } catch {}

  const fileMap = new Map<string, EvidenceGitFileStat>();
  parseNumstatIntoMap(runGit(repoPath, ['diff', '--cached', '--numstat']), fileMap);
  parseNumstatIntoMap(runGit(repoPath, ['diff', '--numstat']), fileMap);

  const porcelain = runGit(repoPath, ['status', '--porcelain']);
  if (porcelain) {
    for (const line of porcelain.split(/\r?\n/)) {
      if (line.length < 4) continue;
      const xy = line.slice(0, 2);
      const rawFile = line.slice(3).trim();
      const arrowIdx = rawFile.indexOf(' -> ');
      const filePath = arrowIdx !== -1 ? rawFile.slice(arrowIdx + 4) : rawFile;
      const status = mapPorcelainStatus(xy);

      const existing = fileMap.get(filePath);
      if (existing) {
        existing.status = status;
      } else {
        fileMap.set(filePath, {
          path: filePath,
          status,
          insertions: 0,
          deletions: 0
        });
      }
    }
  }

  const files = Array.from(fileMap.values()).sort((a, b) => a.path.localeCompare(b.path));
  let insertions = 0;
  let deletions = 0;
  for (const f of files) {
    insertions += f.insertions;
    deletions += f.deletions;
  }

  const stagedDiff = runGit(repoPath, ['diff', '--cached', '--no-color']) || '';
  const unstagedDiff = runGit(repoPath, ['diff', '--no-color']) || '';
  const combinedDiff = [stagedDiff.trim(), unstagedDiff.trim()].filter(Boolean).join('\n');
  const { snippet, truncated } = capDiffSnippet(combinedDiff);

  return {
    available: true,
    branch,
    worktreePath,
    isLinkedWorktree,
    worktrees,
    files,
    totalFiles: files.length,
    insertions,
    deletions,
    diffSnippet: snippet,
    truncated
  };
}
