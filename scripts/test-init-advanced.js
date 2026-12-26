#!/usr/bin/env node

/**
 * scripts/test-init-advanced.js - Advanced Gripm Suite Onboarding & Init Tests
 *
 * Verifies:
 * 8. DEV-361 granular Playbook selection, empty harness rejection, CLI failure handling
 * 9. Non-interactive flag parity & granular overrides (--no-skill, --no-scripts, --no-gitignore)
 * 10. DEV-354 Codebase Diagnostic & Smart Profile Recommendation
 * 11. DEV-354 Auto-configuration of verifyCommand in .gripm/config.json
 * 12. DEV-354 Opt-in TODO import to backlog/tasks/ & predictable non-interactive mode
 * 13. DEV-373 Progressive tier presets (lite, standard, strict) & selective playbook sync
 * 14. DEV-374 Multi-harness non-destructive idempotent MCP auto-configuration
 */

import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runInitWizard } from './initScaffold.js';
import { runInitAdvancedTierChecks } from './testHelpers/initAdvancedTierChecks.js';

console.log('🧪 Running Gripm Suite Advanced Init Tests (DEV-354 / DEV-361 / DEV-373 / DEV-374)...');

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-test-init-advanced-'));

function cleanup() {
  if (fs.existsSync(tempRoot)) {
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    } catch {}
  }
}

process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(1); });
process.on('SIGTERM', () => { cleanup(); process.exit(1); });

