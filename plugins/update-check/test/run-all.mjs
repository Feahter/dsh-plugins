/**
 * dsh-update-check — verification suite (no test framework, no network).
 *
 * Covers the three things a broken release would show up as:
 *   1. version math / feed parsing (pure);
 *   2. the authenticated Host route, driven through a real HTTP server against a
 *      local feed (success, up-to-date, unreachable feed, cache and refresh);
 *   3. the client bundle: loader registration, slot wiring and the rendered panel,
 *      including the one click that hands off to `window.dshDesktop.updates.open()`.
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import * as hostModule from '../index.js'
import * as sourceModule from '../source-updater.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..')
const MANIFEST_FILE = { darwin: 'latest-mac.yml', win32: 'latest.yml' }[process.platform] ?? 'latest-linux.yml'

const results = []
async function check(name, body) {
  try {
    await body()
    results.push({ name, ok: true })
  } catch (error) {
    results.push({ name, ok: false, error })
  }
}

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)))
}

// ------------------------------------------------------------ 1. version math

await check('compareVersions follows semver precedence', () => {
  const { compareVersions } = hostModule
  const cases = [
    ['0.2.1-rc.4', '0.2.1-rc.4', 0],
    ['0.2.1-rc.5', '0.2.1-rc.4', 1],
    ['0.2.1-rc.10', '0.2.1-rc.9', 1],
    ['0.2.1', '0.2.1-rc.4', 1],
    ['0.2.1-alpha', '0.2.1-beta', -1],
    ['0.3.0', '0.2.9', 1],
    ['1.0.0', '0.9.9', 1],
    ['v2.0.0', '2.0.0', 0],
    ['1.0.0-rc.99999999999999999999', '1.0.0-rc.99999999999999999998', 1],
  ]
  for (const [left, right, expected] of cases) {
    assert.equal(Math.sign(compareVersions(left, right)), expected, `${left} vs ${right}`)
  }
  assert.throws(() => compareVersions('nope', '1.0.0'), TypeError)
})

// ------------------------------------------------------------- 2. feed parsing

await check('app-update.yml parses and resolves the electron-updater manifest URL', () => {
  const text = [
    'provider: generic',
    'channel: nightly',
    'url: https://download.deepseek.com/dsh-desk/feeds/mac-x64/',
  ].join('\n')
  const feed = hostModule.parseAppUpdateYml(text)
  assert.equal(feed.provider, 'generic')
  assert.equal(feed.channel, 'nightly')
  assert.equal(feed.url, 'https://download.deepseek.com/dsh-desk/feeds/mac-x64/')
  assert.equal(
    hostModule.manifestUrl(feed, 'darwin'),
    'https://download.deepseek.com/dsh-desk/feeds/mac-x64/nightly/latest-mac.yml',
  )
  assert.equal(hostModule.manifestUrl({ ...feed, channel: 'latest' }, 'darwin'), 'https://download.deepseek.com/dsh-desk/feeds/mac-x64/latest-mac.yml')
})

await check('parseManifest reads yml and json manifests and resolves download URLs', () => {
  const yml = [
    'version: 0.2.2-rc.1',
    'files:',
    '  - url: Harness-0.2.2-rc.1-mac.zip',
    '    sha512: abc',
    '    size: 123',
    "releaseDate: '2026-11-01T00:00:00.000Z'",
  ].join('\n')
  const parsed = hostModule.parseManifest(yml, 'https://download.deepseek.com/dsh-desk/feeds/mac-x64/nightly/latest-mac.yml')
  assert.equal(parsed.version, '0.2.2-rc.1')
  assert.equal(parsed.downloadUrl, 'https://download.deepseek.com/dsh-desk/feeds/mac-x64/nightly/Harness-0.2.2-rc.1-mac.zip')

  const json = hostModule.parseManifest('{"version":"1.2.3","url":"https://example.test/a.dmg"}', 'https://example.test/feed.json')
  assert.equal(json.version, '1.2.3')
  assert.equal(json.downloadUrl, 'https://example.test/a.dmg')

  assert.equal(hostModule.parseManifest('not a manifest', 'https://example.test/latest-mac.yml'), null)
  assert.equal(hostModule.parseManifest('{"version":"1.2.3","url":"javascript:alert(1)"}', 'https://example.test/feed.json').downloadUrl, null)
  assert.equal(hostModule.parseManifest('{"version":"1.2.3","url":"data:text/html,x"}', 'https://example.test/feed.json').downloadUrl, null)
})

await check('readInstalledVersion reports the app bundle version (plist and asar fallback)', async () => {
  const fixture = await mkdtemp(join(tmpdir(), 'dsh-update-bundle-'))
  try {
    const contents = join(fixture, 'Fake.app', 'Contents')
    const resources = join(contents, 'Resources')
    const executable = join(contents, 'MacOS', 'Fake')
    const version = '0.2.1-rc.4'
    await mkdir(resources, { recursive: true })
    await writeFile(join(contents, 'Info.plist'),
      `<plist><dict><key>CFBundleShortVersionString</key><string>${version}</string></dict></plist>`)
    assert.equal(await hostModule.readInstalledVersion({ execPath: executable, env: {} }), version)
    assert.equal(await hostModule.readInstalledVersion({ env: { DSH_CLIENT_VERSION: '9.9.9' } }), '9.9.9')
    assert.equal(await hostModule.readInstalledVersion({ env: { DSH_CLIENT_VERSION: 'not-a-version' }, execPath: executable }), version)

    const body = Buffer.from(JSON.stringify({ release: { version } }))
    const index = Buffer.from(JSON.stringify({ files: { dsh: { files: {
      'desktop-runtime.json': { size: body.length, offset: '0' },
    } } } }))
    const paddedLength = Math.ceil(index.length / 4) * 4
    const header = Buffer.alloc(16 + paddedLength)
    header.writeUInt32LE(4, 0)
    header.writeUInt32LE(8 + paddedLength, 4)
    header.writeUInt32LE(4 + paddedLength, 8)
    header.writeUInt32LE(index.length, 12)
    index.copy(header, 16)
    await writeFile(join(resources, 'app.asar'), Buffer.concat([header, body]))
    await rm(join(contents, 'Info.plist'))
    assert.equal(await hostModule.readInstalledVersion({ execPath: executable, env: {} }), version)
  } finally {
    await rm(fixture, { recursive: true, force: true })
  }
})

// ------------------------------------------------- 3. authenticated Host route

await check('readInstalledVersion refuses a non-version plist value', async () => {
  const fixture = join(tmpdir(), `dsh-update-check-${process.pid}`)
  await mkdir(join(fixture, 'Fake.app', 'Contents', 'MacOS'), { recursive: true })
  await writeFile(join(fixture, 'Fake.app', 'Contents', 'Info.plist'), [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<plist version="1.0"><dict>',
    '<key>CFBundleShortVersionString</key>',
    '<string>1.0 (build 42)</string>',
    '</dict></plist>',
  ].join('\n'))
  const version = await hostModule.readInstalledVersion({
    execPath: join(fixture, 'Fake.app', 'Contents', 'MacOS', 'Fake'),
    resources: join(fixture, 'Resources'),
    env: {},
  })
  assert.equal(version, null, 'an unparseable plist version must fall through, not be returned')
})

await check('host: configured feed keeps its path and rejects unusable urls', async () => {
  const seen = []
  const good = hostModule.createHost({ feedUrl: 'http://127.0.0.1:9/feeds' }, {
    readInstalledVersion: async () => '0.2.1-rc.4',
    fetchText: async (url) => { seen.push(url); return 'version: 0.2.1-rc.4\nfiles:\n  - url: a.zip\n' },
  })
  const okStatus = await good.status()
  assert.equal(seen[0], `http://127.0.0.1:9/feeds/${MANIFEST_FILE}`)
  assert.equal(okStatus.error, null)

  const bad = hostModule.createHost({ feedUrl: 'not a url' }, { readInstalledVersion: async () => '0.2.1-rc.4' })
  const badStatus = await bad.status()
  assert.equal(badStatus.ok, false)
  assert.equal(badStatus.error.kind, 'feed-unconfigured')
  assert.equal(badStatus.currentVersion, '0.2.1-rc.4')

  // The same failure through the real route is a 200 with a structured error, never a 500.
  const handler = hostModule.createRouteHandler({ get: () => ({ requestRejection: () => undefined }) }, bad)
  const server = createServer((req, res) => { handler(req, res).catch(() => res.destroy()) })
  const port = await listen(server)
  try {
    const response = await fetch(`http://127.0.0.1:${port}${hostModule.__internals.ROUTE_PREFIX}/status`)
    assert.equal(response.status, 200)
    assert.equal((await response.json()).error.kind, 'feed-unconfigured')
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

await check('host: a slower stale probe cannot undo an explicit refresh', async () => {
  let calls = 0
  const host = hostModule.createHost({ feedUrl: 'http://127.0.0.1:9/feeds/', cacheSeconds: 3600 }, {
    readInstalledVersion: async () => '0.2.1-rc.4',
    fetchText: async () => {
      calls += 1
      if (calls === 1) {
        await new Promise((resolve) => setTimeout(resolve, 120))
        return 'version: 0.2.0\nfiles:\n  - url: a.zip\n'
      }
      return 'version: 0.3.0\nfiles:\n  - url: b.zip\n'
    },
  })
  const slow = host.status()
  await new Promise((resolve) => setTimeout(resolve, 10))
  const fresh = await host.status({ refresh: true })
  assert.equal(fresh.latest.version, '0.3.0')
  await slow
  const cached = await host.status()
  assert.equal(cached.latest.version, '0.3.0', 'the stale probe overwrote the refreshed cache')
})

await check('route: 503 without connection, no requestRejection allowed, 401 on rejection, 404 off-path', async () => {
  let connection
  const host = hostModule.createHost({ feedUrl: 'http://127.0.0.1:1/feeds/' }, { readInstalledVersion: async () => '0.2.1-rc.4' })
  const handler = hostModule.createRouteHandler({ get: () => connection }, host)
  const server = createServer((req, res) => { handler(req, res).catch(() => res.destroy()) })
  const port = await listen(server)
  try {
    const base = `http://127.0.0.1:${port}${hostModule.__internals.ROUTE_PREFIX}`
    assert.equal((await fetch(`${base}/status`)).status, 503)
    connection = {}
    assert.equal((await fetch(`${base}/status`)).status, 200)
    connection = undefined
    connection = { requestRejection: () => 401 }
    assert.equal((await fetch(`${base}/status`)).status, 401)
    connection = { requestRejection: () => undefined }
    assert.equal((await fetch(`${base}/nope`)).status, 404)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

await check('route: GET /version answers for the plugin, separate from the Desktop /status', async () => {
  const { createVersionChecker } = await import('../version-check.js')
  const pkg = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'))
  const homepage = 'https://github.com/Feahter/dsh-plugins/tree/main/plugins/update-check'
  const checker = createVersionChecker({
    pluginName: 'dsh-update-check-feahter',
    fetchImpl: async () => ({
      ok: true,
      async json() {
        return { plugins: [{ name: 'dsh-update-check-feahter', homepage, versions: [{ version: '0.0.9' }, { version: '99.0.0' }] }] }
      },
    }),
  })
  const host = hostModule.createHost({ feedUrl: 'http://127.0.0.1:1/feeds/' }, { readInstalledVersion: async () => '0.2.1-rc.4' })
  const handler = hostModule.createRouteHandler({ get: () => ({ requestRejection: () => undefined }) }, host, checker)
  const server = createServer((req, res) => { handler(req, res).catch(() => res.destroy()) })
  const port = await listen(server)
  try {
    const response = await fetch(`http://127.0.0.1:${port}${hostModule.__internals.ROUTE_PREFIX}/version?refresh=1`)
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.ok, true)
    assert.equal(body.data.plugin, 'dsh-update-check-feahter')
    assert.equal(body.data.current, pkg.version)
    assert.equal(body.data.latest, '99.0.0')
    assert.equal(body.data.updateAvailable, true)
    assert.equal(body.data.failed, false)
    assert.equal(body.data.homepage, homepage)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

await check('route: reports available / up-to-date / unreachable against a local feed', async () => {
  let feedVersion = '0.2.2-rc.1'
  let feedStatus = 200
  const feedServer = createServer((_req, res) => {
    if (feedStatus !== 200) {
      res.writeHead(feedStatus, { 'content-type': 'text/plain' })
      res.end('nope')
      return
    }
    res.writeHead(200, { 'content-type': 'text/yaml' })
    res.end([
      `version: ${feedVersion}`,
      'files:',
      '  - url: Harness-mac.zip',
      '    sha512: x',
      '    size: 1',
    ].join('\n'))
  })
  const feedPort = await listen(feedServer)
  const host = hostModule.createHost(
    { feedUrl: `http://127.0.0.1:${feedPort}/feeds/`, cacheSeconds: 3600 },
    { readInstalledVersion: async () => '0.2.1-rc.4' },
  )
  const handler = hostModule.createRouteHandler({ get: () => ({ requestRejection: () => undefined }) }, host)
  const server = createServer((req, res) => { handler(req, res).catch(() => res.destroy()) })
  const port = await listen(server)
  const base = `http://127.0.0.1:${port}${hostModule.__internals.ROUTE_PREFIX}`
  try {
    const first = await (await fetch(`${base}/status`)).json()
    assert.equal(first.ok, true)
    assert.equal(first.currentVersion, '0.2.1-rc.4')
    assert.equal(first.latest.version, '0.2.2-rc.1')
    assert.equal(first.updateAvailable, true)
    assert.equal(first.feed.source, 'config')
    assert.equal(first.feed.manifestUrl, `http://127.0.0.1:${feedPort}/feeds/${MANIFEST_FILE}`)
    assert.equal(first.latest.downloadUrl, `http://127.0.0.1:${feedPort}/feeds/Harness-mac.zip`)

    // Cached: a new feed version is not visible until refresh, and POST /check forces it.
    feedVersion = '0.3.0'
    const cached = await (await fetch(`${base}/status`)).json()
    assert.equal(cached.latest.version, '0.2.2-rc.1')
    const refreshed = await (await fetch(`${base}/status?refresh=1`)).json()
    assert.equal(refreshed.latest.version, '0.3.0')
    feedVersion = '0.4.0'
    const posted = await (await fetch(`${base}/check`, { method: 'POST' })).json()
    assert.equal(posted.latest.version, '0.4.0')

    // Same version as installed → no update.
    feedVersion = '0.2.1-rc.4'
    const current = await (await fetch(`${base}/status?refresh=1`)).json()
    assert.equal(current.updateAvailable, false)
    assert.equal(current.error, null)

    // Unreachable feed → structured failure, never a 500.
    feedStatus = 404
    const failed = await fetch(`${base}/status?refresh=1`)
    assert.equal(failed.status, 200)
    const failure = await failed.json()
    assert.equal(failure.ok, false)
    assert.equal(failure.error.kind, 'feed-unreachable')
    assert.equal(failure.currentVersion, '0.2.1-rc.4')
  } finally {
    await new Promise((resolve) => server.close(resolve))
    await new Promise((resolve) => feedServer.close(resolve))
  }
})

// ---------------------------------------------------------------- 4. web half

function createReactShim() {
  const cells = []
  const effects = []
  let index = 0
  let render = () => {}
  const api = {
    createElement(type, props, ...children) {
      const merged = { ...(props ?? {}) }
      if (children.length === 1) merged.children = children[0]
      else if (children.length > 1) merged.children = children
      return { type, props: merged }
    },
    useState(initial) {
      const slot = index++
      if (!(slot in cells)) cells[slot] = typeof initial === 'function' ? initial() : initial
      return [cells[slot], (next) => {
        cells[slot] = typeof next === 'function' ? next(cells[slot]) : next
        render()
      }]
    },
    useEffect(effect) {
      const slot = index++
      if (typeof effects[slot] !== 'function') effects[slot] = effect
    },
  }
  return { api, reset: () => { index = 0 }, setRender: (fn) => { render = fn }, effects }
}

function collectText(node, out = []) {
  if (node === null || node === undefined || typeof node === 'boolean') return out
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node))
    return out
  }
  if (Array.isArray(node)) {
    for (const child of node) collectText(child, out)
    return out
  }
  if (typeof node === 'object') collectText(node.props?.children, out)
  return out
}

function findBy(node, predicate, out = []) {
  if (node === null || node === undefined || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const child of node) findBy(child, predicate, out)
    return out
  }
  if (predicate(node)) out.push(node)
  findBy(node.props?.children, predicate, out)
  return out
}

async function loadClient({ nativeBridge, payload, payloadByUrl, fetchUrls, confirm }) {
  const source = await readFile(join(ROOT, 'client.js'), 'utf8')
  const registrations = []
  const loadCalls = []
  const shim = createReactShim()
  const window = {
    __ModuleLoader__: { load: (registration) => loadCalls.push(registration) },
    dshDesktop: nativeBridge,
    open: (url) => { fetchUrls.opened.push(url) },
  }
  if (typeof confirm === 'function') window.confirm = confirm
  if (!Array.isArray(fetchUrls.calls)) fetchUrls.calls = []
  const sandbox = {
    window,
    document: { createElement: () => ({ dataset: {} }), head: { appendChild() {} } },
    fetch: async (url, init) => {
      fetchUrls.urls.push(url)
      fetchUrls.calls.push({
        url,
        method: init?.method ?? 'GET',
        body: init?.body ?? null,
      })
      const resolved = typeof payloadByUrl === 'function'
        ? await payloadByUrl(url, init)
        : (payloadByUrl && Object.prototype.hasOwnProperty.call(payloadByUrl, url)
          ? payloadByUrl[url]
          : payload)
      return { ok: true, status: 200, json: async () => resolved }
    },
    console,
    URL,
    setTimeout,
    clearTimeout,
  }
  vm.createContext(sandbox)
  vm.runInContext(source, sandbox, { filename: 'client.js' })
  assert.equal(loadCalls.length, 1, 'client.js must register exactly one module')
  const registration = loadCalls[0]
  assert.equal(registration.id, 'dsh-update-check-feahter')

  const module = registration.factory((specifier) => {
    if (specifier === 'react') return shim.api
    throw new Error(`unexpected require: ${specifier}`)
  })
  const dictionaries = {}
  const ctx = {
    effect: (fn) => fn(),
    locale: {
      register: (_ns, dicts) => { Object.assign(dictionaries, dicts) },
      bind: () => (key, vars) => {
        const raw = dictionaries.zh?.[key] ?? key
        return vars === undefined ? raw : raw.replace(/\{(\w+)\}/g, (_m, name) => String(vars[name] ?? ''))
      },
    },
    slots: {
      inject: (_name, callback) => callback(),
      register: (options, component) => { registrations.push({ options, component }); return () => {} },
    },
  }
  module.apply(ctx)

  return {
    module,
    registrations,
    shim,
    window,
    fetchUrls,
    t: ctx.locale.bind(),
    page: registrations.find((entry) => entry.options.name === 'main').component,
  }
}

function mountPage(loaded, props) {
  const { shim, page } = loaded
  let tree
  const cleanups = []
  const render = () => {
    shim.reset()
    tree = page(props)
    return tree
  }
  shim.setRender(render)
  render()
  const runEffects = () => {
    for (const effect of shim.effects) {
      if (typeof effect !== 'function') continue
      const cleanup = effect()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
    }
  }
  const unmount = () => {
    while (cleanups.length > 0) {
      const cleanup = cleanups.pop()
      try { cleanup() } catch {}
    }
  }
  return { render, runEffects, unmount, tree: () => tree }
}

const AVAILABLE = {
  ok: true,
  checkedAt: '2026-11-10T09:00:00.000Z',
  currentVersion: '0.2.1-rc.4',
  feed: {
    baseUrl: 'https://download.deepseek.com/dsh-desk/feeds/mac-x64/',
    channel: 'nightly',
    source: 'app-update.yml',
    manifestUrl: 'https://download.deepseek.com/dsh-desk/feeds/mac-x64/nightly/latest-mac.yml',
  },
  latest: { version: '0.2.2-rc.1', downloadUrl: 'https://download.deepseek.com/x.zip', releaseDate: null, notes: null },
  updateAvailable: true,
  error: null,
}

const UP_TO_DATE = { ...AVAILABLE, updateAvailable: false, latest: { ...AVAILABLE.latest, version: '0.2.1-rc.4' } }

function nativeBridge(calls) {
  return {
    updates: {
      status: async () => ({ phase: 'idle' }),
      open: async () => { calls.open += 1 },
      subscribe: () => () => {},
    },
  }
}

await check('client: registers the sidebar entry and the main panel into the real slots', async () => {
  const loaded = await loadClient({ nativeBridge: nativeBridge({ open: 0 }), payload: UP_TO_DATE, fetchUrls: { urls: [], opened: [] } })
  assert.deepEqual([...loaded.module.inject], ['slots', 'locale'])
  assert.equal(loaded.registrations.length, 2)
  const panel = loaded.registrations.find((entry) => entry.options.name === 'sidebar.panellist')
  const main = loaded.registrations.find((entry) => entry.options.name === 'main')
  assert.equal(panel.options.id, 'dsh-update-check')
  assert.equal(panel.options.order, 60)
  assert.equal(typeof panel.options.label, 'function')
  assert.equal(panel.options.label(), '版本更新')
  assert.equal(main.options.key, 'dsh-update-check')
  // The renderer injects the `t` prop only for entries that declare `locale`.
  assert.equal(main.options.locale, 'dsh-update-check')
  assert.equal(typeof main.component, 'function')
})

await check('client: state mapping and action resolution', async () => {
  const loaded = await loadClient({ nativeBridge: nativeBridge({ open: 0 }), payload: UP_TO_DATE, fetchUrls: { urls: [], opened: [] } })
  const { describeStatus, resolveAction } = loaded.module.__test
  const ready = (value) => ({ kind: 'ready', value })

  assert.equal(describeStatus({ kind: 'loading' }, null).title, 'loading')
  assert.equal(describeStatus(ready(AVAILABLE), null).title, 'available')
  assert.equal(describeStatus(ready(UP_TO_DATE), null).title, 'upToDate')
  assert.equal(describeStatus({ kind: 'error', message: 'boom' }, null).detail, 'boom')
  assert.equal(describeStatus(ready({ ...AVAILABLE, ok: false, error: { kind: 'feed-timeout', message: 'slow' } }), null).title, 'feedUnreachable')

  const updater = nativeBridge({ open: 0 })
  assert.equal(resolveAction(ready(AVAILABLE), updater).kind, 'native')
  assert.equal(resolveAction(ready(AVAILABLE), null).kind, 'download')
  assert.equal(resolveAction(ready({ ...AVAILABLE, feed: { ...AVAILABLE.feed, source: 'config' } }), updater).kind, 'download')
  assert.equal(resolveAction(ready(UP_TO_DATE), updater).kind, 'none')
})

await check('client: available version renders and one click hands off to the native updater', async () => {
  const calls = { open: 0 }
  const fetchUrls = { urls: [], opened: [] }
  const loaded = await loadClient({ nativeBridge: nativeBridge(calls), payload: AVAILABLE, fetchUrls })
  const view = mountPage(loaded, { t: loaded.t })
  view.runEffects()
  await new Promise((resolve) => setTimeout(resolve, 0))
  view.render()

  const text = collectText(view.tree()).join(' | ')
  assert.match(text, /版本更新/)
  assert.match(text, /当前版本/)
  assert.match(text, /v0\.2\.1-rc\.4/)
  assert.match(text, /最新版本/)
  assert.match(text, /发现新版本 v0\.2\.2-rc\.1/)
  assert.ok(fetchUrls.urls.some((url) => url === '/api/dsh-update-check/status'), 'panel must read the host route')

  const primary = findBy(view.tree(), (node) => node.props?.['data-kind'] === 'primary')
  assert.equal(primary.length, 1, 'exactly one primary action')
  assert.equal(collectText(primary[0]).join(''), '立即更新')
  assert.equal(primary[0].props.disabled, false)
  primary[0].props.onClick()
  primary[0].props.onClick()
  assert.equal(calls.open, 1, 'one click must call window.dshDesktop.updates.open(), a double click must not repeat it')
})

await check('client: refresh button asks the host for a fresh check', async () => {
  const fetchUrls = { urls: [], opened: [] }
  const loaded = await loadClient({ nativeBridge: nativeBridge({ open: 0 }), payload: UP_TO_DATE, fetchUrls })
  const view = mountPage(loaded, { t: loaded.t })
  view.runEffects()
  await new Promise((resolve) => setTimeout(resolve, 0))
  view.render()
  const refresh = findBy(view.tree(), (node) => node.type === 'button' && node.props?.['data-kind'] !== 'primary')
  assert.equal(refresh.length, 1)
  refresh[0].props.onClick()
  assert.ok(fetchUrls.urls.includes('/api/dsh-update-check/status?refresh=1'))
})

await check('client: every native phase and every failure payload renders without throwing', async () => {
  const phases = ['idle', 'available', 'downloading', 'verifying', 'ready', 'installing', 'error']
  for (const phase of phases) {
    const bridge = {
      updates: {
        status: async () => ({
          phase,
          percent: phase === 'downloading' ? 42 : undefined,
          version: phase === 'available' || phase === 'ready' ? '0.2.2-rc.1' : undefined,
        }),
        open: async () => {},
        subscribe: () => () => {},
      },
    }
    const loaded = await loadClient({ nativeBridge: bridge, payload: AVAILABLE, fetchUrls: { urls: [], opened: [] } })
    const view = mountPage(loaded, { t: loaded.t })
    view.runEffects()
    await new Promise((resolve) => setTimeout(resolve, 0))
    view.render()
    const rendered = collectText(view.tree()).join(' | ')
    assert.ok(rendered.length > 0, `phase ${phase} rendered nothing`)
    if (phase === 'error') {
      assert.doesNotMatch(rendered, /已是最新版本|You are on the latest/, 'a failed updater must not claim the build is current')
      assert.match(rendered, /更新器失败/, 'a failed updater must say so')
    }
    if (phase === 'available') {
      assert.match(rendered, /发现新版本 v0\.2\.2-rc\.1/, 'the native target version must be shown')
    }
    const primary = findBy(view.tree(), (node) => node.props?.['data-kind'] === 'primary')
    for (const button of primary) {
      assert.equal(button.props.disabled, phase === 'downloading' || phase === 'installing', `phase ${phase} button state`)
    }
  }

  const failures = [
    { kind: 'feed-unreachable', message: 'feed responded 404' },
    { kind: 'feed-timeout', message: 'no answer' },
    { kind: 'manifest-invalid', message: 'no version' },
    { kind: 'version-unknown', message: 'unknown build' },
    { kind: 'feed-unconfigured', message: 'no url' },
  ]
  for (const error of failures) {
    const payload = { ...AVAILABLE, ok: false, latest: null, updateAvailable: false, error }
    const loaded = await loadClient({ nativeBridge: nativeBridge({ open: 0 }), payload, fetchUrls: { urls: [], opened: [] } })
    const view = mountPage(loaded, { t: loaded.t })
    view.runEffects()
    await new Promise((resolve) => setTimeout(resolve, 0))
    view.render()
    const text = collectText(view.tree()).join(' | ')
    assert.match(text, /检查更新失败|更新源/, `${error.kind} produced no failure copy`)
    assert.equal(findBy(view.tree(), (node) => node.props?.['data-kind'] === 'primary').length, 0, `${error.kind} must not offer a primary action`)
  }
})

await check('client: a bridge without subscribe degrades to the download path instead of throwing', async () => {
  const partial = { updates: { status: async () => ({ phase: 'idle' }), open: async () => {} } }
  const fetchUrls = { urls: [], opened: [] }
  const loaded = await loadClient({ nativeBridge: partial, payload: AVAILABLE, fetchUrls })
  const view = mountPage(loaded, { t: loaded.t })
  assert.doesNotThrow(() => view.runEffects())
  await new Promise((resolve) => setTimeout(resolve, 0))
  view.render()
  const primary = findBy(view.tree(), (node) => node.props?.['data-kind'] === 'primary')
  assert.equal(collectText(primary[0]).join(''), '下载安装包')
})

await check('client: outside the Desktop app it says so and offers a download instead', async () => {
  const fetchUrls = { urls: [], opened: [] }
  const loaded = await loadClient({ nativeBridge: undefined, payload: AVAILABLE, fetchUrls })
  const view = mountPage(loaded, { t: loaded.t })
  view.runEffects()
  await new Promise((resolve) => setTimeout(resolve, 0))
  view.render()
  const text = collectText(view.tree()).join(' | ')
  assert.match(text, /不在桌面应用内/)
  const primary = findBy(view.tree(), (node) => node.props?.['data-kind'] === 'primary')
  assert.equal(collectText(primary[0]).join(''), '下载安装包')
  primary[0].props.onClick()
  assert.deepEqual(fetchUrls.opened, ['https://download.deepseek.com/x.zip'])
})

// --------------------------------------------- 5. robustness regressions

await check('host: status never rejects when the version probe throws', async () => {
  const host = hostModule.createHost({ feedUrl: 'http://127.0.0.1:9/feeds/' }, {
    readInstalledVersion: async () => {
      throw new Error('version reader blew up')
    },
  })
  const status = await host.status({ refresh: true })
  assert.equal(status.ok, false)
  assert.equal(status.error.kind, 'internal')
  assert.match(status.error.message, /version reader blew up/)
  assert.equal(status.updateAvailable, false)

  const handler = hostModule.createRouteHandler({ get: () => ({ requestRejection: () => undefined }) }, host)
  const server = createServer((req, res) => { handler(req, res).catch(() => res.destroy()) })
  const port = await listen(server)
  try {
    const response = await fetch(`http://127.0.0.1:${port}${hostModule.__internals.ROUTE_PREFIX}/status?refresh=1`)
    assert.equal(response.status, 200, 'a throwing probe must not become a 500')
    assert.equal((await response.json()).error.kind, 'internal')
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

await check('host: an internal probe error is not cached, so the next status retries', async () => {
  let reads = 0
  const host = hostModule.createHost({ feedUrl: 'http://127.0.0.1:9/feeds/', cacheSeconds: 3600 }, {
    readInstalledVersion: async () => {
      reads += 1
      if (reads === 1) throw new Error('flaky version reader')
      return '0.2.1-rc.4'
    },
    fetchText: async () => 'version: 0.3.0\nfiles:\n  - url: a.zip\n',
  })
  const first = await host.status()
  assert.equal(first.ok, false)
  assert.equal(first.error.kind, 'internal')

  // Before the fix this second call was served from the 3600s cache: the
  // internal failure was stored like a real feed answer.
  const second = await host.status()
  assert.equal(reads, 2, 'the internal error was cached: status never re-probed')
  assert.equal(second.ok, true)
  assert.equal(second.latest.version, '0.3.0')
})

await check('route: a malformed request URL answers 400 instead of rejecting', async () => {
  const host = hostModule.createHost({ feedUrl: 'http://127.0.0.1:9/feeds/' }, {
    readInstalledVersion: async () => '0.2.1-rc.4',
  })
  const handler = hostModule.createRouteHandler({ get: () => ({ requestRejection: () => undefined }) }, host)
  const written = []
  const res = {
    writeHead(status, headers) { written.push({ status, headers }) },
    end(body) { written.push({ body }) },
  }
  // `new URL('http://[::1', ...)` throws: the old code did this outside its try
  // block, so the handler rejected and the carrier had no response to send.
  await handler({ url: 'http://[::1', method: 'GET', headers: {} }, res)
  assert.equal(written[0].status, 400)
  const payload = JSON.parse(written[1].body)
  assert.equal(payload.ok, false)
  assert.equal(payload.error.kind, 'invalid-request')
})

// ------------------------------------------------ 6. source build update lane

function waitFor(predicate, timeoutMs = 4000) {
  return new Promise((resolvePromise, rejectPromise) => {
    const started = Date.now()
    const tick = async () => {
      let value
      try { value = await predicate() } catch (error) { rejectPromise(error); return }
      if (value) { resolvePromise(value); return }
      if (Date.now() - started >= timeoutMs) { rejectPromise(new Error('timed out waiting for condition')); return }
      setTimeout(tick, 10)
    }
    tick()
  })
}

function plistFor(version) {
  return '<plist><dict><key>CFBundleShortVersionString</key><string>' + version + '</string></dict></plist>'
}

async function makeFakeInstalledApp(root, version) {
  const app = join(root, 'Installed', 'DeepSeek Harness.app')
  await mkdir(join(app, 'Contents'), { recursive: true })
  await writeFile(join(app, 'Contents', 'Info.plist'), plistFor(version))
  return app
}

function makeFakeRunner(state) {
  const emit = (lines, stream, onLine) => {
    if (!Array.isArray(lines) || typeof onLine !== 'function') return
    for (const line of lines) onLine(line, stream)
  }
  const blockUntilAbort = (signal) => new Promise((_resolvePromise, rejectPromise) => {
    const fail = () => { const error = new Error('cancelled'); error.code = 'cancelled'; rejectPromise(error) }
    if (signal?.aborted) fail()
    else signal?.addEventListener('abort', fail, { once: true })
  })
  return async ({ file, args, env, signal, onLine }) => {
    state.calls.push({ file, args: [...args], env })
    if (file === 'git' && args[0] === 'clone') {
      if (state.gitFail) return { code: 1, stdout: '', stderr: 'fatal: simulated clone failure' }
      emit(state.gitProgress, 'stderr', onLine)
      if (state.blockGit) return await blockUntilAbort(signal)
      const dest = args[args.length - 1]
      const version = state.version
      const target = join(dest, 'apps', 'desktop', '.desktop-build', 'targets', 'mac-' + state.arch, 'unsigned-artifacts')
      const appDir = join(target, sourceModule.__internals.unsignedAppFolder(state.arch), 'DeepSeek Harness.app')
      await mkdir(join(appDir, 'Contents', 'Resources', 'runtime', 'cli', 'bin'), { recursive: true })
      await writeFile(join(dest, 'package.json'), JSON.stringify({ name: 'dsh', engines: { node: '^24.22.3 || >=26.13.1' } }))
      await writeFile(join(appDir, 'Contents', 'Info.plist'), plistFor(version))
      await writeFile(join(appDir, 'Contents', 'Resources', 'runtime', 'cli', 'bin', 'dsh'), '#!/bin/sh\necho ' + version + '\n', { mode: 0o755 })
      await writeFile(join(target, 'deepseek-harness-' + version + '-mac-' + state.arch + '-unsigned.dmg'), 'fake dmg')
      return { code: 0, stdout: '', stderr: '' }
    }
    if (file === 'codesign') return { code: state.codesignFail ? 1 : 0, stdout: '', stderr: state.codesignFail ? 'simulated codesign failure' : '' }
    if (args[0] === 'install' || args[1] === 'install') {
      state.installEnv = env
      emit(state.installProgress, 'stdout', onLine)
      if (state.blockInstall) return await blockUntilAbort(signal)
      return { code: 0, stdout: '', stderr: '' }
    }
    const runIndex = args.indexOf('run')
    const packageScript = args.find((arg) => typeof arg === 'string' && arg.startsWith('package:desktop:'))
    if (runIndex >= 0 && packageScript !== undefined) {
      state.packageEnv = env
      state.packageScript = packageScript
      emit(state.packageOutput, 'stdout', onLine)
      if (state.blockPackage) {
        return await blockUntilAbort(signal)
      }
      return { code: state.packageFail ? 1 : 0, stdout: '', stderr: state.packageFail ? 'simulated package failure' : '' }
    }
    if (args[0] === '--version') {
      return { code: 0, stdout: 'dsh ' + state.version + '\n', stderr: '' }
    }
    return { code: 0, stdout: '', stderr: '' }
  }
}

await check('source: semver helpers, tag validation and node engine range', () => {
  const internals = sourceModule.__internals
  assert.deepEqual(internals.normalizeRequestedTag('0.4.0-alpha.1'), { tag: 'dsh-v0.4.0-alpha.1', version: '0.4.0-alpha.1' })
  assert.deepEqual(internals.normalizeRequestedTag('v0.4.0-alpha.1'), { tag: 'dsh-v0.4.0-alpha.1', version: '0.4.0-alpha.1' })
  assert.deepEqual(internals.normalizeRequestedTag('dsh-v0.4.0-alpha.1'), { tag: 'dsh-v0.4.0-alpha.1', version: '0.4.0-alpha.1' })
  for (const bad of ['', '   ', 'dsh-v../evil', 'dsh-v0.4.0 alpha', 'dsh-vnope', 'main', 'dsh-v0.4.0;rm -rf /', 'v0.4.0\n']) {
    assert.equal(internals.normalizeRequestedTag(bad), null, 'must reject tag ' + JSON.stringify(bad))
  }
  const range = '^24.22.3 || >=26.13.1'
  assert.equal(internals.satisfiesNodeRange('24.22.3', range), true)
  assert.equal(internals.satisfiesNodeRange('24.13.0', range), false)
  assert.equal(internals.satisfiesNodeRange('26.15.1', range), true)
  assert.equal(internals.satisfiesNodeRange('26.13.1', range), true)
  assert.equal(internals.satisfiesNodeRange('25.0.0', range), false)
  assert.equal(internals.satisfiesNodeRange('1.9.0', '^1.2.3'), true)
  assert.equal(internals.satisfiesNodeRange('2.0.0', '^1.2.3'), false)
  assert.equal(internals.satisfiesNodeRange('1.2.9', '~1.2.3'), true)
  assert.equal(internals.satisfiesNodeRange('1.3.0', '~1.2.3'), false)
  assert.equal(internals.satisfiesNodeRange('22.14.0', '>=22.15'), false)
  assert.equal(internals.satisfiesNodeRange('22.15.0', '>=22.15'), true)

  const releases = internals.parseGitHubReleases([
    { tag_name: 'dsh-v0.3.0', draft: false, prerelease: false, published_at: '2026-12-20T00:00:00Z' },
    { tag_name: 'dsh-v0.4.0-alpha.1', draft: false, prerelease: true, published_at: '2026-12-01T00:00:00Z' },
    { tag_name: 'dsh-v9.9.9', draft: true, prerelease: false },
    { tag_name: 'not-a-release', draft: false, prerelease: false },
    { tag_name: 'dsh-vnot-semver', draft: false, prerelease: false },
  ])
  assert.equal(releases.length, 2)
  assert.equal(internals.selectLatestRelease([...releases].reverse()).tag, 'dsh-v0.4.0-alpha.1', 'semver, not publish order, selects latest')
  assert.equal(internals.selectLatestRelease(releases.map((item) => ({ ...item, version: '0.4.0-rc.1', tag: 'dsh-v0.4.0-rc.1' })).concat([{ tag: 'dsh-v0.4.0', version: '0.4.0' }])).version, '0.4.0')
  assert.throws(() => internals.parseGitHubReleases({}), TypeError)
})

await check('source: unsigned artifact app directories match upstream Desktop layout', () => {
  const internals = sourceModule.__internals
  assert.equal(internals.unsignedAppFolder('arm64'), 'mac-arm64')
  assert.equal(internals.unsignedAppFolder('x64'), 'mac')
})

await check('source: GitHub token is sent only to the API authorization header', async () => {
  const work = await mkdtemp(join(tmpdir(), 'dsh-update-token-'))
  let seen = null
  try {
    const updater = sourceModule.createSourceUpdater({ workDir: work, platform: 'darwin', arch: 'arm64' }, {
      env: { ...process.env, GITHUB_TOKEN: 'ghp_topsecret', GH_TOKEN: 'gh_altsecret' },
      readInstalledVersion: async () => '0.3.0',
      fetchImpl: async (url, init) => {
        seen = { url, headers: init.headers }
        return { ok: true, status: 200, json: async () => [{ tag_name: 'dsh-v0.4.0-alpha.1', draft: false, prerelease: true }] }
      },
    })
    const status = await updater.status({ refresh: true })
    assert.equal(status.ok, true)
    assert.equal(seen.headers.authorization, 'Bearer ghp_topsecret')
    assert.equal(seen.url, 'https://api.github.com/repos/deepseek-ai/deepseek-harness/releases?per_page=100')
  } finally {
    await rm(work, { recursive: true, force: true })
  }
})

await check('source: config normalization and iCloud work directory guard', async () => {
  const home = await mkdtemp(join(tmpdir(), 'dsh-update-home-'))
  try {
    const defaults = sourceModule.normalizeSourceConfig({}, { home })
    assert.equal(defaults.repository, 'deepseek-ai/deepseek-harness')
    assert.equal(defaults.workDir, join(home, '.dsh', 'updater'))
    assert.equal(defaults.enabled, true)
    assert.equal(sourceModule.__internals.isICloudWorkDir(join(home, 'Documents', 'x'), home), true)
    assert.equal(sourceModule.__internals.isICloudWorkDir(join(home, 'Desktop', 'x'), home), true)
    assert.equal(sourceModule.__internals.isICloudWorkDir(join(home, 'Library', 'Mobile Documents', 'x'), home), true)
    assert.equal(sourceModule.__internals.isICloudWorkDir(join(home, '.dsh', 'updater'), home), false)

    const updater = sourceModule.createSourceUpdater({
      workDir: join(home, 'Documents', 'dsh-work'),
      platform: 'darwin',
      arch: 'arm64',
    }, {
      home,
      readInstalledVersion: async () => '0.3.0',
      fetchReleases: async () => [],
    })
    const refused = await updater.start({ tag: 'dsh-v0.4.0-alpha.1' })
    assert.equal(refused.ok, false)
    assert.equal(refused.error.kind, 'unsafe-workdir')
    const allowed = sourceModule.createSourceUpdater({
      workDir: join(home, 'Documents', 'dsh-work'),
      allowICloudWorkDir: true,
      platform: 'linux',
    }, { home, readInstalledVersion: async () => '0.3.0', fetchReleases: async () => [] })
    const unsupported = await allowed.start({ tag: 'dsh-v0.4.0-alpha.1' })
    assert.equal(unsupported.ok, false)
    assert.equal(unsupported.error.kind, 'unsupported-platform')
  } finally {
    await rm(home, { recursive: true, force: true })
  }
})

await check('source: status picks highest prerelease, caches, refreshes and reports errors', async () => {
  const work = await mkdtemp(join(tmpdir(), 'dsh-update-source-'))
  let calls = 0
  let fail = false
  let current = '0.3.0'
  const releases = [
    { tag_name: 'dsh-v0.4.0-alpha.1', draft: false, prerelease: true, published_at: '2026-12-23T13:50:08Z' },
    { tag_name: 'dsh-v0.3.0-rc.5', draft: false, prerelease: true, published_at: '2026-12-23T08:32:45Z' },
    { tag_name: 'dsh-v0.2.1', draft: false, prerelease: false, published_at: '2026-11-01T00:00:00Z' },
  ]
  try {
    const updater = sourceModule.createSourceUpdater({ workDir: work, platform: 'darwin', arch: 'arm64', cacheSeconds: 3600 }, {
      readInstalledVersion: async () => current,
      fetchReleases: async () => {
        calls += 1
        if (fail) throw new Error('rate limited')
        return releases
      },
    })
    const first = await updater.status({ refresh: true })
    assert.equal(first.kind, 'source')
    assert.equal(first.ok, true)
    assert.equal(first.currentVersion, '0.3.0')
    assert.equal(first.latest.tag, 'dsh-v0.4.0-alpha.1')
    assert.equal(first.updateAvailable, true)
    assert.equal(first.source.repository, 'deepseek-ai/deepseek-harness')
    assert.equal(first.canStart, true)
    assert.equal(calls, 1)

    current = '0.4.0-alpha.1'
    const same = await updater.status()
    assert.equal(calls, 1, 'status should use the releases cache')
    assert.equal(same.updateAvailable, false)
    assert.equal(same.latest.version, '0.4.0-alpha.1')
    assert.equal(same.canStart, false)

    fail = true
    const errorStatus = await updater.status({ refresh: true })
    assert.equal(calls, 2)
    assert.equal(errorStatus.ok, false)
    assert.equal(errorStatus.error.kind, 'release-unreachable')
    assert.match(errorStatus.error.message, /rate limited/)
    fail = false
    const recovered = await updater.status()
    assert.equal(recovered.ok, true, 'release errors must not be cached')
    assert.equal(calls, 3)
  } finally {
    await rm(work, { recursive: true, force: true })
  }
})

await check('source: fake pipeline clones, installs, packages, verifies and logs', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-update-build-'))
  const work = join(root, 'work')
  const state = {
    version: '0.4.0-alpha.1',
    arch: 'arm64',
    calls: [],
    gitFail: false,
    packageFail: false,
    codesignFail: false,
    blockPackage: false,
  }
  try {
    const installedApp = await makeFakeInstalledApp(root, '0.3.0')
    const updater = sourceModule.createSourceUpdater({ workDir: work, platform: 'darwin', arch: 'arm64', installWaitSeconds: 120 }, {
      env: { ...process.env, GITHUB_TOKEN: 'ghp_testsecret', GH_TOKEN: 'gh_altsecret' },
      readInstalledVersion: async () => '0.3.0',
      fetchReleases: async () => [{ tag_name: 'dsh-v0.4.0-alpha.1', draft: false, prerelease: true }],
      installedAppPath: installedApp,
      resolveRuntime: async (context) => {
        state.runtimeContext = context
        return { nodePath: '/fake/node', nodeVersion: '26.15.1', pnpmPath: '/fake/pnpm.mjs', pnpmKind: 'script' }
      },
      resolveIncludePath: async () => '/fake/sdk/usr/include/c++/v1',
      runCommand: makeFakeRunner(state),
      spawnInstaller: async () => ({ pid: null }),
    })
    const started = await updater.start({})
    assert.equal(started.ok, true)
    assert.equal(started.job.status, 'running')
    assert.equal(started.job.tag, 'dsh-v0.4.0-alpha.1')
    const done = await waitFor(async () => {
      const snapshot = await updater.getJobForTest()
      if (snapshot && snapshot.status !== 'running') return snapshot
      return null
    })
    assert.equal(done.status, 'succeeded', JSON.stringify(done.error))
    assert.equal(done.error, null)
    assert.equal(done.result.version, '0.4.0-alpha.1')
    assert.deepEqual(done.stages.map((stage) => stage.status), ['done', 'done', 'done', 'done', 'done', 'done'])
    assert.equal(done.stage, 'verify')
    const buildDir = dirname(done.logFile)
    const log = await readFile(done.logFile, 'utf8')
    assert.match(log, /stage started/)
    assert.match(log, /codesign verified/)
    assert.match(log, /build completed/)
    assert.match(log, /node 26\.15\.1/)
    assert.ok(state.packageEnv.CPLUS_INCLUDE_PATH === '/fake/sdk/usr/include/c++/v1')
    assert.ok(state.packageEnv.PATH.startsWith(join(buildDir, 'bin') + ':'))
    assert.equal(state.packageScript, 'package:desktop:mac:arm64:unsigned')
    assert.equal(state.installEnv.PATH.startsWith(join(buildDir, 'bin') + ':'), true)
    assert.equal(state.runtimeContext.appBundle, installedApp)
    assert.equal(state.runtimeContext.range, '^24.22.3 || >=26.13.1', 'engines.node must be read from the cloned source')
    assert.equal(done.result.appPath.endsWith('/mac-arm64/DeepSeek Harness.app'), true)
    const clone = state.calls.find((call) => call.file === 'git')
    assert.ok(clone.args.includes('--depth'))
    assert.ok(clone.args.includes('--progress'), 'git clone must emit progress lines')
    assert.ok(clone.args.includes('dsh-v0.4.0-alpha.1'))
    assert.equal(clone.env.GIT_TERMINAL_PROMPT, '0')
    assert.equal(clone.env.GITHUB_TOKEN, undefined)
    assert.equal(clone.env.GH_TOKEN, undefined)
    assert.equal(state.installEnv.GITHUB_TOKEN, undefined)
    assert.equal(state.installEnv.GH_TOKEN, undefined)
    assert.equal(state.packageEnv.GITHUB_TOKEN, undefined)
    assert.equal(state.packageEnv.GH_TOKEN, undefined)
    const shim = await readFile(join(buildDir, 'bin', 'node'), 'utf8')
    assert.match(shim, /\/fake\/node/)

    // Scheduling install: explicit confirm, artifact verification and a safe bash script.
    const noConfirm = await updater.install({ jobId: done.id })
    assert.equal(noConfirm.ok, false)
    assert.equal(noConfirm.error.kind, 'invalid-request')
    const scheduled = await updater.install({ jobId: done.id, confirm: true })
    assert.equal(scheduled.ok, true, JSON.stringify(scheduled.error))
    assert.equal(scheduled.installer.jobId, done.id)
    assert.equal(scheduled.installer.version, '0.4.0-alpha.1')
    assert.match(scheduled.installer.backupPath, /\.bak-0\.3\.0-/)
    const script = await readFile(scheduled.installer.scriptPath, 'utf8')
    assert.match(script, /pgrep -f/)
    assert.match(script, /codesign --verify --deep --strict/)
    assert.match(script, /PlistBuddy/)
    assert.match(script, /open "\$INSTALLED"/)
    const syntax = spawnSync('/bin/bash', ['-n', scheduled.installer.scriptPath], { encoding: 'utf8' })
    assert.equal(syntax.status, 0, syntax.stderr)
    const statusAfter = await updater.status()
    assert.equal(statusAfter.installer.jobId, done.id)
    assert.equal(statusAfter.canInstall, false)
    const pendingStart = await updater.start({ force: true })
    assert.equal(pendingStart.error.kind, 'install-pending')
    const cancelledInstall = updater.cancelInstall()
    assert.equal(cancelledInstall.ok, true)
    assert.equal((await updater.status()).installer, null)
    assert.equal(updater.cancelInstall().error.kind, 'no-pending-install')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

await check('source: failures, busy guard and cancellation are structured', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-update-fail-'))
  try {
    const failingState = { version: '0.4.0-alpha.1', arch: 'arm64', calls: [], gitFail: true, packageFail: false, codesignFail: false, blockPackage: false }
    const failing = sourceModule.createSourceUpdater({ workDir: join(root, 'work1'), platform: 'darwin', arch: 'arm64' }, {
      readInstalledVersion: async () => '0.3.0',
      fetchReleases: async () => [{ tag_name: 'dsh-v0.4.0-alpha.1', draft: false, prerelease: true }],
      resolveRuntime: async () => ({ nodePath: '/fake/node', nodeVersion: '26.15.1', pnpmPath: '/fake/pnpm.mjs' }),
      resolveIncludePath: async () => '/fake/include',
      runCommand: makeFakeRunner(failingState),
    })
    assert.equal((await failing.start({})).ok, true)
    const failedJob = await waitFor(async () => {
      const snapshot = await failing.getJobForTest()
      return snapshot && snapshot.status !== 'running' ? snapshot : null
    })
    assert.equal(failedJob.status, 'failed')
    assert.equal(failedJob.error.stage, 'fetch')
    assert.match(failedJob.error.message, /simulated clone failure/)
    assert.equal(failedJob.stages.find((stage) => stage.id === 'fetch').status, 'failed')

    const current = sourceModule.createSourceUpdater({ workDir: join(root, 'work2'), platform: 'darwin', arch: 'arm64' }, {
      readInstalledVersion: async () => '0.4.0-alpha.1',
      fetchReleases: async () => [{ tag_name: 'dsh-v0.4.0-alpha.1', draft: false, prerelease: true }],
    })
    const currentResult = await current.start({})
    assert.equal(currentResult.error.kind, 'already-current')
    assert.equal((await current.start({ tag: 'dsh-v../bad' })).error.kind, 'invalid-tag')
    assert.equal(current.cancel().error.kind, 'no-running-build')

    const blockingState = { version: '0.4.0-alpha.1', arch: 'arm64', calls: [], gitFail: false, packageFail: false, codesignFail: false, blockPackage: true }
    const blocking = sourceModule.createSourceUpdater({ workDir: join(root, 'work3'), platform: 'darwin', arch: 'arm64' }, {
      readInstalledVersion: async () => '0.3.0',
      fetchReleases: async () => [{ tag_name: 'dsh-v0.4.0-alpha.1', draft: false, prerelease: true }],
      resolveRuntime: async () => ({ nodePath: '/fake/node', nodeVersion: '26.15.1', pnpmPath: '/fake/pnpm.mjs' }),
      resolveIncludePath: async () => '/fake/include',
      runCommand: makeFakeRunner(blockingState),
    })
    assert.equal((await blocking.start({})).ok, true)
    await waitFor(async () => {
      const snapshot = await blocking.getJobForTest()
      return snapshot && snapshot.status === 'running' && snapshot.stage === 'package'
    })
    const busy = await blocking.start({ force: true })
    assert.equal(busy.error.kind, 'source-busy')
    const cancelled = blocking.cancel()
    assert.equal(cancelled.ok, true)
    const cancelledJob = await waitFor(async () => {
      const snapshot = await blocking.getJobForTest()
      return snapshot && snapshot.status !== 'running' ? snapshot : null
    })
    assert.equal(cancelledJob.status, 'cancelled')
    assert.equal(cancelledJob.stages.find((stage) => stage.id === 'package').status, 'cancelled')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

await check('source: default runtime resolution probes explicit node and pnpm paths', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-update-runtime-'))
  try {
    const fakeNode = join(root, 'node')
    const fakePnpm = join(root, 'pnpm.mjs')
    await writeFile(fakeNode, '#!/bin/sh\nif [ "$1" = "--version" ]; then echo v26.15.1; else exit 0; fi\n', { mode: 0o755 })
    await writeFile(fakePnpm, '// fake pnpm entry\n')
    const installedApp = await makeFakeInstalledApp(root, '0.3.0')
    const state = { version: '0.4.0-alpha.1', arch: 'arm64', calls: [], gitFail: false, packageFail: false, codesignFail: false, blockPackage: false }
    const updater = sourceModule.createSourceUpdater({
      workDir: join(root, 'work'),
      platform: 'darwin',
      arch: 'arm64',
      nodePath: fakeNode,
      pnpmPath: fakePnpm,
    }, {
      readInstalledVersion: async () => '0.3.0',
      fetchReleases: async () => [{ tag_name: 'dsh-v0.4.0-alpha.1', draft: false, prerelease: true }],
      installedAppPath: installedApp,
      resolveIncludePath: async () => '/fake/include',
      runCommand: makeFakeRunner(state),
    })
    assert.equal((await updater.start({})).ok, true)
    const done = await waitFor(async () => {
      const snapshot = await updater.getJobForTest()
      return snapshot && snapshot.status !== 'running' ? snapshot : null
    })
    assert.equal(done.status, 'succeeded', JSON.stringify(done.error))
    const log = await readFile(done.logFile, 'utf8')
    assert.match(log, /node 26\.15\.1 at /)
    assert.ok(log.includes(fakePnpm), 'log must record the resolved pnpm path')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

await check('source: progress parsers understand git and pnpm output', () => {
  const internals = sourceModule.__internals
  assert.deepEqual(
    internals.parseGitProgressLine('Receiving objects:  42% (420/1000), 12.50 MiB | 3.25 MiB/s'),
    {
      phase: 'receiving',
      percent: 42,
      objects: { received: 420, total: 1000 },
      bytes: '12.50 MiB',
      speed: '3.25 MiB/s',
    },
  )
  assert.deepEqual(
    internals.parseGitProgressLine('Receiving objects: 100% (1000/1000), 40.00 MiB | 5.00 MiB/s, done.'),
    {
      phase: 'receiving',
      percent: 100,
      objects: { received: 1000, total: 1000 },
      bytes: '40.00 MiB',
      speed: '5.00 MiB/s',
    },
  )
  assert.deepEqual(
    internals.parseGitProgressLine('Resolving deltas:  70% (700/1000)'),
    { phase: 'resolving', percent: 100, phasePercent: 70, deltas: { done: 700, total: 1000 } },
  )
  assert.deepEqual(
    internals.parsePnpmProgressLine('Progress: resolved 879, reused 500, downloaded 200, added 0'),
    {
      phase: 'downloading',
      percent: null,
      packages: { resolved: 879, reused: 500, downloaded: 200, added: 0 },
    },
  )
  assert.deepEqual(
    internals.parsePnpmProgressLine('Progress: resolved 900, reused 500, downloaded 250, added 10'),
    {
      phase: 'linking',
      percent: null,
      packages: { resolved: 900, reused: 500, downloaded: 250, added: 10 },
    },
  )
  assert.deepEqual(internals.parsePnpmProgressLine('Packages: +879'), { phase: 'resolving', percent: null, totalPackages: 879 })
  assert.equal(internals.parseGitProgressLine('fatal: repository not found'), null)
  assert.equal(internals.parsePnpmProgressLine('Lockfile is up to date'), null)
})

await check('source: job exposes git download progress and live stage timing', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-update-progress-'))
  try {
    const installedApp = await makeFakeInstalledApp(root, '0.3.0')
    const state = {
      version: '0.4.0-alpha.1',
      arch: 'arm64',
      calls: [],
      gitFail: false,
      packageFail: false,
      codesignFail: false,
      blockGit: true,
      gitProgress: ['Receiving objects:  42% (420/1000), 12.50 MiB | 3.25 MiB/s'],
    }
    const updater = sourceModule.createSourceUpdater({ workDir: join(root, 'work'), platform: 'darwin', arch: 'arm64' }, {
      readInstalledVersion: async () => '0.3.0',
      fetchReleases: async () => [{ tag_name: 'dsh-v0.4.0-alpha.1', draft: false, prerelease: true }],
      installedAppPath: installedApp,
      runCommand: makeFakeRunner(state),
    })
    try {
      assert.equal((await updater.start({})).ok, true)
      const snapshot = await waitFor(async () => {
        const candidate = await updater.getJobForTest()
        return candidate && candidate.status === 'running' && candidate.progress?.percent === 42 ? candidate : null
      })
      assert.equal(snapshot.stage, 'fetch')
      assert.equal(snapshot.progress.stage, 'fetch')
      assert.equal(snapshot.progress.phase, 'receiving')
      assert.deepEqual(snapshot.progress.objects, { received: 420, total: 1000 })
      assert.equal(snapshot.progress.bytes, '12.50 MiB')
      assert.equal(snapshot.progress.speed, '3.25 MiB/s')
      assert.equal(typeof snapshot.progress.updatedAt, 'number')
      const fetchStage = snapshot.stages.find((stage) => stage.id === 'fetch')
      assert.equal(fetchStage.status, 'running')
      assert.equal(typeof fetchStage.startedAt, 'string')
      assert.equal(typeof snapshot.stageStartedAt, 'string')
      assert.ok(snapshot.elapsedMs >= snapshot.stageElapsedMs)
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 30))
      const later = await updater.getJobForTest()
      assert.ok(later.stageElapsedMs >= 10, 'stageElapsedMs must advance while a stage is running')
      assert.ok(later.stages.find((stage) => stage.id === 'prepare').elapsedMs >= 0)
      assert.equal(updater.cancel().ok, true)
      const cancelled = await waitFor(async () => {
        const candidate = await updater.getJobForTest()
        return candidate && candidate.status !== 'running' ? candidate : null
      })
      assert.equal(cancelled.status, 'cancelled')
      assert.equal(cancelled.stages.find((stage) => stage.id === 'fetch').status, 'cancelled')
    } finally {
      updater.cancel()
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

await check('source: job exposes pnpm install progress, compile activity and timings', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-update-compile-'))
  try {
    const installedApp = await makeFakeInstalledApp(root, '0.3.0')
    const installState = {
      version: '0.4.0-alpha.1',
      arch: 'arm64',
      calls: [],
      gitFail: false,
      packageFail: false,
      codesignFail: false,
      blockInstall: true,
      installProgress: [
        'Packages: +879',
        'Progress: resolved 879, reused 500, downloaded 200, added 0',
        'Progress: resolved 900, reused 500, downloaded 250, added 10',
      ],
    }
    const installUpdater = sourceModule.createSourceUpdater({ workDir: join(root, 'work-install'), platform: 'darwin', arch: 'arm64' }, {
      readInstalledVersion: async () => '0.3.0',
      fetchReleases: async () => [{ tag_name: 'dsh-v0.4.0-alpha.1', draft: false, prerelease: true }],
      installedAppPath: installedApp,
      resolveRuntime: async () => ({ nodePath: '/fake/node', nodeVersion: '26.15.1', pnpmPath: '/fake/pnpm.mjs', pnpmKind: 'script' }),
      runCommand: makeFakeRunner(installState),
    })
    try {
      assert.equal((await installUpdater.start({})).ok, true)
      const installing = await waitFor(async () => {
        const candidate = await installUpdater.getJobForTest()
        return candidate && candidate.status === 'running' && candidate.progress?.packages?.added === 10 ? candidate : null
      })
      assert.equal(installing.stage, 'install')
      assert.equal(installing.progress.phase, 'linking')
      assert.deepEqual(installing.progress.packages, { resolved: 900, reused: 500, downloaded: 250, added: 10 })
      assert.equal(installing.progress.totalPackages, 879)
      assert.equal(installing.stages.find((stage) => stage.id === 'install').status, 'running')
      assert.equal(typeof installing.stages.find((stage) => stage.id === 'fetch').elapsedMs, 'number')
      installUpdater.cancel()
      await waitFor(async () => {
        const candidate = await installUpdater.getJobForTest()
        return candidate && candidate.status !== 'running' ? candidate : null
      })
    } finally {
      installUpdater.cancel()
    }

    const packageState = {
      version: '0.4.0-alpha.1',
      arch: 'arm64',
      calls: [],
      gitFail: false,
      packageFail: false,
      codesignFail: false,
      blockPackage: true,
      packageOutput: ['building desktop shell', 'gates passed'],
    }
    const packageUpdater = sourceModule.createSourceUpdater({ workDir: join(root, 'work-package'), platform: 'darwin', arch: 'arm64' }, {
      readInstalledVersion: async () => '0.3.0',
      fetchReleases: async () => [{ tag_name: 'dsh-v0.4.0-alpha.1', draft: false, prerelease: true }],
      installedAppPath: installedApp,
      resolveRuntime: async () => ({ nodePath: '/fake/node', nodeVersion: '26.15.1', pnpmPath: '/fake/pnpm.mjs', pnpmKind: 'script' }),
      resolveIncludePath: async () => '/fake/include',
      runCommand: makeFakeRunner(packageState),
    })
    try {
      assert.equal((await packageUpdater.start({})).ok, true)
      const packaging = await waitFor(async () => {
        const candidate = await packageUpdater.getJobForTest()
        return candidate && candidate.status === 'running' && candidate.stage === 'package' && candidate.progress?.lines === 2 ? candidate : null
      })
      assert.equal(packaging.progress.phase, 'compiling')
      assert.equal(packaging.activity, 'gates passed')
      assert.equal(typeof packaging.stageStartedAt, 'string')
      assert.equal(packaging.stages.find((stage) => stage.id === 'package').status, 'running')
      assert.equal(typeof packaging.logFile, 'string')
    } finally {
      packageUpdater.cancel()
      await waitFor(async () => {
        const candidate = await packageUpdater.getJobForTest()
        return candidate && candidate.status !== 'running' ? candidate : null
      })
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

await check('source: installer script quotes hostile paths and passes bash -n', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-update-script-'))
  try {
    const weirdInstalled = join(root, "Weird App's Dir $(touch /tmp/dsh-pwned)", 'DeepSeek Harness.app')
    const scriptPath = join(root, 'install.sh')
    const script = sourceModule.buildInstallerScript({
      installedApp: weirdInstalled,
      builtApp: join(root, 'built', 'DeepSeek Harness.app'),
      backupPath: join(root, 'backup.app'),
      stagedPath: join(root, 'staged.app'),
      expectedVersion: '0.4.0-alpha.1',
      installWaitSeconds: 600,
      logPath: join(root, 'install.log'),
    })
    await writeFile(scriptPath, script, { mode: 0o755 })
    const syntax = spawnSync('/bin/bash', ['-n', scriptPath], { encoding: 'utf8' })
    assert.equal(syntax.status, 0, syntax.stderr)
    assert.ok(script.includes("Weird App'\\''s Dir $(touch /tmp/dsh-pwned)/DeepSeek Harness.app'"))
    assert.match(script, /^INSTALLED='.*'$/m)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

await check('route: source endpoints authenticate, validate bodies and map errors', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-update-route-source-'))
  try {
    const host = hostModule.createHost({ feedUrl: 'http://127.0.0.1:9/feeds/' }, {
      readInstalledVersion: async () => '0.3.0',
      fetchText: async () => 'version: 0.3.0\nfiles:\n  - url: a.zip\n',
    })
    const updater = sourceModule.createSourceUpdater({ workDir: join(root, 'work'), platform: 'darwin', arch: 'arm64' }, {
      readInstalledVersion: async () => '0.3.0',
      fetchReleases: async () => [
        { tag_name: 'dsh-v0.4.0-alpha.1', draft: false, prerelease: true },
        { tag_name: 'dsh-v0.3.0', draft: false, prerelease: false },
      ],
    })
    const ctx = { get: () => ({ requestRejection: () => undefined }) }
    const handler = hostModule.createRouteHandler(ctx, host, undefined, updater)
    const server = createServer((req, res) => { handler(req, res).catch(() => res.destroy()) })
    const port = await listen(server)
    const base = 'http://127.0.0.1:' + port + hostModule.__internals.ROUTE_PREFIX
    const post = (path, rawBody) => fetch(base + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: rawBody,
    })
    try {
      const statusResponse = await fetch(base + '/source/status?refresh=1')
      assert.equal(statusResponse.status, 200)
      const status = await statusResponse.json()
      assert.equal(status.kind, 'source')
      assert.equal(status.latest.version, '0.4.0-alpha.1')
      assert.equal(status.updateAvailable, true)

      const invalidJson = await post('/source/install', '{bad json')
      assert.equal(invalidJson.status, 400)
      assert.equal((await invalidJson.json()).error.kind, 'invalid-request')

      const missingConfirm = await post('/source/install', '{}')
      assert.equal(missingConfirm.status, 400)
      assert.equal((await missingConfirm.json()).error.kind, 'invalid-request')

      const noJob = await post('/source/install', JSON.stringify({ confirm: true }))
      assert.equal(noJob.status, 404)
      assert.equal((await noJob.json()).error.kind, 'job-not-found')

      const noPending = await post('/source/install/cancel', '{}')
      assert.equal(noPending.status, 409)
      assert.equal((await noPending.json()).error.kind, 'no-pending-install')

      const badTag = await post('/source/start', JSON.stringify({ tag: 'dsh-v../evil' }))
      assert.equal(badTag.status, 400)
      assert.equal((await badTag.json()).error.kind, 'invalid-tag')

      const current = await post('/source/start', JSON.stringify({ tag: 'dsh-v0.3.0' }))
      assert.equal(current.status, 409)
      assert.equal((await current.json()).error.kind, 'already-current')

      const rejectingHandler = hostModule.createRouteHandler({ get: () => ({ requestRejection: () => 401 }) }, host, undefined, updater)
      const written = []
      const res = { writeHead(statusCode) { written.push(statusCode) }, end() {} }
      await rejectingHandler({ url: hostModule.__internals.ROUTE_PREFIX + '/source/status', method: 'GET', headers: {} }, res)
      assert.equal(written[0], 401)

      const unavailableHandler = hostModule.createRouteHandler(ctx, host)
      const written2 = []
      const res2 = {
        writeHead() {},
        end(body) { written2.push(JSON.parse(body)) },
      }
      await unavailableHandler({ url: hostModule.__internals.ROUTE_PREFIX + '/source/status', method: 'GET', headers: {} }, res2)
      assert.equal(written2[0].error.kind, 'source-unavailable')
    } finally {
      await new Promise((resolvePromise) => server.close(resolvePromise))
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

const SOURCE_BASE = {
  ok: true,
  kind: 'source',
  checkedAt: '2026-12-24T00:00:00.000Z',
  currentVersion: '0.3.0',
  latest: { tag: 'dsh-v0.4.0-alpha.1', version: '0.4.0-alpha.1', prerelease: true, publishedAt: null, htmlUrl: null, name: 'v0.4.0-alpha.1' },
  updateAvailable: true,
  error: null,
  source: {
    repository: 'deepseek-ai/deepseek-harness',
    workDir: '/Users/test/.dsh/updater',
    platform: 'darwin',
    arch: 'arm64',
    enabled: true,
  },
  job: null,
  installer: null,
  canStart: true,
  canInstall: false,
}

function sourceClientRouter(options = {}) {
  let sourcePayload = options.sourcePayload ?? SOURCE_BASE
  const actions = options.actions ?? {}
  const fetchUrls = { urls: [], opened: [], calls: [] }
  const payloadByUrl = (url, init) => {
    if (url.startsWith('/api/dsh-update-check/source/status')) return sourcePayload
    if (url === '/api/dsh-update-check/status' || url.startsWith('/api/dsh-update-check/status?')) return options.feedPayload ?? UP_TO_DATE
    if (url === '/api/dsh-update-check/version') return { ok: true, data: null }
    if (url.startsWith('/api/dsh-update-check/source/')) {
      const action = actions[url]
      if (typeof action === 'function') {
        const result = action({ url, init })
        if (result && result.sourcePayload) sourcePayload = result.sourcePayload
        return result && result.response ? result.response : result
      }
      if (action && action.sourcePayload) {
        const response = action.response ?? { ok: true }
        sourcePayload = action.sourcePayload
        return response
      }
      return action ?? { ok: true }
    }
    return {}
  }
  return { fetchUrls, payloadByUrl }
}

await check('source client: helper mapping is pure and old payload stays source-free', async () => {
  const loaded = await loadClient({ nativeBridge: nativeBridge({ open: 0 }), payload: UP_TO_DATE, fetchUrls: { urls: [], opened: [] } })
  const { describeSource, requestSourceStatus } = loaded.module.__test
  assert.equal(describeSource(null).title, null)
  assert.equal(describeSource({ installer: { version: '1.0.0' } }).title, 'sourceInstallPending')
  assert.equal(describeSource({ job: { status: 'running', version: '1.0.0', stage: 'fetch', elapsedMs: 1000 } }).title, 'sourceRunning')
  assert.equal(describeSource({ job: { status: 'failed', error: { message: 'boom' } } }).title, 'sourceBuildFailed')
  assert.equal(describeSource({ job: { status: 'failed', error: { message: 'boom' } } }).detail, 'boom')
  assert.equal(describeSource({ job: { status: 'cancelled' } }).title, 'sourceCancelled')
  assert.equal(describeSource({ job: { status: 'succeeded', version: '1.0.0' } }).title, 'sourceBuilt')
  assert.equal(describeSource({ error: { message: 'x' } }).title, 'sourceCheckFailed')
  assert.equal(describeSource({ updateAvailable: true, latest: { version: '1.0.0', tag: 'dsh-v1.0.0' } }).title, 'sourceAvailable')
  assert.equal(describeSource({ updateAvailable: false }).title, 'sourceUpToDate')
  assert.equal(await requestSourceStatus(), null, 'a non-source payload must be treated as absent')
})

await check('source client: available source renders card and starts a build', async () => {
  const router = sourceClientRouter()
  const loaded = await loadClient({
    nativeBridge: nativeBridge({ open: 0 }),
    payloadByUrl: router.payloadByUrl,
    fetchUrls: router.fetchUrls,
  })
  const view = mountPage(loaded, { t: loaded.t })
  view.runEffects()
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 0))
  view.render()
  const text = collectText(view.tree()).join(' | ')
  assert.match(text, /源码编译更新/)
  assert.match(text, /deepseek-ai\/deepseek-harness/)
  assert.match(text, /\/Users\/test\/\.dsh\/updater/)
  assert.match(text, /dsh-v0\.4\.0-alpha\.1/)
  assert.match(text, /发现源码新版本 v0\.4\.0-alpha\.1/)
  assert.equal(findBy(view.tree(), (node) => node.props?.['data-testid'] === 'source-card').length, 1)
  const primary = findBy(view.tree(), (node) => node.props?.['data-kind'] === 'primary')
  assert.equal(primary.length, 1)
  assert.equal(collectText(primary[0]).join(''), '源码编译更新')
  primary[0].props.onClick()
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 0))
  const startCall = router.fetchUrls.calls.find((call) => call.url === '/api/dsh-update-check/source/start')
  assert.ok(startCall, 'clicking source build must POST /source/start')
  assert.equal(startCall.method, 'POST')
  assert.deepEqual(JSON.parse(startCall.body), {})
})

await check('source client: running job shows stages/logs and cancels', async () => {
  const runningPayload = {
    ...SOURCE_BASE,
    updateAvailable: true,
    canStart: false,
    job: {
      id: 'job-run',
      tag: 'dsh-v0.4.0-alpha.1',
      version: '0.4.0-alpha.1',
      status: 'running',
      stage: 'package',
      stages: [
        { id: 'prepare', status: 'done' },
        { id: 'fetch', status: 'done' },
        { id: 'runtime', status: 'done' },
        { id: 'install', status: 'done' },
        { id: 'package', status: 'running' },
        { id: 'verify', status: 'pending' },
      ],
      startedAt: '2026-12-24T00:00:00.000Z',
      finishedAt: null,
      elapsedMs: 125000,
      error: null,
      result: null,
      logTail: ['[dsh-updater] [prepare] stage started', '[dsh-updater] [package] running package script'],
      logFile: '/Users/test/.dsh/updater/builds/x/build.log',
    },
  }
  const router = sourceClientRouter({ sourcePayload: runningPayload })
  const loaded = await loadClient({
    nativeBridge: nativeBridge({ open: 0 }),
    payloadByUrl: router.payloadByUrl,
    fetchUrls: router.fetchUrls,
  })
  const view = mountPage(loaded, { t: loaded.t })
  view.runEffects()
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 0))
  view.render()
  const text = collectText(view.tree()).join(' | ')
  assert.match(text, /正在源码构建 v0\.4\.0-alpha\.1/)
  assert.match(text, /编译并打包/)
  assert.match(text, /已用 125 秒/)
  assert.match(text, /stage started/)
  assert.match(text, /running package script/)
  const buttons = findBy(view.tree(), (node) => node.type === 'button')
  const cancel = buttons.find((button) => collectText(button).join('') === '取消构建')
  assert.ok(cancel)
  cancel.props.onClick()
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 0))
  const cancelCall = router.fetchUrls.calls.find((call) => call.url === '/api/dsh-update-check/source/cancel')
  assert.ok(cancelCall)
  assert.equal(cancelCall.method, 'POST')
  view.unmount()
})

await check('source client: git download progress renders a determinate bar and metrics', async () => {
  const fetchPayload = {
    ...SOURCE_BASE,
    canStart: false,
    job: {
      id: 'job-fetch',
      tag: 'dsh-v0.4.0-alpha.1',
      version: '0.4.0-alpha.1',
      status: 'running',
      stage: 'fetch',
      stages: [
        { id: 'prepare', status: 'done', elapsedMs: 1200 },
        { id: 'fetch', status: 'running', elapsedMs: 4000 },
        { id: 'runtime', status: 'pending', elapsedMs: 0 },
        { id: 'install', status: 'pending', elapsedMs: 0 },
        { id: 'package', status: 'pending', elapsedMs: 0 },
        { id: 'verify', status: 'pending', elapsedMs: 0 },
      ],
      startedAt: '2026-12-24T00:00:00.000Z',
      finishedAt: null,
      elapsedMs: 5600,
      stageStartedAt: '2026-12-24T00:00:01.600Z',
      stageElapsedMs: 4000,
      progress: {
        stage: 'fetch',
        phase: 'receiving',
        percent: 42,
        objects: { received: 420, total: 1000 },
        bytes: '12.50 MiB',
        speed: '3.25 MiB/s',
        updatedAt: 1,
      },
      activity: 'Receiving objects: 42% (420/1000), 12.50 MiB | 3.25 MiB/s',
      error: null,
      result: null,
      logTail: ['[dsh-updater] [fetch] stage started'],
      logFile: '/tmp/build.log',
    },
  }
  const router = sourceClientRouter({ sourcePayload: fetchPayload })
  const loaded = await loadClient({
    nativeBridge: nativeBridge({ open: 0 }),
    payloadByUrl: router.payloadByUrl,
    fetchUrls: router.fetchUrls,
  })
  const view = mountPage(loaded, { t: loaded.t })
  view.runEffects()
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 0))
  view.render()
  const text = collectText(view.tree()).join(' | ')
  assert.match(text, /正在源码构建 v0\.4\.0-alpha\.1（拉取源码，已用 6 秒）/)
  assert.match(text, /正在下载源码 42%/)
  assert.match(text, /对象 420\/1000/)
  assert.match(text, /已下载 12\.50 MiB/)
  assert.match(text, /速度 3\.25 MiB\/s/)
  assert.match(text, /阶段 2\/6/)
  assert.match(text, /总用时 6 秒/)
  assert.match(text, /当前阶段已用 4 秒/)
  const progress = findBy(view.tree(), (node) => node.props?.['data-testid'] === 'source-progress')
  assert.equal(progress.length, 1)
  const bar = findBy(progress[0], (node) => node.props?.role === 'progressbar')
  assert.equal(bar.length, 1)
  assert.equal(bar[0].props['aria-valuenow'], 42)
  assert.equal(bar[0].props['aria-valuemin'], 0)
  assert.equal(bar[0].props['aria-valuemax'], 100)
  const fill = findBy(bar[0], (node) => node.props?.className?.includes('upd-progress-fill'))
  assert.equal(fill.length, 1)
  assert.equal(fill[0].props.style.width, '42%')
  assert.ok(!fill[0].props.className.includes('is-indeterminate'))
  view.unmount()

  const resolvingPayload = {
    ...fetchPayload,
    job: {
      ...fetchPayload.job,
      progress: {
        stage: 'fetch',
        phase: 'resolving',
        percent: 100,
        phasePercent: 70,
        deltas: { done: 700, total: 1000 },
        updatedAt: 2,
      },
    },
  }
  const resolveRouter = sourceClientRouter({ sourcePayload: resolvingPayload })
  const resolveLoaded = await loadClient({
    nativeBridge: nativeBridge({ open: 0 }),
    payloadByUrl: resolveRouter.payloadByUrl,
    fetchUrls: resolveRouter.fetchUrls,
  })
  const resolveView = mountPage(resolveLoaded, { t: resolveLoaded.t })
  resolveView.runEffects()
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 0))
  resolveView.render()
  const resolvingText = collectText(resolveView.tree()).join(' | ')
  assert.match(resolvingText, /源码已下载，正在解析增量 70%/)
  assert.match(resolvingText, /增量 700\/1000/)
  const resolvingProgress = findBy(resolveView.tree(), (node) => node.props?.['data-testid'] === 'source-progress')
  const resolvingBar = findBy(resolvingProgress[0], (node) => node.props?.role === 'progressbar')
  assert.equal(resolvingBar[0].props['aria-valuenow'], 100)
  const resolvingFill = findBy(resolvingBar[0], (node) => node.props?.className?.includes('upd-progress-fill'))
  assert.equal(resolvingFill[0].props.style.width, '100%')
  resolveView.unmount()
})

await check('source client: install progress renders dependency counters', async () => {
  const installPayload = {
    ...SOURCE_BASE,
    canStart: false,
    job: {
      id: 'job-install',
      tag: 'dsh-v0.4.0-alpha.1',
      version: '0.4.0-alpha.1',
      status: 'running',
      stage: 'install',
      stages: [
        { id: 'prepare', status: 'done', elapsedMs: 900 },
        { id: 'fetch', status: 'done', elapsedMs: 3000 },
        { id: 'runtime', status: 'done', elapsedMs: 500 },
        { id: 'install', status: 'running', elapsedMs: 12000 },
        { id: 'package', status: 'pending', elapsedMs: 0 },
        { id: 'verify', status: 'pending', elapsedMs: 0 },
      ],
      startedAt: '2026-12-24T00:00:00.000Z',
      finishedAt: null,
      elapsedMs: 16400,
      stageStartedAt: '2026-12-24T00:00:04.400Z',
      stageElapsedMs: 12000,
      progress: {
        stage: 'install',
        phase: 'linking',
        percent: null,
        packages: { resolved: 900, reused: 500, downloaded: 250, added: 10 },
        totalPackages: 879,
        updatedAt: 3,
      },
      activity: '',
      error: null,
      result: null,
      logTail: [],
      logFile: '/tmp/build.log',
    },
  }
  const router = sourceClientRouter({ sourcePayload: installPayload })
  const loaded = await loadClient({
    nativeBridge: nativeBridge({ open: 0 }),
    payloadByUrl: router.payloadByUrl,
    fetchUrls: router.fetchUrls,
  })
  const view = mountPage(loaded, { t: loaded.t })
  view.runEffects()
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 0))
  view.render()
  const text = collectText(view.tree()).join(' | ')
  assert.match(text, /正在安装依赖 · 写入依赖/)
  assert.match(text, /依赖：解析 900 · 复用 500 · 下载 250 · 写入 10/)
  assert.match(text, /依赖包总数 879/)
  assert.match(text, /阶段 4\/6/)
  const progress = findBy(view.tree(), (node) => node.props?.['data-testid'] === 'source-progress')
  const bar = findBy(progress[0], (node) => node.props?.role === 'progressbar')
  assert.equal(bar[0].props['aria-valuenow'], undefined)
  const fill = findBy(bar[0], (node) => node.props?.className?.includes('upd-progress-fill'))
  assert.ok(fill[0].props.className.includes('is-indeterminate'))
  view.unmount()
})

await check('source client: compile status shows activity, log line count and stage timing', async () => {
  const packagePayload = {
    ...SOURCE_BASE,
    canStart: false,
    job: {
      id: 'job-package',
      tag: 'dsh-v0.4.0-alpha.1',
      version: '0.4.0-alpha.1',
      status: 'running',
      stage: 'package',
      stages: [
        { id: 'prepare', status: 'done', elapsedMs: 1000 },
        { id: 'fetch', status: 'done', elapsedMs: 2000 },
        { id: 'runtime', status: 'done', elapsedMs: 3000 },
        { id: 'install', status: 'done', elapsedMs: 4000 },
        { id: 'package', status: 'running', elapsedMs: 15000 },
        { id: 'verify', status: 'pending', elapsedMs: 0 },
      ],
      startedAt: '2026-12-24T00:00:00.000Z',
      finishedAt: null,
      elapsedMs: 25000,
      stageStartedAt: '2026-12-24T00:00:10.000Z',
      stageElapsedMs: 15000,
      progress: { stage: 'package', phase: 'compiling', percent: null, lines: 12, updatedAt: 4 },
      activity: 'building native module',
      error: null,
      result: null,
      logTail: ['[dsh-updater] [package] building native module'],
      logFile: '/tmp/build.log',
    },
  }
  const router = sourceClientRouter({ sourcePayload: packagePayload })
  const loaded = await loadClient({
    nativeBridge: nativeBridge({ open: 0 }),
    payloadByUrl: router.payloadByUrl,
    fetchUrls: router.fetchUrls,
  })
  const view = mountPage(loaded, { t: loaded.t })
  view.runEffects()
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 0))
  view.render()
  const text = collectText(view.tree()).join(' | ')
  assert.match(text, /正在编译并打包（已输出 12 行日志）/)
  assert.match(text, /阶段 5\/6/)
  assert.match(text, /总用时 25 秒/)
  assert.match(text, /当前阶段已用 15 秒/)
  assert.match(text, /最近输出/)
  assert.match(text, /building native module/)
  assert.match(text, /编译并打包/)
  const progress = findBy(view.tree(), (node) => node.props?.['data-testid'] === 'source-progress')
  assert.equal(progress.length, 1)
  const bar = findBy(progress[0], (node) => node.props?.role === 'progressbar')
  assert.equal(bar[0].props['aria-valuenow'], undefined)
  const fill = findBy(bar[0], (node) => node.props?.className?.includes('upd-progress-fill'))
  assert.ok(fill[0].props.className.includes('is-indeterminate'))
  view.unmount()
})

await check('source client: succeeded job asks confirm and schedules install', async () => {
  const succeededPayload = {
    ...SOURCE_BASE,
    canStart: false,
    canInstall: true,
    job: {
      id: 'job-ok',
      tag: 'dsh-v0.4.0-alpha.1',
      version: '0.4.0-alpha.1',
      status: 'succeeded',
      stage: 'verify',
      stages: sourceModule.SOURCE_STAGES.map((stage) => ({ id: stage.id, status: 'done' })),
      startedAt: '2026-12-24T00:00:00.000Z',
      finishedAt: '2026-12-24T00:10:00.000Z',
      elapsedMs: 600000,
      error: null,
      result: { appPath: '/tmp/app', dmgPath: '/tmp/app.dmg', version: '0.4.0-alpha.1', verifiedAt: '2026-12-24T00:10:00.000Z' },
      logTail: ['[dsh-updater] [verify] codesign verified'],
      logFile: '/tmp/build.log',
    },
  }
  const confirms = []
  const router = sourceClientRouter({
    sourcePayload: succeededPayload,
    actions: {
      '/api/dsh-update-check/source/install': () => ({
        response: {
          ok: true,
          installer: {
            jobId: 'job-ok',
            version: '0.4.0-alpha.1',
            scriptPath: '/tmp/install.sh',
            logPath: '/tmp/install.log',
            backupPath: '/tmp/backup',
            installedApp: '/Applications/DeepSeek Harness.app',
            scheduledAt: '2026-12-24T00:11:00.000Z',
            pid: null,
          },
        },
        sourcePayload: {
          ...succeededPayload,
          installer: {
            jobId: 'job-ok',
            version: '0.4.0-alpha.1',
            scriptPath: '/tmp/install.sh',
            logPath: '/tmp/install.log',
            backupPath: '/tmp/backup',
            installedApp: '/Applications/DeepSeek Harness.app',
            scheduledAt: '2026-12-24T00:11:00.000Z',
            pid: null,
          },
        },
      }),
    },
  })
  const loaded = await loadClient({
    nativeBridge: nativeBridge({ open: 0 }),
    payloadByUrl: router.payloadByUrl,
    fetchUrls: router.fetchUrls,
    confirm: (question) => { confirms.push(question); return true },
  })
  const view = mountPage(loaded, { t: loaded.t })
  view.runEffects()
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 0))
  view.render()
  const primary = findBy(view.tree(), (node) => node.props?.['data-kind'] === 'primary')
  assert.equal(primary.length, 1)
  assert.equal(collectText(primary[0]).join(''), '安排安装更新')
  primary[0].props.onClick()
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 0))
  assert.equal(confirms.length, 1)
  assert.match(confirms[0], /0\.4\.0-alpha\.1/)
  assert.match(confirms[0], /安排安装 v0\.4\.0-alpha\.1/)
  assert.match(confirms[0], /完全退出 DeepSeek Harness/)
  assert.doesNotMatch(confirms[0], /将先退出/)
  const installCall = router.fetchUrls.calls.find((call) => call.url === '/api/dsh-update-check/source/install')
  assert.ok(installCall)
  assert.equal(installCall.method, 'POST')
  assert.deepEqual(JSON.parse(installCall.body), { jobId: 'job-ok', confirm: true })
  view.render()
  const text = collectText(view.tree()).join(' | ')
  assert.match(text, /已安排安装 v0\.4\.0-alpha\.1/)
  assert.match(text, /Command\+Q/)
  assert.match(text, /安装镜像/)
  assert.match(text, /\/tmp\/app\.dmg/)
  assert.match(text, /安装日志/)
  assert.match(text, /\/tmp\/install\.log/)
  assert.match(text, /旧版备份/)
  assert.match(text, /\/tmp\/backup/)
  const cancelInstall = findBy(view.tree(), (node) => node.type === 'button' && collectText(node).join('') === '取消已安排的安装')
  assert.equal(cancelInstall.length, 1)
})

await check('source client: pending installer can be cancelled', async () => {
  const pendingPayload = {
    ...SOURCE_BASE,
    canStart: false,
    job: null,
    installer: {
      jobId: 'job-ok',
      version: '0.4.0-alpha.1',
      scriptPath: '/tmp/install.sh',
      logPath: '/tmp/install.log',
      backupPath: '/tmp/backup',
      installedApp: '/Applications/DeepSeek Harness.app',
      scheduledAt: '2026-12-24T00:11:00.000Z',
      pid: null,
    },
  }
  const router = sourceClientRouter({
    sourcePayload: pendingPayload,
    actions: {
      '/api/dsh-update-check/source/install/cancel': { response: { ok: true, cancelled: true, installer: pendingPayload.installer }, sourcePayload: { ...pendingPayload, installer: null } },
    },
  })
  const loaded = await loadClient({
    nativeBridge: nativeBridge({ open: 0 }),
    payloadByUrl: router.payloadByUrl,
    fetchUrls: router.fetchUrls,
  })
  const view = mountPage(loaded, { t: loaded.t })
  view.runEffects()
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 0))
  view.render()
  const text = collectText(view.tree()).join(' | ')
  assert.match(text, /已安排安装 v0\.4\.0-alpha\.1/)
  const button = findBy(view.tree(), (node) => node.type === 'button' && collectText(node).join('') === '取消已安排的安装')
  assert.equal(button.length, 1)
  button[0].props.onClick()
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 0))
  const call = router.fetchUrls.calls.find((entry) => entry.url === '/api/dsh-update-check/source/install/cancel')
  assert.ok(call)
  assert.equal(call.method, 'POST')
})

// ---------------------------------------------------------------------- report

const failed = results.filter((entry) => !entry.ok)
for (const entry of results) {
  const mark = entry.ok ? 'PASS' : 'FAIL'
  console.log(`${mark} ${entry.name}`)
  if (!entry.ok) console.log(`     ${entry.error?.stack ?? entry.error}`)
}
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
if (failed.length > 0) process.exit(1)
