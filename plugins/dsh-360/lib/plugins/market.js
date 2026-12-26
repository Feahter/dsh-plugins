/**
 * Plugin-market index loader + matching helpers.
 *
 * Reads the same `plugin-market.indexes` configured in the profile patch,
 * projects each (potentially huge) index down to a compact record, caches it
 * for 24h under <dataDir>/cache, and falls back to a stale cache when the
 * network is unavailable. Nothing here is fatal to a scan.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { jaccard, overlapTokens } from '../util.js';

export const MARKET_CACHE_VERSION = 1;
export const MARKET_TTL_MS = 24 * 60 * 60 * 1000;
export const MARKET_FETCH_TIMEOUT_MS = 8000;
export const MARKET_CACHE_FILE = 'market-cache.json';

function pickText(value, prefer = 'zh') {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  const order = prefer === 'zh' ? ['zh', 'zh-CN', 'en'] : ['en', 'zh'];
  for (const key of order) if (typeof value[key] === 'string' && value[key]) return value[key];
  for (const v of Object.values(value)) if (typeof v === 'string' && v) return v;
  return '';
}

function shortText(text, max) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

function firstOf(value) {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] || null;
  if (typeof value === 'object') return value.url || value.href || null;
  return typeof value === 'string' ? value : null;
}

/** Compare two semver strings; returns negative/0/positive, or null when unparseable. */
export function compareSemver(a, b) {
  const parse = (v) => {
    const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(v || '').trim());
    if (!m) return null;
    return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split('.') : [] };
  };
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return null;
  for (const k of ['major', 'minor', 'patch']) {
    if (x[k] !== y[k]) return x[k] < y[k] ? -1 : 1;
  }
  if (x.pre.length === 0 && y.pre.length === 0) return 0;
  if (x.pre.length === 0) return 1;
  if (y.pre.length === 0) return -1;
  const len = Math.max(x.pre.length, y.pre.length);
  for (let i = 0; i < len; i += 1) {
    const p = x.pre[i];
    const q = y.pre[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    const pn = /^\d+$/.test(p);
    const qn = /^\d+$/.test(q);
    if (pn && qn) { if (+p !== +q) return +p < +q ? -1 : 1; }
    else if (pn !== qn) return pn ? -1 : 1;
    else if (p !== q) return p < q ? -1 : 1;
  }
  return 0;
}

function projectEntry(raw, source) {
  const versions = Array.isArray(raw.versions) ? raw.versions : [];
  let latest = null;
  for (const v of versions) {
    if (!v || typeof v.version !== 'string') continue;
    if (!latest) { latest = v; continue; }
    const cmp = compareSemver(v.version, latest.version);
    if (cmp !== null ? cmp > 0 : (Number(v.publishTimestamp) || 0) > (Number(latest.publishTimestamp) || 0)) latest = v;
  }
  const metadata = raw.metadata && typeof raw.metadata === 'object' ? raw.metadata : {};
  const sortKeys = metadata.sortKeys && typeof metadata.sortKeys === 'object' ? metadata.sortKeys : {};
  const keywords = (Array.isArray(metadata.keywords) ? metadata.keywords : Array.isArray(raw.keywords) ? raw.keywords : [])
    .filter((k) => typeof k === 'string').slice(0, 16);
  const labels = (Array.isArray(metadata.labels) ? metadata.labels : []).filter((k) => typeof k === 'string').slice(0, 12);
  return {
    name: String(raw.name || ''),
    title: shortText(pickText(raw.title), 120),
    titleEn: shortText(pickText(raw.title, 'en'), 120),
    description: shortText(pickText(raw.description), 320),
    descriptionEn: shortText(pickText(raw.description, 'en'), 320),
    category: typeof metadata.category === 'string' ? metadata.category : null,
    keywords,
    labels,
    sortKeys: {
      stars: Number(sortKeys.stars ?? sortKeys.github_stars ?? 0) || 0,
      downloads: Number(sortKeys.downloads ?? sortKeys.downloads_30d ?? 0) || 0,
    },
    latestVersion: latest ? latest.version : null,
    latestTimestamp: latest ? Number(latest.publishTimestamp) || null : null,
    engineDsh: latest?.engines?.dsh || null,
    repository: firstOf(raw.repository),
    homepage: firstOf(raw.homepage),
    author: typeof raw.author === 'string' ? raw.author : raw.author?.name || null,
    source,
  };
}

