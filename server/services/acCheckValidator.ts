/**
 * server/services/acCheckValidator.ts
 *
 * SEC-01 allowlist validator for declarative Acceptance Criteria checks (DEV-403).
 * Never spawns any process.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { AcCheckKind, AcCheckSpec } from '../../src/types/evidence.ts';
import { validateVerifyCommand } from './backlog/gatekeeperSecurity.ts';

const ALLOWED_KINDS: readonly AcCheckKind[] = ['script', 'rule', 'gate', 'test'];
const ALLOWED_GATES = new Set(['check-loc', 'qa']);
const SHELL_METACHARS_RE = /[|&;`$()<>\n\r'"]/;
const WHITESPACE_RE = /\s/;
const SCRIPT_NAME_RE = /^[a-zA-Z0-9:_\-.]+$/;
const RULE_ID_RE = /^UX-\d{3}$/;
const TEST_PATH_RE = /^[a-zA-Z0-9_\-./]+\.(js|mjs|cjs|ts)$/;

export interface AcCheckValidationResult {
  valid: boolean;
  reason?: string;
  executable?: string;
  args?: string[];
  displayCommand?: string;
}

function readPackageScripts(repoPath: string): Record<string, string> | null {
  const pkgPath = path.join(repoPath, 'package.json');
  if (!fs.existsSync(pkgPath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    if (parsed && typeof parsed.scripts === 'object' && parsed.scripts !== null) {
      return parsed.scripts as Record<string, string>;
    }
    return {};
  } catch {
    return null;
  }
}

/**
 * SEC-01 strict allowlist validation for declarative AC check references.
 * Never spawns any process.
 */
export function validateAcCheck(spec: AcCheckSpec | undefined | null, repoPath: string): AcCheckValidationResult {
  if (!spec || typeof spec !== 'object') {
    return { valid: false, reason: 'Missing declarative check specification.' };
  }

  if (!ALLOWED_KINDS.includes(spec.kind)) {
    return {
      valid: false,
      reason: `Unsupported check kind '${String(spec.kind)}'. Allowed: ${ALLOWED_KINDS.join(', ')}.`
    };
  }

  if (typeof spec.target !== 'string' || !spec.target.trim()) {
    return { valid: false, reason: 'Check target must be a non-empty string.' };
  }

  const target = spec.target.trim();

  if (SHELL_METACHARS_RE.test(target)) {
    return {
      valid: false,
      reason: 'Check target contains forbidden shell metacharacters.'
    };
  }

  if (WHITESPACE_RE.test(target)) {
    return {
      valid: false,
      reason: 'Check target must not contain whitespace.'
    };
  }

  if (target.includes('..')) {
    return {
      valid: false,
      reason: "Check target must not contain '..' path traversal sequences."
    };
  }

  if (path.isAbsolute(target) || target.startsWith('/') || target.startsWith('\\') || /^[a-zA-Z]:[/\\]/.test(target)) {
    return {
      valid: false,
      reason: 'Check target must not be an absolute path.'
    };
  }

  const resolvedRepo = path.resolve(repoPath);

  if (spec.kind === 'script') {
    if (!SCRIPT_NAME_RE.test(target)) {
      return {
        valid: false,
        reason: `Invalid npm script name '${target}'.`
      };
    }
    const scripts = readPackageScripts(resolvedRepo);
    if (!scripts || !Object.prototype.hasOwnProperty.call(scripts, target)) {
      return {
        valid: false,
        reason: `Script '${target}' is not defined in package.json.`
      };
    }
    const cmd = target === 'test' ? 'npm test' : `npm run ${target}`;
    const gatekeeper = validateVerifyCommand(cmd, resolvedRepo);
    if (!gatekeeper.valid) {
      return {
        valid: false,
        reason: gatekeeper.reason || `Script '${target}' rejected by SEC-01 validator.`
      };
    }
    const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const args = target === 'test' ? ['test'] : ['run', target];
    return { valid: true, executable: npmBin, args, displayCommand: cmd };
  }

  if (spec.kind === 'rule') {
    if (!RULE_ID_RE.test(target)) {
      return {
        valid: false,
        reason: `Invalid UX rule ID '${target}'. Expected uppercase format UX-NNN.`
      };
    }
    return { valid: true, displayCommand: `playbook audit-ux --json (rule:${target})` };
  }

  if (spec.kind === 'gate') {
    if (!ALLOWED_GATES.has(target)) {
      return {
        valid: false,
        reason: `Unsupported gate '${target}'. Allowed gates: check-loc, qa.`
      };
    }
    return {
      valid: true,
      displayCommand: target === 'check-loc' ? 'playbook check-loc --json' : 'playbook gate-qa'
    };
  }

  // kind === 'test'
  if (!TEST_PATH_RE.test(target)) {
    return {
      valid: false,
      reason: `Invalid relative test path '${target}'. Allowed extensions: .js, .mjs, .cjs, .ts.`
    };
  }

  const fullPath = path.resolve(resolvedRepo, target);
  const rel = path.relative(resolvedRepo, fullPath);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return {
      valid: false,
      reason: `Test path '${target}' escapes the repository root.`
    };
  }

  if (!fs.existsSync(fullPath)) {
    return {
      valid: false,
      reason: `Test file '${target}' does not exist in repository.`
    };
  }

  try {
    const stat = fs.statSync(fullPath);
    if (!stat.isFile()) {
      return {
        valid: false,
        reason: `Test path '${target}' is not a regular file.`
      };
    }
    const realRepo = fs.realpathSync(resolvedRepo);
    const realTarget = fs.realpathSync(fullPath);
    const realRel = path.relative(realRepo, realTarget);
    if (realRel.startsWith('..') || path.isAbsolute(realRel)) {
      return {
        valid: false,
        reason: `Test file '${target}' resolves outside the repository root.`
      };
    }
  } catch {
    return {
      valid: false,
      reason: `Cannot inspect test file '${target}'.`
    };
  }

  const args = target.endsWith('.ts') ? ['--experimental-strip-types', target] : [target];
  return {
    valid: true,
    executable: process.execPath,
    args,
    displayCommand: `node ${args.join(' ')}`
  };
}
