import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { runInitWizard } from '../initScaffold.js';
import { buildPlaybookSyncArgs } from '../init/playbookSync.js';
import { runMcpMultiHarnessSetup, mergeMcpConfigFile } from '../init/mcpSetup.js';

/**
 * Sections 13 & 14 of scripts/test-init-advanced.js:
 * - DEV-373 progressive tier presets (lite, standard, strict) & selective playbook sync
 * - DEV-374 multi-harness non-destructive idempotent MCP auto-configuration
 */
export async function runInitAdvancedTierChecks(tempRoot, scriptsDir) {
  // --- 13. DEV-373: Progressive tier presets (lite, standard, strict) and selective playbook sync ---
  {
    console.log('  Testing DEV-373 progressive presets (lite, standard, strict) and selective playbook sync...');

    const repoLite = path.join(tempRoot, 'tier-lite-repo');
    fs.mkdirSync(repoLite, { recursive: true });
    const resLite = await runInitWizard(repoLite, { isInteractive: false, preset: 'lite' });
    assert.strictEqual(resLite.profile, 'lite');
    assert.strictEqual(resLite.governanceTier, 'lite');
    assert.strictEqual(resLite.agentsMd, false, 'Lite AI-First must not generate AGENTS.md');
    const cfgLite = JSON.parse(fs.readFileSync(path.join(repoLite, '.gripm/config.json'), 'utf8'));
    assert.strictEqual(cfgLite.governanceTier, 'lite');
    assert.strictEqual(cfgLite.modules.sprint, false);

    const repoStd = path.join(tempRoot, 'tier-standard-repo');
    fs.mkdirSync(repoStd, { recursive: true });
    const resStd = await runInitWizard(repoStd, { isInteractive: false, preset: 'standard' });
    assert.strictEqual(resStd.profile, 'standard');
    assert.strictEqual(resStd.governanceTier, 'standard');
    const cfgStd = JSON.parse(fs.readFileSync(path.join(repoStd, '.gripm/config.json'), 'utf8'));
    assert.strictEqual(cfgStd.governanceTier, 'standard');
    assert.strictEqual(cfgStd.modules.release, true);

    const repoStrict = path.join(tempRoot, 'tier-strict-repo');
    fs.mkdirSync(repoStrict, { recursive: true });
    const resStrict = await runInitWizard(repoStrict, { isInteractive: false, preset: 'strict' });
    assert.strictEqual(resStrict.profile, 'strict');
    assert.strictEqual(resStrict.governanceTier, 'strict');
    const cfgStrict = JSON.parse(fs.readFileSync(path.join(repoStrict, '.gripm/config.json'), 'utf8'));
    assert.strictEqual(cfgStrict.governanceTier, 'strict');
    assert.strictEqual(cfgStrict.modules.sprint, true);
    assert.strictEqual(cfgStrict.guardrails?.enforceLocCeiling, true, 'Strict preset must enable LOC ceiling guardrail');

    const skillSyncArgs = buildPlaybookSyncArgs(repoLite, ['playbook', 'sync', '--skills', 'principal-engineer,qa-auditor', '--dry-run']);
    assert.ok(skillSyncArgs.includes('--skills') && skillSyncArgs.includes('principal-engineer,qa-auditor'));
    assert.ok(skillSyncArgs.includes('--no-rules'), 'Selective --skills sync must preserve local git rules via --no-rules');

    const cmdSyncArgs = buildPlaybookSyncArgs(repoLite, ['playbook', 'sync', '--commands', '--tier', 'lite']);
    assert.ok(cmdSyncArgs.includes('--no-skills'), '--commands sync must avoid pulling unrelated skills');
    assert.ok(cmdSyncArgs.includes('--no-rules'), '--commands sync must preserve local git rules via --no-rules');
    assert.ok(cmdSyncArgs.includes('--tier') && cmdSyncArgs.includes('lite'));

    const repoCliLite = path.join(tempRoot, 'cli-lite-repo');
    fs.mkdirSync(repoCliLite, { recursive: true });
    const binPath = path.resolve(scriptsDir, '../bin/gripm.js');
    const cliRun = spawnSync(process.execPath, [binPath, '--init', '--preset', 'lite', '--yes', '--repo', repoCliLite], {
      encoding: 'utf8'
    });
    assert.strictEqual(cliRun.status, 0, `gripm --init --preset lite --yes must exit 0: ${cliRun.stderr}`);
    const cliCfg = JSON.parse(fs.readFileSync(path.join(repoCliLite, '.gripm/config.json'), 'utf8'));
    assert.strictEqual(cliCfg.governanceTier, 'lite');

    console.log('  ✅ DEV-373 progressive presets and selective playbook sync verified');
  }

  // --- 14. DEV-374: Multi-harness non-destructive idempotent MCP auto-configuration ---
  {
    console.log('  Testing DEV-374 multi-harness MCP auto-configuration (Claude Code, Cursor, Copilot, Windsurf, OpenCode)...');
    const repoMcp = path.join(tempRoot, 'mcp-multi-harness-repo');
    fs.mkdirSync(path.join(repoMcp, '.cursor'), { recursive: true });
    fs.mkdirSync(path.join(repoMcp, '.vscode'), { recursive: true });
    fs.mkdirSync(path.join(repoMcp, '.windsurf'), { recursive: true });

    fs.writeFileSync(
      path.join(repoMcp, '.mcp.json'),
      JSON.stringify({ mcpServers: { github: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-github'] } } }, null, 2),
      'utf8'
    );
    fs.writeFileSync(
      path.join(repoMcp, '.cursor/mcp.json'),
      JSON.stringify({ mcpServers: { postgres: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-postgres'] } } }, null, 2),
      'utf8'
    );
    fs.writeFileSync(
      path.join(repoMcp, '.vscode/mcp.json'),
      JSON.stringify({ servers: { memory: { type: 'stdio', command: 'npx', args: ['-y', '@modelcontextprotocol/server-memory'] } } }, null, 2),
      'utf8'
    );
    fs.writeFileSync(
      path.join(repoMcp, 'opencode.json'),
      JSON.stringify({ $schema: 'https://opencode.ai/config.json', instructions: ['AGENTS.md'], mcp: { custom: { type: 'local', command: ['echo', 'ok'], enabled: true } } }, null, 2),
      'utf8'
    );

    const firstPass = runMcpMultiHarnessSetup(repoMcp, { all: true, silent: true });
    assert.strictEqual(firstPass.ok, true);
    assert.strictEqual(firstPass.results.length, 5);

    const claudeJson = JSON.parse(fs.readFileSync(path.join(repoMcp, '.mcp.json'), 'utf8'));
    assert.ok(claudeJson.mcpServers.github, 'Existing github MCP server in .mcp.json must be preserved');
    assert.deepStrictEqual(claudeJson.mcpServers.gripm.args, ['-y', '-p', '@gripm/board', 'gripm-mcp']);

    const cursorJson = JSON.parse(fs.readFileSync(path.join(repoMcp, '.cursor/mcp.json'), 'utf8'));
    assert.ok(cursorJson.mcpServers.postgres, 'Existing postgres MCP server in .cursor/mcp.json must be preserved');
    assert.ok(cursorJson.mcpServers.gripm, 'gripm entry must be merged in .cursor/mcp.json');

    const vscodeJson = JSON.parse(fs.readFileSync(path.join(repoMcp, '.vscode/mcp.json'), 'utf8'));
    assert.ok(vscodeJson.servers.memory, 'Existing memory server in .vscode/mcp.json must be preserved');
    assert.strictEqual(vscodeJson.servers.gripm.type, 'stdio');

    const windsurfJson = JSON.parse(fs.readFileSync(path.join(repoMcp, '.windsurf/mcp.json'), 'utf8'));
    assert.ok(windsurfJson.mcpServers.gripm, 'gripm entry must be created in .windsurf/mcp.json');

    const opencodeJson = JSON.parse(fs.readFileSync(path.join(repoMcp, 'opencode.json'), 'utf8'));
    assert.strictEqual(opencodeJson.$schema, 'https://opencode.ai/config.json', 'Top-level opencode.json keys must be preserved');
    assert.ok(opencodeJson.mcp.custom, 'Existing custom MCP server in opencode.json must be preserved');
    assert.strictEqual(opencodeJson.mcp.gripm.type, 'local');

    const secondPass = runMcpMultiHarnessSetup(repoMcp, { all: true, silent: true });
    assert.ok(secondPass.results.every(r => r.status === 'unchanged'), 'Second run must be idempotent (all unchanged)');

    const repoCliMcp = path.join(tempRoot, 'cli-mcp-setup-repo');
    fs.mkdirSync(repoCliMcp, { recursive: true });
    const binPath = path.resolve(scriptsDir, '../bin/gripm.js');
    const mcpSetupCli = spawnSync(process.execPath, [binPath, 'mcp', '--setup', '--repo', repoCliMcp], { encoding: 'utf8' });
    assert.strictEqual(mcpSetupCli.status, 0, `gripm mcp --setup must exit 0: ${mcpSetupCli.stderr}`);
    assert.ok(fs.existsSync(path.join(repoCliMcp, '.mcp.json')), 'gripm mcp --setup must create .mcp.json');
    assert.ok(fs.existsSync(path.join(repoCliMcp, '.cursor/mcp.json')), 'gripm mcp --setup must create .cursor/mcp.json');
    assert.ok(fs.existsSync(path.join(repoCliMcp, '.vscode/mcp.json')), 'gripm mcp --setup must create .vscode/mcp.json');

    const repoBadJson = path.join(tempRoot, 'bad-json-repo');
    fs.mkdirSync(repoBadJson, { recursive: true });
    fs.writeFileSync(path.join(repoBadJson, '.mcp.json'), '{ invalid json', 'utf8');
    assert.throws(() => mergeMcpConfigFile(repoBadJson, 'claude'), /invalid JSON/i);
    assert.strictEqual(fs.readFileSync(path.join(repoBadJson, '.mcp.json'), 'utf8'), '{ invalid json', 'Corrupt JSON file must remain untouched');

    console.log('  ✅ DEV-374 multi-harness MCP auto-configuration verified');
  }
}
