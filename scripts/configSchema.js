/**
 * scripts/configSchema.js
 *
 * Canonical schema and backwards-compatible normalizer for .gripm/config.json (DEV-423).
 *
 * Invariants:
 * - Single source of truth for locale (`locale`, never duplicate `language`).
 * - Single source of truth for modules/tabs (`modules`, never duplicate `enabledTabs`).
 * - When `methodology === 'kanban'`, `visibleCardMetadata.sprint` defaults to `false`
 *   and `modules.sprint` defaults to `false`.
 * - Canonical archive defaults: `{ autoOnRelease: true, includeDismissed: false }`.
 */

export const DEFAULT_ARCHIVE_CONFIG = Object.freeze({
  autoOnRelease: true,
  includeDismissed: false,
});

export function normalizeLocale(rawLocale, rawLanguage) {
  const candidate = rawLocale ?? rawLanguage ?? 'en';
  const lowered = String(candidate || 'en').trim().toLowerCase();
  return lowered.startsWith('es') ? 'es' : 'en';
}

export function buildDefaultVisibleCardMetadata(methodology = 'kanban') {
  return {
    module: true,
    sprint: methodology !== 'kanban',
    release: true,
    acProgress: true,
    priority: true,
    parent: true,
    blocked: true,
    estimate: true,
  };
}

export function normalizeModules(rawModules, rawEnabledTabs, methodology = 'kanban', calendarExport) {
  const m = rawModules && typeof rawModules === 'object' ? rawModules : {};
  const t = rawEnabledTabs && typeof rawEnabledTabs === 'object' ? rawEnabledTabs : {};

  const sprintDefault = methodology !== 'kanban';
  const sprint = m.sprint !== undefined
    ? Boolean(m.sprint)
    : (t.sprint !== undefined ? Boolean(t.sprint) : sprintDefault);

  const release = m.release !== undefined
    ? Boolean(m.release)
    : (t.release !== undefined ? Boolean(t.release) : true);

  const timeline = m.timeline !== undefined
    ? Boolean(m.timeline)
    : (t.timeline !== undefined ? Boolean(t.timeline) : false);

  const metrics = m.metrics !== undefined
    ? Boolean(m.metrics)
    : (t.metrics !== undefined ? Boolean(t.metrics) : false);

  const calendar = m.calendar !== undefined
    ? Boolean(m.calendar)
    : (calendarExport !== undefined ? Boolean(calendarExport) : false);

  return {
    sprint,
    release,
    calendar,
    timeline,
    metrics,
  };
}

export function normalizeArchiveConfig(rawArchive) {
  const a = rawArchive && typeof rawArchive === 'object' ? rawArchive : {};
  return {
    autoOnRelease: a.autoOnRelease !== undefined ? Boolean(a.autoOnRelease) : DEFAULT_ARCHIVE_CONFIG.autoOnRelease,
    includeDismissed: a.includeDismissed !== undefined ? Boolean(a.includeDismissed) : DEFAULT_ARCHIVE_CONFIG.includeDismissed,
  };
}

/**
 * Normalizes a raw or legacy .gripm/config.json object into the canonical shape.
 * Reads legacy `language` and `enabledTabs` cleanly without emitting them.
 */
export function normalizeGripmConfig(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const methodology = source.methodology || 'kanban';
  const locale = normalizeLocale(source.locale, source.language);
  const modules = normalizeModules(source.modules, source.enabledTabs, methodology, source.calendarExport);
  const defaultMeta = buildDefaultVisibleCardMetadata(methodology);
  const rawMeta = source.visibleCardMetadata && typeof source.visibleCardMetadata === 'object'
    ? source.visibleCardMetadata
    : {};
  const visibleCardMetadata = {
    ...defaultMeta,
    ...rawMeta,
  };
  const archive = normalizeArchiveConfig(source.archive);

  const normalized = {
    ...source,
    locale,
    methodology,
    modules,
    visibleCardMetadata,
    archive,
  };

  delete normalized.language;
  delete normalized.enabledTabs;

  return normalized;
}

/**
 * Merges incoming config updates with an existing on-disk config and returns
 * a clean canonical object ready to serialize to .gripm/config.json.
 */
export function buildCanonicalConfigForWrite(configData = {}, existing = {}) {
  const base = normalizeGripmConfig(existing);
  const incoming = configData && typeof configData === 'object' ? configData : {};

  const methodology = incoming.methodology || base.methodology || 'kanban';
  const locale = normalizeLocale(
    incoming.locale ?? incoming.language,
    base.locale
  );

  const mergedModules = normalizeModules(
    incoming.modules ? { ...base.modules, ...incoming.modules } : base.modules,
    incoming.enabledTabs,
    methodology,
    incoming.calendarExport ?? base.calendarExport
  );

  const defaultMeta = buildDefaultVisibleCardMetadata(methodology);
  const mergedMeta = {
    ...defaultMeta,
    ...(existing?.visibleCardMetadata || {}),
    ...(incoming.visibleCardMetadata || {}),
  };
  if (methodology === 'kanban' && incoming.visibleCardMetadata?.sprint === undefined && existing?.visibleCardMetadata?.sprint === undefined) {
    mergedMeta.sprint = false;
  }

  const mergedArchive = normalizeArchiveConfig({
    ...base.archive,
    ...(incoming.archive || {}),
  });

  const merged = {
    ...base,
    ...incoming,
    locale,
    methodology,
    modules: mergedModules,
    visibleCardMetadata: mergedMeta,
    archive: mergedArchive,
  };

  delete merged.language;
  delete merged.enabledTabs;
  delete merged._filepath;

  return merged;
}
