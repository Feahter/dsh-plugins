/**
 * Installed-plugin discovery for the plugin surface.
 *
 * Reads the current DSH profile (package.json + cordis.patch.yml + bundle
 * patches) and performs a bounded, static read of each installed package.
 * Everything is read-only: the plugins surface never writes profile files.
 */
import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { estimateTokens } from '../util.js';

export const RUBRIC_VERSION = '1.0';
export const CORE_BUNDLES = new Set([
  '@deepseek-ai/dsh-base',
  '@deepseek-ai/dsh-web-app',
  '@deepseek-ai/dsh-desktop-host',
]);

const SKIP_DIRS = new Set(['node_modules', '.git', 'test', 'tests', '__tests__', 'spec', 'docs', 'coverage', 'fixtures', '__mocks__', '.github']);
const CODE_EXTS = /\.(js|mjs|cjs|jsx|ts|tsx)$/;
const MAX_FILES = 500;
const MAX_FILE_BYTES = 512 * 1024;
const MAX_TOTAL_BYTES = 12 * 1024 * 1024;
const HEAVY_DEP_RE = /^(onnxruntime|onnxruntime-node|@xenova\/|@huggingface\/|@tensorflow\/|playwright|puppeteer|puppeteer-core|sharp|better-sqlite3|sqlite3|canvas|node-pty|ffmpeg|fluent-ffmpeg|whisper|@ffmpeg|tesseract|@puppeteer|electron|re2|@roamhq\/|@borewit\/|@jimp\/|jimp|@tokenizer\/|tokenizers)/i;

function stripQuotes(value) {
  let v = String(value ?? '').trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  return v.trim();
}

