import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { resolveProjectIdentity } from './registryConfig.js';
import {
  PRESETS,
  normalizePresetId,
  renderManifest,
  getSkillTemplate,
  getAgentsMdTemplate
} from './init/catalog.js';
import {
  promptLanguage,
  promptSuite,
  promptIdentity,
  promptPreset,
  promptConfirm,
  printDiagnosticSnapshot
} from './init/prompts.js';
import {
  writeConfig,
  ensureTasksDir,
  registerInHub,
  writeSkill,
  writeAgentsMd,
  writePackageJsonScripts,
  writeGitignore,
  importTodosAsTasks
} from './init/writers.js';
import { delegatePlaybookInit } from './init/playbookDelegate.js';
import { runMcpMultiHarnessSetup } from './init/mcpSetup.js';
import {
  DEFAULT_GRANULAR_PLAYBOOK_SELECTION,
  DEFAULT_PLAYBOOK_SELECTION,
  normalizePlaybookOptions,
  PLAYBOOK_INIT_CHOICES
} from './init/playbookOptions.js';
import { scanCodebase } from '@gripm/playbook/audit-engine';

// Re-export templates for full backward compatibility
export { getSkillTemplate, getAgentsMdTemplate };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PKG_ROOT = path.resolve(__dirname, '..');

/**
 * Runs the interactive or non-interactive init wizard.
 */
