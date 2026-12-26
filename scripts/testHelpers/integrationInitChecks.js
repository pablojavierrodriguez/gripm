import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runInitWizard } from '../initScaffold.js';

/**
 * Section 13 of scripts/verify-integration.js (DEV-109 / DEV-114 / DEV-219):
 * Interactive / non-interactive init scaffolding wizard integration tests.
 */
export async function runIntegrationInitChecks() {
  const isolatedRegistryDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-test-reg-'));
  const isolatedRegistryPath = path.join(isolatedRegistryDir, 'registry.json');
  fs.writeFileSync(isolatedRegistryPath, JSON.stringify({ activeProjectId: '', projects: [] }), 'utf8');
  const prevEnvReg = process.env.GRIPM_REGISTRY_PATH;
  process.env.GRIPM_REGISTRY_PATH = isolatedRegistryPath;

  const testInitRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-test-repo-init-'));
  try {
    const mockPkg = { name: 'sample-project', version: '1.0.0', scripts: { test: 'vitest' } };
    fs.writeFileSync(path.join(testInitRepo, 'package.json'), JSON.stringify(mockPkg, null, 2), 'utf8');

    // Test 13.1: Single-project scaffolding
    const resSingle = await runInitWizard(testInitRepo, {
      isInteractive: false,
      mode: 'single',
      skill: true,
      agentsMd: true,
      packageJson: true,
      gitignore: true
    });

    assert.strictEqual(resSingle.mode, 'single', 'Should configure single mode');
    assert.strictEqual(resSingle.registeredInHub, false, 'Single mode should not register in global Hub');
    assert.strictEqual(fs.existsSync(path.join(testInitRepo, '.gripm/config.json')), true, 'Config should exist in .gripm');
    assert.strictEqual(fs.existsSync(path.join(testInitRepo, 'backlog/tasks')), true, 'Tasks dir should exist');
    assert.strictEqual(fs.existsSync(path.join(testInitRepo, '.agents/skills/gripm/SKILL.md')), true, 'Canonical gripm SKILL.md should be created');
    assert.strictEqual(fs.existsSync(path.join(testInitRepo, '.agents/skills/devboard/SKILL.md')), false, 'DEV-161: Legacy devboard skill must NOT be created');
    assert.strictEqual(fs.existsSync(path.join(testInitRepo, 'AGENTS.md')), true, 'AGENTS.md should be created');

    const updatedPkg = JSON.parse(fs.readFileSync(path.join(testInitRepo, 'package.json'), 'utf8'));
    assert.ok(updatedPkg.scripts.board.includes('gripm') && (updatedPkg.scripts.board.includes('npx -y @gripm/board') || updatedPkg.scripts.board.includes('npx -y github:')), 'Should add resilient board script with fallback');
    assert.ok(updatedPkg.scripts.mcp.includes('gripm-mcp') && (updatedPkg.scripts.mcp.includes('npx -y -p @gripm/board') || updatedPkg.scripts.mcp.includes('npx -y -p github:')), 'Should add resilient mcp script with fallback');
    assert.strictEqual(updatedPkg.scripts.test, 'vitest', 'Should preserve existing scripts');

    const gitignoreContent = fs.readFileSync(path.join(testInitRepo, '.gitignore'), 'utf8');
    assert.ok(gitignoreContent.includes('.gripm/update-cache.json'), '.gitignore should contain gripm ignores');
    assert.ok(!gitignoreContent.includes('.devboard/update-cache.json'), 'Scaffolded .gitignore must NOT contain legacy .devboard entries');

    // Test 13.2: Idempotence & Non-destructivity
    const sampleTaskFile = path.join(testInitRepo, 'backlog/tasks/DEV-001 - Test Task.md');
    fs.writeFileSync(sampleTaskFile, '# Task DEV-001', 'utf8');

    const resReRun = await runInitWizard(testInitRepo, {
      isInteractive: false,
      mode: 'multi',
      skill: true,
      agentsMd: true,
      packageJson: true,
      gitignore: true
    });

    assert.strictEqual(resReRun.mode, 'multi', 'Re-run should allow changing mode');
    assert.strictEqual(fs.existsSync(sampleTaskFile), true, 'Existing tasks MUST NOT be deleted upon re-initialization');
    assert.strictEqual(fs.readFileSync(sampleTaskFile, 'utf8'), '# Task DEV-001', 'Task content must remain untouched');

    // Test 13.3: DEV-114 - Bilingual scaffolding (English)
    const resEn = await runInitWizard(testInitRepo, {
      isInteractive: false,
      mode: 'single',
      language: 'en',
      skill: true,
      agentsMd: true,
      packageJson: true,
      gitignore: true,
      force: true
    });

    assert.strictEqual(resEn.locale, 'en', 'Locale should be english');
    const enConfig = JSON.parse(fs.readFileSync(path.join(testInitRepo, '.gripm/config.json'), 'utf8'));
    assert.strictEqual(enConfig.locale, 'en', 'Config should persist canonical locale: en');
    assert.strictEqual(enConfig.language, undefined, 'Config should not persist duplicate language key');
    const canonicalEnSkill = fs.readFileSync(path.join(testInitRepo, '.agents/skills/gripm/SKILL.md'), 'utf8');
    assert.ok(canonicalEnSkill.includes('gripm') && canonicalEnSkill.includes('This skill instructs'), 'Canonical English skill should be generated');
    const enAgents = fs.readFileSync(path.join(testInitRepo, 'AGENTS.md'), 'utf8');
    assert.ok(enAgents.includes('AI Agent Contribution Guide') && enAgents.includes('Welcome to'), 'English AGENTS.md should be generated');

    console.log('✅ DEV-109 / DEV-114: Interactive, customizable, and bilingual scaffolding wizard verified');

    // Test 13.4: DEV-219 - Minimalist AI-First profile (--minimal)
    const testMinimalRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-init-minimal-'));
    try {
      const resMinimal = await runInitWizard(testMinimalRepo, {
        isInteractive: false,
        minimal: true
      });
      assert.strictEqual(resMinimal.profile, 'solo', 'Profile --minimal alias should normalize to solo');
      assert.strictEqual(resMinimal.methodology, 'kanban', 'Methodology should be kanban');
      assert.strictEqual(resMinimal.modules.sprint, false, 'Sprint module should be disabled');
      assert.strictEqual(fs.existsSync(path.join(testMinimalRepo, '.gripm/config.json')), true, 'Config should exist');
      const minimalConfig = JSON.parse(fs.readFileSync(path.join(testMinimalRepo, '.gripm/config.json'), 'utf8'));
      assert.strictEqual(minimalConfig.methodology, 'kanban', 'Config should persist methodology: kanban');
      assert.strictEqual(minimalConfig.modules.sprint, false, 'Config should persist modules.sprint: false');
      assert.strictEqual(minimalConfig.visibleCardMetadata.sprint, false, 'Kanban config should default visibleCardMetadata.sprint: false');
      assert.strictEqual(minimalConfig.enabledTabs, undefined, 'Config should not persist duplicate enabledTabs');
      assert.strictEqual(fs.existsSync(path.join(testMinimalRepo, '.agents/skills/gripm/SKILL.md')), true, 'Skill should be installed');
      assert.strictEqual(fs.existsSync(path.join(testMinimalRepo, 'AGENTS.md')), false, 'Minimal profile should NOT create AGENTS.md');
    } finally {
      if (fs.existsSync(testMinimalRepo)) fs.rmSync(testMinimalRepo, { recursive: true, force: true });
    }

    // Test 13.5: DEV-219 - Full / Batteries Included profile (--full)
    const testFullRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-init-full-'));
    try {
      const resFull = await runInitWizard(testFullRepo, {
        isInteractive: false,
        full: true
      });
      assert.strictEqual(resFull.profile, 'hybrid', 'Profile --full alias should normalize to hybrid');
      assert.strictEqual(resFull.methodology, 'scrum', 'Methodology should be scrum');
      assert.strictEqual(resFull.modules.sprint, true, 'Sprint module should be enabled');
      assert.strictEqual(fs.existsSync(path.join(testFullRepo, '.gripm/config.json')), true, 'Config should exist');
      const fullConfig = JSON.parse(fs.readFileSync(path.join(testFullRepo, '.gripm/config.json'), 'utf8'));
      assert.strictEqual(fullConfig.methodology, 'scrum', 'Config should persist methodology: scrum');
      assert.strictEqual(fullConfig.modules.sprint, true, 'Config should persist modules.sprint: true');
      assert.strictEqual(fullConfig.visibleCardMetadata.sprint, true, 'Scrum config should default visibleCardMetadata.sprint: true');
      assert.strictEqual(fs.existsSync(path.join(testFullRepo, '.agents/skills/gripm/SKILL.md')), true, 'Skill should be installed');
      assert.strictEqual(fs.existsSync(path.join(testFullRepo, 'AGENTS.md')), true, 'Full profile should create AGENTS.md');
    } finally {
      if (fs.existsSync(testFullRepo)) fs.rmSync(testFullRepo, { recursive: true, force: true });
    }
  } finally {
    if (prevEnvReg !== undefined) {
      process.env.GRIPM_REGISTRY_PATH = prevEnvReg;
    } else {
      delete process.env.GRIPM_REGISTRY_PATH;
    }
    if (fs.existsSync(isolatedRegistryDir)) fs.rmSync(isolatedRegistryDir, { recursive: true, force: true });
    if (fs.existsSync(testInitRepo)) fs.rmSync(testInitRepo, { recursive: true, force: true });
  }
}
