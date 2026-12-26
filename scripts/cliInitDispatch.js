/**
 * scripts/cliInitDispatch.js
 *
 * Parses CLI flags for `gripm init` and `--init` (preserving silent legacy aliases)
 * and delegates to runInitWizard.
 */

export async function runInitSubcommand(targetRepo, args, runInitWizard, parsePlaybookCliOptions) {
  const isYes = args.includes('--yes') || args.includes('-y') || args.includes('--defaults');
  const isHubInit = args.includes('--hub') || args.includes('--multi');
  const isSingleInit = args.includes('--single');
  const langIdx = args.findIndex(a => a === '--language' || a === '--lang');
  const cliLang = langIdx !== -1 && args[langIdx + 1] ? args[langIdx + 1].toLowerCase() : undefined;
  const isSolo = args.includes('--solo') || args.includes('--minimal');
  const isHybrid = args.includes('--hybrid') || args.includes('--full');
  const isLite = args.includes('--lite');
  const isStandard = args.includes('--standard');
  const isStrict = args.includes('--strict');
  const presetIdx = args.findIndex(a => a === '--preset');
  const cliPreset = presetIdx !== -1 && args[presetIdx + 1] ? args[presetIdx + 1].toLowerCase() : undefined;
  const tierIdx = args.findIndex(a => a === '--tier');
  const cliTier = tierIdx !== -1 && args[tierIdx + 1] ? args[tierIdx + 1].toLowerCase() : undefined;
  const isWithPlaybook = args.includes('--with-playbook') || args.includes('--playbook');
  const isNoPlaybook = args.includes('--no-playbook');
  const isNoBoard = args.includes('--no-board');
  const isBoard = args.includes('--board');
  const prefixIdx = args.findIndex(a => a === '--prefix');
  const cliPrefix = prefixIdx !== -1 && args[prefixIdx + 1] ? args[prefixIdx + 1].toUpperCase() : undefined;
  const nameIdx = args.findIndex(a => a === '--name');
  const cliName = nameIdx !== -1 && args[nameIdx + 1] ? args[nameIdx + 1] : undefined;
  const idIdx = args.findIndex(a => a === '--id');
  const cliId = idIdx !== -1 && args[idIdx + 1] ? args[idIdx + 1] : undefined;
  const modeIdx = args.findIndex(a => a === '--mode');
  const rawMode = modeIdx !== -1 && args[modeIdx + 1] ? args[modeIdx + 1].toLowerCase() : undefined;
  const cliSpeedMode = rawMode === 'quick' || rawMode === 'granular' ? rawMode : undefined;
  const cliInstMode = rawMode === 'single' || rawMode === 'multi' ? rawMode : undefined;

  const initResult = await runInitWizard(targetRepo, {
    yes: isYes,
    solo: isSolo,
    hybrid: isHybrid,
    lite: isLite,
    standard: isStandard,
    strict: isStrict,
    minimal: isSolo,
    full: isHybrid,
    preset: cliPreset,
    tier: cliTier,
    profile: cliPreset || (isLite ? 'lite' : (isStandard ? 'standard' : (isStrict ? 'strict' : (isSolo ? 'solo' : (isHybrid ? 'hybrid' : undefined))))),
    mode: isHubInit ? 'multi' : (isSingleInit ? 'single' : cliInstMode),
    speedMode: cliSpeedMode,
    language: cliLang,
    name: cliName,
    id: cliId,
    codePrefix: cliPrefix,
    board: isNoBoard ? false : (isBoard ? true : undefined),
    playbook: isNoPlaybook ? false : (isWithPlaybook ? true : undefined),
    skill: args.includes('--no-skill') ? false : (args.includes('--skill') ? true : undefined),
    agentsMd: args.includes('--no-agents') ? false : (args.includes('--agents') ? true : undefined),
    packageJson: args.includes('--no-scripts') ? false : (args.includes('--scripts') ? true : undefined),
    gitignore: args.includes('--no-gitignore') ? false : (args.includes('--gitignore') ? true : undefined),
    mcpSetup: args.includes('--no-mcp-setup') ? false : true,
    mcpHarnesses: (() => {
      const idx = args.findIndex(a => a === '--mcp-harness' || a === '--mcp-harnesses');
      return idx !== -1 && args[idx + 1] ? args[idx + 1] : undefined;
    })(),
    importTodos: args.includes('--import-todos') || args.includes('--todos') ? true : undefined,
    playbookOptions: parsePlaybookCliOptions(args),
    force: args.includes('--force')
  });

  if (initResult.success === false) {
    process.exitCode = 1;
    return false;
  }
  return true;
}
