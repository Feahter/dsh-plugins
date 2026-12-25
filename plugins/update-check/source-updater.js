/**
 * dsh-update-check — source build update lane.
 *
 * Downloads a GitHub release tag of DSH, installs dependencies without running
 * arbitrary lifecycle scripts, compiles and packages an unsigned macOS app in a
 * non-iCloud work directory, verifies the result, and schedules a detached
 * installer that swaps the bundle only after the running app has exited.
 */
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { constants as fsConstants } from 'node:fs'
import { access, appendFile, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { appendFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, join, resolve, sep } from 'node:path'

import { compareVersions, parseVersion } from './semver.js'

export const DEFAULT_REPOSITORY = 'deepseek-ai/deepseek-harness'
export const DEFAULT_WORK_DIR = '~/.dsh/updater'
export const SOURCE_STAGES = Object.freeze([
  { id: 'prepare' },
  { id: 'fetch' },
  { id: 'runtime' },
  { id: 'install' },
  { id: 'package' },
  { id: 'verify' },
])
const DEFAULT_NODE_RANGE = '>=22.15'
const LOG_TAIL_LINES = 40
const MAX_BODY_BYTES = 64 * 1024

function clampInt(value, fallback, min, max) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.floor(value)))
}

export function expandHomePath(input, home = homedir()) {
  if (typeof input !== 'string' || input.trim() === '') return input
  const value = input.trim()
  if (value === '~') return home
  if (value.startsWith('~/')) return join(home, value.slice(2))
  return value
}

export function normalizeSourceConfig(raw = {}, options = {}) {
  const home = options.home ?? homedir()
  const candidate = raw !== null && typeof raw === 'object' ? raw : {}
  const repo = typeof candidate.repository === 'string' && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(candidate.repository.trim())
    ? candidate.repository.trim()
    : DEFAULT_REPOSITORY
  const workDirInput = typeof candidate.workDir === 'string' && candidate.workDir.trim() !== '' ? candidate.workDir : DEFAULT_WORK_DIR
  return {
    enabled: candidate.enabled !== false,
    repository: repo,
    workDir: resolve(expandHomePath(workDirInput, home)),
    nodePath: typeof candidate.nodePath === 'string' && candidate.nodePath.trim() !== '' ? resolve(expandHomePath(candidate.nodePath, home)) : null,
    pnpmPath: typeof candidate.pnpmPath === 'string' && candidate.pnpmPath.trim() !== '' ? resolve(expandHomePath(candidate.pnpmPath, home)) : null,
    allowICloudWorkDir: candidate.allowICloudWorkDir === true,
    platform: typeof candidate.platform === 'string' ? candidate.platform : (process.platform),
    arch: typeof candidate.arch === 'string' ? candidate.arch : (process.arch),
    cacheSeconds: clampInt(candidate.cacheSeconds, 60, 0, 86400),
    installWaitSeconds: clampInt(candidate.installWaitSeconds, 600, 30, 7200),
    maxLogLines: clampInt(candidate.maxLogLines, 240, 40, 2000),
  }
}

export function isICloudWorkDir(workDir, home = homedir()) {
  const target = resolve(expandHomePath(workDir, home))
  const roots = [
    join(home, 'Documents'),
    join(home, 'Desktop'),
    join(home, 'Library', 'Mobile Documents'),
  ]
  return roots.some((root) => target === root || target.startsWith(root + sep))
}

function workDirError(settings, home = homedir()) {
  if (settings.platform === 'darwin' && isICloudWorkDir(settings.workDir, home) && !settings.allowICloudWorkDir) {
    return {
      kind: 'unsafe-workdir',
      message: '工作目录位于 iCloud 同步范围（Documents/Desktop）：iCloud 会给 .app 重新附加 FinderInfo，导致 codesign 失败。请改用 ~/.dsh/updater 等本地目录，或显式设置 source.allowICloudWorkDir=true。',
    }
  }
  return null
}

// ----------------------------------------------------------------- releases

export function parseGitHubReleases(input) {
  if (!Array.isArray(input)) throw new TypeError('GitHub releases payload is not an array')
  const parsed = []
  for (const item of input) {
    if (item === null || typeof item !== 'object' || item.draft === true) continue
    const tag = typeof item.tag_name === 'string' ? item.tag_name.trim() : ''
    if (!tag.startsWith('dsh-v')) continue
    const version = tag.slice('dsh-v'.length)
    if (parseVersion(version) === null) continue
    parsed.push({
      tag,
      version,
      prerelease: item.prerelease === true || parseVersion(version).pre.length > 0,
      publishedAt: typeof item.published_at === 'string' ? item.published_at : null,
      htmlUrl: typeof item.html_url === 'string' ? item.html_url : null,
      name: typeof item.name === 'string' ? item.name : tag,
    })
  }
  return parsed
}

export function selectLatestRelease(releases) {
  if (!Array.isArray(releases)) return null
  let latest = null
  for (const release of releases) {
    if (release === null || typeof release !== 'object') continue
    if (parseVersion(release.version) === null) continue
    if (latest === null || compareVersions(release.version, latest.version) > 0) latest = release
  }
  return latest
}

export function normalizeRequestedTag(input) {
  if (typeof input !== 'string') return null
  if (input === '' || input !== input.trim()) return null
  let value = input
  if (/^\d/.test(value)) value = 'dsh-v' + value
  else if (value.startsWith('v')) value = 'dsh-' + value
  if (!value.startsWith('dsh-v')) return null
  if (!/^dsh-v[0-9A-Za-z.+-]+$/.test(value)) return null
  const version = value.slice('dsh-v'.length)
  if (parseVersion(version) === null) return null
  return { tag: value, version }
}

// --------------------------------------------------------------- node range

function singleComparator(version, token) {
  if (token === '*' || token === 'x' || token === 'X') return true
  let operator = '='
  let rest = token
  const match = /^(>=|<=|>|<|=|\^|~)?\s*(.+)$/.exec(token)
  if (match === null) return false
  operator = match[1] ?? '='
  rest = match[2].trim()
  let normalizedRest = rest
  if (/^\d+$/.test(normalizedRest)) normalizedRest = normalizedRest + '.0.0'
  else if (/^\d+\.\d+$/.test(normalizedRest)) normalizedRest = normalizedRest + '.0'
  const base = parseVersion(normalizedRest)
  if (base === null) return false
  const normalizedBase = normalizedRest.replace(/^v/, '')
  if (operator === '=') return compareVersions(version, normalizedBase) === 0
  if (operator === '>=') return compareVersions(version, normalizedBase) >= 0
  if (operator === '<=') return compareVersions(version, normalizedBase) <= 0
  if (operator === '>') return compareVersions(version, normalizedBase) > 0
  if (operator === '<') return compareVersions(version, normalizedBase) < 0
  if (operator === '^') {
    let upper
    if (base.core[0] > 0) upper = (base.core[0] + 1) + '.0.0-0'
    else if (base.core[1] > 0) upper = '0.' + (base.core[1] + 1) + '.0-0'
    else upper = '0.0.' + (base.core[2] + 1) + '-0'
    return compareVersions(version, normalizedBase) >= 0 && compareVersions(version, upper) < 0
  }
  if (operator === '~') {
    const upper = base.core[0] + '.' + (base.core[1] + 1) + '.0-0'
    return compareVersions(version, normalizedBase) >= 0 && compareVersions(version, upper) < 0
  }
  return false
}

