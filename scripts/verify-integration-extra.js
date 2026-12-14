import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { PassThrough, Writable } from 'node:stream';

/**
 * Second half of integration verification suite (DEV-407 modular split).
 * Covers DEV-115/185 safe uninstall, DEV-159/397 pre-commit guard, DEV-177 localhost URL,
 * DEV-168/238 storage keys, DEV-310 hub federation, and DEV-333 pathspec guard.
 */
export async function runExtraIntegrationTests(scriptsDir) {
  // DEV-115: Desacople seguro. La garantia central es que backlog/ nunca se toca,
  // y que un script propio del usuario llamado "board" se preserva.
  {
    const { uninstallLocalProject, revertManagedScripts, runUninstallCommand, PROTECTED_PATHS } =
      await import('./uninstall.js');

    const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-uninstall-'));
    try {
      fs.mkdirSync(path.join(repo, 'backlog', 'tasks'), { recursive: true });
      fs.writeFileSync(
        path.join(repo, 'backlog', 'tasks', 'DEV-001 - algo.md'),
        '---\nid: DEV-001\n---\n\nTarea importante\n',
        'utf8'
      );
      fs.writeFileSync(path.join(repo, 'BACKLOG.md'), '# Backlog\n', 'utf8');
      fs.mkdirSync(path.join(repo, '.gripm'), { recursive: true });
      fs.writeFileSync(path.join(repo, '.gripm', 'config.json'), '{"mode":"single"}', 'utf8');
      fs.mkdirSync(path.join(repo, '.agents', 'skills', 'gripm'), { recursive: true });
      fs.writeFileSync(path.join(repo, '.agents', 'skills', 'gripm', 'SKILL.md'), 'skill', 'utf8');
      fs.writeFileSync(path.join(repo, 'AGENTS.md'), '# Guion', 'utf8');
      fs.writeFileSync(
        path.join(repo, 'package.json'),
        JSON.stringify(
          {
            name: 'fixture',
            scripts: {
              board: 'npx -y github:pablojavierrodriguez/gripm',
              mcp: 'npx -y -p github:pablojavierrodriguez/gripm gripm-mcp',
              test: 'vitest',
              build: 'tsc'
            }
          },
          null,
          2
        ),
        'utf8'
      );
      fs.writeFileSync(
        path.join(repo, '.gitignore'),
        'node_modules\n\n# gripm local cache\n.gripm/update-cache.json\n.gripm/*.tmp\n',
        'utf8'
      );

      const res = uninstallLocalProject(repo, { removeAgentArtifacts: false });

      assert.strictEqual(
        fs.readFileSync(path.join(repo, 'backlog', 'tasks', 'DEV-001 - algo.md'), 'utf8'),
        '---\nid: DEV-001\n---\n\nTarea importante\n',
        'DEV-115: la tarea del backlog debe quedar intacta'
      );
      assert.strictEqual(fs.existsSync(path.join(repo, 'BACKLOG.md')), true, 'DEV-115: BACKLOG.md debe sobrevivir');

      assert.strictEqual(fs.existsSync(path.join(repo, '.gripm', 'config.json')), false, 'DEV-115: .gripm local debe eliminarse');
      assert.strictEqual(fs.existsSync(path.join(repo, '.agents', 'skills', 'gripm', 'SKILL.md')), true, 'DEV-115: la skill canónica debe preservarse por defecto');
      assert.strictEqual(fs.existsSync(path.join(repo, 'AGENTS.md')), true, 'DEV-115: AGENTS.md debe preservarse por defecto');

      const pkgAfter = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'));
      assert.strictEqual(pkgAfter.scripts.board, undefined, 'DEV-115: el script board inyectado debe revertirse');
      assert.strictEqual(pkgAfter.scripts.mcp, undefined, 'DEV-115: el script mcp inyectado debe revertirse');
      assert.strictEqual(pkgAfter.scripts.test, 'vitest', 'DEV-115: los scripts propios del usuario no se tocan');
      assert.strictEqual(pkgAfter.scripts.build, 'tsc', 'DEV-115: los scripts propios del usuario no se tocan');

      const gi = fs.readFileSync(path.join(repo, '.gitignore'), 'utf8');
      assert.ok(!gi.includes('.gripm/update-cache.json'), 'DEV-115: la regla de gripm debe quitarse del .gitignore');
      assert.ok(gi.includes('node_modules'), 'DEV-115: las reglas propias del usuario deben preservarse');

      fs.writeFileSync(
        path.join(repo, 'package.json'),
        JSON.stringify({ name: 'fixture', scripts: { board: 'mi-script-propio', test: 'vitest' } }, null, 2),
        'utf8'
      );
      const preserved = revertManagedScripts(repo);
      assert.strictEqual(preserved.removed.length, 0, 'DEV-115: no debe revertir un script propio');
      assert.ok(preserved.preserved.includes('board'), 'DEV-115: debe reportar el script preservado');
      assert.strictEqual(
        JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8')).scripts.board,
        'mi-script-propio',
        'DEV-115: el script propio "board" debe sobrevivir intacto'
      );

      const res2 = uninstallLocalProject(repo, { removeAgentArtifacts: true });
      assert.strictEqual(fs.existsSync(path.join(repo, '.agents', 'skills', 'gripm')), false, 'DEV-115: --remove-agents debe eliminar la skill canónica');
      assert.strictEqual(fs.existsSync(path.join(repo, 'AGENTS.md')), false, 'DEV-115: --remove-agents debe eliminar AGENTS.md');
      assert.strictEqual(fs.existsSync(path.join(repo, 'BACKLOG.md')), true, 'DEV-115: ni siquiera en este modo se toca el backlog');

      assert.ok(PROTECTED_PATHS.includes('backlog'), 'DEV-115: backlog debe estar protegido');
      assert.ok(PROTECTED_PATHS.includes('BACKLOG.md'), 'DEV-115: BACKLOG.md debe estar protegido');
      assert.ok(res.scope === 'local', 'DEV-115: el modo por defecto es local');
      assert.strictEqual(res2.integrityWarning, undefined, 'DEV-115: no debe haber advertencia con el backlog presente');

      const giFinal = fs.readFileSync(path.join(repo, '.gitignore'), 'utf8');
      assert.ok(
        !giFinal.includes('# gripm local cache'),
        'DEV-115: al revertir el .gitignore no debe quedar el comentario de gripm huerfano'
      );
      assert.ok(giFinal.includes('node_modules'), 'DEV-115: las reglas ajenas al .gitignore se preservan');
    } finally {
      fs.rmSync(repo, { recursive: true, force: true });
    }

    {
      const repo2 = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-uninstall-'));
      try {
        fs.mkdirSync(path.join(repo2, 'backlog', 'tasks'), { recursive: true });
        fs.writeFileSync(path.join(repo2, 'backlog', 'tasks', 'DEV-001 - x.md'), 'tarea', 'utf8');
        fs.writeFileSync(path.join(repo2, 'BACKLOG.md'), '# Backlog', 'utf8');
        fs.mkdirSync(path.join(repo2, '.agents', 'skills', 'gripm'), { recursive: true });
        fs.writeFileSync(path.join(repo2, '.agents', 'skills', 'gripm', 'SKILL.md'), 's', 'utf8');
        fs.writeFileSync(path.join(repo2, 'AGENTS.md'), 'g', 'utf8');

        await runUninstallCommand(repo2, { yes: true, removeAgentArtifacts: true });

        assert.strictEqual(fs.existsSync(path.join(repo2, '.agents', 'skills', 'gripm')), false, 'DEV-115: removeAgentArtifacts debe eliminar la skill canónica');
        assert.strictEqual(fs.existsSync(path.join(repo2, 'AGENTS.md')), false, 'DEV-115: removeAgentArtifacts debe eliminar AGENTS.md');
        assert.strictEqual(fs.existsSync(path.join(repo2, 'backlog', 'tasks', 'DEV-001 - x.md')), true, 'DEV-115: el backlog sobrevive incluso eliminando los artefactos de agente');
      } finally {
        fs.rmSync(repo2, { recursive: true, force: true });
      }
    }

    {
      const repoInteractive = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-uninstall-interactive-'));
      try {
        fs.mkdirSync(path.join(repoInteractive, 'backlog', 'tasks'), { recursive: true });
        fs.writeFileSync(path.join(repoInteractive, 'backlog', 'tasks', 'DEV-001 - demo.md'), 'demo', 'utf8');
        fs.writeFileSync(path.join(repoInteractive, 'BACKLOG.md'), '# Backlog', 'utf8');
        fs.mkdirSync(path.join(repoInteractive, '.agents', 'skills', 'gripm'), { recursive: true });
        fs.writeFileSync(path.join(repoInteractive, '.agents', 'skills', 'gripm', 'SKILL.md'), 'skill', 'utf8');
        fs.writeFileSync(path.join(repoInteractive, 'AGENTS.md'), 'agents', 'utf8');

        const mockInput = new PassThrough();
        let inputIdx = 0;
        const answers = ['1', 's'];
        const timer = setInterval(() => {
          if (inputIdx < answers.length) {
            mockInput.write(answers[inputIdx++] + '\n');
          } else {
            clearInterval(timer);
          }
        }, 10);
        let outputBuffer = '';
        const mockOutput = new Writable({
          write(chunk, _encoding, callback) {
            outputBuffer += chunk.toString();
            callback();
          }
        });

        const res = await runUninstallCommand(repoInteractive, {
          interactive: true,
          input: mockInput,
          output: mockOutput
        });

        clearInterval(timer);
        assert.strictEqual(res.scope, 'local', 'DEV-185: scope interactivo debe ser local con opcion 1');
        assert.strictEqual(fs.existsSync(path.join(repoInteractive, '.agents', 'skills', 'gripm')), false, 'DEV-185: debe remover artefactos de agente tras confirmacion interactiva');
        assert.strictEqual(fs.existsSync(path.join(repoInteractive, 'backlog', 'tasks', 'DEV-001 - demo.md')), true, 'DEV-185: backlog debe permanecer intacto');
        assert.ok(outputBuffer.length >= 0);
      } finally {
        fs.rmSync(repoInteractive, { recursive: true, force: true });
      }
    }

    console.log('✅ DEV-115: Safe uninstall preserves backlog and user scripts');
  }

  // DEV-159 / DEV-397: Validación condicional en pre-commit hook
  {
    const hookRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-hook-test-'));
    const verifyScript = path.resolve(scriptsDir, 'verify-backlog-sync.js');
    try {
      execSync('git init', { cwd: hookRepo, stdio: 'pipe' });
      execSync('git config user.email "test@example.com"', { cwd: hookRepo, stdio: 'pipe' });
      execSync('git config user.name "Test"', { cwd: hookRepo, stdio: 'pipe' });

      fs.mkdirSync(path.join(hookRepo, 'backlog/tasks'), { recursive: true });
      fs.mkdirSync(path.join(hookRepo, 'src'), { recursive: true });
      fs.writeFileSync(path.join(hookRepo, 'src/index.js'), 'console.log("hello");\n');

      execSync('git add src/index.js', { cwd: hookRepo, stdio: 'pipe' });
      execSync('git commit -m "initial"', { cwd: hookRepo, stdio: 'pipe' });

      fs.writeFileSync(path.join(hookRepo, 'src/index.js'), 'console.log("updated");\n');
      execSync('git add src/index.js', { cwd: hookRepo, stdio: 'pipe' });
      const skipOut = execSync(`node "${verifyScript}" --hook`, {
        cwd: hookRepo,
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe']
      });
      assert.ok(skipOut.includes('Sin cambios de backlog en este commit. Verificación omitida.'), 'DEV-159: Debe omitir verificación si no hay archivos de backlog en el stage');

      const taskContent = '---\nid: DEV-001\ntitle: Test\nstatus: draft\n---\n\n<!-- AC:BEGIN -->\n- [ ] #1 AC\n<!-- AC:END -->\n';
      fs.writeFileSync(path.join(hookRepo, 'backlog/tasks/DEV-001 - test.md'), taskContent);
      execSync('git add "backlog/tasks/DEV-001 - test.md"', { cwd: hookRepo, stdio: 'pipe' });

      const validTaskOut = execSync(`node "${verifyScript}" --hook`, {
        cwd: hookRepo,
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe']
      });
      assert.ok(validTaskOut.includes('100% sincronizado'), 'DEV-397: Debe permitir commit de tareas válidas sin exigir BACKLOG.md');

      const malformedTask = '---\nid: DEV-002\ntitle: Malformed\nstatus: draft\n---\n\n<!-- AC:BEGIN -->\n- [ ] #1 Unclosed AC\n';
      fs.writeFileSync(path.join(hookRepo, 'backlog/tasks/DEV-002 - malformed.md'), malformedTask);
      execSync('git add "backlog/tasks/DEV-002 - malformed.md"', { cwd: hookRepo, stdio: 'pipe' });

      let malformedFailed = false;
      try {
        execSync(`node "${verifyScript}" --hook`, {
          cwd: hookRepo,
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'pipe']
        });
      } catch (err) {
        malformedFailed = true;
        const combined = (err.stderr || '') + (err.stdout || '');
        assert.ok(combined.includes('Marcador AC Malformado'), 'DEV-397: Debe seguir bloqueando tareas con bloque AC malformado');
      }
      assert.strictEqual(malformedFailed, true, 'DEV-397: Debe rechazar tareas malformadas en pre-commit');

      console.log('✅ DEV-159 / DEV-397: Conditional pre-commit backlog validation without mandatory BACKLOG.md verified');
    } finally {
      fs.rmSync(hookRepo, { recursive: true, force: true });
    }
  }

  // DEV-177: Prioritizing localhost in default URL while maintaining IPv4 loopback bind
  {
    delete process.env.GRIPM_HOST;
    delete process.env.GRIPM_OPEN;
    const originalCi = process.env.CI;
    delete process.env.CI;

    let pluginRef = null;
    try {
      const viteConfigMod = await import('../vite.config.ts?dev177=' + Date.now());
      const rawViteConfig = viteConfigMod.default;
      const resolvedConfig = typeof rawViteConfig === 'function' ? await rawViteConfig({ command: 'serve', mode: 'development' }) : rawViteConfig;

      assert.strictEqual(resolvedConfig.server.host, '127.0.0.1', 'DEV-177: server.host must default to 127.0.0.1');
      assert.ok(typeof resolvedConfig.server.open === 'string' && resolvedConfig.server.open.startsWith('http://localhost:'), 'DEV-177: server.open must default to http://localhost:<port>/');

      const plugin = resolvedConfig.plugins.find((p) => p && p.name === 'vite-plugin-gripm-api');
      assert.ok(plugin, 'DEV-177: gripmApi plugin must be present');
      pluginRef = plugin;

      let listenCalled = false;
      const testServer = {
        httpServer: { once: () => {} },
        middlewares: { use: () => {} },
        resolvedUrls: { local: ['http://127.0.0.1:4100/'], network: [] },
        listen: async () => {
          listenCalled = true;
          return testServer;
        }
      };
      plugin.configureServer(testServer);
      await testServer.listen();
      assert.strictEqual(listenCalled, true, 'DEV-177: origListen must be executed');
      assert.deepStrictEqual(testServer.resolvedUrls.local, ['http://localhost:4100/'], 'DEV-177: server.resolvedUrls.local must replace 127.0.0.1 with localhost');

      process.env.GRIPM_HOST = '0.0.0.0';
      const customConfig = typeof rawViteConfig === 'function' ? await rawViteConfig({ command: 'serve', mode: 'development' }) : rawViteConfig;
      assert.strictEqual(customConfig.server.host, '0.0.0.0', 'DEV-177: Explicit custom host must be respected');
      assert.ok(typeof customConfig.server.open === 'string' && customConfig.server.open.startsWith('http://0.0.0.0:'), 'DEV-177: Custom host must be reflected in open URL');

      console.log('✅ DEV-177: User-friendly localhost default URL with IPv4 loopback socket verified');
    } finally {
      try { pluginRef?.closeWatchers?.(); } catch {}
      delete process.env.GRIPM_HOST;
      if (originalCi !== undefined) process.env.CI = originalCi;
    }
  }

  // DEV-168 / DEV-238: Canonical gripm_* localStorage keys
  {
    const mockStore = new Map();
    const mockLocalStorage = {
      getItem: (k) => (mockStore.has(k) ? mockStore.get(k) : null),
      setItem: (k, v) => mockStore.set(k, String(v)),
      removeItem: (k) => mockStore.delete(k),
      clear: () => mockStore.clear()
    };

    const originalWindow = globalThis.window;
    const originalLocalStorage = globalThis.localStorage;

    try {
      globalThis.window = {};
      globalThis.localStorage = mockLocalStorage;

      const storageMod = await import('../src/utils/storage.ts?dev168=' + Date.now());
      const { getStoredItem, setStoredItem, removeStoredItem, STORAGE_KEYS } = storageMod;

      for (const [name, key] of Object.entries(STORAGE_KEYS)) {
        assert.ok(key.startsWith('gripm_'), `DEV-168: Key ${name} must have gripm_ prefix, received ${key}`);
      }

      setStoredItem(STORAGE_KEYS.THEME, 'light');
      assert.strictEqual(mockStore.get('gripm_theme'), 'light', 'DEV-168: setStoredItem must write canonical gripm_theme');
      assert.strictEqual(getStoredItem(STORAGE_KEYS.THEME), 'light', 'DEV-168: getStoredItem must read canonical gripm_theme');

      mockStore.clear();
      mockStore.set('devboard-theme', 'dark');
      assert.strictEqual(getStoredItem(STORAGE_KEYS.THEME), null, 'DEV-238: legacy devboard-theme key must not be read');
      assert.strictEqual(mockStore.get('gripm_theme'), undefined, 'DEV-238: no auto-migration into gripm_theme');

      setStoredItem(STORAGE_KEYS.ACTIVE_TAB, 'sprint');
      assert.strictEqual(getStoredItem(STORAGE_KEYS.ACTIVE_TAB), 'sprint');
      removeStoredItem(STORAGE_KEYS.ACTIVE_TAB);
      assert.strictEqual(mockStore.has('gripm_active_tab'), false, 'DEV-168: canonical key must be removed');

      console.log('✅ DEV-168 / DEV-238: Canonical gripm_* localStorage keys verified');
    } finally {
      globalThis.window = originalWindow;
      globalThis.localStorage = originalLocalStorage;
    }
  }

  // DEV-310: Multi-Project Hub opt-in federation
  {
    const tempHubDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-test-hub-'));
    const tempMultiDir = path.join(tempHubDir, 'multi-repo');
    const tempSingleDir = path.join(tempHubDir, 'single-repo');
    const tempStandardDir = path.join(tempHubDir, 'standard-repo');

    fs.mkdirSync(path.join(tempMultiDir, '.gripm'), { recursive: true });
    fs.mkdirSync(path.join(tempSingleDir, '.gripm'), { recursive: true });
    fs.mkdirSync(path.join(tempStandardDir, '.gripm'), { recursive: true });

    fs.writeFileSync(path.join(tempMultiDir, '.gripm/config.json'), JSON.stringify({ mode: 'multi' }), 'utf8');
    fs.writeFileSync(path.join(tempSingleDir, '.gripm/config.json'), JSON.stringify({ mode: 'single' }), 'utf8');
    fs.writeFileSync(path.join(tempStandardDir, '.gripm/config.json'), JSON.stringify({ mode: 'kanban' }), 'utf8');

    try {
      const apiMod = await import('../server/routes/api.ts?dev310=' + Date.now());
      const { getVisibleProjects } = apiMod;

      const mockProjects = [
        { id: 'proj-multi', name: 'Multi Repo', repoPath: tempMultiDir },
        { id: 'proj-single', name: 'Single Repo', repoPath: tempSingleDir },
        { id: 'proj-standard', name: 'Standard Repo', repoPath: tempStandardDir },
        { id: 'demo', name: 'Proyecto Demo', isDemo: true }
      ];

      const visibleInHub = getVisibleProjects(mockProjects, mockProjects[0]);
      const visibleIds = visibleInHub.map((p) => p.id);
      assert.ok(visibleIds.includes('proj-multi'), 'DEV-310: Active multi project must be visible');
      assert.ok(visibleIds.includes('proj-standard'), 'DEV-310: Standard project must be visible in Hub');
      assert.ok(visibleIds.includes('demo'), 'DEV-310: Virtual demo project must be visible in Hub');
      assert.strictEqual(visibleIds.includes('proj-single'), false, 'DEV-310: Single-mode project must NOT be exposed in Hub');

      const visibleWhenDirect = getVisibleProjects(mockProjects, mockProjects[1]);
      assert.ok(visibleWhenDirect.some((p) => p.id === 'proj-single'), 'DEV-310: Single repo is visible and accessible when targeted directly');

      console.log('✅ DEV-310: Multi-Project Hub opt-in federation and single-mode isolation verified');
    } finally {
      fs.rmSync(tempHubDir, { recursive: true, force: true });
    }
  }

  // DEV-333 / DEV-397: Pre-commit guard decouples BACKLOG.md
  {
    const tempGitDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-test-git-dev333-'));
    const testTasksDir = path.join(tempGitDir, 'backlog/tasks');
    fs.mkdirSync(testTasksDir, { recursive: true });

    const verifyScriptPath = path.resolve(scriptsDir, 'verify-backlog-sync.js');

    try {
      execSync('git init', { cwd: tempGitDir, stdio: 'pipe' });
      execSync('git config user.name "Tester" && git config user.email "test@example.com"', { cwd: tempGitDir, stdio: 'pipe' });

      const baseTaskFile = path.join(testTasksDir, 'DEV-100 - base-task.md');
      fs.writeFileSync(baseTaskFile, '---\nid: DEV-100\ntitle: Base task\nstatus: done\n---\n', 'utf8');

      const backlogFile = path.join(tempGitDir, 'BACKLOG.md');
      fs.writeFileSync(backlogFile, '# Backlog\n- [DEV-100](backlog/tasks/DEV-100%20-%20base-task.md)\n', 'utf8');

      execSync('git add . && git commit -m "initial commit"', { cwd: tempGitDir, stdio: 'pipe' });

      const otherAgentTaskFile = path.join(testTasksDir, 'DEV-200 - other-agent-task.md');
      fs.writeFileSync(otherAgentTaskFile, '---\nid: DEV-200\ntitle: Other agent task\nstatus: doing\n---\n', 'utf8');
      execSync('git add "backlog/tasks/DEV-200 - other-agent-task.md"', { cwd: tempGitDir, stdio: 'pipe' });

      fs.writeFileSync(backlogFile, '# Backlog snapshot\n', 'utf8');
      execSync('git add BACKLOG.md', { cwd: tempGitDir, stdio: 'pipe' });
      const hookOut = execSync(`node "${verifyScriptPath}" --hook`, {
        cwd: tempGitDir,
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe']
      });
      assert.ok(hookOut.includes('100% sincronizado') || hookOut.includes('Verificación omitida'), 'DEV-397: BACKLOG.md nunca debe bloquear pre-commit');
      console.log('✅ DEV-397: Pre-commit decouples BACKLOG.md cleanly without false pathspec/ghost blocks');
    } finally {
      fs.rmSync(tempGitDir, { recursive: true, force: true });
    }
  }
}
