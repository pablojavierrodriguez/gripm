#!/usr/bin/env node
/**
 * gripm MCP Server (Model Context Protocol)
 * stdio-based JSON-RPC 2.0 server for AI Agents (Cursor, Claude Code, Antigravity, etc.)
 * Provides tools to read and mutate the gripm backlog without friction.
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { formatUpdateBanner, checkForUpdates, getCachedUpdateInfo, semverGreaterThan } from './updateChecker.js';
import { CANONICAL_TOOLS } from './mcpToolSchemas.ts';
import { SLIM_SERVER_TOOLS } from './mcpSchemasSlim.ts';
import { handleSlimMcpToolCall, isSlimMcpTool } from './mcpSlimDispatcher.ts';
import {
  handleMcpAppToolCall,
  isMcpAppTool,
  listMcpResources,
  readMcpResource
} from './mcpAppHandlers.ts';
import {
  handleMcpEvidenceToolCall,
  isMcpEvidenceTool
} from './mcpEvidenceHandlers.ts';
import {
  handleMcpContextToolCall,
  isMcpContextTool
} from './mcpContextHandlers.ts';
import {
  handleMcpGithubToolCall,
  isMcpGithubTool
} from './mcpGithubHandlers.ts';
import {
  handleMcpTaskToolCall,
  isMcpTaskTool
} from './mcpHandlers/taskToolHandlers.ts';
import {
  handleMcpProjectHealthToolCall,
  isMcpProjectHealthTool
} from './mcpHandlers/projectHealthToolHandlers.ts';
import {
  type McpRoot,
  type RegistryData,
  resolveWorkspaceRegistry
} from './mcpWorkspaceResolver.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

let currentVersion = '0.5.0';
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  if (pkg.version) currentVersion = pkg.version;
} catch {}

const cliArgs = process.argv.slice(2);
const isHelp = cliArgs.some(a => ['--help', '-h', '--h', '-help'].includes(a)) || cliArgs[0] === 'help';
if (isHelp) {
  console.log(`
  gripm-mcp - Model Context Protocol (MCP) server for AI agents

  Usage:
    gripm mcp [options]
    gripm-mcp [options]

  Description:
    Starts the Gripm MCP server over stdio (JSON-RPC 2.0).
    Defaults to slim mode (6 high-level tools) while retaining full runtime
    backwards compatibility for all 27 classic tool names.

  Options:
    --tools <slim|full>   Tool catalog in tools/list (default: slim; or GRIPM_MCP_TOOLS=full)
    --repo, -r <path>     Target repository root (default: current directory)
    --version, -v         Show installed version
    --help, -h            Show this help
`);
  process.exit(0);
}

if (cliArgs.includes('--version') || cliArgs.includes('-v')) {
  console.log(currentVersion);
  process.exit(0);
}

// Non-blocking update check for MCP server (outputs to stderr to keep stdout JSON-RPC clean)
try {
  const cached = getCachedUpdateInfo(currentVersion);
  if (cached && cached.hasUpdate) {
    process.stderr.write('\n' + formatUpdateBanner(currentVersion, cached.latestVersion) + '\n\n');
  }
  checkForUpdates(currentVersion).then((res) => {
    const isNewerThanCached = cached?.latestVersion && semverGreaterThan(res.latestVersion, cached.latestVersion);
    if (res.hasUpdate && (!cached?.hasUpdate || isNewerThanCached)) {
      process.stderr.write('\n' + formatUpdateBanner(currentVersion, res.latestVersion) + '\n\n');
    }
  }).catch(() => {});
} catch {}

function getRegistry(explicitRepoPath?: string): RegistryData {
  return resolveWorkspaceRegistry({
    rootDir: ROOT_DIR,
    argv: process.argv.slice(2),
    mcpRoots: cachedMcpRoots,
    explicitRepoPath
  });
}

let clientSupportsRoots = false;
let cachedMcpRoots: McpRoot[] = [];
let rootsFetched = false;
let rootsFetchPromise: Promise<void> | null = null;
let serverRequestSeq = 0;

interface PendingClientRequest {
  resolve: (result: any) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

const pendingClientRequests = new Map<string | number, PendingClientRequest>();

function sendClientRequest(method: string, params: Record<string, any> = {}, timeoutMs = 1500): Promise<any> {
  const reqId = `gripm-srv-${++serverRequestSeq}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingClientRequests.delete(reqId);
      reject(new Error(`Timeout waiting for client response to ${method}`));
    }, timeoutMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    pendingClientRequests.set(reqId, { resolve, reject, timer });
    sendJsonRpc({
      jsonrpc: '2.0',
      id: reqId,
      method,
      params
    });
  });
}

function requestMcpRoots(): Promise<void> {
  if (!clientSupportsRoots) {
    rootsFetched = true;
    return Promise.resolve();
  }
  const p = sendClientRequest('roots/list', {}, 1500)
    .then((result) => {
      if (result && Array.isArray(result.roots)) {
        cachedMcpRoots = result.roots;
      }
      rootsFetched = true;
    })
    .catch(() => {
      // Non-blocking fallback: if client does not respond or errors on roots/list, proceed with existing registry/cwd
      rootsFetched = true;
    })
    .finally(() => {
      if (rootsFetchPromise === p) {
        rootsFetchPromise = null;
      }
    });
  rootsFetchPromise = p;
  return p;
}

async function ensureMcpRoots(): Promise<void> {
  if (!clientSupportsRoots || rootsFetched) return;
  if (rootsFetchPromise) {
    await rootsFetchPromise;
    return;
  }
  await requestMcpRoots();
}

function resolveMcpToolsMode(argv: string[]): 'slim' | 'full' {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--tools' && argv[i + 1]) {
      return argv[i + 1].trim().toLowerCase() === 'full' ? 'full' : 'slim';
    }
    if (argv[i].startsWith('--tools=')) {
      return argv[i].slice('--tools='.length).trim().toLowerCase() === 'full' ? 'full' : 'slim';
    }
  }
  return String(process.env.GRIPM_MCP_TOOLS || '').trim().toLowerCase() === 'full' ? 'full' : 'slim';
}

// Tool definitions for MCP tools/list (DEV-426: 6 model-visible slim tools + 5 app-only UI tools by default, --tools full for 27 classic tools)
const TOOLS_MODE = resolveMcpToolsMode(cliArgs);
const TOOLS = TOOLS_MODE === 'full' ? CANONICAL_TOOLS : SLIM_SERVER_TOOLS;

// Tool execution handler (runtime dispatch supports BOTH slim and all 27 classic tools in any mode)
async function handleToolCall(rawName: string, args: Record<string, unknown>): Promise<unknown> {
  await ensureMcpRoots();
  const explicitRepoPath = typeof args?.repoPath === 'string' ? args.repoPath : undefined;
  const registry = getRegistry(explicitRepoPath);
  const name = rawName;

  if (isSlimMcpTool(name)) {
    return handleSlimMcpToolCall(name, args, registry, ROOT_DIR);
  }

  if (isMcpAppTool(name)) {
    return handleMcpAppToolCall(name, args, registry);
  }

  if (isMcpEvidenceTool(name)) {
    return handleMcpEvidenceToolCall(name, args, registry);
  }

  if (isMcpContextTool(name)) {
    return handleMcpContextToolCall(name, args, registry);
  }

  if (isMcpGithubTool(name)) {
    return handleMcpGithubToolCall(name, args, registry);
  }

  if (isMcpTaskTool(name)) {
    return handleMcpTaskToolCall(name, args, registry);
  }

  if (isMcpProjectHealthTool(name)) {
    return handleMcpProjectHealthToolCall(name, args, registry, ROOT_DIR);
  }

  throw new Error(`Herramienta desconocida: ${name}`);
}

// SEC-03: Validate CLI flags and registry containment at startup
try {
  getRegistry();
} catch (startupErr: any) {
  console.error(startupErr.message);
  process.exit(1);
}

// JSON-RPC stdio event loop (AC #3: omit output: process.stdout to prevent escape sequences / terminal echo polluting JSON-RPC channel)
const rl = readline.createInterface({
  input: process.stdin,
  terminal: false
});

// AC #1: Clean termination handlers on stdin close/end, SIGINT, and SIGTERM to prevent zombie processes
const handleExit = () => {
  try { rl.close(); } catch {}
  process.exit(0);
};
process.stdin.on('close', handleExit);
process.stdin.on('end', handleExit);
process.on('SIGINT', handleExit);
process.on('SIGTERM', handleExit);

function sendJsonRpc(response: any) {
  process.stdout.write(JSON.stringify(response) + '\n');
}

rl.on('line', async (line) => {
  if (!line.trim()) return;
  try {
    const request = JSON.parse(line);
    const { id, method, params } = request;

    // Handle JSON-RPC responses from client to server-initiated requests (e.g. roots/list)
    if (id !== undefined && !method) {
      const pending = pendingClientRequests.get(id);
      if (pending) {
        clearTimeout(pending.timer);
        pendingClientRequests.delete(id);
        if (request.error) {
          pending.reject(new Error(request.error.message || 'Client request error'));
        } else {
          pending.resolve(request.result);
        }
      }
      return;
    }

    if (method === 'initialize') {
      clientSupportsRoots = Boolean(params?.capabilities?.roots);
      cachedMcpRoots = [];
      rootsFetched = !clientSupportsRoots;
      rootsFetchPromise = null;
      sendJsonRpc({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: {
            tools: {},
            resources: {}
          },
          serverInfo: {
            name: 'gripm-mcp',
            version: '1.0.0'
          }
        }
      });
      return;
    }

    if (method === 'notifications/initialized') {
      if (clientSupportsRoots && !rootsFetchPromise) {
        requestMcpRoots().catch(() => {});
      }
      return;
    }

    if (method === 'notifications/roots/list_changed') {
      if (clientSupportsRoots) {
        rootsFetched = false;
        requestMcpRoots().catch(() => {});
      }
      return;
    }

    if (method === 'resources/list') {
      sendJsonRpc({
        jsonrpc: '2.0',
        id,
        result: {
          resources: listMcpResources()
        }
      });
      return;
    }

    if (method === 'resources/read') {
      const uri = params?.uri;
      if (!uri || typeof uri !== 'string') {
        sendJsonRpc({
          jsonrpc: '2.0',
          id,
          error: {
            code: -32602,
            message: 'Missing or invalid resource uri'
          }
        });
        return;
      }
      try {
        const res = readMcpResource(uri, ROOT_DIR);
        sendJsonRpc({
          jsonrpc: '2.0',
          id,
          result: res
        });
      } catch (resErr: any) {
        sendJsonRpc({
          jsonrpc: '2.0',
          id,
          error: {
            code: resErr?.code || -32603,
            message: resErr?.message || `Failed to read resource: ${uri}`
          }
        });
      }
      return;
    }

    if (method === 'tools/list') {
      sendJsonRpc({
        jsonrpc: '2.0',
        id,
        result: {
          tools: TOOLS
        }
      });
      return;
    }

    if (method === 'tools/call') {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};

      try {
        const result = await handleToolCall(toolName, toolArgs);
        if (
          result &&
          typeof result === 'object' &&
          '__mcpAppResult' in result &&
          result.__mcpAppResult &&
          'contentText' in result
        ) {
          sendJsonRpc({
            jsonrpc: '2.0',
            id,
            result: {
              content: [
                {
                  type: 'text',
                  text: String(result.contentText)
                }
              ],
              structuredContent: 'structuredContent' in result ? result.structuredContent : undefined
            }
          });
        } else {
          sendJsonRpc({
            jsonrpc: '2.0',
            id,
            result: {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(result, null, 2)
                }
              ]
            }
          });
        }
      } catch (toolErr: any) {
        sendJsonRpc({
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [
              {
                type: 'text',
                text: `Error ejecutando ${toolName}: ${toolErr.message}`
              }
            ]
          }
        });
      }
      return;
    }

    // Unknown method
    if (id !== undefined) {
      sendJsonRpc({
        jsonrpc: '2.0',
        id,
        error: {
          code: -32601,
          message: `Método desconocido: ${method}`
        }
      });
    }
  } catch (parseErr: any) {
    sendJsonRpc({
      jsonrpc: '2.0',
      id: null,
      error: {
        code: -32700,
        message: 'Parse error: invalid JSON'
      }
    });
  }
});
