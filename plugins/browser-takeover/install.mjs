/**
 * Browser Takeover installer (macOS).
 *
 *   node install.mjs [--dry-run] [--check]
 *
 * Exports the same logic for the plugin: installHost() writes, inspectInstall()
 * only reads. It does exactly two things:
 *   1. copies the Native Messaging host into <root>/app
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
  chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { EXTENSION_ID, HOST_NAME, VERSION } from './extension/shared.mjs';

export const MARKER = '.browser-takeover-install.json';
export const RUNTIME_PLAN = ['host/main.mjs', 'host/http.mjs', 'host/native.mjs', 'host/host.sh', 'extension/shared.mjs'];
export const PLUGIN_ROOT = dirname(fileURLToPath(import.meta.url));
export const defaultHome = () => realpathSync(homedir());
export const defaultRoot = (home) => process.env.BROWSER_TAKEOVER_HOME || join(home, '.dsh', 'browser-takeover');

const sha = (data) => createHash('sha256').update(data).digest('hex');
const norm = (path) => (process.platform === 'win32' ? path.toLowerCase() : path);
const normalized = (path) => {
  const absolute = resolve(path);
  try { return realpathSync(absolute); } catch {}
  const parent = dirname(absolute);
  if (parent === absolute) return absolute;
  return join(normalized(parent), basename(absolute));
};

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

function previousMeta(root) {
  const marker = safePath(root, MARKER);
  if (!existsSync(marker)) return null;
  const data = JSON.parse(readFileSync(marker, 'utf8'));
  if (data.owner !== HOST_NAME || !data.files || Array.isArray(data.files) || typeof data.files !== 'object') {
    throw new Error('Invalid Browser Takeover install marker: ' + marker);
  }
  return data;
}

function previousFiles(root) {
  const meta = previousMeta(root);
  return meta ? meta.files : {};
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

function installFiles(root, entries, node) {
  checkInstall(root, entries);
  const files = { ...previousFiles(root) };
  for (const [name, data] of entries) {
    safeWrite(safePath(root, name), data, name.endsWith('.sh') ? 0o700 : 0o600);
    files[name] = sha(data);
  }
  safeWrite(safePath(root, MARKER), JSON.stringify({ owner: HOST_NAME, version: VERSION, node, files }, null, 2) + '\n');
}

export function runtimeEntries(nodeExe = realpathSync(process.execPath)) {
  return RUNTIME_PLAN.map((name) => [name, name.endsWith('.sh')
    ? wrapPosixNode(readFileSync(join(PLUGIN_ROOT, name), 'utf8'), nodeExe)
    : readFileSync(join(PLUGIN_ROOT, name))]);
}

function nodeVersion(candidate) {
  try {
    const result = spawnSync(candidate, ['-p', 'process.versions.node + "|" + (process.versions.electron || "")'], { encoding: 'utf8', timeout: 5000 });
    if (result.status !== 0) return null;
    const [version, electron] = String(result.stdout || '').trim().split('|');
    if (electron) return null;
    const major = Number(String(version).split('.')[0]);
    return Number.isFinite(major) && major >= 20 ? version : null;
  } catch { return null; }
}

/**
 * Resolve a real Node.js binary for the launcher. Inside the DSH desktop app
 * process.execPath is the Electron binary, which cannot run the host — so the
 * installer looks for node on PATH, in common install locations, then in nvm/fnm.
 */