function scalarOf(text, key) {
  const re = new RegExp('^\\s*' + key + ':\\s*(.*)$', 'm');
  const m = re.exec(String(text ?? ''));
  if (!m) return null;
  let value = m[1].trim();
  if ((value.startsWith('"') && !value.endsWith('"')) || (value.startsWith("'") && !value.endsWith("'"))) {
    // quoted scalar may continue on the next line
    const rest = String(text).slice(m.index + m[0].length);
    const end = rest.search(/^\s*[A-Za-z0-9_.-]+:/m);
    const block = end >= 0 ? rest.slice(0, end) : rest;
    value = (m[1] + ' ' + block).trim();
  }
  return stripQuotes(value.replace(/\s+#.*$/, ''));
}

function parseRow(header, bodyLines) {
  const body = bodyLines.join('\n');
  const combined = header ? header + '\n' + body : body;
  const id = scalarOf(combined, 'id');
  const name = scalarOf(combined, 'name');
  const disabledRaw = scalarOf(combined, 'disabled');
  const disabled = disabledRaw === 'true';
  const configAt = /^\s*config:\s*$/m.exec(body);
  const config = configAt ? body.slice(configAt.index + configAt[0].length) : '';
  return { id: id || name || null, name: name || id || null, disabled, disabledRaw, config };
}

/** Parse the top-level array + nested `insert:` rows of a cordis.patch.yml subset. */
export function parsePatch(raw) {
  const text = String(raw ?? '');
  const lines = text.split(/\r?\n/);
  const top = [];
  let current = null;
  for (const line of lines) {
    if (/^-\s/.test(line)) {
      if (current) top.push(current);
      current = { header: line.replace(/^-\s+/, ''), body: [] };
    } else if (current) current.body.push(line);
  }
  if (current) top.push(current);
  const entries = [];
  const inserts = [];
  for (const item of top) {
    if (/^insert:/.test(item.header)) {
      let row = null;
      let baseIndent = null;
      const flush = () => { if (row) inserts.push(parseRow(row.header, row.body)); };
      for (const line of item.body) {
        const m = /^(\s+)-\s+(.*)$/.exec(line);
        if (m && (baseIndent === null || m[1].length === baseIndent)) {
          flush();
          baseIndent = m[1].length;
          row = { header: m[2], body: [] };
        } else if (row) row.body.push(line);
      }
      flush();
      continue;
    }
    entries.push(parseRow(item.header, item.body));
  }
  return { entries, inserts };
}

function parseMarketIndexes(parsed) {
  const urls = [];
  for (const entry of [...parsed.entries, ...parsed.inserts]) {
    if (!/plugin-market/.test(String(entry.name || '') + ' ' + String(entry.id || ''))) continue;
    const body = entry.config || '';
    const lines = body.split(/\r?\n/);
    let inIndexes = false;
    let baseIndent = null;
    for (const line of lines) {
      if (/^\s*indexes:\s*$/.test(line)) { inIndexes = true; baseIndent = null; continue; }
      if (!inIndexes) continue;
      const item = /^(\s*)-\s+(\S+)\s*$/.exec(line);
      if (item && (baseIndent === null || item[1].length >= baseIndent)) {
        baseIndent = baseIndent === null ? item[1].length : baseIndent;
        urls.push(stripQuotes(item[2]));
        continue;
      }
      if (line.trim() !== '' && !/^\s/.test(line)) break;
    }
  }
  return [...new Set(urls)];
}

function parsePresetPromptChars(patchRaw) {
  const text = String(patchRaw || '');
  const presetRows = (text.match(/@deepseek-ai\/dsh-agent-preset/g) || []).length;
  let promptChars = 0;
  const re = /(\s*)prefix:\s*\|-?\s*\n/g;
  let match;
  while ((match = re.exec(text)) !== null) {
    const baseIndent = match[1].length;
    const start = match.index + match[0].length;
    let cursor = start;
    while (cursor < text.length) {
      const nextNl = text.indexOf('\n', cursor);
      const end = nextNl < 0 ? text.length : nextNl;
      const line = text.slice(cursor, end);
      if (line.trim() !== '' && (line.match(/^\s*/) || [''])[0].length <= baseIndent) break;
      promptChars += line.replace(/^\s+/, '').length;
      if (nextNl < 0) break;
      cursor = nextNl + 1;
    }
  }
  return { presetRows, presetPromptChars: promptChars };
}

function pushEvidence(bucket, rel, lineNo, text) {
  if (!Array.isArray(bucket)) return;
  if (bucket.length >= 3) return;
  bucket.push({ file: rel, line: lineNo, excerpt: text.trim().slice(0, 140) });
}

async function fileExists(path) {
  try { await stat(path); return true; } catch { return false; }
}

/**
 * Blank out comments, string literals and regex literals, keeping newlines so
 * line numbers stay aligned. Static signal counts run on this text so that a
 * plugin's own pattern strings, docs and templates (e.g. dsh-360's own
 * scanner) are not counted as calls.
 * @param {string} text
 * @returns {string}
 */
function sanitizeSource(text) {
  let out = '';
  let i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === '/' && next === '/') {
      while (i < n && text[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(text[i] === '*' && text[i + 1] === '/')) {
        if (text[i] === '\n') out += '\n';
        i += 1;
      }
      i += 2;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      i += 1;
      out += ' ';
      while (i < n) {
        const c = text[i];
        if (c === '\\') { i += 2; continue; }
        if (c === quote) { i += 1; break; }
        if (c === '\n') out += '\n';
        i += 1;
      }
      continue;
    }
    if (ch === '/' && next !== '/' && next !== '*') {
      let j = out.length - 1;
      while (j >= 0 && /\s/.test(out[j])) j -= 1;
      const prev = j >= 0 ? out[j] : '';
      if (prev === '' || '=(,:[]!&|?{};'.includes(prev) || /return\s*$/.test(out)) {
        i += 1;
        let inClass = false;
        while (i < n) {
          const c = text[i];
          if (c === '\\') { i += 2; continue; }
          if (c === '[') inClass = true;
          else if (c === ']') inClass = false;
          else if (c === '/' && !inClass) { i += 1; break; }
          else if (c === '\n') { out += '\n'; break; }
          i += 1;
        }
        out += ' ';
        continue;
      }
    }
    out += ch;
    i += 1;
  }
  return out;
}

async function scanPackageFiles(dir, manifest, patchRaw) {
  const stats = {
    filesScanned: 0, lines: 0, codeBytes: 0, clientBytes: 0, totalBytes: 0, fileCount: 0,
    hostIntervals: 0, clientIntervals: 0, timeouts: 0, watchers: 0, childProcesses: 0,
    networkCalls: 0, servers: 0, evalCalls: 0, secrets: 0, toolRegistrations: 0, routeRegistrations: 0,
    promptHints: 0, commandRegistrations: 0, backups: 0,
    evidence: [], toolNames: [], quotedIdentifiers: [], skills: [], hasClient: false, hasReadme: false,
    hasTests: false, onlyClientCode: false,
  };
  const evidence = {};
  const addEv = (key, rel, lineNo, text) => {
    if (!evidence[key]) evidence[key] = [];
    pushEvidence(evidence[key], rel, lineNo, text);
  };
  const quoted = new Set();
  const toolNameSet = new Set();
  let readme = false;
  let hasClient = !!(manifest?.dsh && manifest.dsh.client);
  let hasHostCode = false;
  let scannedBytes = 0;
  let truncated = false;
  const rootEntries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of rootEntries) {
    if (entry.isFile() && /\.(bak|old)([-.]|$)/i.test(entry.name)) stats.backups += 1;
    if (entry.isFile() && /^readme(\.zh)?\.md$/i.test(entry.name)) readme = true;
  }
  if (manifest?.scripts && typeof manifest.scripts.test === 'string') stats.hasTests = true;

  async function walk(current, depth) {
    if (stats.filesScanned >= MAX_FILES || truncated) return;
    let entries;
    try { entries = await readdir(current, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      if (stats.filesScanned >= MAX_FILES || truncated) return;
      const full = join(current, entry.name);
      const rel = relative(dir, full).split(sep).join('/');
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
        if (entry.name === 'test' || entry.name === 'tests') { stats.hasTests = true; continue; }
        if (depth < 5) await walk(full, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      if (entry.name.startsWith('.')) continue;
      let info;
      try { info = await stat(full); } catch { continue; }
      stats.fileCount += 1;
      stats.totalBytes += info.size;
      const lower = entry.name.toLowerCase();
      if (/^readme(\.zh)?\.md$/.test(lower)) readme = true;
      if (lower === 'skill.md') {
        let description = '';
        try {
          const raw = await readFile(full, 'utf8');
          const m = /^description:\s*["']?([^\n"']+)/m.exec(raw);
          description = m ? m[1].trim() : '';
        } catch { /* ignore */ }
        stats.skills.push({ name: basename(dirname(full)), description, chars: description.length });
        continue;
      }
      if (!CODE_EXTS.test(entry.name) || /\.d\.ts$/.test(entry.name) || /\.(test|spec)\./.test(entry.name)) continue;
      if (info.size > MAX_FILE_BYTES) { truncated = truncated || false; continue; }
      if (scannedBytes + info.size > MAX_TOTAL_BYTES) { truncated = true; break; }
      scannedBytes += info.size;
      let text;
      try { text = await readFile(full, 'utf8'); } catch { continue; }
      const signalText = sanitizeSource(text);
      const signalLines = signalText.split(/\r?\n/);
      const importsFs = /from\s+['"](?:node:)?fs(?:\/promises)?['"]|require\(\s*['"](?:node:)?fs(?:\/promises)?['"]\s*\)/.test(text);
      const importsChokidar = /from\s+['"]chokidar['"]|require\(\s*['"]chokidar['"]\s*\)/.test(text);
      const isClient = /(^|\/)(client|client-src|ui|extension)(\/|\.|$)/i.test(rel) || /^client\./i.test(entry.name) || /\.client\.(js|ts|tsx)$/i.test(entry.name);
      if (isClient) { hasClient = true; stats.clientBytes += info.size; }
      else { stats.codeBytes += info.size; hasHostCode = true; }
      const fileLines = text.split(/\r?\n/);
      stats.filesScanned += 1;
      stats.lines += fileLines.length;
      const count = (label, regex, bucket, key, lines = fileLines) => {
        let n = 0;
        for (let i = 0; i < lines.length; i += 1) {
          const line = lines[i];
          const m = line.match(regex);
          if (!m) continue;
          n += m.length;
          if ((evidence[bucket]?.length || 0) < 3) addEv(bucket, rel, i + 1, line);
        }
        return n;
      };
      if (isClient) {
        stats.clientIntervals += count('ci', /setInterval\s*\(/g, 'intervals', 'clientIntervals', signalLines);
        stats.timeouts += count('co', /setTimeout\s*\(/g, 'intervals', 'timeouts', signalLines);
      } else {
        stats.hostIntervals += count('hi', /setInterval\s*\(/g, 'intervals', 'hostIntervals', signalLines);
        stats.timeouts += count('to', /setTimeout\s*\(/g, 'intervals', 'timeouts', signalLines);
        let watchers = count('w', /fs\.watch\s*\(|watchFile\s*\(/g, 'watchers', 'watchers', signalLines);
        if (importsFs) watchers += count('w', /(?<![.\w])watch\s*\(/g, 'watchers', 'watchers', signalLines);
        if (importsChokidar) watchers += count('w', /chokidar\.watch\s*\(/g, 'watchers', 'watchers', signalLines);
        stats.watchers += watchers;
        stats.childProcesses += count('cp', /Bun\.spawn\s*\(|\bspawn\s*\(|spawnSync\s*\(|execFile\s*\(|execFileSync\s*\(|execSync\s*\(|\bfork\s*\(/g, 'childProcesses', 'childProcesses', signalLines);
        stats.networkCalls += count('net', /\bfetch\s*\(|https?\.request\s*\(|new WebSocket\s*\(|net\.connect\s*\(/g, 'network', 'networkCalls', signalLines);
        stats.servers += count('srv', /createServer\s*\(|\.listen\s*\(/g, 'servers', 'servers', signalLines);
        stats.evalCalls += count('ev', /\beval\s*\(|new Function\s*\(/g, 'eval', 'evalCalls', signalLines);
        stats.secrets += count('sec', /sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----/g, 'secrets', 'secrets');
        stats.toolRegistrations += count('tr', /tools\.register\s*\(|defineTool\s*\(|registerTool\s*\(/g, 'tools', 'toolRegistrations', signalLines);
        stats.routeRegistrations += count('rr', /webServer\.register\s*\(/g, 'routes', 'routeRegistrations', signalLines);
        stats.promptHints += count('ph', /systemPrompt|system-prompt|registerPrompt|appendPrompt|\bbriefing\b|\bpersona\b/g, 'prompt', 'promptHints', signalLines);
        stats.commandRegistrations += count('cr', /commands\.register\s*\(|registerCommand\s*\(/g, 'commands', 'commandRegistrations', signalLines);
      }
      // quoted identifiers + explicit tool-definition name extraction
      for (const m of text.matchAll(/['"`]([a-z][a-z0-9_-]{1,40})['"`]/g)) quoted.add(m[1]);
      for (const m of text.matchAll(/defineTool\s*\(\s*['"`]([a-zA-Z0-9_:-]+)['"`]/g)) toolNameSet.add(m[1]);
      for (const m of text.matchAll(/defineTool\s*\(\s*\{[\s\S]{0,400}?\bname\s*:\s*['"`]([a-zA-Z0-9_:-]+)['"`]/g)) toolNameSet.add(m[1]);
      for (const m of text.matchAll(/(?:tools\.register|registerTool)\s*\(\s*(?:defineTool\s*\(\s*)?\{[\s\S]{0,400}?\bname\s*:\s*['"`]([a-zA-Z0-9_:-]+)['"`]/g)) toolNameSet.add(m[1]);
      for (const m of text.matchAll(/(?:export\s+)?const\s+meta\s*=\s*\{[\s\S]{0,300}?\bname\s*:\s*['"`]([a-zA-Z0-9_:-]+)['"`]/g)) toolNameSet.add(m[1]);
    }
  }
  await walk(dir, 1);
  const preset = parsePresetPromptChars(patchRaw);
  stats.hasClient = hasClient;
  stats.hasReadme = readme;
  stats.hasTests = stats.hasTests || (manifest?.scripts && typeof manifest.scripts.test === 'string') || false;
  stats.onlyClientCode = !hasHostCode && hasClient;
  stats.evidence = evidence;
  stats.toolNames = [...toolNameSet].sort();
  stats.quotedIdentifiers = quoted;
  stats.presetRows = preset.presetRows;
  stats.presetPromptChars = preset.presetPromptChars;
  stats.dependencies = Object.keys({ ...(manifest?.dependencies || {}), ...(manifest?.optionalDependencies || {}) });
  stats.heavyDeps = stats.dependencies.filter((name) => HEAVY_DEP_RE.test(name));
  stats.truncated = truncated;
  stats.hasReadme = readme;
  return stats;
}

async function resolveProfileDependency(name, spec, profileDir) {
  const raw = String(spec || '');
  if (/^link:/.test(raw) || /^file:/.test(raw)) {
    const target = raw.replace(/^(link:|file:)/, '');
    const dir = isAbsolute(target) ? target : resolve(profileDir, target);
    return { dir, kind: 'link' };
  }
  return { dir: join(profileDir, 'node_modules', ...name.split('/')), kind: 'node_modules' };
}

/**
 * Discover every installed plugin bundle of the current profile.
 * @param {{profileDir:string, appNodeModules?:string|null, now?:number, scanSource?:boolean}} options
 */
export async function discoverInstalledPlugins({ profileDir, appNodeModules = null, now = Date.now(), scanSource = true }) {
  const warnings = [];
  if (!profileDir) throw new Error('profileDir is required');
  let profile;
  try {
    profile = JSON.parse(await readFile(join(profileDir, 'package.json'), 'utf8'));
  } catch (error) {
    throw new Error('Cannot read profile package.json: ' + ((error && error.message) || String(error)));
  }
  const deps = { ...(profile.dependencies || {}), ...(profile.devDependencies || {}) };
  const dsh = profile.dsh || {};
  const bundles = Array.isArray(dsh?.profile?.bundles) ? dsh.profile.bundles
    : Array.isArray(dsh?.bundles) ? dsh.bundles : [];
  const bundleSet = new Set(bundles);
  let profilePatchRaw = '';
  try { profilePatchRaw = await readFile(join(profileDir, 'cordis.patch.yml'), 'utf8'); } catch { /* optional */ }
  const parsedPatch = parsePatch(profilePatchRaw);
  const overrides = [...parsedPatch.entries, ...parsedPatch.inserts];
  const overrideFor = (id, name) => {
    for (let i = overrides.length - 1; i >= 0; i -= 1) {
      const entry = overrides[i];
      if ((id && entry.id === id) || (name && entry.name === name)) return entry;
    }
    return null;
  };
  const marketIndexes = parseMarketIndexes(parsedPatch);
  const names = [...new Set([...bundles, ...Object.keys(deps)])];
  const plugins = [];
  const core = [];
  for (const name of names) {
    const inBundles = bundleSet.has(name);
    const declared = Object.hasOwn(deps, name);
    let resolved = null;
    let appProvided = false;
    if (declared) resolved = await resolveProfileDependency(name, deps[name], profileDir);
    if (!resolved || !(await fileExists(join(resolved.dir, 'package.json')))) {
      if (appNodeModules) {
        const candidate = join(appNodeModules, ...name.split('/'));
        if (await fileExists(join(candidate, 'package.json'))) {
          resolved = { dir: candidate, kind: 'app' };
          appProvided = true;
        }
      }
    }
    if (CORE_BUNDLES.has(name)) {
      core.push({ id: name, name, version: null, dir: resolved?.dir || null, enabled: inBundles, source: resolved?.kind === 'app' ? 'official-builtin' : 'other', core: true });
      continue;
    }
    if (!resolved) {
      const officialName = name.startsWith('@deepseek-ai/');
      plugins.push({
        id: name, name, version: null, dir: null, enabled: inBundles, source: officialName ? 'official-builtin' : 'other', error: 'package-not-found',
        rows: [], enabledRows: 0, totalRows: 0, presetIds: [], static: null, marketInfo: null, official: officialName, core: false, spec: deps[name] || null,
        description: '', title: name, keywords: [], license: null, author: null, repository: null, homepage: null, mtime: null, bundleSelected: inBundles, isLink: false, appProvided: false,
      });
      continue;
    }
    let realDir = resolved.dir;
    try { realDir = await realpath(resolved.dir); } catch { /* keep */ }
    const manifestPath = join(resolved.dir, 'package.json');
    let manifest;
    try { manifest = JSON.parse(await readFile(manifestPath, 'utf8')); } catch (error) {
      warnings.push(`${name}: package.json unreadable`);
      const officialName = name.startsWith('@deepseek-ai/');
      plugins.push({
        id: name, name, version: null, dir: realDir, enabled: inBundles, source: officialName ? 'official-builtin' : 'other', error: 'manifest-unreadable',
        rows: [], enabledRows: 0, totalRows: 0, static: null, marketInfo: null, official: officialName, core: false, spec: deps[name] || null,
        description: '', title: name, keywords: [], license: null, author: null, repository: null, homepage: null, mtime: null, bundleSelected: inBundles, isLink: resolved.kind === 'link', appProvided,
      });
      continue;
    }
    let patchRaw = '';
    const patchRel = manifest?.dsh?.bundle?.patch;
    if (patchRel) {
      try { patchRaw = await readFile(isAbsolute(patchRel) ? patchRel : join(resolved.dir, patchRel), 'utf8'); } catch { /* optional */ }
    } else {
      try { patchRaw = await readFile(join(resolved.dir, 'cordis.patch.yml'), 'utf8'); } catch { /* optional */ }
    }
    const patch = parsePatch(patchRaw);
    const rows = (patch.inserts.length ? patch.inserts : patch.entries).map((row) => {
      const override = overrideFor(row.id, row.name);
      const disabled = row.disabled === true || (override && override.disabled === true);
      return { id: row.id, name: row.name, disabled, config: [row.config, override?.config].filter(Boolean).join('\n') };
    });
    const bundleSelected = inBundles;
    const enabledRows = rows.filter((row) => !row.disabled).length;
    const bundleOverride = overrideFor(name, name);
    const enabled = (rows.length > 0 ? (bundleSelected && enabledRows > 0) : bundleSelected)
      && !(bundleOverride && bundleOverride.disabled === true);
    const isLink = resolved.kind === 'link';
    const isApp = resolved.kind === 'app';
    const source = isLink ? 'local-link' : isApp ? 'official-builtin' : 'profile';
    const mtime = await stat(manifestPath).then((s) => s.mtimeMs).catch(() => null);
    const configText = rows.map((row) => row.config).filter(Boolean).join('\n');
    let staticInfo = null;
    if (scanSource && !CORE_BUNDLES.has(name)) {
      try {
        staticInfo = await scanPackageFiles(resolved.dir, manifest, patchRaw);
      } catch (error) {
        warnings.push(`${name}: source scan failed: ${(error && error.message) || String(error)}`);
      }
    }
    if (staticInfo) staticInfo.configText = configText;
    const record = {
      id: name,
      name,
      version: typeof manifest.version === 'string' ? manifest.version : null,
      description: typeof manifest.description === 'string' ? manifest.description : '',
      title: manifest?.market?.title?.zh || manifest?.market?.title?.en || name,
      license: manifest.license || null,
      author: typeof manifest.author === 'string' ? manifest.author : manifest.author?.name || null,
      keywords: Array.isArray(manifest.keywords) ? manifest.keywords : [],
      marketInfo: manifest.market || null,
      homepage: manifest.homepage || null,
      repository: manifest.repository || null,
      dir: realDir,
      declaredPath: resolved.dir,
      spec: deps[name] || null,
      isLink,
      appProvided,
      official: name.startsWith('@deepseek-ai/'),
      source,
      enabled,
      bundleSelected,
      rows: rows.map((row) => ({ id: row.id, name: row.name, disabled: row.disabled })),
      presetIds: rows
        .filter((row) => /dsh-agent-preset/.test(String(row.name || '')))
        .map((row) => {
          const m = /^\s*id:\s*['"]?([A-Za-z0-9_-]+)['"]?\s*$/m.exec(row.config || '');
          return m ? m[1] : null;
        })
        .filter(Boolean),
      totalRows: rows.length,
      enabledRows,
      mtime,
      static: staticInfo,
      core: CORE_BUNDLES.has(name),
    };
    if (record.core) core.push(record);
    else plugins.push(record);
  }
  return { profileDir, plugins, core, marketIndexes, warnings, generatedAt: now };
}

/**
 * Map the live tool registry onto installed plugins.
 * `runtimeTools` is the array returned by `ctx.tools.getAll()` (definitions with
 * name/description/parameters/guidance). Ownership is resolved by explicit
 * toolName extraction first, then quoted identifiers near tool registration.
 */
export function assignTools(plugins, runtimeTools = []) {
  const tools = Array.isArray(runtimeTools) ? runtimeTools.filter((tool) => tool && typeof tool.name === 'string') : [];
  const byPlugin = new Map(plugins.map((plugin) => [plugin.id, []]));
  const explicit = new Map();
  for (const plugin of plugins) {
    for (const name of plugin.static?.toolNames || []) {
      if (!explicit.has(name)) explicit.set(name, plugin.id);
    }
  }
  const unassigned = [];
  for (const tool of tools) {
    let owner = explicit.get(tool.name) || null;
    if (!owner) {
      const candidates = plugins.filter((plugin) => (plugin.static?.toolRegistrations || 0) > 0
        && plugin.static?.quotedIdentifiers && plugin.static.quotedIdentifiers.has(tool.name));
      if (candidates.length === 1) owner = candidates[0].id;
      else if (candidates.length > 1) {
        candidates.sort((a, b) => (b.static.toolRegistrations || 0) - (a.static.toolRegistrations || 0) || a.id.localeCompare(b.id));
        owner = candidates[0].id;
      }
    }
    if (owner && byPlugin.has(owner)) byPlugin.get(owner).push(tool);
    else unassigned.push(tool);
  }
  return { byPlugin, unassigned };
}

/** Estimate token cost of a runtime tool definition (schema + description). */
export function toolTokenCost(tool) {
  const definition = {
    name: tool.name,
    description: tool.description || '',
    parameters: tool.parameters || tool.inputSchema || {},
  };
  const schemaTokens = estimateTokens(JSON.stringify(definition));
  const guidanceTokens = estimateTokens(typeof tool.guidance === 'string' ? tool.guidance : '');
  return { schemaTokens, guidanceTokens, totalTokens: schemaTokens + guidanceTokens };
}

export const __internals = Object.freeze({ parsePatch, parseMarketIndexes, parsePresetPromptChars, scanPackageFiles });