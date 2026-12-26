#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getKanbanColumnItems } from '../src/utils/kanbanColumnItems.ts';
import { getStatusMeta, normalizeStatus } from '../src/utils/statusMeta.ts';
import { ALL_OPTIONAL_COLS, normalizeVisibleCols } from '../src/utils/sprintVisibleCols.ts';
import { isAnalyticsAllowed } from '../src/utils/analytics.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readLocale = (language) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'src', 'locales', `${language}.json`), 'utf8'),
);

const items = [
  { id: 'draft-later', status: 'draft', order: 20 },
  { id: 'idea', status: 'ideas', labels: [], order: 10 },
  { id: 'idea-label', status: 'draft', labels: ['idea'], order: 5 },
  { id: 'doing', status: 'doing', order: 1 },
  { id: 'legacy-draft', status: 'backlog', order: 15 },
];

const draftColumn = { id: 'col-draft', statuses: ['draft', 'backlog'] };
assert.deepEqual(
  getKanbanColumnItems(items, draftColumn, { showIdeas: true, viewMode: 'ampliada' }).map(({ id }) => id),
  ['legacy-draft', 'draft-later'],
  'draft column excludes ideas and sorts remaining items by order',
);
assert.deepEqual(
  getKanbanColumnItems(items, { id: 'col-ideas', statuses: ['ideas'] }, { showIdeas: true, viewMode: 'ampliada' })
    .map(({ id }) => id),
  ['idea-label', 'idea'],
  'ideas column groups explicit idea status and idea labels in order',
);
assert.deepEqual(
  getKanbanColumnItems(items, { id: 'col-doing', statuses: ['doing'] }, { showIdeas: false, viewMode: 'simplificada' })
    .map(({ id }) => id),
  ['doing'],
  'each status belongs only to a matching column',
);

for (const [legacy, canonical] of [
  ['backlog', 'draft'],
  ['in_progress', 'doing'],
  ['testing_qa', 'review'],
  ['finish', 'ready'],
]) {
  assert.equal(normalizeStatus(legacy), canonical, `${legacy} normalizes to ${canonical}`);
}

// DEV-256: la columna jerárquica se llama `parent` (el contenedor puede ser épica o iniciativa),
// no `epic`. El id legacy debe migrar sin perder la visibilidad persistida.
const migrated = normalizeVisibleCols(['epic', 'labels']);
assert(
  migrated.has('parent') && !migrated.has('epic'),
  "legacy persisted id 'epic' must migrate to 'parent' so the column is not silently lost (DEV-256)",
);
assert(migrated.has('labels'), 'unrelated persisted columns survive the migration (DEV-256)');
for (const core of ['tipo', 'estado', 'modulo', 'release']) {
  assert(
    normalizeVisibleCols([]).has(core),
    `core column '${core}' must always be present even with empty persisted state (DEV-085/DEV-256)`,
  );
}
assert.equal(
  normalizeVisibleCols(['columna-fantasma']).size,
  4,
  'unknown persisted ids must be discarded instead of poisoning the visible column set (DEV-256)',
);
const optionalColIds = [...ALL_OPTIONAL_COLS];
assert(
  !optionalColIds.includes('epic'),
  "'epic' must no longer be part of the optional column catalogue (DEV-256)",
);
assert(optionalColIds.includes('parent'), "'parent' must be part of the catalogue (DEV-256)");
const sprintViewSource = fs.readFileSync(path.join(ROOT, 'src', 'components', 'SprintView.tsx'), 'utf8') +
  fs.readFileSync(path.join(ROOT, 'src', 'components', 'sprint', 'SprintTableRow.tsx'), 'utf8') +
  fs.readFileSync(path.join(ROOT, 'src', 'components', 'sprint', 'SprintGroupCard.tsx'), 'utf8');
assert(!sprintViewSource.includes("has('epic')"), "SprintView must not query the removed 'epic' column id (DEV-256)");
assert(sprintViewSource.includes("has('parent')"), "SprintView must query the 'parent' column id (DEV-256)");

const english = readLocale('en');
const spanish = readLocale('es');
const statusLabel = (locale) => getStatusMeta('doing', (key) => locale[key] ?? key).label;
assert.equal(statusLabel(english), english['status.doing']);
assert.equal(statusLabel(spanish), spanish['status.doing']);
assert.notEqual(statusLabel(english), statusLabel(spanish), 'status labels change with the selected locale');

