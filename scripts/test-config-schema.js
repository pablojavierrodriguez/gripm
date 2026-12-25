#!/usr/bin/env node
/**
 * scripts/test-config-schema.js
 *
 * Headless unit & integration tests for DEV-423:
 * - Canonical .gripm/config.json schema (locale, modules, visibleCardMetadata, archive)
 * - No duplicate/contradictory legacy keys (language, enabledTabs) written on init or save
 * - Kanban defaults (visibleCardMetadata.sprint === false, modules.sprint === false)
 * - Backwards-compatible reading of legacy configs containing `language` and `enabledTabs`
 */

import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_ARCHIVE_CONFIG,
  normalizeGripmConfig,
  buildCanonicalConfigForWrite
} from './configSchema.js';
import { runInitWizard } from './initScaffold.js';
import { readProjectConfig, writeProjectConfig } from '../server/services/registry.ts';

console.log('Running DEV-423 canonical config schema tests...');

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-config-schema-'));

try {
  // 1. Pure normalizer: legacy language + enabledTabs -> canonical locale + modules
  {
    const legacy = {
      projectName: 'legacy-app',
      language: 'es',
      methodology: 'kanban',
      enabledTabs: {
        kanban: true,
        sprint: false,
        release: true,
        timeline: true,
        metrics: false
      }
    };
    const normalized = normalizeGripmConfig(legacy);
    assert.strictEqual(normalized.locale, 'es', 'Legacy language should normalize into canonical locale');
    assert.strictEqual(normalized.language, undefined, 'Legacy language key must be stripped');
    assert.strictEqual(normalized.enabledTabs, undefined, 'Legacy enabledTabs key must be stripped');
    assert.deepStrictEqual(normalized.modules, {
      sprint: false,
      release: true,
      calendar: false,
      timeline: true,
      metrics: false
    });
    assert.strictEqual(normalized.visibleCardMetadata.sprint, false, 'Kanban must default visibleCardMetadata.sprint to false');
    assert.deepStrictEqual(normalized.archive, DEFAULT_ARCHIVE_CONFIG);
  }

  // 2. Pure normalizer: canonical locale takes precedence over conflicting legacy language
  {
    const conflicting = {
      language: 'es',
      locale: 'en',
      methodology: 'kanban',
      modules: { release: false, timeline: true },
      enabledTabs: { release: true, timeline: false, metrics: true }
    };
    const normalized = normalizeGripmConfig(conflicting);
    assert.strictEqual(normalized.locale, 'en', 'Canonical locale must win over legacy language');
    assert.strictEqual(normalized.modules.release, false, 'Canonical modules.release must win over legacy enabledTabs.release');
    assert.strictEqual(normalized.modules.timeline, true, 'Canonical modules.timeline must win over legacy enabledTabs.timeline');
    assert.strictEqual(normalized.modules.metrics, true, 'Missing modules.metrics should fall back to legacy enabledTabs.metrics');
  }

  // 3. Init wizard with Kanban preset (lite/solo) writes canonical config without legacy keys
  {
    const kanbanRepo = path.join(tempRoot, 'kanban-init');
    fs.mkdirSync(kanbanRepo, { recursive: true });
    await runInitWizard(kanbanRepo, {
      isInteractive: false,
      lite: true,
      language: 'es',
      mcpSetup: false
    });
    const raw = JSON.parse(fs.readFileSync(path.join(kanbanRepo, '.gripm/config.json'), 'utf8'));
    assert.strictEqual(raw.locale, 'es');
    assert.strictEqual(raw.language, undefined);
    assert.strictEqual(raw.enabledTabs, undefined);
    assert.strictEqual(raw.methodology, 'kanban');
    assert.strictEqual(raw.modules.sprint, false);
    assert.strictEqual(raw.visibleCardMetadata.sprint, false);
    assert.deepStrictEqual(raw.archive, { autoOnRelease: true, includeDismissed: false });
  }

  // 4. Init wizard with Scrum preset (hybrid) enables sprint module and sprint card metadata
  {
    const scrumRepo = path.join(tempRoot, 'scrum-init');
    fs.mkdirSync(scrumRepo, { recursive: true });
    await runInitWizard(scrumRepo, {
      isInteractive: false,
      hybrid: true,
      language: 'en',
      mcpSetup: false
    });
    const raw = JSON.parse(fs.readFileSync(path.join(scrumRepo, '.gripm/config.json'), 'utf8'));
    assert.strictEqual(raw.locale, 'en');
    assert.strictEqual(raw.language, undefined);
    assert.strictEqual(raw.enabledTabs, undefined);
    assert.strictEqual(raw.methodology, 'scrum');
    assert.strictEqual(raw.modules.sprint, true);
    assert.strictEqual(raw.visibleCardMetadata.sprint, true);
    assert.deepStrictEqual(raw.archive, { autoOnRelease: true, includeDismissed: false });
  }

  // 5. readProjectConfig + writeProjectConfig round-trip on legacy repo config
  {
    const legacyRepo = path.join(tempRoot, 'legacy-repo');
    fs.mkdirSync(path.join(legacyRepo, '.gripm'), { recursive: true });
    fs.writeFileSync(
      path.join(legacyRepo, '.gripm/config.json'),
      JSON.stringify({
        projectName: 'legacy',
        language: 'es',
        methodology: 'kanban',
        enabledTabs: { kanban: true, sprint: false, release: true, timeline: true, metrics: true }
      }, null, 2),
      'utf8'
    );

    const project = { id: 'legacy', name: 'legacy', codePrefix: 'LEG', repoPath: legacyRepo };
    const loaded = readProjectConfig(project);
    assert.strictEqual(loaded.locale, 'es');
    assert.strictEqual(loaded.language, undefined);
    assert.strictEqual(loaded.enabledTabs, undefined);
    assert.strictEqual(loaded.modules.release, true);
    assert.strictEqual(loaded.modules.timeline, true);
    assert.strictEqual(loaded.modules.metrics, true);
    assert.strictEqual(loaded.modules.sprint, false);
    assert.strictEqual(loaded.visibleCardMetadata.sprint, false);
    assert.deepStrictEqual(loaded.archive, { autoOnRelease: true, includeDismissed: false });

    // Save back via writeProjectConfig and confirm disk file is canonical
    writeProjectConfig({ ...loaded, archive: { autoOnRelease: false, includeDismissed: true } }, project);
    const saved = JSON.parse(fs.readFileSync(path.join(legacyRepo, '.gripm/config.json'), 'utf8'));
    assert.strictEqual(saved.locale, 'es');
    assert.strictEqual(saved.language, undefined);
    assert.strictEqual(saved.enabledTabs, undefined);
    assert.deepStrictEqual(saved.archive, { autoOnRelease: false, includeDismissed: true });
  }

  // 6. buildCanonicalConfigForWrite preserves explicit visibleCardMetadata.sprint override
  {
    const built = buildCanonicalConfigForWrite(
      { methodology: 'kanban', visibleCardMetadata: { sprint: true } },
      {}
    );
    assert.strictEqual(built.visibleCardMetadata.sprint, true, 'Explicit override must be respected');
  }

  console.log('ALL DEV-423 config schema tests passed!');
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
