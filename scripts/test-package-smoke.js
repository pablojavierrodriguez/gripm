import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync, spawnSync } from 'node:child_process';
import assert from 'node:assert';
import { restoreScripts } from './postpack-restore-scripts.js';

console.log('🧪 [Smoke Test] Verificando empaquetado de producción de npm (npm pack)...');

const ROOT_DIR = path.resolve(process.cwd());
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gripm-pack-test-'));

try {
  // Ensure dist/index.html is built if running standalone from a fresh git checkout
  if (!fs.existsSync(path.join(ROOT_DIR, 'dist/index.html'))) {
    console.log('🔨 dist/index.html no encontrado, ejecutando npm run build...');
    execSync('npm run build', { cwd: ROOT_DIR, stdio: 'inherit' });
  }

  // 1. Pack the current repository into the temporary directory
  console.log(`📦 Creando tarball con npm pack en ${tempDir}...`);
  const packOutput = execSync('npm pack --pack-destination ' + tempDir, {
    cwd: ROOT_DIR,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, npm_config_cache: path.join(tempDir, 'npm-cache') }
  }).trim();

  const tarballName = packOutput.split('\n').pop()?.trim();
  assert.ok(tarballName && tarballName.endsWith('.tgz'), `El archivo empaquetado debe ser un tarball .tgz, recibido: ${tarballName}`);

  const tarballPath = path.join(tempDir, tarballName);
  assert.ok(fs.existsSync(tarballPath), `El tarball ${tarballPath} debe existir`);

  // 2. Extract tarball
  console.log('📂 Descomprimiendo paquete empaquetado...');
  execSync(`tar -xzf "${tarballPath}"`, { cwd: tempDir });

  const extractedPkg = path.join(tempDir, 'package');
  assert.ok(fs.existsSync(extractedPkg), 'El directorio extraído "package/" debe existir');

  // 3. Verify critical files inside the package (DEV-307)
  const expectedFiles = [
    'bin/gripm.js',
    'bin/gripm-mcp.js',
    'bin/server.js',
    'bin/gripm-cli.js',
    'dist/index.html',
    'data/demo-backlog.json',
    '.agents/skills/gripm/SKILL.md',
    'package.json',
    'README.md',
    'README.es.md',
    'LICENSE'
  ];

  for (const relFile of expectedFiles) {
    const fullPath = path.join(extractedPkg, relFile);
    assert.ok(fs.existsSync(fullPath), `Archivo crítico faltante en tarball npm: ${relFile}`);
  }

  // DEV-307: Directorios de desarrollo nunca deben estar en el tarball
  const forbiddenDirs = ['src', 'server', 'scripts', '.githooks'];
  for (const dir of forbiddenDirs) {
    assert.ok(!fs.existsSync(path.join(extractedPkg, dir)), `El directorio ${dir}/ NO debe estar en el tarball de producción (DEV-307)`);
  }

  // 4. Test running bin/gripm.js --help directly from the extracted package
  console.log('🚀 Probando ejecución de bin/gripm.js --help desde el tarball extraído...');
  const helpOutput = execSync(`node "${path.join(extractedPkg, 'bin/gripm.js')}" --help`, {
    cwd: tempDir,
    encoding: 'utf8'
  });

  assert.ok(helpOutput.includes('gripm CLI') || helpOutput.includes('Uso:'), 'La ayuda del CLI debe ejecutarse correctamente');
  assert.ok(helpOutput.includes('--version, -v'), 'La ayuda del CLI debe documentar ambas opciones de versión');
  assert.ok(helpOutput.includes('gripm mcp') && helpOutput.includes('gripm playbook sync'),
    'La ayuda debe distinguir las entradas del servidor MCP y la sincronización del Playbook');
  assert.ok(!helpOutput.includes('Gripm Suite'),
    'La ayuda no debe incluir menciones a suites no empaquetadas');
  assert.ok(helpOutput.includes('gripm-mcp'),
    'La ayuda debe documentar el ejecutable de integración MCP para agentes');

  for (const commandArgs of [['playbook'], ['playbook', 'install'], ['not-a-command']]) {
    const invalidCommand = spawnSync(process.execPath, [
      path.join(extractedPkg, 'bin/gripm.js'),
      ...commandArgs
    ], { cwd: tempDir, encoding: 'utf8', timeout: 5000 });
    assert.equal(invalidCommand.status, 1, `${commandArgs.join(' ')} debe rechazarse explícitamente`);
    assert.match(invalidCommand.stderr, /Comando desconocido|Uso: gripm playbook sync/,
      `${commandArgs.join(' ')} debe indicar el comando válido`);
  }
  console.log('✅ bin/gripm.js --help ejecutó exitosamente desde el paquete empaquetado.');

  // 5. Version flags must return immediately instead of starting the board server.
  const packagedVersion = JSON.parse(
    fs.readFileSync(path.join(extractedPkg, 'package.json'), 'utf8')
  ).version;
  for (const flag of ['--version', '-v']) {
    console.log(`🔎 Probando bin/gripm.js ${flag} desde el tarball extraído...`);
    const versionResult = spawnSync(
      process.execPath,
      [path.join(extractedPkg, 'bin/gripm.js'), flag],
      { cwd: tempDir, encoding: 'utf8', timeout: 5000 }
    );
    assert.ifError(versionResult.error);
    assert.equal(versionResult.status, 0, `${flag} debe terminar con código 0`);
    assert.equal(versionResult.stdout.trim(), packagedVersion, `${flag} debe imprimir la versión empaquetada`);
    const sanitizedStderr = versionResult.stderr
      .replace(/\(node:\d+\)\s*ExperimentalWarning:[^\n]*\n?/g, '')
      .replace(/\(Use `node --trace-warnings \.\.\.`[^\n]*\n?/g, '')
      .trim();
    assert.equal(sanitizedStderr, '', `${flag} no debe emitir errores`);
  }
  console.log('✅ --version y -v imprimieron la versión empaquetada y terminaron sin arrancar el servidor.');

  // 6. Test MCP binary
  console.log('🤖 Verificando sintaxis y ejecución de bin/gripm-mcp.js...');
  execSync(`node -c "${path.join(extractedPkg, 'bin/gripm-mcp.js')}"`, { cwd: tempDir });
  console.log('✅ bin/gripm-mcp.js sintaxis verificada correctamente.');

  console.log('🎉 [Smoke Test] Empaquetado validado al 100% sin dependencias faltantes.');
} finally {
  restoreScripts();
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {}
}
