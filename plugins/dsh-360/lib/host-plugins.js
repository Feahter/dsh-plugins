/**
 * Host surface for the `plugins` half of dsh-360.
 *
 * Read-only by design: it lists the installed profile bundles, statically
 * analyses their packages, attributes session-log tool/preset/skill usage,
 * matches the configured plugin-market indexes, scores each plugin and serves
 * the result over `/api/dsh-360/plugins/*`. It never edits profile files and
 * never installs, disables or uninstalls anything.
 */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { discoverInstalledPlugins } from './plugins/collect.js';
import { analyzePlugins, summarizePortfolio } from './plugins/analyze.js';
import { loadMarket, MARKET_FETCH_TIMEOUT_MS, MARKET_TTL_MS } from './plugins/market.js';
import { buildPluginsReport } from './plugins/report.js';
import { collectUsage } from './usage.js';
import { readSnapshot, toSnapshot, writeSnapshot } from './client-cache.js';

const ROUTE_PREFIX = '/api/dsh-360/plugins';
const CACHE_TTL_MS = 60_000;
const MAX_BODY_BYTES = 256 * 1024;

class HarnessError extends Error {
  constructor(message, { code = 'internal', status = 500 } = {}) {
    super(message);
    this.name = 'HarnessError';
    this.code = code;
    this.status = status;
  }
}

function stampFor(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return [
    date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate()), '-',
    pad(date.getHours()), pad(date.getMinutes()), pad(date.getSeconds()),
  ].join('');
}

function positiveInteger(value, fallback, max) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const parsed = Math.floor(value);
    if (parsed >= 1 && parsed <= max) return parsed;
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number.parseInt(value.trim(), 10);
    if (parsed >= 1 && parsed <= max) return parsed;
  }
  return fallback;
}

// ------------------------------------------------------------------- config

function normalizePluginConfig(config) {
  const raw = config && typeof config === 'object' ? config : {};
  return {
    windowDays: positiveInteger(raw.windowDays, 30, 3650),
    scanSource: raw.scanSource !== false,
    marketTtlMs: positiveInteger(raw.marketTtlMs, MARKET_TTL_MS, 30 * 24 * 60 * 60 * 1000),
    marketTimeoutMs: positiveInteger(raw.marketTimeoutMs, MARKET_FETCH_TIMEOUT_MS, 60_000),
    marketIndexes: Array.isArray(raw.marketIndexes) ? raw.marketIndexes.filter((url) => typeof url === 'string' && url.trim()) : [],
    profileDir: typeof raw.profileDir === 'string' && raw.profileDir.trim() ? raw.profileDir.trim() : null,
  };
}

/** Resolve the active profile directory (DSH_PROFILE_DIR first, then profiles/). */
async function resolveProfileDir(home, config) {
  const candidates = [];
  if (config && typeof config.profileDir === 'string' && config.profileDir.trim()) candidates.push(resolve(config.profileDir.trim()));
  const envProfile = process.env.DSH_PROFILE_DIR;
  if (typeof envProfile === 'string' && envProfile.trim()) candidates.push(resolve(envProfile.trim()));
  const profileName = process.env.DSH_PROFILE;
  if (typeof profileName === 'string' && profileName.trim()) candidates.push(join(home, 'profiles', profileName.trim()));
  candidates.push(join(home, 'profiles', 'desktop'));
  for (const candidate of candidates) {
    try {
      const info = await stat(join(candidate, 'package.json'));
      if (info.isFile()) return candidate;
    } catch { /* try next */ }
  }
  return null;
}

function resolveAppNodeModules() {
  const installDir = process.env.DSH_INSTALL_DIR;
  if (typeof installDir !== 'string' || installDir.trim() === '') return null;
  // DSH_INSTALL_DIR = <...>/node_modules/@deepseek-ai/dsh
  const modulesDir = resolve(installDir.trim(), '..', '..');
  return modulesDir;
}

// -------------------------------------------------------------- runtime tools

/**
 * Best-effort live tool registry read. The root registry may be the PTC root
 * (which only exposes `run_code`), so try a few service names and keep the
 * largest definition list. Never throws.
 */
/**
 * Collect live tool definitions from every registry the host exposes. Sources
 * are merged by tool name (the longest schema/description wins). A source that
 * only exposes the PTC root `run_code` while the profile clearly defines more
 * plugin tools is treated as insufficient: the static tool list is then used
 * instead of reporting zero tools for every plugin.
 */