// DEV-236: Header stacking context must strictly supersede FilterBar stacking context
const headerSource = fs.readFileSync(path.join(ROOT, 'src', 'components', 'Header.tsx'), 'utf8');
const filterBarSource = fs.readFileSync(path.join(ROOT, 'src', 'components', 'FilterBar.tsx'), 'utf8');
const headerZ = parseInt((headerSource.match(/<header[^>]*className="[^"]*\bz-(\d+)\b/) || [])[1] || '0', 10);
const filterBarZ = parseInt((filterBarSource.match(/className="[^"]*\bz-(\d+)\b/) || [])[1] || '0', 10);
assert(
  headerZ > filterBarZ,
  `Header z-index (${headerZ}) must be strictly greater than FilterBar z-index (${filterBarZ}) to prevent project dropdown occlusion (DEV-236)`,
);

// DEV-239: SettingsView must use SettingsSwitch for all boolean configuration toggles and have zero raw checkboxes
const settingsSource = fs.readFileSync(path.join(ROOT, 'src', 'components', 'SettingsView.tsx'), 'utf8');
assert(settingsSource.includes('export const SettingsSwitch'), 'SettingsSwitch must be defined and exported in SettingsView.tsx (DEV-239)');
const checkboxMatches = [...settingsSource.matchAll(/type="checkbox"/g)];
assert.equal(
  checkboxMatches.length,
  1,
  `SettingsView.tsx must only contain exactly 1 input type="checkbox" (inside SettingsSwitch primitive), found ${checkboxMatches.length} (DEV-239)`,
);
assert(settingsSource.includes('settings.coreViewBadge'), 'Workflows & Views tab must treat Kanban as immutable core view (DEV-241)');
assert(settingsSource.includes('checked={showIdeasByDefault}'), 'Kanban tab must use SettingsSwitch for showIdeasByDefault (DEV-239)');
assert(settingsSource.includes('checked={autoSave}'), 'Apariencia tab must use SettingsSwitch for autoSave (DEV-239)');

// DEV-241: SettingsView must gate options conditionally based on active modules (Scrum, Sprints, Releases)
assert(settingsSource.includes('!modulesState.sprint ?'), 'When Sprints module is inactive, single Continuous Kanban view with discovery hint is shown (DEV-241)');
assert(settingsSource.includes('modulesState.sprint && enabledTabs.sprint &&'), 'Sprints options in defaultView must only be exposed when Sprints module is active and tab is enabled (DEV-241)');
assert(settingsSource.includes('modulesState.release && enabledTabs.release &&'), 'Releases options in defaultView must only be exposed when Releases module is active and tab is enabled (DEV-241)');
assert(settingsSource.includes('disabled={!modulesState.sprint}'), 'Sprints switch in visibleTabs must be disabled when module is inactive (DEV-241)');
assert(settingsSource.includes('disabled={!modulesState.release}'), 'Releases switch in visibleTabs must be disabled when module is inactive (DEV-241)');
assert(settingsSource.includes("nextMethodology = 'kanban'"), 'handleToggleSprintModule must reset methodology to kanban when turning off sprint module (DEV-241)');

// DEV-241: i18n keys for module consistency
const esLocales = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'locales', 'es.json'), 'utf8'));
const enLocales = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'locales', 'en.json'), 'utf8'));
assert(esLocales['settings.methodologySprintModuleHint'], 'es.json must include settings.methodologySprintModuleHint (DEV-241)');
assert(enLocales['settings.methodologySprintModuleHint'], 'en.json must include settings.methodologySprintModuleHint (DEV-241)');
assert(esLocales['settings.goToModules'], 'es.json must include settings.goToModules (DEV-241)');
assert(enLocales['settings.goToModules'], 'en.json must include settings.goToModules (DEV-241)');
assert(esLocales['settings.moduleInactiveHint'], 'es.json must include settings.moduleInactiveHint (DEV-241)');
assert(enLocales['settings.moduleInactiveHint'], 'en.json must include settings.moduleInactiveHint (DEV-241)');

// DEV-256: la columna jerárquica de SprintView se llama `parent` porque el contenedor puede ser
// una épica o una iniciativa. La clave i18n y el id persistido deben estar alineados.
assert(esLocales['sprint.colParent'] === 'Padre', "es.json must expose sprint.colParent as 'Padre' (DEV-256)");
assert(enLocales['sprint.colParent'] === 'Parent', "en.json must expose sprint.colParent as 'Parent' (DEV-256)");
assert(!esLocales['sprint.colEpic'] && !enLocales['sprint.colEpic'], 'the obsolete sprint.colEpic key must be removed from both locales (DEV-256)');

