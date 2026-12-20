declare const __GRIPM_APP_VERSION__: string | undefined;

/**
 * Injected at build time by Vite (`define.__GRIPM_APP_VERSION__`) from `package.json`.
 * Never hardcode a semver literal here so the UI footer can never drift from the package version.
 */
export const APP_VERSION: string =
  typeof __GRIPM_APP_VERSION__ !== 'undefined' && __GRIPM_APP_VERSION__
    ? __GRIPM_APP_VERSION__
    : '0.0.0-dev';