function collectRuntimeTools(ctx, options = {}) {
  const staticToolNames = Array.isArray(options.staticToolNames) ? options.staticToolNames : [];
  const sources = [];
  const add = (label, fn) => { if (typeof fn === 'function') sources.push({ label, fn }); };
  try {
    if (ctx && ctx.tools) {
      add('ctx.tools', () => ctx.tools.getAll());
      add('ctx.tools.getAll', () => ctx.tools.getAll({}));
    }
  } catch { /* ignore */ }
  if (ctx && typeof ctx.get === 'function') {
    for (const name of ['tools', 'toolRegistry', 'tool-registry', 'nativeTools']) {
      try {
        const svc = ctx.get(name);
        if (svc && svc !== ctx.tools && typeof svc.getAll === 'function') add(`ctx.get(${name})`, () => svc.getAll());
      } catch { /* ignore */ }
    }
  }
  const merged = new Map();
  const labels = [];
  for (const source of sources) {
    let raw;
    try { raw = source.fn(); } catch { continue; }
    if (!Array.isArray(raw) || raw.length === 0) continue;
    labels.push(source.label);
    for (const item of raw) {
      const definition = item && typeof item === 'object' && item.definition ? item.definition : item;
      const name = definition && typeof definition.name === 'string' ? definition.name : null;
      if (!name) continue;
      const tool = {
        name,
        description: typeof definition.description === 'string' ? definition.description : '',
        parameters: definition.parameters || definition.inputSchema || {},
        guidance: typeof definition.guidance === 'string' ? definition.guidance : '',
      };
      const existing = merged.get(name);
      const weight = (value) => JSON.stringify(value.parameters || {}).length + (value.description || '').length + (value.guidance || '').length;
      if (!existing || weight(tool) > weight(existing)) merged.set(name, tool);
    }
  }
  const tools = [...merged.values()];
  const staticSet = new Set(staticToolNames);
  const overlap = tools.filter((tool) => staticSet.has(tool.name)).length;
  let available = tools.length > 0 && (tools.length >= 5 || overlap > 0 || staticSet.size === 0);
  if (staticSet.size > 0 && overlap === 0 && tools.length < 5) available = false;
  return {
    tools: available ? tools : [],
    available,
    source: available ? labels.join('+') : (tools.length > 0 ? `${labels.join('+')} (insufficient)` : null),
    rawCount: tools.length,
  };
}

// --------------------------------------------------------------------- host