// DEV-255: Command Palette global y buscador de acciones rápidas (⌘K)
assert(esLocales['palette.title'] && enLocales['palette.title'], 'both locales must expose palette.title (DEV-255)');
assert(esLocales['palette.placeholder'] && enLocales['palette.placeholder'], 'both locales must expose palette.placeholder (DEV-255)');
assert(esLocales['palette.sectionNavigation'] && enLocales['palette.sectionNavigation'], 'both locales must expose palette.sectionNavigation (DEV-255)');
assert(esLocales['palette.sectionTasks'] && enLocales['palette.sectionTasks'], 'both locales must expose palette.sectionTasks (DEV-255)');
assert(esLocales['palette.sectionActions'] && enLocales['palette.sectionActions'], 'both locales must expose palette.sectionActions (DEV-255)');
assert(esLocales['palette.sectionProjects'] && enLocales['palette.sectionProjects'], 'both locales must expose palette.sectionProjects (DEV-255)');

const commandPaletteSource = fs.readFileSync(path.join(ROOT, 'src', 'components', 'CommandPaletteModal.tsx'), 'utf8') +
  fs.readFileSync(path.join(ROOT, 'src', 'components', 'command-palette', 'PaletteResultsList.tsx'), 'utf8');
assert(commandPaletteSource.includes('role="combobox"'), 'CommandPaletteModal must implement role="combobox" input (DEV-255)');
assert(commandPaletteSource.includes('role="listbox"'), 'CommandPaletteModal must implement role="listbox" results (DEV-255)');
assert(commandPaletteSource.includes('role="option"'), 'CommandPaletteModal must implement role="option" items (DEV-255)');
assert(commandPaletteSource.includes('aria-autocomplete="list"'), 'CommandPaletteModal must declare aria-autocomplete="list" (DEV-255)');
assert(commandPaletteSource.includes('aria-controls="command-palette-results"'), 'CommandPaletteModal must link input to results via aria-controls (DEV-255)');
assert(commandPaletteSource.includes('useFocusTrap<HTMLDivElement>(isOpen, onClose)'), 'CommandPaletteModal must integrate useFocusTrap (DEV-255)');

const appSource = fs.readFileSync(path.join(ROOT, 'src', 'App.tsx'), 'utf8') +
  fs.readFileSync(path.join(ROOT, 'src', 'components', 'AppModals.tsx'), 'utf8') +
  fs.readFileSync(path.join(ROOT, 'src', 'hooks', 'useKeyboardShortcuts.ts'), 'utf8');
assert(appSource.includes("<CommandPaletteModal"), 'App.tsx / AppModals must mount CommandPaletteModal (DEV-255)');
assert(appSource.includes("(e.key === 'k' || e.key === 'K')"), 'App.tsx / useKeyboardShortcuts must intercept Cmd+K / Ctrl+K (DEV-255)');
assert(appSource.includes("e.stopImmediatePropagation()"), 'App.tsx / useKeyboardShortcuts must stop immediate propagation so FilterBar is superseded by palette (DEV-255)');

// DEV-356: Cockpit UI: Panel de Diagnostico y Salud de Codigo en Cockpit Web
assert(esLocales['audit.healthScore'] && enLocales['audit.healthScore'], 'both locales must expose audit.healthScore (DEV-356)');
assert(esLocales['audit.modalTitle'] && enLocales['audit.modalTitle'], 'both locales must expose audit.modalTitle (DEV-356)');
assert(esLocales['audit.tabBudgets'] && enLocales['audit.tabBudgets'], 'both locales must expose audit.tabBudgets (DEV-356)');
assert(esLocales['audit.tabTodos'] && enLocales['audit.tabTodos'], 'both locales must expose audit.tabTodos (DEV-356)');
assert(esLocales['audit.tabQuality'] && enLocales['audit.tabQuality'], 'both locales must expose audit.tabQuality (DEV-356)');

const auditBadgeSource = fs.readFileSync(path.join(ROOT, 'src', 'components', 'audit', 'AuditBadge.tsx'), 'utf8');
assert(auditBadgeSource.includes('min-h-[44px] min-w-[44px]'), 'AuditBadge must have accessible touch target >= 44x44px (DEV-356)');
assert(auditBadgeSource.includes('focus-visible:ring-2'), 'AuditBadge must implement accessible focus ring (DEV-356)');
assert(!auditBadgeSource.includes('text-[10px]') && !auditBadgeSource.includes('text-[11px]'), 'AuditBadge must not use arbitrary font size classes (UX-011)');

