/**
 * scripts/verifyChangesRules.js
 *
 * Static verification rule implementations used by scripts/verify-changes.js.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export function getPythonYamlCmd() {
  for (const cmd of ['python3', 'python', 'py']) {
    try {
      execFileSync(cmd, ['-c', 'import yaml'], { stdio: 'ignore' });
      return cmd;
    } catch {}
  }
  return null;
}

export function checkYaml(file, content, pythonCmd, { fail, skipped }) {
  if (!pythonCmd) {
    skipped.push(`${file}: YAML sin validar (sin python+PyYAML; lo cubre CI)`);
    return;
  }

  try {
    execFileSync(
      pythonCmd,
      ['-c', "import yaml,sys; yaml.safe_load(sys.stdin.buffer.read().decode('utf-8'))"],
      {
        input: content,
        stdio: ['pipe', 'ignore', 'pipe'],
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      },
    );
  } catch (err) {
    const detail = String(err.stderr || err.message)
      .split('\n')
      .filter((l) => l.trim() && !l.startsWith('Traceback') && !l.startsWith('  '))
      .slice(-3)
      .join(' | ');
    fail(
      file,
      `YAML inválido: ${detail}`,
      'GitHub Actions rechaza el archivo entero y no ejecuta ningún job. Revisá la indentación.',
    );
  }
}

export function checkYamlNoTabs(file, content, { fail }) {
  content.split('\n').forEach((line, i) => {
    if (/^\s*\t/.test(line)) {
      fail(file, `Línea ${i + 1}: tabulación en la indentación`, 'En YAML la indentación es solo con espacios.');
    }
  });

  if (file.replace(/\\/g, '/').endsWith('.github/workflows/ci.yml')) {
    const verifyBlock = content.split(/^\s*ui-smoke:/m)[0] || content;
    const buildIdx = verifyBlock.indexOf('run: npm run build');
    const testIdx = verifyBlock.indexOf('run: npm test');
    if (testIdx !== -1 && (buildIdx === -1 || buildIdx > testIdx)) {
      fail(
        file,
        'En el job verify de ci.yml, "npm test" está antes que "npm run build"',
        'En un checkout limpio de CI no existe dist/; npm run build debe ejecutarse antes de npm test.',
      );
    }
  }
}

export function checkEsmPaths(file, content, { fail, skipped }) {
  const lines = content.split('\n');
  const pathish = /path\.(?:join|resolve|resolve\w*)|__dirname|__filename|process\.cwd\(\)/;

  lines.forEach((line, i) => {
    const dynamicImport = line.match(/(?:await\s+)?import\(\s*([A-Za-z_$][\w$.]*)\s*\)/);
    if (!dynamicImport) return;

    const identifier = dynamicImport[1];
    const escapedIdentifier = identifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const declRe = new RegExp(
      `\\b(?:const|let|var)\\s+${escapedIdentifier}\\s*=\\s*([^;]+)`,
    );
    const decl = content.match(declRe)?.[1];

    if (!decl) {
      skipped.push(
        `${file}:${i + 1}: import(${identifier}) sin declaración local (usá pathToFileURL si es una ruta)`,
      );
      return;
    }
    if (/pathToFileURL/.test(decl)) return;
    if (pathish.test(decl)) {
      fail(
        file,
        `Línea ${i + 1}: import(${identifier}) recibe una ruta del sistema de archivos`,
        'En Windows `C:\\...` se interpreta como URL con protocolo `c:` y lanza ' +
          'ERR_UNSUPPORTED_ESM_URL_SCHEME. Usá pathToFileURL(p).href',
      );
    }
  });
}

export function checkCorruption(file, content, { fail }) {
  content.split('\n').forEach((rawLine, i) => {
    const line = rawLine.replace(/\r$/, '');
    for (const ch of line) {
      const code = ch.codePointAt(0);
      if (code === 0xfffd) {
        fail(
          file,
          `Línea ${i + 1}: carácter de reemplazo U+FFFD, el texto está corrupto`,
          'Normalmente es un archivo guardado con otra codificación.',
        );
        return;
      }
      const isControl = code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d;
      const isC1 = code >= 0x7f && code <= 0x9f;
      if (isControl || isC1) {
        fail(
          file,
          `Línea ${i + 1}: carácter de control U+${code.toString(16).toUpperCase()}`,
          'Suele ser un resto de una edición o reemplazo mal hecho.',
        );
        return;
      }
    }
  });
}

const DASH_MENTION = /(?:em|en)-?dash[\s:]*[`([]+[\s\u2013\u2014]*[\u2013\u2014][\s\u2013\u2014]*[\])`]+/gi;

export function stripDashMentions(line) {
  return line.replace(DASH_MENTION, '');
}

export function checkAntiEmDash(file, content, { fail }) {
  content.split('\n').forEach((rawLine, i) => {
    const line = rawLine.replace(/\r$/, '');
    if (/[\u2013\u2014]/.test(stripDashMentions(line))) {
      fail(
        file,
        `Línea ${i + 1}: contiene em-dash o en-dash prohibido por la regla canónica Anti-AI`,
        'Reemplazá por el guión estándar ` - ` con espacios o el guión simple `-`.'
      );
    }
  });
}

export function checkTaskSlug(file, content, { fail }) {
  const base = path.basename(file);
  const id = content.match(/^id:\s*(DEV-\d+)\s*$/m)?.[1];
  if (!id) return;
  const fromName = base.match(/^(?:DEV-|dev-)(\d+)/i)?.[1];
  if (!fromName) {
    fail(file, `El id ${id} no coincide con el nombre del archivo`, 'Usá el patrón canónico `DEV-XXX - slug.md`');
    return;
  }
  if (id !== `DEV-${fromName}`) {
    fail(file, `El id ${id} no coincide con el prefijo DEV-${fromName} del archivo`, 'Renombrá el archivo o corregí el frontmatter.');
  }
}

export function checkScriptRefs(rootDir, { fail }) {
  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  } catch {
    return;
  }
  for (const [name, cmd] of Object.entries(pkg.scripts ?? {})) {
    for (const m of String(cmd).matchAll(/\bnode\s+(scripts\/[\w.-]+)/g)) {
      if (!fs.existsSync(path.join(rootDir, m[1]))) {
        fail('package.json', `El script "${name}" invoca ${m[1]}, que no existe`);
      }
    }
  }
}

export function checkBareNpx(file, content, { fail }) {
  const norm = file.replace(/\\/g, '/');
  const isWorkflow = norm.startsWith('.github/workflows/');
  const isScript = norm.startsWith('scripts/');
  if (!isWorkflow && !isScript) return;
  if (norm === 'scripts/verify-changes.js' || norm === 'scripts/verifyChangesRules.js' || /scripts\/(test|verify)-/.test(norm)) return;

  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith('#') || trimmed.startsWith('//') || trimmed.startsWith('*')) continue;
    if (isScript && !/\b(exec|execSync|spawn|spawnSync)\s*\(/.test(line)) continue;
    const match = /\bnpx\s+(?!-y\b|--yes\b|--no-install\b|tsc\b)([a-zA-Z0-9@/_.-]+)/.exec(line);
    if (match) {
      fail(
        `${file}:${i + 1}`,
        `Uso de \`npx ${match[1]}\` sin flag \`-y\` (riesgo de cuelgue interactivo en CI/agentes).`,
        `Reemplaza por \`npx -y ${match[1]}\`.`
      );
    }
  }
}

export function checkDynamicRegExp(file, content, { fail }) {
  const norm = file.replace(/\\/g, '/');
  if (!norm.startsWith('scripts/') && !norm.startsWith('server/')) return;
  if (norm === 'scripts/verify-changes.js' || norm === 'scripts/verifyChangesRules.js' || /scripts\/(test|verify)-/.test(norm)) return;

  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*')) continue;
    const match = /\bnew\s+RegExp\s*\(\s*`[^`]*\$\{([^}]+)\}/.exec(line);
    if (match) {
      const expr = match[1].trim();
      if (/^(escaped|clean)[A-Z_]/.test(expr)) continue;
      fail(
        `${file}:${i + 1}`,
        `Construccion de \`new RegExp(...)\` con interpolacion sin sanitizar (\`${expr}\`).`,
        'Usa comparacion literal (`startsWith`/`includes`) o escapa el valor en una variable `escaped*` / `clean*`.'
      );
    }
  }
}