function createPluginsHost(ctx, config, paths) {
  const cfg = normalizePluginConfig(config);
  const snapshotPath = join(paths.dataDir, 'cache', 'plugins-portfolio.json');
  const marketCacheDir = join(paths.dataDir, 'cache');
  const statePath = paths.statePath;
  const reportDir = paths.reportDir;
  const sessionsDir = join(paths.home, 'sessions');
  const cache = new Map();

  function logInfo(message) { try { ctx.logger?.info?.(message); } catch { /* ignore */ } }
  function logWarn(message) { try { ctx.logger?.warn?.(message); } catch { /* ignore */ } }

  function invalidate() { cache.clear(); }

  async function readState() {
    try {
      const parsed = JSON.parse(await readFile(statePath, 'utf8'));
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch { return null; }
  }

  async function saveState(portfolio) {
    try {
      await mkdir(dirname(statePath), { recursive: true });
      await writeFile(statePath, JSON.stringify({
        generatedAt: portfolio.generatedAt,
        avgScore: portfolio.totals?.avgScore ?? 0,
        rubricVersion: portfolio.rubricVersion,
        totals: portfolio.totals,
      }), 'utf8');
    } catch (error) { logWarn(`plugins-360: cannot persist state: ${(error && error.message) || String(error)}`); }
  }

  async function safeCollectUsage(windowDays, now) {
    try {
      return await collectUsage({ sessionsDir, windowDays, now });
    } catch (error) {
      logWarn(`plugins-360: session usage unavailable: ${(error && error.message) || String(error)}`);
      return { available: false, sessionsScanned: 0, spanDays: 0, byTool: {}, byPreset: {}, bySkill: {} };
    }
  }

  async function scan({ windowDays } = {}) {
    const now = Date.now();
    const previousState = await readState();
    const profileDir = await resolveProfileDir(paths.home, cfg);
    if (!profileDir) {
      throw new HarnessError('No DSH profile found: set DSH_PROFILE_DIR or create a profile first.', {
        code: 'not-found', status: 404,
      });
    }
    const appNodeModules = resolveAppNodeModules();
    const discovery = await discoverInstalledPlugins({
      profileDir, appNodeModules, now, scanSource: cfg.scanSource,
    });
    const digest = await safeCollectUsage(windowDays, now);
    const staticToolNames = discovery.plugins.flatMap((plugin) => plugin.static?.toolNames || []);
    const runtime = collectRuntimeTools(ctx, { staticToolNames });
    const indexes = cfg.marketIndexes.length ? cfg.marketIndexes : discovery.marketIndexes;
    let market = null;
    try {
      market = await loadMarket({
        indexes, cacheDir: marketCacheDir, now, ttlMs: cfg.marketTtlMs, timeoutMs: cfg.marketTimeoutMs,
      });
    } catch (error) {
      logWarn(`plugins-360: market load failed: ${(error && error.message) || String(error)}`);
      market = { available: false, fetchedAt: null, sources: [], map: new Map(), entries: [] };
    }
    const portfolio = analyzePlugins({
      discovery,
      digest,
      runtimeTools: runtime.tools,
      runtimeAvailable: runtime.available,
      market,
      now,
      windowDays,
      previous: previousState
        ? { generatedAt: previousState.generatedAt, avgScore: previousState.avgScore, rubricVersion: previousState.rubricVersion ?? null, subjects: [] }
        : null,
    });
    portfolio.runtimeToolsSource = runtime.source;
    portfolio.warnings = discovery.warnings || [];
    await saveState(portfolio);
    await writeSnapshot(snapshotPath, portfolio, logWarn, { eligible: windowDays === cfg.windowDays });
    logInfo(`plugins-360: scanned ${portfolio.totals.plugins} plugins (${portfolio.totals.enabled} enabled)`);
    return portfolio;
  }

  async function getPortfolio({ windowDays = cfg.windowDays, refresh = false } = {}) {
    const effectiveWindow = positiveInteger(windowDays, cfg.windowDays, 3650);
    const key = String(effectiveWindow);
    if (refresh) cache.delete(key);
    const now = Date.now();
    const cached = cache.get(key);
    if (cached && now - cached.at < CACHE_TTL_MS) return cached.promise;
    const entry = { at: now, promise: null };
    entry.promise = scan({ windowDays: effectiveWindow }).catch((error) => {
      if (cache.get(key) === entry) cache.delete(key);
      throw error;
    });
    cache.set(key, entry);
    return entry.promise;
  }

  function filterPortfolio(portfolio, filter = {}) {
    if (!portfolio || !Array.isArray(portfolio.subjects)) return portfolio;
    const { status, verdict, role, search } = filter;
    let subjects = portfolio.subjects;
    if (status === 'enabled' || status === 'disabled') subjects = subjects.filter((item) => Boolean(item.enabled) === (status === 'enabled'));
    if (verdict) subjects = subjects.filter((item) => item.verdict?.code === verdict);
    if (role) subjects = subjects.filter((item) => item.classification?.role?.id === role);
    if (search) {
      const needle = String(search).toLowerCase();
      subjects = subjects.filter((item) => [item.name, item.title, item.description].filter(Boolean).join(' ').toLowerCase().includes(needle));
    }
    return subjects === portfolio.subjects ? portfolio : { ...portfolio, subjects };
  }

  function findReport(portfolio, name) {
    const wanted = String(name || '').trim();
    const report = (portfolio.subjects || []).find((item) => item && (item.name === wanted || item.id === wanted));
    if (!report) {
      throw new HarnessError(`No installed plugin named "${wanted || '?'}" in the current scan.`, { code: 'not-found', status: 404 });
    }
    return report;
  }

  async function getDetail(name) {
    const portfolio = await getPortfolio({});
    return findReport(portfolio, name);
  }

  async function writeMarkdown(markdown) {
    await mkdir(reportDir, { recursive: true });
    const filename = `plugins-360-${stampFor(new Date())}.md`;
    const target = join(reportDir, filename);
    await writeFile(target, markdown, 'utf8');
    return { path: target };
  }

  async function exportReport({ portfolio = null } = {}) {
    const current = portfolio ?? (await getPortfolio({}));
    const markdown = buildPluginsReport(current);
    const saved = await writeMarkdown(markdown);
    logInfo(`plugins-360: exported report to ${saved.path}`);
    return { path: saved.path, markdown };
  }

  return {
    config: cfg,
    reportDir,
    getPortfolio,
    filterPortfolio,
    getSnapshot: () => readSnapshot(snapshotPath),
    quickPortfolio: () => readSnapshot(snapshotPath),
    getDetail,
    exportReport,
    writeMarkdown,
    invalidate,
    findReport,
  };
}

// ------------------------------------------------------------------- routes

function okPayload(data) { return { status: 200, payload: { ok: true, data } }; }
function failPayload(status, message, code) { return { status, payload: { ok: false, error: { message, code } } }; }

function parseJsonBody(text) {
  if (!text) return {};
  if (Buffer.byteLength(text, 'utf8') > MAX_BODY_BYTES) {
    throw new HarnessError('Request body is too large.', { code: 'invalid-argument', status: 413 });
  }
  try {
    const parsed = JSON.parse(text);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not-object');
    return parsed;
  } catch {
    throw new HarnessError('Request body must be a JSON object.', { code: 'invalid-argument', status: 400 });
  }
}

function readNodeBody(req) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const fail = (error) => { if (settled) return; settled = true; rejectBody(error); };
    req.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) { fail(new HarnessError('Request body is too large.', { code: 'invalid-argument', status: 413 })); return; }
      chunks.push(chunk);
    });
    req.on('end', () => { if (settled) return; settled = true; resolveBody(Buffer.concat(chunks).toString('utf8')); });
    req.on('error', fail);
  });
}

