/**
 * src/types/gripm-playbook.ts
 *
 * Ambient type declarations for @gripm/playbook package exports.
 * @gripm/playbook ships plain ESM/CJS without bundled .d.ts files.
 */

declare module '@gripm/playbook/audit-engine' {
  export interface AuditEngineScanResult {
    score: number;
    stack?: string[];
    summary: {
      totalFilesScanned: number;
      locViolationsCount: number;
      suppressionsCount: number;
      todosCount: number;
      testFramework: string | null;
      verifyCommand: string | null;
      stack?: string | null;
    };
    rules?: {
      loc?: boolean;
      suppressions?: boolean;
      debtMarkers?: boolean;
      consoleLog?: boolean;
      testRunner?: boolean;
    };
    loc: {
      maxLines: number;
      warnLines: number;
      violations: Array<{ file: string; lines: number; status: string }>;
    };
    quality: {
      suppressions: Array<{ file: string; line: number; type: string; snippet: string }>;
    };
    todos: Array<{ id: string; file: string; line: number; type: string; text: string; snippet: string }>;
    tests: {
      detected: boolean;
      framework: string | null;
      verifyCommand: string | null;
      hasTests: boolean;
    };
  }

  export interface AuditEngineDetectTestsResult {
    detected: boolean;
    framework: string | null;
    verifyCommand: string | null;
    hasTests: boolean;
  }

  export function scanCodebase(rootDir?: string, options?: object): Promise<AuditEngineScanResult>;
  export function detectTests(rootDir?: string): AuditEngineDetectTestsResult;
  export function computeHealthScore(params: object): number;
  export function runCli(args?: string[]): Promise<void>;
}

declare module '@gripm/playbook/check-loc' {
  export const DEFAULT_MAX_LINES: number;
  export const DEFAULT_EXTENSIONS: Set<string>;
  export const DEFAULT_IGNORED_DIRS: Set<string>;

  export interface CheckLocIgnoreRule {
    pattern?: string;
    regex?: RegExp;
    negated?: boolean;
    dirOnly?: boolean;
  }

  export function countFileLines(filePath: string): number;
  export function isIgnored(
    relPath: string,
    isDir: boolean,
    ignoreRules: CheckLocIgnoreRule[] | Set<string>,
    ignoredDirs?: Set<string> | string[]
  ): boolean;
  export function parseIgnoreFile(filePath: string): CheckLocIgnoreRule[];
  export function parseIgnoreLines(lines: string[]): CheckLocIgnoreRule[];
  export function runCli(args?: string[]): Promise<void>;
}

declare module '@gripm/playbook/validate-commit' {
  export function validateCommitMessage(message: string): { valid: boolean; errors: string[] };
}

declare module '@gripm/playbook/scripts/lib/anti-slop.mjs' {
  export interface AntiSlopCheckResult {
    passed: boolean;
    failures: string[];
    diagnostics: Array<{ code: string; message: string; file?: string | null; line?: number | null }>;
    warnings: string[];
  }

  export function checkDiffAntiSlop(projectRoot: string): AntiSlopCheckResult;
  export function inspectDiffText(diffText: string): string[];
}
