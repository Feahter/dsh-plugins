/**
 * Browser Takeover installer (macOS).
 *
 *   node install.mjs [--dry-run] [--check]
 *
 * It does exactly two things:
 *   1. copies the Native Messaging host into ~/.dsh/browser-takeover/app
 *      (layout: app/host/*.mjs + app/extension/shared.mjs, because host/http.mjs
 *      imports ../extension/shared.mjs);
 *   2. writes the Chrome Native Messaging manifest for
 *      com.feahter.browser_takeover with the plugin's own extension id.
 *
 * It never copies or touches the extension itself: load
 * plugins/browser-takeover/extension once through chrome://extensions →
 * Developer mode → Load unpacked. No registry, no skills directories, no
 * ~/.chrome-agent-bridge.
 */
import { createHash, createPublicKey, randomUUID } from 'node:crypto';
import {
  chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { EXTENSION_ID, HOST_NAME, VERSION } from './extension/shared.mjs';

const MARKER = '.browser-takeover-install.json';
const RUNTIME_PLAN = ['host/main.mjs', 'host/http.mjs', 'host/native.mjs', 'host/host.sh', 'extension/shared.mjs'];

const sha = (data) => createHash('sha256').update(data).digest('hex');
const norm = (path) => (process.platform === 'win32' ? path.toLowerCase() : path);

export function extensionId(publicKey) {
  const der = Buffer.from(publicKey, 'base64');
  if (createPublicKey({ key: der, format: 'der', type: 'spki' }).asymmetricKeyType !== 'rsa') throw new Error('Extension key is not RSA');
  return sha(der).slice(0, 32).replace(/./g, (digit) => String.fromCharCode(97 + parseInt(digit, 16)));
}

export function chromeManifest(extension, hostPath) {
  if (extension.version !== VERSION) throw new Error('Extension manifest version ' + extension.version + ' does not match plugin version ' + VERSION);
  if (extensionId(extension.key) !== EXTENSION_ID) throw new Error('Extension key does not produce id ' + EXTENSION_ID);
  if (!isAbsolute(hostPath)) throw new Error('Native host path must be absolute');
  return {
    name: HOST_NAME,
    description: 'Browser Takeover Native Messaging Host',
    path: hostPath,
    type: 'stdio',
    allowed_origins: ['chrome-extension://' + EXTENSION_ID + '/'],
  };
}

export function wrapPosixNode(template, nodeExe) {
  if (!isAbsolute(nodeExe) || /['\r\n\0]/.test(nodeExe) || !/(^|\/)node(\d+)?$/i.test(nodeExe)) {
    throw new Error('A safe absolute node binary path is required');
  }
  return Buffer.from(template.replace('@@NODE_EXE@@', () => nodeExe).replace(/\r\n/g, '\n'), 'utf8');
}

export function macNativeManifestDir(home) {
  return join(home, 'Library', 'Application Support', 'Google', 'Chrome', 'NativeMessagingHosts');
}

function safePath(root, name) {
  if (!name || /[\\:\0]/.test(name) || name.split('/').some((part) => !part || part === '..' || part === '.')) {
    throw new Error('Invalid installer file path');
  }
  const file = resolve(root, name);
  const local = relative(root, file);
  if (!local || local === '..' || local.startsWith('..' + sep) || isAbsolute(local)) throw new Error('Installer path escapes the destination');
  for (let current = file; ; current = dirname(current)) {
    let entry;
    try { entry = lstatSync(current); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (entry && (entry.isSymbolicLink() || norm(realpathSync(current)) !== norm(current))) throw new Error('Installer refuses a redirected path: ' + current);
    if (current === dirname(current)) break;
  }
  return file;
}

function previousFiles(root) {
  const marker = safePath(root, MARKER);
  if (!existsSync(marker)) return {};
  const data = JSON.parse(readFileSync(marker, 'utf8'));
  if (data.owner !== HOST_NAME || !data.files || Array.isArray(data.files) || typeof data.files !== 'object') {
    throw new Error('Invalid Browser Takeover install marker: ' + marker);
  }
  return data.files;
}

function safeWrite(file, data, mode = 0o600) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const temporary = file + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(temporary, data, { flag: 'wx', mode });
    chmodSync(temporary, mode);
    renameSync(temporary, file);
  } finally { try { unlinkSync(temporary); } catch {} }
}

function checkInstall(root, entries) {
  const previous = previousFiles(root);
  for (const [name, data] of entries) {
    const path = safePath(root, name);
    if (!existsSync(path)) continue;
    const current = sha(readFileSync(path));
    if (current !== previous[name] && current !== sha(data)) throw new Error('Will not overwrite an unowned or modified file: ' + path);
  }
}

function installFiles(root, entries) {
  checkInstall(root, entries);
  const files = { ...previousFiles(root) };
  for (const [name, data] of entries) {
    safeWrite(safePath(root, name), data, name.endsWith('.sh') ? 0o700 : 0o600);
    files[name] = sha(data);
  }
  safeWrite(safePath(root, MARKER), JSON.stringify({ owner: HOST_NAME, version: VERSION, files }, null, 2) + '\n');
}

function sameManifest(existingBytes, manifestBytes, expected) {
  if (existingBytes.equals(manifestBytes)) return true;
  try { return isDeepStrictEqual(JSON.parse(existingBytes.toString('utf8')), expected); } catch { return false; }
}

export function run() {
  const dryRun = process.argv.includes('--dry-run');
  const checkOnly = process.argv.includes('--check');
  if (process.platform !== 'darwin') throw new Error('This installer currently supports macOS only (Milestone M1b); Windows registration is not implemented.');
  if (Number(process.versions.node.split('.')[0]) < 20) throw new Error('Node.js 20+ is required');

  const source = dirname(fileURLToPath(import.meta.url));
  const home = realpathSync(homedir());
  const root = process.env.BROWSER_TAKEOVER_HOME || join(home, '.dsh', 'browser-takeover');
  const app = join(root, 'app');
  const manifestDir = macNativeManifestDir(home);
  const manifestName = HOST_NAME + '.json';
  const manifestPath = safePath(manifestDir, manifestName);
  const launcherPath = join(app, 'host', 'host.sh');

  const extension = JSON.parse(readFileSync(join(source, 'extension', 'manifest.json'), 'utf8'));
  const expectedManifest = chromeManifest(extension, launcherPath);
  const manifestBytes = Buffer.from(JSON.stringify(expectedManifest, null, 2) + '\n', 'utf8');

  if (existsSync(manifestPath) && !sameManifest(readFileSync(manifestPath), manifestBytes, expectedManifest)) {
    throw new Error('Existing Native Messaging manifest is modified or belongs to another installation: ' + manifestPath);
  }

  const entries = RUNTIME_PLAN.map((name) => [name, name.endsWith('.sh')
    ? wrapPosixNode(readFileSync(join(source, name), 'utf8'), realpathSync(process.execPath))
    : readFileSync(join(source, name))]);
  checkInstall(app, entries);

  if (checkOnly) {
    for (const [name, data] of entries) {
      const path = safePath(app, name);
      if (!existsSync(path) || !readFileSync(path).equals(data)) throw new Error('Installed runtime file differs from source: ' + path);
      const expectedMode = name.endsWith('.sh') ? 0o700 : 0o600;
      const mode = statSync(path).mode & 0o777;
      if (mode !== expectedMode) throw new Error('Installed mode 0' + mode.toString(8) + ' is not 0' + expectedMode.toString(8) + ' (Chrome may be unable to run it): ' + path);
    }
    if (!existsSync(manifestPath)) throw new Error('Native Messaging manifest is missing: ' + manifestPath);
    const manifestMode = statSync(manifestPath).mode & 0o777;
    if (manifestMode !== 0o600) throw new Error('Native Messaging manifest mode 0' + manifestMode.toString(8) + ' is not 0600: ' + manifestPath);
    console.log('PASS: Browser Takeover ' + VERSION + ' is installed at ' + root + ', manifest ' + manifestPath);
    process.exitCode = 0;
  } else if (dryRun) {
    console.log('[dry-run] would write ' + entries.length + ' runtime files under ' + app);
    for (const [name] of entries) console.log('  ' + join(app, name));
    console.log('[dry-run] would write ' + manifestPath);
    console.log('[dry-run] extension id ' + EXTENSION_ID + ', node ' + realpathSync(process.execPath));
  } else {
    installFiles(app, entries);
    if (!existsSync(manifestPath)) safeWrite(manifestPath, manifestBytes, 0o600);
    else if (!readFileSync(manifestPath).equals(manifestBytes)) safeWrite(manifestPath, manifestBytes, 0o600);

    const readback = JSON.parse(readFileSync(manifestPath, 'utf8'));
    if (readback.name !== expectedManifest.name || readback.path !== expectedManifest.path) throw new Error('Native Messaging manifest readback mismatch');

    console.log('Browser Takeover ' + VERSION + ': Native Messaging registered');
    console.log('Native Host Manifest: ' + manifestPath);
    console.log('Launcher: ' + launcherPath);
    console.log('Runtime: ' + app);
    console.log('Extension id: ' + EXTENSION_ID);
    console.log('Manual Chrome step: chrome://extensions → Developer mode → Load unpacked → ' + join(source, 'extension'));
  }
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (invokedDirectly) {
  try { run(); } catch (error) { console.error('[install] ' + error.message); process.exitCode = 1; }
}
