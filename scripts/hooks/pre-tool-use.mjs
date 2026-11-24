#!/usr/bin/env node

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

function collectRequestedStatuses(args) {
  const statuses = [];
  if (!args || typeof args !== 'object') return statuses;
  if (typeof args.status === 'string') statuses.push(args.status);
  if (args.updates && typeof args.updates.status === 'string') statuses.push(args.updates.status);
  if (Array.isArray(args.tasks)) {
    for (const task of args.tasks) {
      if (task && typeof task.status === 'string') statuses.push(task.status);
    }
  }
  return statuses;
}

async function main() {
  const raw = await readStdin();
  let input = {};
  if (raw.trim()) {
    try { input = JSON.parse(raw); } catch { input = {}; }
  }

  const toolName = String(input?.toolCall?.name || '');
  const isUpdateTool =
    toolName.includes('gripm_update_task') || toolName.includes('gripm_bulk_update_tasks');

  if (!isUpdateTool) {
    process.stdout.write('{}\n');
    return;
  }

  const args = input?.toolCall?.args || {};
  const statuses = collectRequestedStatuses(args);
  const wantsDone = statuses.some((s) => s.trim().toLowerCase() === 'done');
  const isReleaseContext =
    process.env.GRIPM_RELEASE_CONTEXT === '1' || args.releaseContext === true;

  if (wantsDone && !isReleaseContext) {
    process.stdout.write(JSON.stringify({
      decision: 'force_ask',
      reason: "Gripm invariant: 'ready' is the terminal dev state. Promoting to 'done' is reserved for verified production releases. Confirm if this is an authorized release deployment.",
    }) + '\n');
    return;
  }

  process.stdout.write('{}\n');
}

main().catch(() => {
  process.stdout.write('{}\n');
});