async function readIndex(url, timeoutMs, fetchImpl) {
  if (/^https?:\/\//i.test(url)) {
    const doFetch = fetchImpl || globalThis.fetch;
    if (typeof doFetch !== 'function') throw new Error('fetch unavailable');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || MARKET_FETCH_TIMEOUT_MS);
    timer.unref?.();
    try {
      const response = await doFetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
      if (!response || !response.ok) throw new Error('HTTP ' + (response ? response.status : 'error'));
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }
  const path = url.startsWith('file:') ? fileURLToPath(url) : (isAbsolute(url) ? url : resolve(url));
  return JSON.parse(await readFile(path, 'utf8'));
}

async function readCache(path) {
  try {
    const parsed = JSON.parse(await readFile(path, 'utf8'));
    if (parsed && parsed.version === MARKET_CACHE_VERSION && parsed.sources && typeof parsed.sources === 'object') return parsed;
  } catch { /* no cache */ }
  return { version: MARKET_CACHE_VERSION, sources: {} };
}

/**
 * Load and merge all configured market indexes.
 * @param {{indexes?:string[], cacheDir?:string, now?:number, ttlMs?:number, timeoutMs?:number, fetchImpl?:Function, cacheFile?:string}} options
 */
export async function loadMarket({ indexes = [], cacheDir = null, now = Date.now(), ttlMs = MARKET_TTL_MS, timeoutMs = MARKET_FETCH_TIMEOUT_MS, fetchImpl = null } = {}) {
  const unique = [...new Set(indexes.filter((index) => typeof index === 'string' && index.trim()))];
  const cachePath = cacheDir ? join(cacheDir, MARKET_CACHE_FILE) : null;
  const cache = cachePath ? await readCache(cachePath) : { version: MARKET_CACHE_VERSION, sources: {} };
  const sources = [];
  let dirty = false;
  for (const url of unique) {
    const cached = cache.sources[url];
    const fresh = cached && Array.isArray(cached.plugins) && (now - (Number(cached.fetchedAt) || 0)) < ttlMs;
    if (fresh) {
      sources.push({ url, ok: true, cached: true, fetchedAt: cached.fetchedAt, count: cached.plugins.length, plugins: cached.plugins });
      continue;
    }
    try {
      const raw = await readIndex(url, timeoutMs, fetchImpl);
      if (!raw || !Array.isArray(raw.plugins)) throw new Error('index has no plugins array');
      const projected = raw.plugins.map((entry) => projectEntry(entry, url)).filter((entry) => entry.name);
      cache.sources[url] = { fetchedAt: now, title: shortText(pickText(raw.title), 120), plugins: projected };
      dirty = true;
      sources.push({ url, ok: true, cached: false, fetchedAt: now, count: projected.length, plugins: projected });
    } catch (error) {
      const message = (error && error.message) || String(error);
      if (cached && Array.isArray(cached.plugins)) {
        sources.push({ url, ok: true, cached: true, stale: true, fetchedAt: cached.fetchedAt, count: cached.plugins.length, error: message, plugins: cached.plugins });
      } else {
        sources.push({ url, ok: false, cached: false, fetchedAt: null, count: 0, error: message, plugins: [] });
      }
    }
  }
  if (dirty && cachePath) {
    try {
      await mkdir(cacheDir, { recursive: true });
      await writeFile(cachePath, JSON.stringify(cache));
    } catch { /* cache write is best-effort */ }
  }
  const map = new Map();
  for (const source of sources) {
    for (const entry of source.plugins) {
      const existing = map.get(entry.name);
      if (!existing) { map.set(entry.name, { ...entry }); continue; }
      // Several indexes may know the same package at different versions: keep
      // the newest release, but take the strongest adoption counters from all.
      existing.sortKeys = {
        stars: Math.max(existing.sortKeys?.stars || 0, entry.sortKeys?.stars || 0),
        downloads: Math.max(existing.sortKeys?.downloads || 0, entry.sortKeys?.downloads || 0),
      };
      const cmp = existing.latestVersion && entry.latestVersion
        ? compareSemver(entry.latestVersion, existing.latestVersion) : null;
      const newer = cmp !== null ? cmp > 0
        : (Number(entry.latestTimestamp) || 0) > (Number(existing.latestTimestamp) || 0);
      if (newer) {
        const mergedSortKeys = existing.sortKeys;
        map.set(entry.name, { ...entry, sortKeys: mergedSortKeys });
      } else if (!existing.description && entry.description) {
        existing.description = entry.description;
      }
    }
  }
  const entries = [...map.values()];
  const available = entries.length > 0;
  return {
    available,
    fetchedAt: now,
    sources: sources.map(({ plugins, ...rest }) => rest),
    map,
    entries,
  };
}

