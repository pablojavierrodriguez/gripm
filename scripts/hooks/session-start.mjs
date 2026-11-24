#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

function readStdin() {
  if (process.stdin.isTTY) return Promise.resolve('');
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => { data += chunk; });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', () => resolve(data));
  });
}

function resolveWorkspace(input) {
  if (typeof input?.cwd === 'string' && input.cwd.trim()) return input.cwd;
  if (typeof input?.workspacePath === 'string' && input.workspacePath.trim()) return input.workspacePath;
  if (Array.isArray(input?.workspacePaths) && typeof input.workspacePaths[0] === 'string') {
    return input.workspacePaths[0];
  }
  return process.cwd();
}

function countFromTasksDir(tasksDir) {
  const counts = { open: 0, doing: 0, review: 0, ready: 0 };
  const buf = Buffer.allocUnsafe(512);
  for (const entry of fs.readdirSync(tasksDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    const fd = fs.openSync(path.join(tasksDir, entry.name), 'r');
    let bytes = 0;
    try {
      bytes = fs.readSync(fd, buf, 0, 512, 0);
    } finally {
      fs.closeSync(fd);
    }
    const head = buf.toString('utf8', 0, bytes);
    const match = head.match(/^status:\s*['"]?([a-zA-Z_-]+)['"]?/m);
    const status = (match?.[1] || 'draft').toLowerCase();
    if (status === 'done') continue;
    counts.open += 1;
    if (status === 'doing') counts.doing += 1;
    else if (status === 'review') counts.review += 1;
    else if (status === 'ready') counts.ready += 1;
  }
  return counts;
}

function countFromBacklogJson(jsonPath) {
  const counts = { open: 0, doing: 0, review: 0, ready: 0 };
  const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const tasks = Array.isArray(parsed?.tasks) ? parsed.tasks : Array.isArray(parsed) ? parsed : [];
  for (const task of tasks) {
    const status = String(task?.status || 'draft').toLowerCase();
    if (status === 'done') continue;
    counts.open += 1;
    if (status === 'doing') counts.doing += 1;
    else if (status === 'review') counts.review += 1;
    else if (status === 'ready') counts.ready += 1;
  }
  return counts;
}

async function main() {
  const raw = await readStdin();
  let input = {};
  if (raw.trim()) {
    try { input = JSON.parse(raw); } catch { input = {}; }
  }

  const workspace = resolveWorkspace(input);
  const tasksDir = path.join(workspace, 'backlog', 'tasks');
  const backlogJson = path.join(workspace, '.gripm', 'backlog.json');

  let counts = null;
  if (fs.existsSync(tasksDir) && fs.statSync(tasksDir).isDirectory()) {
    counts = countFromTasksDir(tasksDir);
  } else if (fs.existsSync(backlogJson) && fs.statSync(backlogJson).isFile()) {
    counts = countFromBacklogJson(backlogJson);
  }

  if (!counts) {
    process.stdout.write('{}\n');
    return;
  }

  const line = `Gripm backlog active: ${counts.open} open (${counts.doing} doing, ${counts.review} review, ${counts.ready} ready).`;
  process.stdout.write(JSON.stringify({
    injectSteps: [{ systemMessage: { systemMessage: line } }],
  }) + '\n');
}

main().catch(() => {
  process.stdout.write('{}\n');
});