try {
  // --- 8. DEV-361: Exact granular Playbook selection and explicit empty harness rejection ---
  {
    console.log('  Testing granular Playbook selection and empty harness rejection...');
    const repoGranular = path.join(tempRoot, 'granular-playbook-repo');
    fs.mkdirSync(repoGranular, { recursive: true });
    const userFile = path.join(repoGranular, 'user-notes.md');
    fs.writeFileSync(userFile, 'Keep this file unchanged.\n', 'utf8');
    fs.mkdirSync(path.join(repoGranular, '.gripm'), { recursive: true });
    fs.writeFileSync(path.join(repoGranular, '.gripm/config.json'), JSON.stringify({
      theme: 'light',
      verifyCommand: 'npm test'
    }, null, 2), 'utf8');

    const stubScript = path.join(tempRoot, 'mock-playbook-cli.mjs');
    const argvLogFile = path.join(tempRoot, 'mock-playbook-argv.json');
    const stubCode = `
      import fs from 'node:fs';
      fs.writeFileSync(${JSON.stringify(argvLogFile)}, JSON.stringify(process.argv), 'utf8');
      process.exit(Number(process.env.PLAYBOOK_EXIT_CODE || 0));
    `;
    fs.writeFileSync(stubScript, stubCode, 'utf8');
    process.env.GRIPM_PLAYBOOK_CLI = stubScript;

    try {
      const res = await runInitWizard(repoGranular, {
        isInteractive: false,
        yes: true,
        profile: 'custom',
        speedMode: 'granular',
        playbook: true,
        playbookOptions: {
          harnesses: ['cursor', 'claude'],
          skills: ['principal-engineer'],
          rules: ['git-workflow'],
          scripts: ['gate:qa'],
          docs: ['domain'],
          preset: 'strict',
          automation: 'manual'
        }
      });

      assert.strictEqual(res.playbook, true);
      const argv = JSON.parse(fs.readFileSync(argvLogFile, 'utf8'));
      const expectedPairs = [
        ['--harness', 'cursor'],
        ['--harness', 'claude'],
        ['--skills', 'principal-engineer'],
        ['--rules', 'git-workflow'],
        ['--scripts', 'gate:qa'],
        ['--docs', 'domain'],
        ['--preset', 'strict'],
        ['--automation', 'manual'],
        ['--mode', 'custom']
      ];
      for (const [flag, value] of expectedPairs) {
        assert.ok(
          argv.some((argument, index) => argument === flag && argv[index + 1] === value),
          `Expected ${flag} ${value}`
        );
      }

      const config = JSON.parse(fs.readFileSync(path.join(repoGranular, '.gripm/config.json'), 'utf8'));
      assert.strictEqual(config.preset, 'strict');
      assert.strictEqual(config.automation, 'manual');
      assert.strictEqual(config.theme, 'light', 'Existing Board config settings must be preserved');
      assert.strictEqual(config.verifyCommand, 'npm test');
      assert.strictEqual(fs.readFileSync(userFile, 'utf8'), 'Keep this file unchanged.\n');

      const repoNoHarness = path.join(tempRoot, 'empty-playbook-harness-repo');
      fs.mkdirSync(repoNoHarness, { recursive: true });
      await assert.rejects(() => runInitWizard(repoNoHarness, {
        isInteractive: false,
        yes: true,
        profile: 'custom',
        speedMode: 'granular',
        playbook: true,
        playbookOptions: { harnesses: [] }
      }), /select at least one Playbook harness/i);
      assert.strictEqual(fs.existsSync(path.join(repoNoHarness, '.gripm/config.json')), false);

      const repoEmptyArtifacts = path.join(tempRoot, 'empty-playbook-artifacts-repo');
      fs.mkdirSync(repoEmptyArtifacts, { recursive: true });
      const emptyArtifactsResult = await runInitWizard(repoEmptyArtifacts, {
        isInteractive: false,
        yes: true,
        profile: 'custom',
        speedMode: 'granular',
        playbook: true,
        playbookOptions: {
          harnesses: ['cursor'],
          skills: [],
          rules: [],
          scripts: [],
          docs: []
        }
      });
      assert.strictEqual(emptyArtifactsResult.playbook, true);
      const emptyArtifactArgv = JSON.parse(fs.readFileSync(argvLogFile, 'utf8'));
      for (const flag of ['--skills', '--rules', '--scripts', '--docs']) {
        assert.ok(
          emptyArtifactArgv.some((argument, index) => argument === flag && emptyArtifactArgv[index + 1] === 'none'),
          `${flag} should permit an empty selection`
        );
      }

      const repoFailed = path.join(tempRoot, 'failed-playbook-repo');
      fs.mkdirSync(repoFailed, { recursive: true });
      process.env.PLAYBOOK_EXIT_CODE = '7';
      const failedResult = await runInitWizard(repoFailed, {
        isInteractive: false,
        yes: true,
        full: true,
        playbook: true
      });
      assert.strictEqual(failedResult.success, false);
      assert.strictEqual(fs.existsSync(path.join(repoFailed, '.gripm/config.json')), true);
      assert.strictEqual(failedResult.playbook, false);

      const cliRepoFailed = path.join(tempRoot, 'failed-playbook-cli-repo');
      fs.mkdirSync(cliRepoFailed, { recursive: true });
      fs.writeFileSync(path.join(cliRepoFailed, 'package.json'), JSON.stringify({
        name: 'failed-playbook-cli-repo',
        scripts: {}
      }, null, 2), 'utf8');
      const runnerPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'gripm-runner.js');
      const cliRuntimeFlags = [];
      for (let i = 0; i < process.execArgv.length; i++) {
        const flag = process.execArgv[i];
        if (flag === '--experimental-strip-types') {
          cliRuntimeFlags.push(flag);
        } else if (flag === '--loader' && process.execArgv[i + 1]) {
          cliRuntimeFlags.push(flag, process.execArgv[++i]);
        }
      }
      const cliFailure = spawnSync(process.execPath, [
        ...cliRuntimeFlags,
        runnerPath,
        '--repo', cliRepoFailed,
        '--init',
        '--yes',
        '--full',
        '--with-playbook',
        '--scripts',
        '--playbook-harness', 'cursor',
        '--playbook-harness', 'claude',
        '--playbook-skills', 'principal-engineer',
        '--playbook-rules', 'git-workflow',
        '--playbook-scripts', 'gate:qa',
        '--playbook-docs', 'domain',
        '--playbook-preset', 'strict',
        '--playbook-automation', 'manual'
      ], {
        encoding: 'utf8',
        env: {
          ...process.env,
          GRIPM_PLAYBOOK_CLI: stubScript,
          PLAYBOOK_EXIT_CODE: '7',
          NO_COLOR: '1'
        }
      });
      assert.notStrictEqual(cliFailure.status, 0, 'Gripm CLI must exit non-zero when Playbook fails');
      assert.strictEqual(
        fs.existsSync(path.join(cliRepoFailed, '.gripm/config.json')),
        true,
        `Board config should survive Playbook failure.\nstdout: ${cliFailure.stdout}\nstderr: ${cliFailure.stderr}`
      );
      const cliDelegatedArgv = JSON.parse(fs.readFileSync(argvLogFile, 'utf8'));
      for (const [flag, value] of [
        ['--harness', 'cursor'],
        ['--harness', 'claude'],
        ['--skills', 'principal-engineer'],
        ['--rules', 'git-workflow'],
        ['--scripts', 'gate:qa'],
        ['--docs', 'domain'],
        ['--preset', 'strict'],
        ['--automation', 'manual']
      ]) {
        assert.ok(
          cliDelegatedArgv.some((argument, index) => argument === flag && cliDelegatedArgv[index + 1] === value),
          `CLI should delegate ${flag} ${value}`
        );
      }
      const cliPackage = JSON.parse(fs.readFileSync(path.join(cliRepoFailed, 'package.json'), 'utf8'));
      assert.ok(cliPackage.scripts.board, 'The existing --scripts flag must still configure Board package scripts');
      delete process.env.PLAYBOOK_EXIT_CODE;
      console.log('  ✅ Granular Playbook selection and empty harness rejection verified');
    } finally {
      delete process.env.GRIPM_PLAYBOOK_CLI;
      delete process.env.PLAYBOOK_EXIT_CODE;
    }
  }

  // --- 9. Non-interactive flag parity & Granular overrides ---
  {
    console.log('  Testing granular overrides via flags (--no-skill, --no-scripts, --no-gitignore)...');
    const repoFlags = path.join(tempRoot, 'flags-repo');
    fs.mkdirSync(repoFlags, { recursive: true });

    const mockPkg = { name: 'flags-project', version: '1.0.0', scripts: {} };
    fs.writeFileSync(path.join(repoFlags, 'package.json'), JSON.stringify(mockPkg, null, 2), 'utf8');

    await runInitWizard(repoFlags, {
      isInteractive: false,
      yes: true,
      skill: false,
      packageJson: false,
      gitignore: false
    });

    assert.strictEqual(fs.existsSync(path.join(repoFlags, '.agents/skills/gripm/SKILL.md')), false, 'Skill omitted');
    assert.strictEqual(fs.existsSync(path.join(repoFlags, '.gitignore')), false, 'Gitignore omitted');
    const pkg = JSON.parse(fs.readFileSync(path.join(repoFlags, 'package.json'), 'utf8'));
    assert.strictEqual(pkg.scripts.board, undefined, 'Package scripts omitted');
    console.log('  ✅ Granular flag overrides verified');
  }

  // --- 9b. DEV-354: Codebase Diagnostic & Smart Profile Recommendation (AC #4, AC #5) ---
  {
    console.log('  Testing Codebase Diagnostic & Smart Profile Recommendation (DEV-354)...');
    const repoDiagnostic = path.join(tempRoot, 'ts-test-repo');
    fs.mkdirSync(path.join(repoDiagnostic, 'src'), { recursive: true });

    fs.writeFileSync(path.join(repoDiagnostic, 'tsconfig.json'), '{}', 'utf8');
    fs.writeFileSync(path.join(repoDiagnostic, 'package.json'), JSON.stringify({
      name: 'ts-test-repo',
      version: '1.0.0',
      scripts: { test: 'vitest run' },
      devDependencies: { vitest: '^1.0.0', typescript: '^5.0.0' }
    }, null, 2), 'utf8');
    fs.writeFileSync(path.join(repoDiagnostic, 'src/index.ts'), 'export const answer = 42;\n', 'utf8');

    const res = await runInitWizard(repoDiagnostic, {
      isInteractive: false,
      yes: true
    });

    assert.ok(res.auditReport, 'Debe incluir auditReport en el resultado');
    assert.strictEqual(res.recommendedProfile, 'hybrid', 'Con TypeScript y tests debe recomendar perfil hybrid');
    assert.strictEqual(res.profile, 'hybrid', 'En modo non-interactive sin flag explícita adopta la recomendación');
    console.log('  ✅ Smart profile recommendation para TS + tests verificado');

    const repoSimple = path.join(tempRoot, 'simple-repo');
    fs.mkdirSync(repoSimple, { recursive: true });
    fs.writeFileSync(path.join(repoSimple, 'script.js'), 'console.log("hello");\n', 'utf8');

    const resSimple = await runInitWizard(repoSimple, {
      isInteractive: false,
      yes: true
    });

    assert.strictEqual(resSimple.recommendedProfile, 'solo', 'Repo simple sin tests debe recomendar solo');
    assert.strictEqual(resSimple.profile, 'solo', 'Adopta solo');
    console.log('  ✅ Smart profile recommendation para repos simples verificado');
  }

  // --- 10. DEV-354: Auto-configuración de verifyCommand en .gripm/config.json ---
  {
    console.log('  Testing auto-configuration of verifyCommand in config.json (DEV-354)...');
    const repoVerify = path.join(tempRoot, 'verify-cmd-repo');
    fs.mkdirSync(repoVerify, { recursive: true });
    fs.writeFileSync(path.join(repoVerify, 'package.json'), JSON.stringify({
      name: 'verify-repo',
      scripts: { test: 'node --test' }
    }, null, 2), 'utf8');

    const res = await runInitWizard(repoVerify, {
      isInteractive: false,
      yes: true
    });

    assert.ok(res.verifyCommand, 'Debe detectar y reportar verifyCommand');
    const config = JSON.parse(fs.readFileSync(path.join(repoVerify, '.gripm/config.json'), 'utf8'));
    assert.strictEqual(config.verifyCommand, 'npm test', 'Debe persistir verifyCommand en .gripm/config.json');
    console.log('  ✅ Auto-configuración de verifyCommand verificada');
  }

  // --- 11. DEV-354: Importación opt-in de TODOs a backlog/tasks/ (AC #6) ---
  {
    console.log('  Testing opt-in TODO import to backlog/tasks/ (DEV-354 AC #6)...');
    const repoTodos = path.join(tempRoot, 'todos-repo');
    fs.mkdirSync(path.join(repoTodos, 'src'), { recursive: true });

    const todoTag = ['TO', 'DO'].join('');
    const fixmeTag = ['FIX', 'ME'].join('');
    fs.writeFileSync(path.join(repoTodos, 'src/math.js'), [
      `// ${todoTag}: Add support for complex numbers`,
      'function add(a, b) { return a + b; }',
      `// ${fixmeTag}: Prevent division by zero crash`,
      'function divide(a, b) { return a / b; }'
    ].join('\n'), 'utf8');

    const res = await runInitWizard(repoTodos, {
      isInteractive: false,
      yes: true,
      importTodos: true,
      codePrefix: 'TODO'
    });

    assert.strictEqual(res.importedTodosCount, 2, 'Debe haber importado 2 TODOs');
    const tasksDir = path.join(repoTodos, 'backlog/tasks');
    assert.ok(fs.existsSync(tasksDir), 'backlog/tasks debe existir');
    const files = fs.readdirSync(tasksDir).filter(f => f.endsWith('.md'));
    assert.strictEqual(files.length, 2, 'Deben haberse creado 2 archivos de tareas');

    const task1 = fs.readFileSync(path.join(tasksDir, files[0]), 'utf8');
    assert.ok(task1.includes('id: TODO-001'), 'ID debe ser correlativo con prefijo');
    assert.ok(task1.includes('status: draft'), 'Estado inicial debe ser draft');
    assert.ok(task1.includes('<!-- SECTION:DESCRIPTION:BEGIN -->'), 'Debe incluir marcador de descripción');
    assert.ok(task1.includes('<!-- AC:BEGIN -->'), 'Debe incluir marcador de AC');

    console.log('  ✅ Importación de TODOs y materialización en backlog/tasks/ verificada');
  }

  // --- 12. DEV-354: Modo no interactivo predecible sin bloqueos (AC #7) ---
  {
    console.log('  Testing predictable non-interactive mode (DEV-354 AC #7)...');
    const repoNonInt = path.join(tempRoot, 'non-interactive-repo');
    fs.mkdirSync(path.join(repoNonInt, 'src'), { recursive: true });
    const todoMarker = ['TO', 'DO'].join('');
    fs.writeFileSync(path.join(repoNonInt, 'src/app.js'), `// ${todoMarker}: unimported todo\nconst y = 2;\n`, 'utf8');

    const startTime = Date.now();
    const res = await runInitWizard(repoNonInt, {
      isInteractive: false,
      yes: true
    });
    const elapsed = Date.now() - startTime;

    assert.ok(elapsed < 5000, `Debe completarse en < 5s sin colgarse en prompts (demoró ${elapsed}ms)`);
    assert.strictEqual(res.importedTodosCount, 0, 'No debe importar TODOs si no fue solicitado');
    console.log('  ✅ Modo no interactivo predecible verificado');
  }

  // --- 13 & 14. DEV-373 progressive presets & DEV-374 multi-harness MCP auto-configuration ---
  await runInitAdvancedTierChecks(tempRoot, path.dirname(fileURLToPath(import.meta.url)));

} finally {
  cleanup();
  console.log('🧹 Cleanup complete');
}

console.log('🎉 All Gripm Suite Advanced Init tests passed with code 0!');
process.exit(0);