function normalizeKeywords(list) {
  const out = new Set();
  for (const item of list || []) {
    if (typeof item !== 'string') continue;
    const k = item.trim().toLowerCase();
    if (k.length >= 2) out.add(k);
  }
  return out;
}

const indexCache = new WeakMap();

function marketIndex(market) {
  let index = indexCache.get(market);
  if (index) return index;
  const byKeyword = new Map();
  const byCategory = new Map();
  const add = (map, key, value) => {
    if (!key) return;
    let bucket = map.get(key);
    if (!bucket) { bucket = []; map.set(key, bucket); }
    bucket.push(value);
  };
  for (const entry of market.entries || []) {
    for (const key of normalizeKeywords(entry.keywords)) add(byKeyword, key, entry);
    if (entry.category) add(byCategory, String(entry.category).toLowerCase(), entry);
    for (const part of String(entry.name).toLowerCase().split(/[@/_-]+/)) {
      if (part.length >= 3) add(byKeyword, 'name:' + part, entry);
    }
  }
  index = { byKeyword, byCategory };
  indexCache.set(market, index);
  return index;
}

function adoptionOf(entry) {
  if (!entry || !entry.sortKeys) return { stars: 0, downloads: 0 };
  return { stars: Number(entry.sortKeys.stars) || 0, downloads: Number(entry.sortKeys.downloads) || 0 };
}

/**
 * Find market alternatives for one installed plugin. Candidates must share a
 * keyword / category / name segment; similarity is a keyword+description
 * overlap. Only a ranked candidate list is returned — never an assertion that
 * the alternative is strictly better, except through `outranksByAdoption`.
 */