function resolveConnection(ctx) {
  try { return ctx.get('connection'); } catch { return undefined; }
}

function truthyQuery(searchParams, key) {
  const raw = searchParams.get(key);
  return raw === '1' || raw === 'true' || raw === 'yes';
}

function optionalQueryInteger(searchParams, key, fallback) {
  const raw = searchParams.get(key);
  if (raw === null || raw === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 3650) {
    throw new HarnessError(`Query parameter "${key}" must be an integer between 1 and 3650.`, { code: 'invalid-argument', status: 400 });
  }
  return parsed;
}

async function dispatchRoute({ method, pathname, searchParams, headers, bodyText, connection, host }) {
  if (!connection) {
    return failPayload(503, 'The plugins-360 route needs the Harness connection service.', 'unavailable');
  }
  if (typeof connection.requestRejection === 'function') {
    const rejection = connection.requestRejection({ headers });
    if (rejection) return failPayload(rejection, 'Unauthorized', 'unauthorized');
  }
  if (pathname !== ROUTE_PREFIX && !pathname.startsWith(ROUTE_PREFIX + '/')) {
    return failPayload(404, 'Not found', 'not-found');
  }
  const route = pathname.slice(ROUTE_PREFIX.length) || '/';
  const effectiveMethod = method === 'HEAD' ? 'GET' : method;
  try {
    if (effectiveMethod === 'GET') {
      if (route === '/scan') {
        if (truthyQuery(searchParams, 'quick')) {
          const snapshot = await host.quickPortfolio();
          if (!snapshot) return failPayload(404, 'No snapshot yet: run a full scan first.', 'not-found');
          return okPayload(snapshot);
        }
        const refresh = truthyQuery(searchParams, 'refresh');
        const windowDays = optionalQueryInteger(searchParams, 'windowDays', host.config.windowDays);
        const portfolio = await host.getPortfolio({ windowDays, refresh });
        if (searchParams.get('view') === 'list') {
          const snapshot = toSnapshot(portfolio);
          return okPayload(snapshot || null);
        }
        return okPayload(portfolio);
      }
      if (route === '/plugin') {
        const name = searchParams.get('name') || '';
        if (!name.trim()) return failPayload(400, 'Missing required query parameter "name".', 'invalid-argument');
        return okPayload(await host.getDetail(name.trim()));
      }
      return failPayload(404, 'Unknown route: GET ' + route, 'not-found');
    }
    if (effectiveMethod === 'POST') {
      const body = parseJsonBody(bodyText);
      if (route === '/export') {
        return okPayload(await host.exportReport(body));
      }
      return failPayload(404, 'Unknown route: POST ' + route, 'not-found');
    }
    return {
      status: 405,
      payload: { ok: false, error: { message: 'Method not allowed', code: 'invalid-argument' } },
      headers: { allow: 'GET, HEAD, POST' },
    };
  } catch (error) {
    if (error && error.name === 'AbortError') return failPayload(499, 'Request aborted.', 'aborted');
    if (error instanceof HarnessError) {
      const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600 ? error.status : 500;
      return failPayload(status, error.message, error.code);
    }
    return failPayload(500, (error && error.message) || String(error), 'internal');
  }
}

