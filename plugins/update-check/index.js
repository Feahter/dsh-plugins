/**
 * dsh-update-check — Host half.
 *
 * Answers two questions for the Web GUI:
 *   1. which DSH Desktop release is installed right now (`currentVersion`);
 *   2. what the electron-updater feed advertises (`latest.version`, download URL).
 *
 * The feed is the same one the Desktop main process uses (`Resources/app-update.yml`),
 * so a "new version" reported here is the release its native updater would install.
 * The GUI's one-click button then hands off to that native updater
 * (`window.dshDesktop.updates.open()`), which owns download, verification and restart.
 *
 * The route is same-origin only and re-applies Connection's admission check.
 */
import { open, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { parseVersion, compareVersions } from './semver.js'
import { createSourceUpdater, normalizeSourceConfig } from './source-updater.js'
import { createVersionChecker } from './version-check.js'

export { parseVersion, compareVersions } from './semver.js'

export const name = 'dsh-update-check-feahter'
export const inject = ['webServer']

const ROUTE_PREFIX = '/api/dsh-update-check'
const FEED_FILE = 'app-update.yml'
const DEFAULT_CACHE_SECONDS = 60
const MAX_CACHE_SECONDS = 86_400
const FETCH_TIMEOUT_MS = 15_000
const USER_AGENT = 'dsh-update-check'

// ------------------------------------------------------------- app version read

/** macOS `.app` bundle root for an executable inside `Contents/MacOS`. */
export function appBundleRoot(execPath) {
  return dirname(dirname(dirname(execPath)))
}

/** `CFBundleShortVersionString` out of a plist document. */
export function parsePlistVersion(text) {
  const match = /<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)<\/string>/.exec(text)
  return match === null ? null : match[1].trim()
}

/**
 * Read one entry out of an asar archive without Electron's patched fs.
 * Used only as a fallback when the bundle plist is unavailable.
 */
export async function readAsarEntry(asarPath, entryPath) {
  const handle = await open(asarPath, 'r')
  try {
    const head = Buffer.alloc(16)
    await handle.read(head, 0, 16, 0)
    const headerLength = head.readUInt32LE(12)
    const header = Buffer.alloc(headerLength)
    await handle.read(header, 0, headerLength, 16)
    const dataBase = 16 + Math.ceil(headerLength / 4) * 4
    const index = JSON.parse(header.toString('utf8'))
    let node = index
    for (const part of entryPath.split('/').filter(Boolean)) {
      node = node?.files?.[part]
      if (node === undefined) return null
    }
    if (node.offset === undefined || node.size === undefined) return null
    const size = Number(node.size)
    const body = Buffer.alloc(size)
    await handle.read(body, 0, size, dataBase + Number(node.offset))
    return body.toString('utf8')
  } finally {
    await handle.close()
  }
}

/**
 * Version of the running Desktop app, or null when it cannot be established.
 *
 * The Desktop main process injects `DSH_CLIENT_VERSION` into the Host child
 * (`lib/main.js`, `desktopClientVersion()`), so in production this is a plain
 * environment read. The bundle plist and the packaged manifest are fallbacks for
 * a Host started some other way.
 */
export async function readInstalledVersion(options = {}) {
  const env = options.env ?? process.env
  const injected = env?.DSH_CLIENT_VERSION
  if (typeof injected === 'string' && parseVersion(injected) !== null) return injected.trim()
  const execPath = options.execPath ?? process.execPath
  const bundle = appBundleRoot(execPath)
  const resources = options.resources ?? join(bundle, 'Contents', 'Resources')
  const plist = join(bundle, 'Contents', 'Info.plist')
  try {
    const version = parsePlistVersion(await readFile(plist, 'utf8'))
    if (version !== null && parseVersion(version) !== null) return version.trim()
  } catch {
    // Not a macOS bundle layout: fall through to the packaged Host manifest.
  }
  for (const entry of ['dsh/desktop-runtime.json', 'dsh/package.json']) {
    try {
      const text = await readAsarEntry(join(resources, 'app.asar'), entry)
      if (text === null) continue
      const parsed = JSON.parse(text)
      const version = entry.endsWith('desktop-runtime.json') ? parsed?.release?.version : parsed?.version
      if (typeof version === 'string' && parseVersion(version) !== null) return version
    } catch {
      // Try the next candidate.
    }
  }
  return null
}