export async function runInitWizard(targetRepo = process.cwd(), options = {}) {
  const isInteractive = options.isInteractive !== false && Boolean(process.stdin.isTTY) && !options.yes;
  const detectedIdentity = resolveProjectIdentity(targetRepo);

  // DEV-354: Initial codebase diagnostic
  let auditReport = null;
  try {
    auditReport = await scanCodebase(targetRepo);
  } catch {}

  let hasTypeScript = fs.existsSync(path.join(targetRepo, 'tsconfig.json'));
  const pkgJsonPath = path.join(targetRepo, 'package.json');
  if (!hasTypeScript && fs.existsSync(pkgJsonPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
      if (pkg.devDependencies?.typescript || pkg.dependencies?.typescript) {
        hasTypeScript = true;
      }
    } catch {}
  }
  const hasTests = Boolean(auditReport?.tests?.hasTests || auditReport?.tests?.detected);
  const detectedVerifyCommand = auditReport?.tests?.verifyCommand || (hasTests ? 'npm test' : null);
  const recommendedProfile = (hasTypeScript && hasTests) ? 'hybrid' : 'solo';

  let projectName = options.name || detectedIdentity.name;
  let projectId = options.id || detectedIdentity.id;
  let codePrefix = options.codePrefix || detectedIdentity.codePrefix;
  let language = (options.language || options.lang || 'en').toLowerCase();
  if (language !== 'es') language = 'en';

  let isEn = language === 'en';

  console.log(`
  ${isEn ? 'gripm · Repository Initialization Wizard' : 'gripm · Asistente de Inicialización'}

  ➜  ${isEn ? 'Repository:' : 'Repositorio:'}  ${targetRepo}
  ➜  ${isEn ? 'Project:' : 'Proyecto:'}     ${projectName}
`);

  if (!isInteractive) {
    printDiagnosticSnapshot(auditReport, { hasTypeScript, recommendedProfile, isEn });
  }

  // Product suite flags
  let installBoard = options.board !== undefined ? Boolean(options.board) : (options.noBoard ? false : true);
  let installPlaybook = options.playbook !== undefined
    ? Boolean(options.playbook)
    : (options.withPlaybook ? true : (options.noPlaybook ? false : false));

  // Adoption profile & capabilities setup (DEV-373 / DEV-398: progressive tiers lite|standard|strict + solo|hybrid aliases)
  let profile = normalizePresetId(options.preset || options.profile || options.tier)
    || (options.lite ? 'lite'
      : (options.standard ? 'standard'
        : (options.strict ? 'strict'
          : (options.solo || options.minimal ? 'solo'
            : ((options.hybrid || options.full) ? 'hybrid' : null)))));
  let speedMode = options.speedMode || 'quick';
  const basePreset = PRESETS[profile || 'solo'] || PRESETS.solo;
  let governanceTier = options.tier || basePreset.governanceTier || 'lite';
  let guardrails = options.guardrails || basePreset.guardrails;

  let mode = options.mode || (options.hub || options.multi ? 'multi' : (options.single ? 'single' : basePreset.mode));
  let methodology = options.methodology || basePreset.methodology;
  let modules = { ...basePreset.modules, ...(options.modules || {}) };
  if (options.enabledTabs) {
    if (options.enabledTabs.sprint !== undefined && options.modules?.sprint === undefined) modules.sprint = Boolean(options.enabledTabs.sprint);
    if (options.enabledTabs.release !== undefined && options.modules?.release === undefined) modules.release = Boolean(options.enabledTabs.release);
    if (options.enabledTabs.timeline !== undefined && options.modules?.timeline === undefined) modules.timeline = Boolean(options.enabledTabs.timeline);
    if (options.enabledTabs.metrics !== undefined && options.modules?.metrics === undefined) modules.metrics = Boolean(options.enabledTabs.metrics);
  }

  let estimation = options.estimation || { ...basePreset.estimation };
  let kanban = options.kanban || { ...basePreset.kanban };

  let installSkill = options.skill !== undefined ? options.skill : basePreset.assets.skill;
  let installAgentsMd = options.agentsMd !== undefined
    ? options.agentsMd
    : (profile === 'solo' ? false : basePreset.assets.agentsMd);
  let updatePkgJson = options.packageJson !== undefined ? options.packageJson : basePreset.assets.packageJson;
  let updateGitignore = options.gitignore !== undefined ? options.gitignore : basePreset.assets.gitignore;
  let shouldImportTodos = false;
  let playbookOptions = { ...(options.playbookOptions || {}) };

  if (isInteractive) {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    try {
      console.log(isEn ? '  Initial configuration:\n' : '  Configuración inicial:\n');

      // 1. Language
      language = await promptLanguage(rl);
      isEn = language === 'en';

      // 2. Suite Products
      const suiteChoice = await promptSuite(rl, isEn);
      if (suiteChoice === 'board') {
        installBoard = true;
        installPlaybook = false;
      } else if (suiteChoice === 'playbook') {
        installBoard = false;
        installPlaybook = true;
      } else if (suiteChoice === 'both') {
        installBoard = true;
        installPlaybook = true;
      } else if (suiteChoice === 'none') {
        installBoard = false;
        installPlaybook = false;
        console.log(isEn ? '\n  ℹ️  Initialization cancelled.' : '\n  ℹ️  Inicialización cancelada.');
        return {
          projectName,
          projectId,
          codePrefix,
          mode,
          language,
          profile: 'none',
          cancelled: true
        };
      }

      // 3. Project Identity
      const identity = await promptIdentity(rl, projectName, codePrefix, isEn);
      projectName = identity.projectName;
      projectId = identity.projectId;
      codePrefix = identity.codePrefix;

      // Codebase diagnostic snapshot before profile selection (DEV-354 / AC #4)
      printDiagnosticSnapshot(auditReport, { hasTypeScript, recommendedProfile, isEn });

      // Interactive TODO import opt-in (DEV-354 / AC #6)
      if (auditReport?.todos && auditReport.todos.length > 0) {
        const todoPrompt = isEn
          ? `Do you want to import the ${auditReport.todos.length} detected TODOs as draft tasks?`
          : `¿Deseas importar los ${auditReport.todos.length} TODOs detectados como tareas borrador?`;
        shouldImportTodos = await promptConfirm(rl, todoPrompt, true);
      }

      // 4. Progressive Preset Selection (DEV-373 / DEV-398 - all modules toggleable in Settings)
      if (installBoard) {
        speedMode = 'quick';
        profile = await promptPreset(rl, isEn, recommendedProfile);
        const chosenPreset = PRESETS[profile] || PRESETS.lite;
        governanceTier = options.tier || chosenPreset.governanceTier || 'lite';
        guardrails = options.guardrails || chosenPreset.guardrails;
        methodology = chosenPreset.methodology;
        mode = chosenPreset.mode;
        modules = { ...chosenPreset.modules };
        estimation = { ...chosenPreset.estimation };
        kanban = { ...chosenPreset.kanban };
        installSkill = chosenPreset.assets.skill;
        installAgentsMd = chosenPreset.assets.agentsMd;
        updatePkgJson = chosenPreset.assets.packageJson;
        updateGitignore = chosenPreset.assets.gitignore;

        // Manifest & Confirmation
        console.log('\n' + renderManifest({
          methodology,
          mode,
          modules,
          estimation,
          kanban,
          assets: {
            skill: installSkill,
            agentsMd: installAgentsMd && !installPlaybook,
            packageJson: updatePkgJson,
            gitignore: updateGitignore
          },
          playbook: installPlaybook
        }, isEn));

        const confirmed = await promptConfirm(
          rl,
          isEn ? 'Proceed with this configuration?' : '¿Proceder con esta configuración?',
          true
        );

        if (!confirmed) {
          console.log(isEn ? '\n  ℹ️  Initialization cancelled.' : '\n  ℹ️  Inicialización cancelada.');
          return {
            projectName,
            projectId,
            codePrefix,
            mode,
            language,
            profile: 'none',
            cancelled: true
          };
        }
      }
    } finally {
      rl.close();
    }
  } else {
    if (options.importTodos) {
      shouldImportTodos = true;
    }
    // Non-interactive fallback: if no profile specified, default to recommended or solo
    if (!profile) {
      profile = recommendedProfile || 'solo';
      speedMode = options.speedMode || 'quick';
      const chosenPreset = PRESETS[profile] || PRESETS.solo;
      governanceTier = options.tier || chosenPreset.governanceTier || 'lite';
      guardrails = options.guardrails || chosenPreset.guardrails;
      methodology = options.methodology || chosenPreset.methodology;
      mode = options.mode || (options.hub || options.multi ? 'multi' : (options.single ? 'single' : chosenPreset.mode));
      modules = { ...chosenPreset.modules, ...(options.modules || {}) };
      if (options.enabledTabs) {
        if (options.enabledTabs.sprint !== undefined && options.modules?.sprint === undefined) modules.sprint = Boolean(options.enabledTabs.sprint);
        if (options.enabledTabs.release !== undefined && options.modules?.release === undefined) modules.release = Boolean(options.enabledTabs.release);
        if (options.enabledTabs.timeline !== undefined && options.modules?.timeline === undefined) modules.timeline = Boolean(options.enabledTabs.timeline);
        if (options.enabledTabs.metrics !== undefined && options.modules?.metrics === undefined) modules.metrics = Boolean(options.enabledTabs.metrics);
      }
      estimation = options.estimation || { ...chosenPreset.estimation };
      kanban = options.kanban || { ...chosenPreset.kanban };
      if (options.skill === undefined) installSkill = chosenPreset.assets.skill;
      if (options.agentsMd === undefined) installAgentsMd = chosenPreset.assets.agentsMd;
      if (options.packageJson === undefined) updatePkgJson = chosenPreset.assets.packageJson;
      if (options.gitignore === undefined) updateGitignore = chosenPreset.assets.gitignore;
    }
  }

  let normalizedPlaybookOptions = {};
  let playbookMode;
  if (!installPlaybook && Object.keys(playbookOptions).length > 0) {
    throw new Error('Playbook options require Playbook initialization.');
  }
  if (installPlaybook) {
    if (installBoard) {
      const isGranular = speedMode === 'granular';
      const defaults = isGranular
        ? DEFAULT_GRANULAR_PLAYBOOK_SELECTION
        : DEFAULT_PLAYBOOK_SELECTION;
      normalizedPlaybookOptions = normalizePlaybookOptions({
        ...defaults,
        ...playbookOptions
      });
      playbookMode = isGranular ? 'custom' : 'quick';
    } else if (options.yes) {
      normalizedPlaybookOptions = normalizePlaybookOptions({
        harnesses: DEFAULT_PLAYBOOK_SELECTION.harnesses,
        ...playbookOptions
      });
    } else {
      normalizedPlaybookOptions = normalizePlaybookOptions(playbookOptions);
    }
  }

  const verifyCommand = options.verifyCommand || detectedVerifyCommand || undefined;

  const results = {
    projectName,
    projectId,
    codePrefix,
    mode,
    locale: language,
    language,
    profile,
    governanceTier,
    methodology,
    modules,
    verifyCommand: verifyCommand || null,
    recommendedProfile,
    auditReport: auditReport ? { score: auditReport.score, summary: auditReport.summary } : null,
    importedTodosCount: 0,
    gripmConfig: false,
    tasksDir: false,
    tasksDirCreated: false,
    tasksSeeded: false,
    skill: false,
    agentsMd: false,
    playbook: false,
    packageJson: false,
    gitignore: false,
    mcpSetup: null,
    registeredInHub: false,
    success: true
  };

  const isEnOutput = language === 'en';
  console.log(isEnOutput ? '\n  ⚙️  Applying configuration...\n' : '\n  ⚙️  Aplicando configuración elegida...\n');

  // --- Step 1: Gripm Board Configuration ---
  if (installBoard) {
    // 1. Config file (.gripm/config.json)
    const savedConfig = writeConfig(targetRepo, {
      projectName,
      projectId,
      codePrefix,
      locale: language,
      mode,
      methodology,
      modules,
      kanban,
      estimation,
      verifyCommand,
      governanceTier,
      guardrails,
      preset: installPlaybook ? normalizedPlaybookOptions.preset : (basePreset.playbookPreset || undefined),
      automation: installPlaybook ? normalizedPlaybookOptions.automation : undefined
    }, isEnOutput);
    results.gripmConfig = true;
    results.locale = savedConfig.locale;
    results.modules = savedConfig.modules;
    results.visibleCardMetadata = savedConfig.visibleCardMetadata;
    results.archive = savedConfig.archive;
    results.verifyCommand = savedConfig.verifyCommand || null;

    // 2. Tasks directory
    const dirResult = ensureTasksDir(targetRepo, isEnOutput);
    results.tasksDir = true;
    results.tasksDirCreated = dirResult.created;

    // DEV-354: Import detected TODOs as draft tasks if confirmed or requested
    if (shouldImportTodos && auditReport?.todos && auditReport.todos.length > 0) {
      const todoRes = importTodosAsTasks(targetRepo, auditReport.todos, {
        codePrefix,
        isEn: isEnOutput
      });
      results.importedTodosCount = todoRes.importedCount;
    }

    // 3. Multi-project hub registration
    if (mode === 'multi') {
      results.registeredInHub = registerInHub(targetRepo, {
        projectId,
        projectName,
        codePrefix
      }, isEnOutput);
    } else {
      console.log(isEnOutput
        ? '  🔒 Single-Project mode active: Self-contained execution without external dependencies'
        : '  🔒 Modo Mono-Proyecto activo: Ejecución autocontenida sin dependencias externas'
      );
    }

    // 4. Agent skill (.agents/skills/gripm/SKILL.md)
    if (installSkill) {
      writeSkill(targetRepo, language, isEnOutput);
      results.skill = true;
    }

    // 5. AGENTS.md guide:
    // Anti-collision invariant: If Playbook is chosen, Board MUST NOT generate AGENTS.md
    if (installAgentsMd && !installPlaybook) {
      writeAgentsMd(targetRepo, projectName, language, options.force, isEnOutput);
      results.agentsMd = true;
    } else if (installPlaybook) {
      console.log(isEnOutput
        ? '  ℹ️  AGENTS.md generation delegated to Gripm Playbook'
        : '  ℹ️  Generación de AGENTS.md delegada a Gripm Playbook'
      );
    }

    // 6. package.json scripts
    if (updatePkgJson) {
      results.packageJson = writePackageJsonScripts(targetRepo, isEnOutput);
    }

    // 7. .gitignore rules
    if (updateGitignore) {
      results.gitignore = writeGitignore(targetRepo, isEnOutput);
    }

    // 8. DEV-374: Non-destructive multi-harness MCP auto-configuration
    if (options.mcpSetup !== false) {
      try {
        results.mcpSetup = runMcpMultiHarnessSetup(targetRepo, {
          harnesses: options.mcpHarnesses || options.playbookOptions?.harnesses,
          all: Boolean(options.mcpAll),
          isEn: isEnOutput
        });
      } catch (err) {
        console.warn(isEnOutput
          ? `  ⚠️  Skipped MCP auto-configuration: ${err.message}`
          : `  ⚠️  Autoconfiguración MCP omitida: ${err.message}`
        );
      }
    }
  }

  // --- Step 2: Gripm Playbook Delegation ---
  if (installPlaybook) {
    const playbookSuccess = delegatePlaybookInit(targetRepo, {
      language,
      projectName,
      yes: options.yes || installBoard,
      board: installBoard,
      mode: playbookMode,
      tier: normalizedPlaybookOptions.tier || governanceTier,
      playbookOptions: normalizedPlaybookOptions
    }, isEnOutput);
    results.playbook = playbookSuccess;
    if (!playbookSuccess) {
      results.success = false;
      console.error(isEnOutput
        ? '  ❌ Gripm initialization is incomplete because Playbook failed. Board files were preserved.'
        : '  ❌ La inicialización de Gripm quedó incompleta porque falló Playbook. Se conservaron los archivos de Board.'
      );
      return results;
    }
  } else {
    console.log(isEnOutput
      ? '  ✨ Clean repository: Gripm Board configured without Playbook.'
      : '  ✨ Repositorio limpio: Gripm Board configurado sin Playbook.'
    );
  }

  // --- Step 3: Success Instructions ---
  if (installBoard) {
    if (isEnOutput) {
      console.log(`
  ✔ gripm initialized successfully!

  To open the board:
  • npm run board
    (or direct: npx @gripm/board)

  To start the MCP server:
  • npm run mcp
    (or: npx -p @gripm/board gripm-mcp)

  Tip: Run 'npm install -g @gripm/board'
  to use the global direct command 'gripm'.
`);
    } else {
      console.log(`
  ✔ ¡gripm inicializado con éxito!

  Para abrir el tablero:
  • npm run board
    (o directo: npx @gripm/board)

  Para iniciar el servidor MCP:
  • npm run mcp
    (o: npx -p @gripm/board gripm-mcp)

  Consejo: Ejecuta 'npm install -g @gripm/board'
  para usar el comando global directo 'gripm'.
`);
    }
  } else {
    console.log(isEnOutput
      ? '\n  ✔ Gripm Playbook initialized successfully!'
      : '\n  ✔ ¡Gripm Playbook inicializado con éxito!'
    );
  }

  return results;
}