function sendNodeResponse(res, method, status, payload, extraHeaders) {
  const text = JSON.stringify(payload);
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...(extraHeaders || {}),
  };
  if (method !== 'HEAD') headers['content-length'] = String(Buffer.byteLength(text, 'utf8'));
  res.writeHead(status, headers);
  if (method === 'HEAD') res.end();
  else res.end(text);
}

function createRouteHandler(ctx, host) {
  return async (req, res) => {
    const method = req.method || 'GET';
    const headers = req.headers || {};
    try {
      let pathname = '/';
      let searchParams = new URLSearchParams();
      try {
        const url = new URL(req.url || '/', 'http://' + (headers.host || '127.0.0.1'));
        pathname = url.pathname;
        searchParams = url.searchParams;
      } catch {
        sendNodeResponse(res, method, 400, { ok: false, error: { message: 'Malformed request URL.', code: 'invalid-argument' } });
        return;
      }
      let bodyText = '';
      if (method === 'POST' || method === 'PUT' || method === 'PATCH') bodyText = await readNodeBody(req);
      const result = await dispatchRoute({
        method, pathname, searchParams, headers, bodyText,
        connection: resolveConnection(ctx), host,
      });
      sendNodeResponse(res, method, result.status, result.payload, result.headers);
    } catch (error) {
      const status = error instanceof HarnessError && Number.isInteger(error.status) ? error.status : 500;
      sendNodeResponse(res, method, status, {
        ok: false,
        error: { message: (error && error.message) || String(error), code: (error && error.code) || 'internal' },
      });
    }
  };
}

// ------------------------------------------------------------------ surface

export function createPluginsSurface({ ctx, config, paths }) {
  const host = createPluginsHost(ctx, config, paths);

  async function scanSurface({ windowDays, refresh } = {}) {
    return host.getPortfolio({ windowDays, refresh });
  }

  async function reportService({ names, ids, detail } = {}) {
    const portfolio = await host.getPortfolio({});
    const wanted = [...(Array.isArray(names) ? names : []), ...(Array.isArray(ids) ? ids : [])]
      .filter((value) => typeof value === 'string' && value.trim()).map((value) => value.trim());
    let selected = portfolio;
    if (wanted.length > 0) {
      const byName = new Map((portfolio.subjects || []).map((report) => [report.name, report]));
      const missing = wanted.filter((name) => !byName.has(name));
      if (missing.length > 0) {
        throw new HarnessError(`Unknown plugin name(s): ${missing.join(', ')}`, { code: 'not-found', status: 404 });
      }
      const chosen = wanted.map((name) => byName.get(name));
      const idSet = new Set(chosen.map((report) => report.id));
      selected = {
        ...portfolio,
        subjects: chosen,
        quickWins: (portfolio.quickWins || []).filter((win) => idSet.has(win.id)),
        overlaps: (portfolio.overlaps || []).filter((pair) => idSet.has(pair.a) && idSet.has(pair.b)),
      };
    }
    const markdown = buildPluginsReport(selected, { detail: detail !== false });
    return { markdown };
  }

  return {
    id: 'plugins',
    routePrefix: ROUTE_PREFIX,
    routes: [{ kind: 'prefix', path: ROUTE_PREFIX, handler: createRouteHandler(ctx, host) }],
    scan: scanSurface,
    quickPortfolio: () => host.getSnapshot(),
    detail: ({ name } = {}) => host.getDetail(name),
    exportReport: (opts = {}) => host.exportReport(opts),
    invalidate: () => host.invalidate(),
    summary: (portfolio) => summarizePortfolio(portfolio),
    report: reportService,
  };
}

export const __internals = Object.freeze({ resolveProfileDir, resolveAppNodeModules, collectRuntimeTools, normalizePluginConfig });