export function satisfiesNodeRange(version, range = DEFAULT_NODE_RANGE) {
  const clean = String(version ?? '').trim().replace(/^v/, '')
  if (parseVersion(clean) === null) return false
  const clauses = String(range || DEFAULT_NODE_RANGE).split('||').map((part) => part.trim()).filter(Boolean)
  if (clauses.length === 0) return true
  return clauses.some((clause) => clause.split(/\s+/).every((token) => singleComparator(clean, token)))
}

// --------------------------------------------------------------- app bundle

export function parsePlistVersion(text) {
  const match = /<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)<\/string>/.exec(text)
  return match === null ? null : match[1].trim()
}

export async function readAppVersion(appPath) {
  try {
    const version = parsePlistVersion(await readFile(join(appPath, 'Contents', 'Info.plist'), 'utf8'))
    return version !== null && parseVersion(version) !== null ? version : null
  } catch {
    return null
  }
}

async function existsWith(filePath, mode = fsConstants.F_OK) {
  try {
    await access(filePath, mode)
    return true
  } catch {
    return false
  }
}

export async function resolveInstalledAppPath(options = {}) {
  const env = options.env ?? process.env
  const candidates = []
  if (typeof options.override === 'string' && options.override.trim() !== '') candidates.push(resolve(expandHomePath(options.override, options.home)))
  if (typeof env.DSH_DESKTOP_APP_PATH === 'string' && env.DSH_DESKTOP_APP_PATH.trim() !== '') candidates.push(resolve(env.DSH_DESKTOP_APP_PATH))
  const execPath = options.execPath ?? process.execPath
  let current = dirname(execPath)
  for (let depth = 0; depth < 8; depth += 1) {
    if (current.endsWith('.app')) {
      candidates.push(current)
      break
    }
    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }
  candidates.push('/Applications/DeepSeek Harness.app')
  const seen = new Set()
  for (const candidate of candidates) {
    if (seen.has(candidate)) continue
    seen.add(candidate)
    if (await existsWith(join(candidate, 'Contents', 'Info.plist'))) return candidate
  }
  return null
}

// ------------------------------------------------------- process utilities

function tailPush(lines, line, limit = 80) {
  lines.push(line)
  if (lines.length > limit) lines.shift()
}

function execCapture(file, args, options = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    let child
    try {
      child = spawn(file, args, { cwd: options.cwd, env: options.env ?? process.env, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (error) {
      rejectPromise(error)
      return
    }
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      try { child.kill('SIGTERM') } catch {}
    }, options.timeoutMs ?? 10_000)
    if (typeof timer.unref === 'function') timer.unref()
    child.stdout.on('data', (chunk) => { if (stdout.length < 65536) stdout += chunk.toString('utf8') })
    child.stderr.on('data', (chunk) => { if (stderr.length < 65536) stderr += chunk.toString('utf8') })
    child.on('error', (error) => { clearTimeout(timer); rejectPromise(error) })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolvePromise({ code, stdout: stdout.trim(), stderr: stderr.trim() })
    })
  })
}

function killProcessGroup(child) {
  if (child === null || child === undefined || child.pid === undefined) return
  try {
    process.kill(-child.pid, 'SIGTERM')
  } catch {
    try { child.kill('SIGTERM') } catch {}
  }
  const timer = setTimeout(() => {
    try { process.kill(-child.pid, 'SIGKILL') } catch {}
  }, 4000)
  if (typeof timer.unref === 'function') timer.unref()
}

function defaultRunCommand(spec) {
  return new Promise((resolvePromise, rejectPromise) => {
    const { file, args, cwd, env, signal, onLine } = spec
    let child
    try {
      child = spawn(file, args, {
        cwd,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: process.platform !== 'win32',
      })
    } catch (error) {
      rejectPromise(error)
      return
    }
    if (typeof spec.onSpawn === 'function') spec.onSpawn(child)
    const stdoutTail = []
    const stderrTail = []
    const buffers = { stdout: '', stderr: '' }
    const emit = (stream, chunk) => {
      const text = chunk.toString('utf8')
      buffers[stream] += text
      let match
      while ((match = /[\r\n]/.exec(buffers[stream])) !== null) {
        const index = match.index
        const separator = buffers[stream][index] === '\r' && buffers[stream][index + 1] === '\n' ? 2 : 1
        const line = buffers[stream].slice(0, index)
        buffers[stream] = buffers[stream].slice(index + separator)
        tailPush(stream === 'stdout' ? stdoutTail : stderrTail, line)
        if (typeof onLine === 'function') onLine(line, stream)
      }
    }
    child.stdout.on('data', (chunk) => emit('stdout', chunk))
    child.stderr.on('data', (chunk) => emit('stderr', chunk))
    let aborted = false
    const onAbort = () => {
      aborted = true
      killProcessGroup(child)
    }
    if (signal !== undefined) {
      if (signal.aborted) onAbort()
      else signal.addEventListener('abort', onAbort, { once: true })
    }
    child.on('error', (error) => rejectPromise(error))
    child.on('close', (code, closeSignal) => {
      if (signal !== undefined) signal.removeEventListener('abort', onAbort)
      for (const stream of ['stdout', 'stderr']) {
        if (buffers[stream] !== '') {
          tailPush(stream === 'stdout' ? stdoutTail : stderrTail, buffers[stream].replace(/\r$/, ''))
          if (typeof onLine === 'function') onLine(buffers[stream].replace(/\r$/, ''), stream)
        }
      }
      if (aborted) {
        const error = new Error('cancelled')
        error.code = 'cancelled'
        rejectPromise(error)
        return
      }
      resolvePromise({ code, signal: closeSignal, stdout: stdoutTail.join('\n'), stderr: stderrTail.join('\n') })
    })
  })
}