export function resolveNode(preferred) {
  const seen = new Set();
  const candidates = [];
  const add = (candidate) => {
    if (!candidate) return;
    let resolved;
    try { resolved = realpathSync(candidate); } catch { return; }
    if (seen.has(resolved)) return;
    seen.add(resolved);
    candidates.push(resolved);
  };
  for (const candidate of Array.isArray(preferred) ? preferred : [preferred]) add(candidate);
  if (!process.versions.electron && /(^|\/)node(\.exe)?$/i.test(process.execPath)) add(process.execPath);
  const separator = process.platform === 'win32' ? ';' : ':';
  for (const dir of String(process.env.PATH || '').split(separator)) add(join(dir || '.', process.platform === 'win32' ? 'node.exe' : 'node'));
  for (const dir of ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/opt/local/bin']) add(join(dir, 'node'));
  try { for (const version of readdirSync(join(homedir(), '.nvm', 'versions', 'node')).sort().reverse()) add(join(homedir(), '.nvm', 'versions', 'node', version, 'bin', 'node')); } catch {}
  try { for (const version of readdirSync(join(homedir(), '.local', 'share', 'fnm', 'node-versions')).sort().reverse()) add(join(homedir(), '.local', 'share', 'fnm', 'node-versions', version, 'installation', 'bin', 'node')); } catch {}
  try { for (const version of readdirSync(join(homedir(), '.volta', 'tools', 'image', 'node')).sort().reverse()) add(join(homedir(), '.volta', 'tools', 'image', 'node', version, 'bin', 'node')); } catch {}
  try { for (const version of readdirSync(join(homedir(), '.asdf', 'installs', 'nodejs')).sort().reverse()) add(join(homedir(), '.asdf', 'installs', 'nodejs', version, 'bin', 'node')); } catch {}
  try { for (const version of readdirSync(join(homedir(), '.local', 'share', 'mise', 'installs', 'node')).sort().reverse()) add(join(homedir(), '.local', 'share', 'mise', 'installs', 'node', version, 'bin', 'node')); } catch {}
  for (const candidate of candidates) {
    const version = nodeVersion(candidate);
    if (version) return { path: candidate, version };
  }
  throw new Error('找不到可用的 Node.js（>=20）来启动 Native 宿主；设置 BROWSER_TAKEOVER_NODE 指向 node 后重试。');
}

/** Read-only install inspection: no writes, returns per-check results. */
export function inspectInstall(options = {}) {
  const home = options.home ? realpathSync(options.home) : defaultHome();
  const root = normalized(options.root || defaultRoot(home));
  const app = join(root, 'app');
  const launcherPath = join(app, 'host', 'host.sh');
  const manifestPath = join(macNativeManifestDir(home), HOST_NAME + '.json');
  const extensionDir = join(PLUGIN_ROOT, 'extension');
  const checks = [];
  const add = (id, ok, detail) => checks.push({ id, ok, detail });
  const result = () => ({ ok: checks.every((item) => item.ok), home, root, app, launcherPath, manifestPath, extensionDir, checks, issues: checks.filter((item) => !item.ok) });
  if (process.platform !== 'darwin') { add('platform', false, 'Native Messaging install is implemented for macOS only'); return result(); }
  const extension = JSON.parse(readFileSync(join(PLUGIN_ROOT, 'extension', 'manifest.json'), 'utf8'));
  let expectedManifest;
  try { expectedManifest = chromeManifest(extension, launcherPath); } catch (error) { add('identity', false, error.message); return result(); }
  add('identity', true, 'extension ' + EXTENSION_ID + ' / v' + VERSION);
  const meta = previousMeta(app);
  const recordedNode = meta && typeof meta.node === 'string' && /(^|\/)node(\.exe)?$/i.test(meta.node) ? meta.node : null;
  const nodeForWrapper = recordedNode || (!process.versions.electron && /(^|\/)node(\.exe)?$/i.test(process.execPath) ? process.execPath : null);
  for (const name of RUNTIME_PLAN) {
    const path = join(app, name);
    if (!existsSync(path)) { add('runtime:' + name, false, 'missing ' + path); continue; }
    let expected;
    try {
      expected = name.endsWith('.sh')
        ? (nodeForWrapper ? wrapPosixNode(readFileSync(join(PLUGIN_ROOT, 'host', 'host.sh'), 'utf8'), nodeForWrapper) : null)
        : readFileSync(join(PLUGIN_ROOT, name));
    } catch (error) { add('runtime:' + name, false, error.message); continue; }
    if (!expected) { add('runtime:' + name, false, 'launcher node unknown (no install marker); reinstall the host'); continue; }
    if (!readFileSync(path).equals(expected)) { add('runtime:' + name, false, 'bytes differ: ' + path); continue; }
    const expectedMode = name.endsWith('.sh') ? 0o700 : 0o600;
    const mode = statSync(path).mode & 0o777;
    add('runtime:' + name, mode === expectedMode, mode === expectedMode ? 'ok' : 'mode 0' + mode.toString(8) + ' is not 0' + expectedMode.toString(8));
  }
  if (!existsSync(manifestPath)) add('manifest', false, 'missing ' + manifestPath);
  else {
    let actual;
    try { actual = JSON.parse(readFileSync(manifestPath, 'utf8')); } catch { actual = null; }
    const same = actual != null && isDeepStrictEqual(actual, expectedManifest);
    const mode = statSync(manifestPath).mode & 0o777;
    add('manifest', same && mode === 0o600, same ? (mode === 0o600 ? 'ok' : 'mode 0' + mode.toString(8) + ' is not 0600') : 'registration differs: ' + manifestPath);
  }
  add('marker', existsSync(join(app, MARKER)), existsSync(join(app, MARKER)) ? 'ok' : 'install marker missing');
  return result();
}

/** Write the host + registration. Idempotent; refuses unowned/modified files. */
export function installHost(options = {}) {
  const dryRun = options.dryRun === true;
  const home = options.home ? realpathSync(options.home) : defaultHome();
  const root = normalized(options.root || defaultRoot(home));
  const app = join(root, 'app');
  const launcherPath = join(app, 'host', 'host.sh');
  const manifestPath = join(macNativeManifestDir(home), HOST_NAME + '.json');
  if (process.platform !== 'darwin') throw new Error('This installer currently supports macOS only (Milestone M1b); Windows registration is not implemented.');
  if (Number(process.versions.node.split('.')[0]) < 20) throw new Error('Node.js 20+ is required');

  const extension = JSON.parse(readFileSync(join(PLUGIN_ROOT, 'extension', 'manifest.json'), 'utf8'));
  const expectedManifest = chromeManifest(extension, launcherPath);
  const manifestBytes = Buffer.from(JSON.stringify(expectedManifest, null, 2) + '\n', 'utf8');
  const meta = previousMeta(app);
  const recordedNode = meta && typeof meta.node === 'string' ? meta.node : null;
  const node = resolveNode([options.node, process.env.BROWSER_TAKEOVER_NODE, recordedNode]);
  const entries = runtimeEntries(node.path);

  if (existsSync(manifestPath)) {
    const existingBytes = readFileSync(manifestPath);
    let same = existingBytes.equals(manifestBytes);
    if (!same) { try { same = isDeepStrictEqual(JSON.parse(existingBytes.toString('utf8')), expectedManifest); } catch {} }
    if (!same) throw new Error('Existing Native Messaging manifest is modified or belongs to another installation: ' + manifestPath);
  }
  checkInstall(app, entries);
  if (!dryRun) {
    installFiles(app, entries, node.path);
    const manifestMatches = existsSync(manifestPath) && readFileSync(manifestPath).equals(manifestBytes) && (statSync(manifestPath).mode & 0o777) === 0o600;
    if (!manifestMatches) safeWrite(manifestPath, manifestBytes, 0o600);
  }
  return { ok: true, dryRun, home, root, app, launcherPath, manifestPath, extensionDir: join(PLUGIN_ROOT, 'extension'), files: RUNTIME_PLAN.slice(), node: node.path, nodeVersion: node.version };
}

function printInstall(result) {
  console.log('Browser Takeover ' + VERSION + ': Native Messaging registered');
  console.log('Native Host Manifest: ' + result.manifestPath);
  console.log('Launcher: ' + result.launcherPath);
  console.log('Runtime: ' + result.app);
  console.log('Launcher node: ' + result.node + (result.nodeVersion ? ' (v' + result.nodeVersion + ')' : ''));
  console.log('Extension id: ' + EXTENSION_ID);
  console.log('Manual Chrome step: chrome://extensions → Developer mode → Load unpacked → ' + result.extensionDir);
}

export function run(argv = process.argv.slice(2)) {
  const dryRun = argv.includes('--dry-run');
  const checkOnly = argv.includes('--check');
  if (process.platform !== 'darwin') throw new Error('This installer currently supports macOS only (Milestone M1b); Windows registration is not implemented.');
  if (checkOnly) {
    const report = inspectInstall();
    if (!report.ok) throw new Error(report.issues[0].detail);
    console.log('PASS: Browser Takeover ' + VERSION + ' is installed at ' + report.root + ', manifest ' + report.manifestPath);
    return { checkOnly: true, ...report };
  }
  const result = installHost({ dryRun });
  if (dryRun) {
    console.log('[dry-run] would write ' + result.files.length + ' runtime files under ' + result.app);
    for (const name of result.files) console.log('  ' + join(result.app, name));
    console.log('[dry-run] would write ' + result.manifestPath);
    console.log('[dry-run] extension id ' + EXTENSION_ID + ', node ' + result.node);
    return result;
  }
  const report = inspectInstall({ home: result.home, root: result.root });
  if (!report.ok) throw new Error('Install readback failed: ' + report.issues[0].detail);
  printInstall(result);
  return result;
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (invokedDirectly) {
  try { run(); } catch (error) { console.error('[install] ' + error.message); process.exitCode = 1; }
}