const auditModalSource = fs.readFileSync(path.join(ROOT, 'src', 'components', 'audit', 'AuditModal.tsx'), 'utf8');
assert(auditModalSource.includes('useFocusTrap<HTMLDivElement>(isOpen, onClose)'), 'AuditModal must integrate useFocusTrap (DEV-356)');
assert(auditModalSource.includes('<Modal'), 'AuditModal must use Modal primitive mounting via createPortal (DEV-356)');
assert(auditModalSource.includes("activeTab === 'budgets'") && auditModalSource.includes("activeTab === 'todos'") && auditModalSource.includes("activeTab === 'quality'"), 'AuditModal must support budgets, todos and quality sections (DEV-356)');
assert(!auditModalSource.includes('text-[10px]') && !auditModalSource.includes('text-[11px]'), 'AuditModal must not use arbitrary font size classes (UX-011)');

const headerSourceUpdated = fs.readFileSync(path.join(ROOT, 'src', 'components', 'Header.tsx'), 'utf8');
assert(headerSourceUpdated.includes('<AuditBadge'), 'Header must render AuditBadge (DEV-356)');
assert(headerSourceUpdated.includes('onOpenAudit'), 'Header must support onOpenAudit callback (DEV-356)');

const appSourceUpdated = fs.readFileSync(path.join(ROOT, 'src', 'App.tsx'), 'utf8') +
  fs.readFileSync(path.join(ROOT, 'src', 'components', 'AppModals.tsx'), 'utf8');
assert(appSourceUpdated.includes('<AuditModal'), 'App.tsx / AppModals must mount AuditModal (DEV-356)');
assert(appSourceUpdated.includes('useRepoAudit'), 'App.tsx must use useRepoAudit hook (DEV-356)');

// DEV-358: Vercel Web Analytics & Privacy Guardrail
assert(appSourceUpdated.includes('<VercelAnalytics'), 'App.tsx must mount VercelAnalytics component (DEV-358)');
assert.equal(isAnalyticsAllowed(false, 'gripm.vercel.app'), false, 'Analytics must be disabled when not in sandbox mode (local daemon)');
assert.equal(isAnalyticsAllowed(true, 'localhost'), false, 'Analytics must be disabled on localhost');
assert.equal(isAnalyticsAllowed(true, '127.0.0.1'), false, 'Analytics must be disabled on 127.0.0.1');
assert.equal(isAnalyticsAllowed(true, '192.168.1.10'), false, 'Analytics must be disabled on private LAN IP');
assert.equal(isAnalyticsAllowed(true, '10.0.0.5'), false, 'Analytics must be disabled on 10.x LAN IP');
assert.equal(isAnalyticsAllowed(true, 'workstation.local'), false, 'Analytics must be disabled on .local domain');
assert.equal(isAnalyticsAllowed(true, 'gripm.vercel.app'), true, 'Analytics must be enabled on public vercel.app demo');

// DEV-409: APP_VERSION must be build-time injected from package.json, never hardcoded
const versionSource = fs.readFileSync(path.join(ROOT, 'src', 'version.ts'), 'utf8');
const viteConfigSource = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');
const viteMcpConfigSource = fs.readFileSync(path.join(ROOT, 'vite.mcp-app.config.ts'), 'utf8');
assert(
  !/'\d+\.\d+\.\d+'/.test(versionSource) && !/"\d+\.\d+\.\d+"/.test(versionSource),
  'src/version.ts must not hardcode a semver literal (DEV-409)',
);
assert(
  versionSource.includes('__GRIPM_APP_VERSION__'),
  'src/version.ts must read build-time __GRIPM_APP_VERSION__ (DEV-409)',
);
assert(
  viteConfigSource.includes('__GRIPM_APP_VERSION__') && viteMcpConfigSource.includes('__GRIPM_APP_VERSION__'),
  'Both Vite configs must define __GRIPM_APP_VERSION__ from package.json (DEV-409)',
);

console.log('✅ UI logic: Kanban grouping, legacy status aliases, localized status labels, Header/FilterBar stacking hierarchy, SettingsSwitch, module consistency (DEV-241), Parent column migration (DEV-256), Command Palette (DEV-255), Code Health Panel (DEV-356), Vercel Analytics Guardrail (DEV-358), and APP_VERSION parity (DEV-409)');
