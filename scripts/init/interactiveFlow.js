/**
 * scripts/init/interactiveFlow.js
 *
 * Interactive TTY prompt flow and completion banner for runInitWizard.
 */

import readline from 'node:readline/promises';
import { PRESETS, renderManifest } from './catalog.js';
import {
  promptLanguage,
  promptSuite,
  promptIdentity,
  promptPreset,
  promptConfirm,
  printDiagnosticSnapshot
} from './prompts.js';

export async function runInteractiveInitPrompts(state, { options, auditReport, hasTypeScript, recommendedProfile }) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  try {
    console.log(state.isEn ? '  Initial configuration:\n' : '  Configuración inicial:\n');

    state.language = await promptLanguage(rl);
    state.isEn = state.language === 'en';

    const suiteChoice = await promptSuite(rl, state.isEn);
    if (suiteChoice === 'board') {
      state.installBoard = true;
      state.installPlaybook = false;
    } else if (suiteChoice === 'playbook') {
      state.installBoard = false;
      state.installPlaybook = true;
    } else if (suiteChoice === 'both') {
      state.installBoard = true;
      state.installPlaybook = true;
    } else if (suiteChoice === 'none') {
      state.installBoard = false;
      state.installPlaybook = false;
      console.log(state.isEn ? '\n  ℹ️  Initialization cancelled.' : '\n  ℹ️  Inicialización cancelada.');
      return {
        cancelled: true,
        result: {
          projectName: state.projectName,
          projectId: state.projectId,
          codePrefix: state.codePrefix,
          mode: state.mode,
          language: state.language,
          profile: 'none',
          cancelled: true
        }
      };
    }

    const identity = await promptIdentity(rl, state.projectName, state.codePrefix, state.isEn);
    state.projectName = identity.projectName;
    state.projectId = identity.projectId;
    state.codePrefix = identity.codePrefix;

    printDiagnosticSnapshot(auditReport, { hasTypeScript, recommendedProfile, isEn: state.isEn });

    if (auditReport?.todos && auditReport.todos.length > 0) {
      const todoPrompt = state.isEn
        ? `Do you want to import the ${auditReport.todos.length} detected TODOs as draft tasks?`
        : `¿Deseas importar los ${auditReport.todos.length} TODOs detectados como tareas borrador?`;
      state.shouldImportTodos = await promptConfirm(rl, todoPrompt, true);
    }

    if (state.installBoard) {
      state.speedMode = 'quick';
      state.profile = await promptPreset(rl, state.isEn, recommendedProfile);
      const chosenPreset = PRESETS[state.profile] || PRESETS.lite;
      state.governanceTier = options.tier || chosenPreset.governanceTier || 'lite';
      state.guardrails = options.guardrails || chosenPreset.guardrails;
      state.methodology = chosenPreset.methodology;
      state.mode = chosenPreset.mode;
      state.modules = { ...chosenPreset.modules };
      state.estimation = { ...chosenPreset.estimation };
      state.kanban = { ...chosenPreset.kanban };
      state.installSkill = chosenPreset.assets.skill;
      state.installAgentsMd = chosenPreset.assets.agentsMd;
      state.updatePkgJson = chosenPreset.assets.packageJson;
      state.updateGitignore = chosenPreset.assets.gitignore;

      console.log('\n' + renderManifest({
        methodology: state.methodology,
        mode: state.mode,
        modules: state.modules,
        estimation: state.estimation,
        kanban: state.kanban,
        assets: {
          skill: state.installSkill,
          agentsMd: state.installAgentsMd && !state.installPlaybook,
          packageJson: state.updatePkgJson,
          gitignore: state.updateGitignore
        },
        playbook: state.installPlaybook
      }, state.isEn));

      const confirmed = await promptConfirm(
        rl,
        state.isEn ? 'Proceed with this configuration?' : '¿Proceder con esta configuración?',
        true
      );

      if (!confirmed) {
        console.log(state.isEn ? '\n  ℹ️  Initialization cancelled.' : '\n  ℹ️  Inicialización cancelada.');
        return {
          cancelled: true,
          result: {
            projectName: state.projectName,
            projectId: state.projectId,
            codePrefix: state.codePrefix,
            mode: state.mode,
            language: state.language,
            profile: 'none',
            cancelled: true
          }
        };
      }
    }

    return { cancelled: false };
  } finally {
    rl.close();
  }
}

export function printInitSuccessBanner(installBoard, isEnOutput) {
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
}
