#!/usr/bin/env node
/**
 * scripts/test-product-context.js - DEV-404
 *
 * Headless unit & integration tests for Living Product Context:
 * - Graceful zero-file empty state
 * - Discovery of DOMAIN.md, .agents/rules/*.md, and docs/adr/*.md
 * - Keyword query filtering and includeContent=false compact mode
 * - Safe scaffoldDomainMd() and 409 conflict when DOMAIN.md already exists
 * - Symlink path containment protection
 * - REST routes and MCP handler (gripm_get_product_context)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  getProductContext,
  ProductContextError,
  scaffoldDomainMd
} from '../server/services/productContextService.ts';
import { handleProductContextRoutes } from '../server/routes/productContext.ts';
import { handleMcpContextToolCall, isMcpContextTool } from '../scripts/mcpContextHandlers.ts';

function createTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeMockRes() {
  const state = { status: 200, headers: {}, body: '' };
  return {
    state,
    set statusCode(code) {
      state.status = code;
    },
    get statusCode() {
      return state.status;
    },
    setHeader(key, value) {
      state.headers[String(key).toLowerCase()] = value;
    },
    writeHead(status, headers = {}) {
      state.status = status;
      Object.assign(state.headers, headers);
    },
    end(chunk = '') {
      state.body = String(chunk);
    }
  };
}

function makeMockReq(method, url, body) {
  const listeners = {};
  const req = {
    method,
    url,
    headers: { 'content-type': 'application/json' },
    on(event, cb) {
      listeners[event] = cb;
      if (event === 'end') {
        queueMicrotask(() => {
          if (body !== undefined && listeners.data) {
            listeners.data(Buffer.from(JSON.stringify(body)));
          }
          cb();
        });
      }
      return req;
    }
  };
  return req;
}

const tempRoot = createTempDir('gripm-context-test-');
const outsideDir = createTempDir('gripm-context-outside-');

try {
  // 1. Zero-file serene empty state
  const emptyCtx = getProductContext(tempRoot, { projectName: 'EmptyRepo' });
  assert.equal(emptyCtx.domain, null);
  assert.equal(emptyCtx.invariants.length, 0);
  assert.equal(emptyCtx.adrs.length, 0);
  assert.equal(emptyCtx.counts.total, 0);
  assert.equal(emptyCtx.counts.hasDomain, false);

  // 2. Scaffold DOMAIN.md & verify 409 on duplicate
  const scaffolded = scaffoldDomainMd(tempRoot, 'Acme App');
  assert.equal(scaffolded.ok, true);
  assert.equal(scaffolded.relativePath, 'DOMAIN.md');
  assert.ok(fs.existsSync(path.join(tempRoot, 'DOMAIN.md')));
  assert.match(scaffolded.document.title, /Acme App/);

  assert.throws(
    () => scaffoldDomainMd(tempRoot, 'Acme App'),
    (err) => err instanceof ProductContextError && err.statusCode === 409
  );

  // 3. Add invariants and ADRs (plus template/README that must be ignored)
  fs.mkdirSync(path.join(tempRoot, '.agents', 'rules'), { recursive: true });
  fs.mkdirSync(path.join(tempRoot, 'docs', 'adr'), { recursive: true });

  fs.writeFileSync(
    path.join(tempRoot, '.agents', 'rules', 'billing-invariants.md'),
    '# Billing Invariants\n\nNever charge an invoice twice.\n\n## Idempotency\nUse idempotency keys.\n',
    'utf8'
  );
  fs.writeFileSync(
    path.join(tempRoot, 'docs', 'adr', 'README.md'),
    '# ADR Index\n',
    'utf8'
  );
  fs.writeFileSync(
    path.join(tempRoot, 'docs', 'adr', '0000-plantilla.md'),
    '# ADR Template\n',
    'utf8'
  );
  fs.writeFileSync(
    path.join(tempRoot, 'docs', 'adr', '0001-event-sourcing.md'),
    '# ADR 0001 - Event Sourcing\n\n**Status:** Accepted\n\nStore immutable billing events.\n',
    'utf8'
  );

  // Symlink escape attempt outside repo must be ignored
  const secretFile = path.join(outsideDir, 'secret.md');
  fs.writeFileSync(secretFile, '# Secret Outside Repo\n', 'utf8');
  try {
    fs.symlinkSync(secretFile, path.join(tempRoot, '.agents', 'rules', 'escaped.md'));
  } catch {
    // Skip symlink creation if platform disallows symlinks
  }

  const fullCtx = getProductContext(tempRoot, { projectName: 'Acme App' });
  assert.ok(fullCtx.domain);
  assert.equal(fullCtx.invariants.length, 1);
  assert.equal(fullCtx.invariants[0].title, 'Billing Invariants');
  assert.deepEqual(fullCtx.invariants[0].headings, ['Idempotency']);
  assert.equal(fullCtx.adrs.length, 1);
  assert.equal(fullCtx.adrs[0].title, 'ADR 0001 - Event Sourcing');
  assert.equal(fullCtx.adrs[0].status, 'Accepted');
  assert.equal(fullCtx.counts.total, 3);

  // 4. Query filter & compact includeContent=false
  const filtered = getProductContext(tempRoot, { query: 'idempotency', includeContent: false });
  assert.equal(filtered.invariants.length, 1);
  assert.equal(filtered.invariants[0].content, undefined);
  assert.equal(filtered.adrs.length, 0);

  // 5. REST routes GET /api/product-context & POST /api/product-context/scaffold-domain
  const mockProject = { id: 'acme', name: 'Acme App', repoPath: tempRoot, codePrefix: 'ACM' };
  const mockRegistry = { projects: [mockProject], activeProjectId: 'acme' };

  const getRes = makeMockRes();
  const handledGet = await handleProductContextRoutes(
    makeMockReq('GET', '/api/product-context?projectId=acme'),
    getRes,
    '/api/product-context',
    mockProject,
    mockRegistry
  );
  assert.equal(handledGet, true);
  assert.equal(getRes.state.status, 200);
  const parsedGet = JSON.parse(getRes.state.body);
  assert.equal(parsedGet.ok, true);
  assert.equal(parsedGet.data.counts.total, 3);

  const conflictRes = makeMockRes();
  await handleProductContextRoutes(
    makeMockReq('POST', '/api/product-context/scaffold-domain', { projectId: 'acme' }),
    conflictRes,
    '/api/product-context/scaffold-domain',
    mockProject,
    mockRegistry
  );
  assert.equal(conflictRes.state.status, 409);

  // 6. MCP handler gripm_get_product_context
  assert.equal(isMcpContextTool('gripm_get_product_context'), true);
  const mcpResult = await handleMcpContextToolCall(
    'gripm_get_product_context',
    { repoPath: tempRoot, section: 'adrs' },
    mockRegistry
  );
  assert.equal(mcpResult.adrs.length, 1);
  assert.equal(mcpResult.domain, null);

  console.log('✅ test-product-context.js passed (6/6 checks)');
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
  fs.rmSync(outsideDir, { recursive: true, force: true });
}