function shellQuote(value) {
  return "'" + String(value).replace(/'/g, "'\\''") + "'"
}

// ------------------------------------------------------- progress parsing

function clampPercent(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return null
  return Math.min(100, Math.max(0, Math.round(number)))
}

/** Parse one git --progress line into a structured update, or null. */
function parseGitProgressLine(line) {
  if (typeof line !== 'string') return null
  const receiving = /Receiving objects:\s*(\d+)%\s*\((\d+)\/(\d+)\)(?:,\s*([0-9.]+\s*[KMGTPE]?i?B))?(?:\s*\|\s*([0-9.]+\s*[KMGTPE]?i?B\/s))?/i.exec(line)
  if (receiving !== null) {
    return {
      phase: 'receiving',
      percent: clampPercent(receiving[1]),
      objects: { received: Number(receiving[2]), total: Number(receiving[3]) },
      bytes: receiving[4] === undefined ? null : receiving[4].trim(),
      speed: receiving[5] === undefined ? null : receiving[5].trim(),
    }
  }
  const resolving = /Resolving deltas:\s*(\d+)%\s*\((\d+)\/(\d+)\)/i.exec(line)
  if (resolving !== null) {
    return {
      phase: 'resolving',
      percent: 100,
      phasePercent: clampPercent(resolving[1]),
      deltas: { done: Number(resolving[2]), total: Number(resolving[3]) },
    }
  }
  const counting = /remote:\s+Counting objects:\s*(\d+)%/i.exec(line)
  if (counting !== null) return { phase: 'counting', percent: null, phasePercent: clampPercent(counting[1]) }
  const compressing = /remote:\s+Compressing objects:\s*(\d+)%/i.exec(line)
  if (compressing !== null) return { phase: 'compressing', percent: null, phasePercent: clampPercent(compressing[1]) }
  return null
}

/** Parse one pnpm install progress line into a structured update, or null. */
function parsePnpmProgressLine(line) {
  if (typeof line !== 'string') return null
  const progress = /Progress:\s*resolved\s+(\d+),\s*reused\s+(\d+),\s*downloaded\s+(\d+),\s*added\s+(\d+)/i.exec(line)
  if (progress !== null) {
    const packages = {
      resolved: Number(progress[1]),
      reused: Number(progress[2]),
      downloaded: Number(progress[3]),
      added: Number(progress[4]),
    }
    return {
      phase: packages.added > 0 ? 'linking' : packages.downloaded > 0 ? 'downloading' : 'resolving',
      percent: null,
      packages,
    }
  }
  const total = /^\s*Packages:\s*\+(\d+)/i.exec(line)
  if (total !== null) return { phase: 'resolving', percent: null, totalPackages: Number(total[1]) }
  return null
}

function parseProgressLine(stageId, line) {
  if (stageId === 'fetch') return parseGitProgressLine(line)
  if (stageId === 'install') return parsePnpmProgressLine(line)
  return null
}

// ----------------------------------------------------------- installer script

export function buildInstallerScript(options) {
  const {
    installedApp,
    builtApp,
    backupPath,
    stagedPath,
    expectedVersion,
    installWaitSeconds = 600,
    logPath,
  } = options
  for (const [name, value] of Object.entries({ installedApp, builtApp, backupPath, stagedPath, expectedVersion, logPath })) {
    if (typeof value !== 'string' || value === '') throw new TypeError('installer script is missing ' + name)
  }
  if (parseVersion(expectedVersion) === null) throw new TypeError('installer script has an invalid version')
  const lines = [
    '#!/bin/bash',
    'set -u',
    'LOG=' + shellQuote(logPath),
    'exec >>"$LOG" 2>&1',
    'INSTALLED=' + shellQuote(installedApp),
    'BUILT=' + shellQuote(builtApp),
    'BACKUP=' + shellQuote(backupPath),
    'STAGED=' + shellQuote(stagedPath),
    'EXPECTED=' + shellQuote(expectedVersion),
    'WAIT_SECONDS=' + String(Math.floor(installWaitSeconds)),
    'echo "[dsh-updater] scheduled install of $EXPECTED"',
    'echo "[dsh-updater] waiting for $INSTALLED to exit"',
    'wait_start=$(date +%s)',
    'while pgrep -f "$INSTALLED/Contents/MacOS/" >/dev/null 2>&1; do',
    '  now=$(date +%s)',
    '  if [ $((now - wait_start)) -ge "$WAIT_SECONDS" ]; then',
    '    echo "[dsh-updater] timed out waiting for the app to exit; nothing was changed"',
    '    exit 1',
    '  fi',
    '  sleep 1',
    'done',
    'if [ ! -d "$BUILT" ]; then echo "[dsh-updater] built app is missing"; exit 1; fi',
    'if [ ! -d "$INSTALLED" ]; then echo "[dsh-updater] installed app is missing"; exit 1; fi',
    'if [ -e "$BACKUP" ]; then echo "[dsh-updater] backup path already exists"; exit 1; fi',
    'rm -rf "$STAGED"',
    'if ! ditto "$BUILT" "$STAGED"; then echo "[dsh-updater] copy failed"; rm -rf "$STAGED"; exit 1; fi',
    'if ! codesign --verify --deep --strict "$STAGED"; then echo "[dsh-updater] staged app failed codesign verification"; rm -rf "$STAGED"; exit 1; fi',
    'ACTUAL=$(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" "$STAGED/Contents/Info.plist" 2>/dev/null)',
    'if [ "$ACTUAL" != "$EXPECTED" ]; then echo "[dsh-updater] staged app version mismatch: $ACTUAL"; rm -rf "$STAGED"; exit 1; fi',
    'if ! mv "$INSTALLED" "$BACKUP"; then echo "[dsh-updater] cannot move installed app aside"; rm -rf "$STAGED"; exit 1; fi',
    'if ! mv "$STAGED" "$INSTALLED"; then echo "[dsh-updater] cannot promote staged app; restoring"; mv "$BACKUP" "$INSTALLED"; exit 1; fi',
    'if ! codesign --verify --deep --strict "$INSTALLED"; then echo "[dsh-updater] installed app failed codesign verification; restoring"; rm -rf "$INSTALLED"; mv "$BACKUP" "$INSTALLED"; exit 1; fi',
    'echo "[dsh-updater] installed $EXPECTED; backup at $BACKUP"',
    'if ! open "$INSTALLED"; then echo "[dsh-updater] installed, but failed to reopen the app"; exit 1; fi',
    'echo "[dsh-updater] done"',
    'exit 0',
    '',
  ]
  return lines.join('\n')
}

function cancelledError() {
  const error = new Error('cancelled')
  error.code = 'cancelled'
  return error
}

function errorResult(kind, message, extra = {}) {
  return { ok: false, error: { kind, message, ...extra } }
}

// ------------------------------------------------------------------ updater

export function unsignedAppFolder(arch) {
  return arch === 'arm64' ? 'mac-arm64' : 'mac'
}

export function createSourceUpdater(config = {}, deps = {}) {
  const settings = normalizeSourceConfig(config, { home: deps.home })
  const home = deps.home ?? homedir()
  const env = deps.env ?? process.env
  const now = deps.now ?? (() => Date.now())
  const maxBodyBytes = deps.maxBodyBytes ?? MAX_BODY_BYTES
  const runCommand = deps.runCommand ?? defaultRunCommand
  const spawnInstaller = deps.spawnInstaller ?? ((options) => {
    const child = spawn('/bin/bash', [options.scriptPath], { detached: true, stdio: 'ignore', env: baseEnvironment() })
    child.unref()
    return { pid: child.pid }
  })
  const probeNode = deps.probeNode ?? (async (nodePath) => {
    try {
      const result = await execCapture(nodePath, ['--version'], { env: baseEnvironment(), timeoutMs: 8000 })
      if (result.code !== 0) return null
      const version = result.stdout.trim().replace(/^v/, '')
      return parseVersion(version) === null ? null : version
    } catch {
      return null
    }
  })
  const execCaptureImpl = deps.execCapture ?? execCapture

  let job = null
  let pendingInstaller = null
  let releasesCache = null
  let releaseGeneration = 0
  let releaseInflight = null

  async function readVersionSafe() {
    try {
      if (typeof deps.readInstalledVersion === 'function') return await deps.readInstalledVersion()
      const injected = env.DSH_CLIENT_VERSION
      if (typeof injected === 'string' && parseVersion(injected) !== null) return injected.trim()
      const appPath = await resolveInstalledAppPath({ execPath: deps.execPath ?? process.execPath, env, override: deps.installedAppPath, home })
      return appPath === null ? null : await readAppVersion(appPath)
    } catch {
      return null
    }
  }

  async function fetchReleaseList() {
    if (typeof deps.fetchReleases === 'function') {
      return parseGitHubReleases(await deps.fetchReleases({ repository: settings.repository }))
    }
    const token = env.GITHUB_TOKEN || env.GH_TOKEN || null
    const url = 'https://api.github.com/repos/' + settings.repository + '/releases?per_page=100'
    const headers = { accept: 'application/vnd.github+json', 'user-agent': 'dsh-update-check' }
    if (token !== null) headers.authorization = 'Bearer ' + token
    const fetchImpl = deps.fetchImpl ?? fetch
    const response = await fetchImpl(url, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(20_000),
    })
    if (!response.ok) {
      let detail = ''
      try {
        const body = await response.json()
        if (body !== null && typeof body === 'object' && typeof body.message === 'string') detail = ': ' + body.message
      } catch {}
      throw new Error('GitHub releases responded ' + response.status + ' ' + response.statusText + detail)
    }
    return parseGitHubReleases(await response.json())
  }

  async function loadReleases(refresh = false) {
    const ttl = settings.cacheSeconds * 1000
    if (!refresh && releasesCache !== null && now() - releasesCache.at < ttl) return releasesCache
    if (!refresh && releaseInflight !== null) return await releaseInflight
    const generation = ++releaseGeneration
    const operation = (async () => {
      try {
        const releases = await fetchReleaseList()
        const result = { at: now(), releases, error: null }
        if (generation === releaseGeneration) releasesCache = result
        return result
      } catch (error) {
        if (generation === releaseGeneration) releasesCache = null
        return {
          at: now(),
          releases: null,
          error: { kind: 'release-unreachable', message: String(error?.message ?? error) },
        }
      }
    })()
    if (!refresh) releaseInflight = operation
    const settle = () => { if (releaseInflight === operation) releaseInflight = null }
    operation.then(settle, settle)
    return await operation
  }

  function stageSnapshot(stage, nowMs) {
    const end = stage.finishedAt ?? nowMs
    return {
      id: stage.id,
      status: stage.status,
      startedAt: stage.startedAt === null ? null : new Date(stage.startedAt).toISOString(),
      finishedAt: stage.finishedAt === null ? null : new Date(stage.finishedAt).toISOString(),
      elapsedMs: stage.startedAt === null ? 0 : Math.max(0, end - stage.startedAt),
    }
  }

  function progressSnapshot(progress) {
    if (progress === null || typeof progress !== 'object') return null
    return JSON.parse(JSON.stringify(progress))
  }

  function jobSnapshot() {
    if (job === null) return null
    const nowMs = now()
    const elapsedMs = (job.finishedAt ?? nowMs) - job.startedAt
    const stageElapsedMs = job.stageStartedAt === null ? 0 : Math.max(0, (job.finishedAt ?? nowMs) - job.stageStartedAt)
    return {
      id: job.id,
      tag: job.tag,
      version: job.version,
      status: job.status,
      stage: job.stage,
      stages: job.stages.map((stage) => stageSnapshot(stage, nowMs)),
      startedAt: new Date(job.startedAt).toISOString(),
      finishedAt: job.finishedAt === null ? null : new Date(job.finishedAt).toISOString(),
      elapsedMs,
      stageStartedAt: job.stageStartedAt === null ? null : new Date(job.stageStartedAt).toISOString(),
      stageElapsedMs,
      progress: progressSnapshot(job.progress),
      activity: job.activity,
      error: job.error,
      result: job.result,
      logTail: job.logLines.slice(-LOG_TAIL_LINES),
      logFile: job.logFile,
    }
  }

  function installerSnapshot() {
    if (pendingInstaller === null) return null
    return { ...pendingInstaller }
  }

  function logLine(line) {
    if (job === null) return
    const text = String(line).slice(0, 2000)
    const clean = text.trim()
    if (clean !== '' && clean !== 'stage started') job.activity = clean.slice(0, 600)
    const formatted = '[dsh-updater] [' + (job.stage ?? 'prepare') + '] ' + text
    job.logLines.push(formatted)
    if (job.logLines.length > settings.maxLogLines) job.logLines.shift()
    try { appendFileSync(job.logFile, formatted + '\n') } catch {}
  }

  function markStage(stageId, status) {
    const stage = job.stages.find((item) => item.id === stageId)
    if (stage === undefined) return
    stage.status = status
    if (status === 'running') {
      stage.startedAt = now()
      stage.finishedAt = null
    } else if (stage.startedAt !== null && stage.finishedAt === null && status !== 'pending') {
      stage.finishedAt = now()
    }
  }

  function beginStage(stageId) {
    if (job.cancelRequested) throw cancelledError()
    job.stage = stageId
    markStage(stageId, 'running')
    const stage = job.stages.find((item) => item.id === stageId)
    job.stageStartedAt = stage?.startedAt ?? now()
    const initialPhase = {
      prepare: 'preparing',
      fetch: 'starting',
      runtime: 'detecting',
      install: 'resolving',
      package: 'compiling',
      verify: 'verifying',
    }[stageId] ?? 'running'
    job.progress = { stage: stageId, phase: initialPhase, percent: null, updatedAt: now() }
    job.activity = ''
    logLine('stage started')
  }

  function endStage(stageId) {
    markStage(stageId, 'done')
  }

  function recordProgress(update) {
    if (job === null || update === null || typeof update !== 'object') return
    const stageId = job.stage ?? 'prepare'
    const current = job.progress !== null && job.progress.stage === stageId
      ? { ...job.progress }
      : { stage: stageId, phase: 'running', percent: null, updatedAt: now() }
    if (typeof update.phase === 'string') current.phase = update.phase
    if (update.percent !== undefined && update.percent !== null) {
      const next = Number(update.percent)
      if (Number.isFinite(next)) {
        if (stageId === 'fetch') {
          const prior = Number.isFinite(Number(current.percent)) ? Number(current.percent) : 0
          current.percent = Math.max(prior, Math.min(100, Math.max(0, next)))
        } else {
          current.percent = Math.min(100, Math.max(0, next))
        }
      }
    }
    for (const key of ['phasePercent', 'objects', 'bytes', 'speed', 'deltas', 'packages', 'totalPackages', 'lines']) {
      if (update[key] !== undefined) current[key] = update[key]
    }
    current.updatedAt = now()
    job.progress = current
  }

  function handleCommandLine(line, stream) {
    if (job === null) return
    const text = String(line ?? '')
    const update = parseProgressLine(job.stage, text)
    if (update !== null) {
      recordProgress(update)
      return
    }
    if (job.stage === 'package' && text.trim() !== '') {
      const current = job.progress !== null && job.progress.stage === 'package' ? job.progress : null
      recordProgress({ phase: 'compiling', lines: (Number(current?.lines) || 0) + 1 })
    }
    logLine((stream === 'stderr' ? '! ' : '') + text)
  }

  function checkCancelled() {
    if (job.cancelRequested) throw cancelledError()
  }

  async function runStep(jobRef, label, spec) {
    checkCancelled()
    const result = await runCommand({
      ...spec,
      signal: jobRef.abort.signal,
      onLine: (line, stream) => handleCommandLine(line, stream),
    })
    checkCancelled()
    if (result === null || typeof result !== 'object') return
    if (typeof result.code === 'number' && result.code !== 0) {
      const detail = [result.stderr, result.stdout].filter((value) => typeof value === 'string' && value.trim() !== '').join('\n').trim()
      const clipped = detail.length > 1600 ? detail.slice(-1600) : detail
      throw new Error(label + ' failed with exit code ' + result.code + (clipped === '' ? '' : ': ' + clipped))
    }
  }

  function baseEnvironment() {
    const sanitized = { ...env, GIT_TERMINAL_PROMPT: '0' }
    delete sanitized.GITHUB_TOKEN
    delete sanitized.GH_TOKEN
    return sanitized
  }

  function pnpmInvocation(runtime, args) {
    if (runtime.pnpmKind === 'script') return { file: runtime.nodePath, args: [runtime.pnpmPath, ...args] }
    return { file: runtime.pnpmPath, args }
  }

  async function readEnginesRange(sourceDir) {
    try {
      const pkg = JSON.parse(await readFile(join(sourceDir, 'package.json'), 'utf8'))
      const range = pkg?.engines?.node
      if (typeof range === 'string' && range.trim() !== '') return range.trim()
    } catch {}
    return DEFAULT_NODE_RANGE
  }

  function candidateNodePaths(appBundle) {
    const found = []
    const add = (value) => { if (typeof value === 'string' && value !== '' && !found.includes(value)) found.push(value) }
    if (settings.nodePath !== null) return [settings.nodePath]
    if (typeof env.DSH_UPDATER_NODE === 'string' && env.DSH_UPDATER_NODE.trim() !== '') add(resolve(env.DSH_UPDATER_NODE))
    const nvmRoot = join(home, '.nvm', 'versions', 'node')
    return { found, nvmRoot, appBundle }
  }

  async function discoverNodePaths(appBundle) {
    if (settings.nodePath !== null) return [settings.nodePath]
    const result = []
    const add = (value) => { if (typeof value === 'string' && value !== '' && !result.includes(value)) result.push(value) }
    if (typeof env.DSH_UPDATER_NODE === 'string' && env.DSH_UPDATER_NODE.trim() !== '') add(resolve(env.DSH_UPDATER_NODE))
    const versionRoots = [
      join(home, '.nvm', 'versions', 'node'),
      join(home, '.local', 'share', 'fnm', 'node-versions'),
      join(home, 'Library', 'Application Support', 'fnm', 'node-versions'),
    ]
    for (const root of versionRoots) {
      let entries = []
      try { entries = await readdir(root, { withFileTypes: true }) } catch { entries = [] }
      const names = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name)
      names.sort((left, right) => {
        const a = parseVersion(left.replace(/^v/, ''))
        const b = parseVersion(right.replace(/^v/, ''))
        if (a === null || b === null) return right.localeCompare(left)
        return compareVersions(right.replace(/^v/, ''), left.replace(/^v/, ''))
      })
      for (const name of names) {
        add(join(root, name, 'bin', 'node'))
        add(join(root, name, 'installation', 'bin', 'node'))
      }
    }
    for (const fixed of ['/opt/homebrew/bin/node', '/usr/local/bin/node']) add(fixed)
    if (appBundle !== null) add(join(appBundle, 'Contents', 'Resources', 'runtime', 'primary-runtime', 'dependencies', 'node', 'bin', 'node'))
    const pathEntries = String(env.PATH ?? '').split(delimiter).filter(Boolean)
    for (const entry of pathEntries) add(join(entry, 'node'))
    return result.filter((value, index) => result.indexOf(value) === index)
  }

  async function resolvePnpm(appBundle) {
    const candidates = []
    if (settings.pnpmPath !== null) candidates.push({ path: settings.pnpmPath, explicit: true })
    else {
      if (typeof env.DSH_UPDATER_PNPM === 'string' && env.DSH_UPDATER_PNPM.trim() !== '') {
        candidates.push({ path: resolve(env.DSH_UPDATER_PNPM), explicit: true })
      }
      if (appBundle !== null) {
        candidates.push({ path: join(appBundle, 'Contents', 'Resources', 'runtime', 'primary-runtime', 'dependencies', 'pnpm', 'bin', 'pnpm.mjs') })
      }
      for (const entry of String(env.PATH ?? '').split(delimiter).filter(Boolean)) {
        candidates.push({ path: join(entry, 'pnpm') })
      }
    }
    for (const candidate of candidates) {
      if (!(await existsWith(candidate.path, fsConstants.R_OK))) continue
      const kind = /\.(?:mjs|cjs|js)$/i.test(candidate.path) ? 'script' : 'binary'
      return { pnpmPath: candidate.path, pnpmKind: kind }
    }
    return null
  }

  async function resolveRuntimeDefault(context) {
    const { sourceDir, appBundle, range } = context
    const nodePaths = await discoverNodePaths(appBundle)
    const satisfying = []
    const tried = []
    for (const nodePath of nodePaths) {
      if (!(await existsWith(nodePath, fsConstants.X_OK))) continue
      const version = await probeNode(nodePath)
      if (version === null) continue
      tried.push(nodePath + ' ' + version)
      if (satisfiesNodeRange(version, range)) {
        satisfying.push({ nodePath, nodeVersion: version })
        if (settings.nodePath !== null) break
      }
    }
    if (satisfying.length === 0) {
      throw new Error('没有满足源 package.json engines.node (' + range + ') 的 Node.js。已检查：' + (tried.length === 0 ? '无可用候选' : tried.join('; ')) + '。请安装匹配版本，或在 source.nodePath 指定路径。')
    }
    satisfying.sort((left, right) => compareVersions(right.nodeVersion, left.nodeVersion))
    const selected = satisfying[0]
    if (settings.nodePath !== null && !satisfiesNodeRange(selected.nodeVersion, range)) {
      throw new Error('source.nodePath 的 Node ' + selected.nodeVersion + ' 不满足 engines.node ' + range)
    }
    const pnpm = await resolvePnpm(appBundle)
    if (pnpm === null) throw new Error('未找到 pnpm。请设置 source.pnpmPath，或在 PATH 中提供 pnpm。')
    return {
      nodePath: selected.nodePath,
      nodeVersion: selected.nodeVersion,
      pnpmPath: pnpm.pnpmPath,
      pnpmKind: pnpm.pnpmKind,
      nodeRange: range,
    }
  }

  async function resolveIncludePathDefault() {
    const result = await execCaptureImpl('xcrun', ['--show-sdk-path'], { env: baseEnvironment(), timeoutMs: 15_000 })
    if (result.code !== 0 || result.stdout.trim() === '') {
      throw new Error('无法定位 macOS SDK（xcrun --show-sdk-path 失败）。请安装 Xcode Command Line Tools。')
    }
    const includePath = join(result.stdout.trim(), 'usr', 'include', 'c++', 'v1')
    if (!(await existsWith(includePath, fsConstants.R_OK))) {
      throw new Error('macOS SDK C++ 头文件目录不存在：' + includePath + '。请更新 Xcode Command Line Tools。')
    }
    return includePath
  }

  async function writeRuntimeShims(binDir, runtime) {
    await mkdir(binDir, { recursive: true })
    const nodeShim = '#!/bin/sh\nexec ' + shellQuote(runtime.nodePath) + ' "$@"\n'
    const pnpmShim = runtime.pnpmKind === 'script'
      ? '#!/bin/sh\nexec ' + shellQuote(runtime.nodePath) + ' ' + shellQuote(runtime.pnpmPath) + ' "$@"\n'
      : '#!/bin/sh\nexec ' + shellQuote(runtime.pnpmPath) + ' "$@"\n'
    await writeFile(join(binDir, 'node'), nodeShim, { mode: 0o755 })
    await writeFile(join(binDir, 'pnpm'), pnpmShim, { mode: 0o755 })
    try { await writeFile(join(binDir, 'npx'), '#!/bin/sh\nexec ' + shellQuote(runtime.nodePath) + ' ' + shellQuote(runtime.pnpmPath) + ' dlx "$@"\n', { mode: 0o755 }) } catch {}
  }

  function artifactPaths(jobRef) {
    const target = 'mac-' + settings.arch
    const baseDir = join(jobRef.sourceDir, 'apps', 'desktop', '.desktop-build', 'targets', target, 'unsigned-artifacts')
    return {
      appPath: join(baseDir, unsignedAppFolder(settings.arch), 'DeepSeek Harness.app'),
      dmgPath: join(baseDir, 'deepseek-harness-' + jobRef.version + '-mac-' + settings.arch + '-unsigned.dmg'),
    }
  }

  async function executeJob(jobRef) {
    try {
      const workDirFailure = workDirError(settings, home)
      if (workDirFailure !== null) throw Object.assign(new Error(workDirFailure.message), { kind: workDirFailure.kind })
      await mkdir(jobRef.buildDir, { recursive: true })
      beginStage('prepare')
      logLine('tag ' + jobRef.tag + ', version ' + jobRef.version + ', repository ' + settings.repository)
      logLine('work directory ' + settings.workDir)
      endStage('prepare')

      beginStage('fetch')
      await runStep(jobRef, 'git clone', {
        file: 'git',
        args: ['clone', '--progress', '--depth', '1', '--branch', jobRef.tag, '--single-branch', 'https://github.com/' + settings.repository + '.git', jobRef.sourceDir],
        cwd: jobRef.buildDir,
        env: baseEnvironment(),
      })
      endStage('fetch')

      beginStage('runtime')
      const appBundle = deps.installedAppPath !== undefined
        ? deps.installedAppPath
        : await resolveInstalledAppPath({ execPath: deps.execPath ?? process.execPath, env, override: null, home })
      const range = await readEnginesRange(jobRef.sourceDir)
      const runtime = typeof deps.resolveRuntime === 'function'
        ? await deps.resolveRuntime({ sourceDir: jobRef.sourceDir, appBundle, range, settings, job: jobRef })
        : await resolveRuntimeDefault({ sourceDir: jobRef.sourceDir, appBundle, range })
      if (runtime === null || typeof runtime !== 'object' || typeof runtime.nodePath !== 'string' || typeof runtime.pnpmPath !== 'string') {
        throw new Error('runtime resolver returned an invalid result')
      }
      runtime.pnpmKind = runtime.pnpmKind ?? (/\.(?:mjs|cjs|js)$/i.test(runtime.pnpmPath) ? 'script' : 'binary')
      jobRef.runtime = {
        nodePath: runtime.nodePath,
        nodeVersion: runtime.nodeVersion ?? null,
        pnpmPath: runtime.pnpmPath,
        pnpmKind: runtime.pnpmKind,
      }
      logLine('node ' + (runtime.nodeVersion ?? 'unknown') + ' at ' + runtime.nodePath + ' (engines ' + range + ')')
      logLine('pnpm ' + runtime.pnpmPath)
      const shimDir = join(jobRef.buildDir, 'bin')
      await writeRuntimeShims(shimDir, runtime)
      endStage('runtime')

      beginStage('install')
      const install = pnpmInvocation(runtime, ['install', '--frozen-lockfile', '--ignore-scripts'])
      await runStep(jobRef, 'pnpm install', {
        ...install,
        cwd: jobRef.sourceDir,
        env: { ...baseEnvironment(), PATH: shimDir + delimiter + dirname(runtime.nodePath) + delimiter + (env.PATH ?? '') },
      })
      endStage('install')

      beginStage('package')
      const includePath = typeof deps.resolveIncludePath === 'function'
        ? await deps.resolveIncludePath({ job: jobRef })
        : await resolveIncludePathDefault()
      if (typeof includePath !== 'string' || includePath === '') throw new Error('C++ include path resolver returned an empty path')
      const packageScript = 'package:desktop:mac:' + settings.arch + ':unsigned'
      const packageCmd = pnpmInvocation(runtime, ['run', packageScript])
      const buildEnv = {
        ...baseEnvironment(),
        PATH: shimDir + delimiter + dirname(runtime.nodePath) + delimiter + (env.PATH ?? ''),
        CPLUS_INCLUDE_PATH: includePath,
        CSC_IDENTITY_AUTO_DISCOVERY: 'false',
        DSH_DESKTOP_UNSIGNED: '1',
        DSH_DESKTOP_APP_ID: 'com.deepseek.harness',
        DSH_DESKTOP_TARGET_PLATFORM: 'darwin',
        DSH_DESKTOP_TARGET_ARCH: settings.arch,
        DSH_DESKTOP_MACOS_SKIP_NOTARIZATION: '0',
        DSH_DESKTOP_MACOS_ZIP_COMPRESSION_LEVEL: '3',
      }
      logLine('running ' + packageScript + ' (includes compile, native build and unsigned packaging)')
      await runStep(jobRef, 'package:desktop', {
        ...packageCmd,
        cwd: jobRef.sourceDir,
        env: buildEnv,
      })
      endStage('package')

      beginStage('verify')
      const paths = artifactPaths(jobRef)
      let appStat
      try { appStat = await stat(paths.appPath) } catch { appStat = null }
      if (appStat === null || !appStat.isDirectory()) throw new Error('打包产物应用不存在：' + paths.appPath)
      let dmgStat
      try { dmgStat = await stat(paths.dmgPath) } catch { dmgStat = null }
      if (dmgStat === null || !dmgStat.isFile()) throw new Error('打包产物 DMG 不存在：' + paths.dmgPath)
      const actualVersion = await readAppVersion(paths.appPath)
      if (actualVersion !== jobRef.version) {
        throw new Error('打包产物版本不匹配：期望 ' + jobRef.version + '，实际 ' + String(actualVersion))
      }
      logLine('artifact version ' + actualVersion)
      const codesign = await runCommand({
        file: 'codesign',
        args: ['--verify', '--deep', '--strict', paths.appPath],
        cwd: jobRef.buildDir,
        env: baseEnvironment(),
        signal: jobRef.abort.signal,
        onLine: (line, stream) => handleCommandLine(line, stream),
      })
      checkCancelled()
      if (typeof codesign?.code === 'number' && codesign.code !== 0) {
        throw new Error('codesign --verify --deep --strict 失败：' + String(codesign.stderr || codesign.stdout || '').slice(-1200))
      }
      logLine('codesign verified')
      const cliPath = join(paths.appPath, 'Contents', 'Resources', 'runtime', 'cli', 'bin', 'dsh')
      if (!(await existsWith(cliPath, fsConstants.X_OK))) throw new Error('打包产物缺少可执行 CLI：' + cliPath)
      const cliResult = await runCommand({
        file: cliPath,
        args: ['--version'],
        cwd: jobRef.buildDir,
        env: { ...baseEnvironment(), DSH_HOME: join(jobRef.buildDir, 'verify-home') },
        signal: jobRef.abort.signal,
        onLine: (line, stream) => handleCommandLine(line, stream),
      })
      checkCancelled()
      const cliOutput = [cliResult?.stdout, cliResult?.stderr].filter((value) => typeof value === 'string').join('\n')
      if (typeof cliResult?.code === 'number' && cliResult.code !== 0) {
        throw new Error('内置 CLI --version 失败：' + cliOutput.slice(-800))
      }
      if (!cliOutput.includes(jobRef.version)) {
        throw new Error('内置 CLI 版本未匹配 ' + jobRef.version + '：' + cliOutput.slice(-400))
      }
      logLine('bundled CLI version verified: ' + jobRef.version)
      jobRef.result = {
        appPath: paths.appPath,
        dmgPath: paths.dmgPath,
        version: jobRef.version,
        verifiedAt: new Date(now()).toISOString(),
      }
      endStage('verify')
      jobRef.status = 'succeeded'
      jobRef.finishedAt = now()
      logLine('build completed: ' + jobRef.version)
    } catch (error) {
      const cancelled = jobRef.cancelRequested || error?.code === 'cancelled'
      if (cancelled) {
        jobRef.status = 'cancelled'
        if (jobRef.stage !== null) markStage(jobRef.stage, 'cancelled')
        else {
          jobRef.stage = 'prepare'
          markStage('prepare', 'cancelled')
        }
        logLine('build cancelled')
      } else {
        jobRef.status = 'failed'
        if (jobRef.stage !== null) markStage(jobRef.stage, 'failed')
        const message = String(error?.message ?? error)
        jobRef.error = { stage: jobRef.stage ?? 'prepare', kind: error?.kind ?? 'build-failed', message }
        logLine('build failed: ' + message)
      }
      jobRef.finishedAt = now()
    }
  }

  async function status(options = {}) {
    const refresh = options.refresh === true
    const currentVersion = await readVersionSafe()
    const releaseResult = await loadReleases(refresh)
    const latest = releaseResult.releases === null ? null : selectLatestRelease(releaseResult.releases)
    let error = releaseResult.error
    if (error === null && currentVersion === null) {
      error = { kind: 'version-unknown', message: '无法确定当前安装的 Desktop 版本。' }
    }
    const updateAvailable = error === null && currentVersion !== null && latest !== null
      ? compareVersions(latest.version, currentVersion) > 0
      : false
    const snapshot = jobSnapshot()
    return {
      ok: error === null,
      kind: 'source',
      checkedAt: new Date(now()).toISOString(),
      currentVersion,
      latest,
      updateAvailable,
      error,
      source: {
        repository: settings.repository,
        workDir: settings.workDir,
        platform: settings.platform,
        arch: settings.arch,
        enabled: settings.enabled,
      },
      job: snapshot,
      installer: installerSnapshot(),
      canStart: settings.enabled === true && snapshot?.status !== 'running' && updateAvailable && pendingInstaller === null,
      canInstall: snapshot?.status === 'succeeded' && snapshot.result !== null && pendingInstaller === null,
    }
  }

  async function start(options = {}) {
    if (settings.enabled !== true) return errorResult('source-disabled', '源码更新通道已在配置中禁用。')
    if (job !== null && job.status === 'running') return errorResult('source-busy', '已有源码构建任务正在运行。')
    if (pendingInstaller !== null) return errorResult('install-pending', '已有一个等待退出应用的安装任务，请先取消它或退出应用完成安装。')
    const guard = workDirError(settings, home)
    if (guard !== null) return errorResult(guard.kind, guard.message)
    if (settings.platform !== 'darwin' || !['x64', 'arm64'].includes(settings.arch)) {
      return errorResult('unsupported-platform', '源码编译更新目前仅支持 macOS x64/arm64 的 unsigned 打包。')
    }
    let release
    if (typeof options.tag === 'string' && options.tag.trim() !== '') {
      const requested = normalizeRequestedTag(options.tag)
      if (requested === null) return errorResult('invalid-tag', '无效的源码 tag：' + options.tag)
      release = { ...requested, prerelease: parseVersion(requested.version).pre.length > 0, publishedAt: null, htmlUrl: null }
    } else {
      const releaseResult = await loadReleases(options.refresh === true)
      if (releaseResult.error !== null) return errorResult('release-unreachable', releaseResult.error.message)
      release = selectLatestRelease(releaseResult.releases)
      if (release === null) return errorResult('release-not-found', 'GitHub releases 中没有找到 dsh-v* 版本。')
    }
    const currentVersion = await readVersionSafe()
    if (currentVersion === null && options.force !== true) {
      return errorResult('version-unknown', '无法确定当前安装版本；如需强制源码重装，请传 force: true。')
    }
    if (currentVersion !== null && compareVersions(release.version, currentVersion) <= 0 && options.force !== true) {
      return errorResult('already-current', '目标版本 ' + release.version + ' 不高于当前版本 ' + currentVersion + '。', { currentVersion, latest: release })
    }
    const id = now().toString(36) + '-' + randomBytes(3).toString('hex')
    const safeVersion = release.version.replace(/[^0-9A-Za-z.-]/g, '_')
    const buildDir = join(settings.workDir, 'builds', safeVersion + '-' + id)
    const stages = SOURCE_STAGES.map((stage) => ({ id: stage.id, status: 'pending', startedAt: null, finishedAt: null }))
    job = {
      id,
      tag: release.tag,
      version: release.version,
      status: 'running',
      stage: null,
      stages,
      startedAt: now(),
      finishedAt: null,
      stageStartedAt: null,
      progress: null,
      activity: '',
      error: null,
      result: null,
      sourceDir: join(buildDir, 'source'),
      buildDir,
      logFile: join(buildDir, 'build.log'),
      logLines: [],
      cancelRequested: false,
      abort: new AbortController(),
      runtime: null,
    }
    const jobRef = job
    void executeJob(jobRef).catch((error) => {
      jobRef.status = 'failed'
      jobRef.error = { stage: jobRef.stage ?? 'prepare', kind: 'internal', message: String(error?.message ?? error) }
      jobRef.finishedAt = now()
    })
    return { ok: true, job: jobSnapshot() }
  }

  function cancel() {
    if (job === null || job.status !== 'running') return errorResult('no-running-build', '当前没有正在运行的源码构建任务。')
    job.cancelRequested = true
    try { job.abort.abort() } catch {}
    return { ok: true, job: jobSnapshot() }
  }

  async function install(options = {}) {
    if (options.confirm !== true) return errorResult('invalid-request', '安装需要显式确认：请传入 confirm: true。')
    if (job === null) return errorResult('job-not-found', '没有可安装的源码构建任务。')
    if (typeof options.jobId === 'string' && options.jobId !== job.id) return errorResult('job-not-found', '找不到指定的构建任务。')
    if (job.status !== 'succeeded' || job.result === null) return errorResult('job-not-ready', '源码构建尚未成功完成，无法安装。')
    if (pendingInstaller !== null) return errorResult('install-pending', '已有一个等待退出应用的安装任务。')
    if (settings.platform !== 'darwin') return errorResult('unsupported-platform', '安装切换目前仅支持 macOS。')
    const installedApp = deps.installedAppPath !== undefined
      ? deps.installedAppPath
      : await resolveInstalledAppPath({ execPath: deps.execPath ?? process.execPath, env, override: null, home })
    if (installedApp === null || !(await existsWith(join(installedApp, 'Contents', 'Info.plist')))) {
      return errorResult('installed-app-missing', '找不到已安装的 DeepSeek Harness.app，无法安排替换。')
    }
    const builtApp = job.result.appPath
    const builtVersion = await readAppVersion(builtApp)
    if (builtVersion !== job.version) return errorResult('artifact-invalid', '构建产物版本已变化或不可读：' + String(builtVersion))
    const verifyCodesign = await runCommand({
      file: 'codesign',
      args: ['--verify', '--deep', '--strict', builtApp],
      cwd: job.buildDir,
      env: baseEnvironment(),
      signal: job.abort.signal,
      onLine: (line) => logLine(line),
    })
    if (typeof verifyCodesign?.code === 'number' && verifyCodesign.code !== 0) {
      return errorResult('artifact-invalid', '安装前 codesign 校验失败：' + String(verifyCodesign.stderr || verifyCodesign.stdout || '').slice(-800))
    }
    const currentInstalled = await readAppVersion(installedApp)
    const stamp = new Date(now()).toISOString().replace(/[-:]/g, '').replace(/\..+$/, '')
    let backupPath = installedApp + '.bak-' + (currentInstalled ?? 'unknown') + '-' + stamp
    let counter = 1
    while (await existsWith(backupPath)) {
      backupPath = installedApp + '.bak-' + (currentInstalled ?? 'unknown') + '-' + stamp + '-' + counter
      counter += 1
    }
    const stagedPath = join(dirname(installedApp), '.DeepSeek Harness staged ' + job.id + '.app')
    const scriptPath = join(settings.workDir, 'install-' + job.version + '-' + job.id + '.sh')
    const logPath = join(settings.workDir, 'install-' + job.version + '-' + job.id + '.log')
    await mkdir(settings.workDir, { recursive: true })
    const script = buildInstallerScript({
      installedApp,
      builtApp,
      backupPath,
      stagedPath,
      expectedVersion: job.version,
      installWaitSeconds: settings.installWaitSeconds,
      logPath,
    })
    await writeFile(scriptPath, script, { mode: 0o755 })
    try {
      await appendFile(logPath, '[dsh-updater] installer scheduled at ' + new Date(now()).toISOString() + '\n')
    } catch {}
    let spawned = null
    try {
      spawned = await spawnInstaller({ scriptPath, logPath, jobId: job.id, version: job.version })
    } catch (error) {
      return errorResult('install-spawn-failed', '无法启动安装脚本：' + String(error?.message ?? error))
    }
    pendingInstaller = {
      jobId: job.id,
      version: job.version,
      scriptPath,
      logPath,
      backupPath,
      installedApp,
      scheduledAt: new Date(now()).toISOString(),
      pid: spawned?.pid ?? null,
    }
    return { ok: true, installer: installerSnapshot() }
  }

  function cancelInstall() {
    if (pendingInstaller === null) return errorResult('no-pending-install', '当前没有已安排的安装任务。')
    const pid = pendingInstaller.pid
    if (typeof pid === 'number' && pid > 0) {
      try { process.kill(-pid, 'SIGTERM') } catch { try { process.kill(pid, 'SIGTERM') } catch {} }
    }
    const cancelled = pendingInstaller
    pendingInstaller = null
    return { ok: true, cancelled: true, installer: cancelled }
  }

  return {
    config: settings,
    status,
    start,
    cancel,
    install,
    cancelInstall,
    async getJobForTest() { return jobSnapshot() },
    dispose() {
      if (job !== null && job.status === 'running') {
        job.cancelRequested = true
        try { job.abort.abort() } catch {}
      }
    },
    __test: { maxBodyBytes },
  }
}

export const __internals = Object.freeze({
  MAX_BODY_BYTES,
  SOURCE_STAGES,
  DEFAULT_REPOSITORY,
  DEFAULT_NODE_RANGE,
  clampInt,
  expandHomePath,
  isICloudWorkDir,
  parseGitHubReleases,
  parseGitProgressLine,
  parsePnpmProgressLine,
  selectLatestRelease,
  normalizeRequestedTag,
  satisfiesNodeRange,
  parsePlistVersion,
  buildInstallerScript,
  shellQuote,
  unsignedAppFolder,
})