export function findAlternatives(target, market, { limit = 3 } = {}) {
  if (!market || !market.available) return [];
  const index = marketIndex(market);
  const installedEntry = market.map.get(target.name) || null;
  const keywords = normalizeKeywords([...(target.keywords || []), ...(installedEntry?.keywords || [])]);
  const nameParts = String(target.name || '').toLowerCase().split(/[@/_-]+/).filter((part) => part.length >= 4);
  const candidates = new Set();
  const queryKeys = new Set(keywords);
  for (const part of nameParts) queryKeys.add('name:' + part);
  for (const key of queryKeys) {
    for (const entry of index.byKeyword.get(key) || []) {
      if (entry.name === target.name) continue;
      candidates.add(entry);
    }
    if (candidates.size > 400) break;
  }
  const category = target.category || installedEntry?.category;
  if (category) {
    for (const entry of index.byCategory.get(String(category).toLowerCase()) || []) {
      if (entry.name === target.name) continue;
      candidates.add(entry);
    }
  }
  const targetText = [target.name, target.title, target.description, ...(target.keywords || [])].filter(Boolean).join(' ');
  const targetTokens = overlapTokens(targetText);
  const targetKeywords = normalizeKeywords([...(target.keywords || []), ...(installedEntry?.keywords || [])]);
  const installedAdoption = adoptionOf(installedEntry);
  const ranked = [];
  for (const entry of candidates) {
    const haystack = [entry.name, entry.title, entry.description, entry.titleEn, entry.descriptionEn, ...entry.keywords].filter(Boolean).join(' ');
    if (/superseded\s+by|replaced\s+by|已被.{0,60}取代/i.test(haystack)) continue;
    const descSim = jaccard(targetTokens, overlapTokens(haystack));
    const candKeywords = normalizeKeywords(entry.keywords);
    let shared = 0;
    for (const k of targetKeywords) if (candKeywords.has(k)) shared += 1;
    const keywordSim = targetKeywords.size && candKeywords.size ? shared / (targetKeywords.size + candKeywords.size - shared) : 0;
    const categorySim = category && entry.category && String(entry.category).toLowerCase() === String(category).toLowerCase() ? 1 : 0;
    const similarity = Math.round((0.5 * descSim + 0.35 * keywordSim + 0.15 * categorySim) * 1000) / 1000;
    if (similarity < 0.3) continue;
    const adoption = adoptionOf(entry);
    const candScore = Math.log10(adoption.downloads + 1) / 4 + Math.log10(adoption.stars + 1) / 4;
    const rank = similarity * 0.55 + Math.min(1, candScore) * 0.45;
    const instScore = Math.log10(installedAdoption.downloads + 1) / 4 + Math.log10(installedAdoption.stars + 1) / 4;
    // Adoption only counts as an advantage when the candidate is actually similar;
    // otherwise a popular but unrelated plugin would be flagged as a replacement.
    const outranksRaw = installedEntry
      ? (adoption.downloads >= 2 * Math.max(installedAdoption.downloads, 50) || adoption.stars >= 2 * Math.max(installedAdoption.stars, 20))
      : (adoption.downloads >= 500 || adoption.stars >= 200);
    const outranksByAdoption = outranksRaw && similarity >= 0.4;
    ranked.push({
      name: entry.name,
      title: entry.title || entry.name,
      description: entry.description,
      category: entry.category,
      latestVersion: entry.latestVersion,
      similarity,
      sharedKeywords: shared,
      downloads: adoption.downloads,
      stars: adoption.stars,
      outranksByAdoption,
      bestSimilarity: similarity >= 0.45,
      source: entry.source,
      score: rank + (outranksByAdoption ? 0.05 : 0),
      marketScore: instScore,
    });
  }
  ranked.sort((a, b) => b.score - a.score || b.similarity - a.similarity || a.name.localeCompare(b.name));
  return ranked.slice(0, limit).map(({ score, marketScore, ...rest }) => rest);
}

/** Update + supersession info for an installed plugin against the market entry. */
export function marketInfoFor(name, version, entry, map) {
  const info = {
    matched: Boolean(entry),
    entry: entry || null,
    latestVersion: entry?.latestVersion || null,
    latestTimestamp: entry?.latestTimestamp || null,
    updateAvailable: false,
    ahead: false,
    supersededBy: null,
    supersededMinVersion: null,
  };
  if (entry && version && entry.latestVersion) {
    const cmp = compareSemver(version, entry.latestVersion);
    if (cmp !== null) { info.updateAvailable = cmp < 0; info.ahead = cmp > 0; }
  }
  const texts = [entry?.title, entry?.titleEn, entry?.description, entry?.descriptionEn].filter(Boolean).join(' ');
  const patterns = [
    /superseded\s+by\s+([@A-Za-z0-9][A-Za-z0-9/_.-]*)\s*(?:≥|>=)?\s*([0-9][0-9A-Za-z.+-]*)?/i,
    /replaced\s+by\s+([@A-Za-z0-9][A-Za-z0-9/_.-]*)\s*(?:≥|>=)?\s*([0-9][0-9A-Za-z.+-]*)?/i,
    /已被\s*([@A-Za-z0-9][A-Za-z0-9/_.-]*)\s*(?:≥|>=)?\s*([0-9][0-9A-Za-z.+-]*)?\s*取代/, 
    /由\s*([@A-Za-z0-9][A-Za-z0-9/_.-]*)\s*(?:≥|>=)?\s*([0-9][0-9A-Za-z.+-]*)?\s*取代/,
  ];
  for (const pattern of patterns) {
    const m = pattern.exec(texts);
    if (m && m[1]) {
      info.supersededBy = m[1].replace(/[.,;，。；]+$/, '');
      info.supersededMinVersion = m[2] || null;
      break;
    }
  }
  if (info.supersededBy && map && !map.has(info.supersededBy)) {
    // keep the name even when the replacement is not in any index
  }
  return info;
}

export const __internals = Object.freeze({ projectEntry, readIndex, pickText });