// --------------------------------------------------------------- update feed

/** Minimal `app-update.yml` read: `provider`, `url`, `channel`. */
export function parseAppUpdateYml(text) {
  const pick = (key) => {
    const match = new RegExp(`^${key}:[ \\t]*(.+)$`, 'm').exec(text)
    if (match === null) return null
    return match[1].trim().replace(/^["']|["']$/g, '')
  }
  const url = pick('url')
  if (url === null) return null
  return {
    provider: pick('provider') ?? 'generic',
    url: url.endsWith('/') ? url : `${url}/`,
    channel: pick('channel') ?? 'latest',
  }
}

/** electron-updater's generic feed path for this platform. */
export function manifestFileName(platform = process.platform) {
  if (platform === 'win32') return 'latest.yml'
  if (platform === 'darwin') return 'latest-mac.yml'
  return 'latest-linux.yml'
}

/** Absolute manifest URL for a feed, mirroring electron-updater's channel directory. */
export function manifestUrl(feed, platform = process.platform) {
  const directory = feed.channel === 'latest' ? '' : `${feed.channel}/`
  return new URL(`${directory}${manifestFileName(platform)}`, feed.url).toString()
}

/**
 * Parse a feed manifest. `latest-mac.yml` / an override JSON both describe one
 * release; the download link is resolved against the manifest URL the same way
 * electron-updater resolves it.
 */
export function parseManifest(text, baseUrl) {
  const trimmed = text.trim()
  if (trimmed.startsWith('{')) {
    let json
    try {
      json = JSON.parse(trimmed)
    } catch {
      return null
    }
    const version = typeof json?.version === 'string' ? json.version.trim() : null
    if (version === null || parseVersion(version) === null) return null
    const link = typeof json.url === 'string' ? json.url : typeof json.downloadUrl === 'string' ? json.downloadUrl : null
    return {
      version,
      downloadUrl: link === null ? null : resolveUrl(link, baseUrl),
      releaseDate: typeof json.releaseDate === 'string' ? json.releaseDate : null,
      notes: typeof json.notes === 'string' ? json.notes : null,
    }
  }
  const versionMatch = /^version:[ \t]*["']?([^"'\r\n]+)["']?[ \t]*$/m.exec(trimmed)
  if (versionMatch === null) return null
  const version = versionMatch[1].trim()
  if (parseVersion(version) === null) return null
  const fileMatch = /^[ \t]*-?[ \t]*url:[ \t]*["']?([^"'\r\n]+)["']?[ \t]*$/m.exec(trimmed)
  const releaseMatch = /^releaseDate:[ \t]*["']?([^"'\r\n]+)["']?[ \t]*$/m.exec(trimmed)
  return {
    version,
    downloadUrl: fileMatch === null ? null : resolveUrl(fileMatch[1].trim(), baseUrl),
    releaseDate: releaseMatch === null ? null : releaseMatch[1].trim(),
    notes: null,
  }
}

function resolveUrl(candidate, baseUrl) {
  try {
    const url = new URL(candidate, baseUrl)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

async function fetchText(url, signal) {
  const response = await fetch(url, {
    redirect: 'follow',
    signal,
    headers: { 'user-agent': USER_AGENT, accept: 'application/yaml, application/json, text/plain, */*' },
  })
  if (!response.ok) throw new Error(`feed responded ${response.status} ${response.statusText}`.trim())
  return await response.text()
}

// ------------------------------------------------------------------- the host

function clampSeconds(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_CACHE_SECONDS
  return Math.min(MAX_CACHE_SECONDS, Math.max(0, Math.floor(value)))
}

function normalizeConfig(config) {
  const rawFeed = typeof config?.feedUrl === 'string' && config.feedUrl.trim() !== '' ? config.feedUrl.trim() : null
  const feedUrl = rawFeed === null || rawFeed.endsWith('/') ? rawFeed : `${rawFeed}/`
  const channel = typeof config?.channel === 'string' && config.channel.trim() !== '' ? config.channel.trim() : null
  return {
    feedUrl,
    channel,
    cacheSeconds: clampSeconds(config?.cacheSeconds),
    platform: typeof config?.platform === 'string' ? config.platform : process.platform,
  }
}

export function createHost(config = {}, deps = {}) {
  const settings = normalizeConfig(config)
  const readVersion = deps.readInstalledVersion ?? readInstalledVersion
  const readFeedFile = deps.readAppUpdateFile
    ?? (async () => {
      const resources = join(appBundleRoot(process.execPath), 'Contents', 'Resources')
      return await readFile(join(resources, FEED_FILE), 'utf8')
    })
  const getText = deps.fetchText ?? fetchText
  const now = deps.now ?? (() => Date.now())

  let cached = null
  let inflight = null
  let generation = 0
  let installedVersion

  async function resolveFeed() {
    if (settings.feedUrl !== null) {
      return {
        baseUrl: settings.feedUrl,
        channel: settings.channel ?? 'latest',
        source: 'config',
      }
    }
    const text = await readFeedFile()
    const parsed = parseAppUpdateYml(text)
    if (parsed === null) throw Object.assign(new Error(`${FEED_FILE} carries no update url`), { kind: 'feed-unconfigured' })
    return {
      baseUrl: parsed.url,
      channel: settings.channel ?? parsed.channel,
      source: 'app-update.yml',
    }
  }

  async function probe() {
    const version = await readVersion()
    installedVersion = version
    if (version === null) {
      return {
        ok: false,
        checkedAt: new Date(now()).toISOString(),
        currentVersion: null,
        feed: null,
        latest: null,
        updateAvailable: false,
        error: { kind: 'version-unknown', message: 'Cannot determine the installed Desktop version.' },
      }
    }
    let feed
    try {
      feed = await resolveFeed()
    } catch (error) {
      return {
        ok: false,
        checkedAt: new Date(now()).toISOString(),
        currentVersion: version,
        feed: null,
        latest: null,
        updateAvailable: false,
        error: { kind: error.kind ?? 'feed-unconfigured', message: error.message },
      }
    }
    let url
    try {
      url = manifestUrl({ url: feed.baseUrl, channel: feed.channel }, settings.platform)
    } catch {
      return {
        ok: false,
        checkedAt: new Date(now()).toISOString(),
        currentVersion: version,
        feed: { ...feed, manifestUrl: null },
        latest: null,
        updateAvailable: false,
        error: { kind: 'feed-unconfigured', message: `Invalid update feed url: ${feed.baseUrl}` },
      }
    }
    try {
      const text = await getText(url, AbortSignal.timeout(FETCH_TIMEOUT_MS))
      const latest = parseManifest(text, url)
      if (latest === null) {
        return {
          ok: false,
          checkedAt: new Date(now()).toISOString(),
          currentVersion: version,
          feed: { ...feed, manifestUrl: url },
          latest: null,
          updateAvailable: false,
          error: { kind: 'manifest-invalid', message: `No usable version in ${url}` },
        }
      }
      return {
        ok: true,
        checkedAt: new Date(now()).toISOString(),
        currentVersion: version,
        feed: { ...feed, manifestUrl: url },
        latest,
        updateAvailable: compareVersions(latest.version, version) > 0,
        error: null,
      }
    } catch (error) {
      const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError'
      return {
        ok: false,
        checkedAt: new Date(now()).toISOString(),
        currentVersion: version,
        feed: { ...feed, manifestUrl: url },
        latest: null,
        updateAvailable: false,
        error: {
          kind: timedOut ? 'feed-timeout' : 'feed-unreachable',
          message: timedOut ? `No answer from ${url} within ${FETCH_TIMEOUT_MS}ms` : String(error?.message ?? error),
        },
      }
    }
  }

  /**
   * `probe` must never reject: the route turns a rejection into a bare 500,
   * which loses the structured error the panel renders. Every failure inside
   * the probe is already mapped; this catches the last resort (for example a
   * dependency-injected version reader throwing).
   */
  async function probeSafe() {
    try {
      return await probe()
    } catch (error) {
      return {
        ok: false,
        checkedAt: new Date(now()).toISOString(),
        currentVersion: typeof installedVersion === 'string' ? installedVersion : null,
        feed: null,
        latest: null,
        updateAvailable: false,
        error: { kind: 'internal', message: String(error?.message ?? error) },
      }
    }
  }

  return {
    config: settings,
    get installedVersion() {
      return installedVersion
    },
    /** Cached status; `refresh` bypasses the cache. Never rejects. */
    async status({ refresh = false } = {}) {
      const ttl = settings.cacheSeconds * 1000
      if (!refresh && cached !== null && now() - cached.at < ttl) return cached.value
      if (inflight !== null && !refresh) return await inflight
      const started = ++generation
      const operation = probeSafe().then((value) => {
        // An `internal` error means the probe itself broke (for example the
        // injected version reader threw), not that the feed answered. Caching it
        // would serve the same failure for the whole cacheSeconds window and
        // keep the next status from retrying, so it is never cached.
        if (started === generation && value?.error?.kind !== 'internal') cached = { at: now(), value }
        return value
      })
      inflight = operation
      const settle = () => { if (inflight === operation) inflight = null }
      operation.then(settle, settle)
      return await operation
    },
    clearCache() {
      cached = null
    },
  }
}

// -------------------------------------------------------------------- routing

function send(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

/**
 * Build the raw `WebRoute` handler. Exported for the standalone verifier, which
 * drives it through a real HTTP server.
 */
const SOURCE_ERROR_STATUS = Object.freeze({
  'invalid-request': 400,
  'invalid-tag': 400,
  'unsafe-workdir': 400,
  'unsupported-platform': 400,
  'source-disabled': 403,
  'release-not-found': 404,
  'job-not-found': 404,
  'source-busy': 409,
  'already-current': 409,
  'install-pending': 409,
  'job-not-ready': 409,
  'no-running-build': 409,
  'no-pending-install': 409,
  'artifact-missing': 409,
  'artifact-invalid': 409,
  'installed-app-missing': 409,
  'source-unavailable': 503,
  'release-unreachable': 502,
})

async function readJsonBody(req, options = {}) {
  const maxBytes = 64 * 1024
  let raw = ''
  if (typeof options.bodyText === 'string' && options.bodyText !== '') {
    raw = options.bodyText
  } else if (typeof req.on === 'function' && req.readableEnded !== true) {
    raw = await new Promise((resolvePromise, rejectPromise) => {
      let size = 0
      const chunks = []
      req.on('data', (chunk) => {
        size += chunk.length
        if (size > maxBytes) {
          rejectPromise(Object.assign(new Error('Request body is too large.'), { status: 413, kind: 'payload-too-large' }))
          try { req.destroy() } catch {}
          return
        }
        chunks.push(chunk)
      })
      req.on('end', () => resolvePromise(Buffer.concat(chunks).toString('utf8')))
      req.on('error', (error) => rejectPromise(Object.assign(error, { status: 400, kind: 'invalid-request' })))
    })
  }
  if (raw.trim() === '') return {}
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw Object.assign(new Error('Request body is not valid JSON.'), { status: 400, kind: 'invalid-request' })
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw Object.assign(new Error('Request body must be a JSON object.'), { status: 400, kind: 'invalid-request' })
  }
  return parsed
}

export function createRouteHandler(ctx, host, versionChecker, sourceUpdater) {
  return async function handle(req, res, options = {}) {
    const { bodyText = '' } = options
    const connection = typeof ctx?.get === 'function' ? ctx.get('connection') : undefined
    if (!connection) {
      send(res, 503, { ok: false, error: { kind: 'unavailable', message: 'The Harness connection service is missing.' } })
      return
    }
    if (typeof connection.requestRejection === 'function') {
      const rejection = connection.requestRejection({ headers: req.headers ?? {} })
      if (rejection) {
        send(res, rejection, { ok: false, error: { kind: 'unauthorized', message: 'Unauthorized' } })
        return
      }
    }
    let url
    try {
      url = new URL(req.url ?? '/', 'http://localhost')
    } catch {
      send(res, 400, { ok: false, error: { kind: 'invalid-request', message: 'Malformed request URL.' } })
      return
    }
    if (url.pathname !== ROUTE_PREFIX && !url.pathname.startsWith(`${ROUTE_PREFIX}/`)) {
      send(res, 404, { ok: false, error: { kind: 'not-found', message: 'Not found' } })
      return
    }
    const route = url.pathname.slice(ROUTE_PREFIX.length) || '/'
    const method = req.method === 'HEAD' ? 'GET' : req.method ?? 'GET'
    try {
      // The plugin's own release badge. Deliberately separate from `/status`,
      // which answers for the Desktop app (`currentVersion`/`latest` there).
      if (method === 'GET' && route === '/version' && versionChecker !== undefined) {
        const refresh = ['1', 'true', 'yes'].includes(url.searchParams.get('refresh') ?? '')
        send(res, 200, { ok: true, data: await versionChecker.check({ refresh }) })
        return
      }
      if (method === 'GET' && route === '/status') {
        const refresh = ['1', 'true', 'yes'].includes(url.searchParams.get('refresh') ?? '')
        send(res, 200, await host.status({ refresh }))
        return
      }
      if (method === 'POST' && route === '/check') {
        host.clearCache()
        send(res, 200, await host.status({ refresh: true }))
        return
      }
      if (route.startsWith('/source/')) {
        if (sourceUpdater === undefined || sourceUpdater === null) {
          send(res, 503, { ok: false, error: { kind: 'source-unavailable', message: 'The source build updater is unavailable.' } })
          return
        }
        const refresh = ['1', 'true', 'yes'].includes(url.searchParams.get('refresh') ?? '')
        if (method === 'GET' && route === '/source/status') {
          send(res, 200, await sourceUpdater.status({ refresh }))
          return
        }
        if (method === 'POST' && route === '/source/start') {
          const body = await readJsonBody(req, { bodyText })
          const result = await sourceUpdater.start({ tag: body.tag, force: body.force === true, refresh: true })
          send(res, result.ok ? 200 : (SOURCE_ERROR_STATUS[result.error?.kind] ?? 500), result)
          return
        }
        if (method === 'POST' && route === '/source/cancel') {
          const result = sourceUpdater.cancel()
          send(res, result.ok ? 200 : (SOURCE_ERROR_STATUS[result.error?.kind] ?? 500), result)
          return
        }
        if (method === 'POST' && route === '/source/install') {
          const body = await readJsonBody(req, { bodyText: options?.bodyText })
          const result = await sourceUpdater.install({ jobId: body.jobId, confirm: body.confirm === true })
          send(res, result.ok ? 200 : (SOURCE_ERROR_STATUS[result.error?.kind] ?? 500), result)
          return
        }
        if (method === 'POST' && route === '/source/install/cancel') {
          const result = sourceUpdater.cancelInstall()
          send(res, result.ok ? 200 : (SOURCE_ERROR_STATUS[result.error?.kind] ?? 500), result)
          return
        }
        send(res, 404, { ok: false, error: { kind: 'not-found', message: `Unknown route: ${method} ${route}` } })
        return
      }
      if (method === 'GET' || method === 'POST') {
        send(res, 404, { ok: false, error: { kind: 'not-found', message: `Unknown route: ${method} ${route}` } })
        return
      }
      send(res, 405, { ok: false, error: { kind: 'method-not-allowed', message: `Method not allowed: ${method}` } })
    } catch (error) {
      const status = typeof error?.status === 'number' ? error.status : 500
      send(res, status, { ok: false, error: { kind: error?.kind ?? 'internal', message: String(error?.message ?? error) } })
    }
  }
}

export function apply(ctx, config = {}) {
  const host = createHost(config)
  const sourceUpdater = createSourceUpdater(config?.source ?? {})
  const versionChecker = createVersionChecker({ pluginName: name })
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: ROUTE_PREFIX,
    handler: createRouteHandler(ctx, host, versionChecker, sourceUpdater),
  }))
  ctx.effect(() => () => sourceUpdater.dispose())
}

/** Verification seams (pure or dependency-injected). */
export const __internals = Object.freeze({
  ROUTE_PREFIX,
  parseVersion,
  compareVersions,
  parsePlistVersion,
  parseAppUpdateYml,
  manifestUrl,
  manifestFileName,
  parseManifest,
  normalizeConfig,
  normalizeSourceConfig,
  createHost,
  createSourceUpdater,
  createRouteHandler,
  readAsarEntry,
  readInstalledVersion,
})
