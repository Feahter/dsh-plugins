// 本地脑图文件库：扫描配置的文件夹、解析导入、留在访达/文件管理器中定位。
// 全部走 Node 内置模块；文件读写只发生在配置的扫描范围内。
import { createHash, randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { mkdir, opendir, readFile, realpath, rename, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, extname, join, parse as parsePath, resolve, sep } from 'node:path'
import { promisify } from 'node:util'
import { dshHome } from './store.js'
import { IMPORT_FORMATS, formatForPath, parseMindMapFile } from './importers.js'

const execFileAsync = promisify(execFile)

export const MAX_IMPORT_BYTES = 8 * 1024 * 1024
export const MAX_SCAN_FILES = 1000
export const MAX_SCAN_VISITS = 20000
export const MAX_SCAN_DEPTH = 8
export const SCAN_BUDGET_MS = 3500

const SKIP_DIR_NAMES = new Set([
  'node_modules', 'bower_components', 'Library', 'Applications', 'System', 'private',
  'Caches', 'DerivedData', '$RECYCLE.BIN', 'System Volume Information',
])
const SKIP_DIR_SUFFIXES = ['.app', '.bundle', '.framework', '.photoslibrary', '.xcodeproj']
const TONES = ['a', 'b', 'c', 'd', 'e', 'f']

function httpError(message, code, status) {
  const error = new Error(message)
  error.code = code
  error.status = status
  return error
}

/** 默认扫描范围：用户常见放文件的几个目录（都存在才收）。 */
export function defaultRootPaths(env = process.env) {
  const home = env.HOME || homedir()
  const candidates = [
    { path: join(home, 'Documents'), label: 'Documents' },
    { path: join(home, 'Desktop'), label: 'Desktop' },
    { path: join(home, 'Downloads'), label: 'Downloads' },
    { path: join(home, 'Library', 'Mobile Documents', 'com~apple~CloudDocs'), label: 'iCloud Drive' },
  ]
  return candidates.filter(item => {
    try { return existsSync(item.path) && statSync(item.path).isDirectory() } catch { return false }
  })
}

function rootId(path) {
  return 'root_' + createHash('sha1').update(path).digest('hex').slice(0, 10)
}

function expandHome(input, env = process.env) {
  const home = env.HOME || homedir()
  const value = String(input ?? '').trim()
  if (value === '~') return home
  if (value.startsWith('~/')) return join(home, value.slice(2))
  return value
}

function sanitizeRoots(list) {
  const roots = []
  const seen = new Set()
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || typeof item !== 'object') continue
    if (typeof item.path !== 'string' || !item.path.trim()) continue
    const path = resolve(item.path)
    if (seen.has(path)) continue
    seen.add(path)
    const root = { id: typeof item.id === 'string' && item.id ? item.id : rootId(path), path }
    if (typeof item.label === 'string' && item.label.trim()) root.label = item.label.trim()
    roots.push(root)
  }
  return roots
}

function sanitizeManaged(managed) {
  const out = {}
  if (!managed || typeof managed !== 'object' || Array.isArray(managed)) return out
  for (const [path, record] of Object.entries(managed)) {
    if (typeof record?.docId !== 'string' || !record.docId) continue
    out[resolve(path)] = {
      docId: record.docId,
      mtimeMs: Number.isFinite(record.mtimeMs) ? record.mtimeMs : 0,
      importedAt: typeof record.importedAt === 'string' ? record.importedAt : '',
      format: typeof record.format === 'string' ? record.format : '',
      size: Number.isFinite(record.size) ? record.size : 0,
    }
  }
  return out
}

function isInside(root, target) {
  const platform = process.platform
  const fold = value => (platform === 'win32' ? value.toLowerCase() : value)
  const base = fold(root.endsWith(sep) ? root : root + sep)
  const full = fold(target)
  return full === fold(root) || full.startsWith(base)
}

function newDocId() {
  return 'd_' + Date.now().toString(36) + randomUUID().slice(0, 8)
}

/**
 * 本地文件库。配置保存在 $DSH_HOME/mind-canvas/library.json：
 * { version, roots: [{id, path, label?}], managed: { [path]: {docId, mtimeMs, ...} } }
 */
export class Library {
  constructor(options = {}) {
    this.env = options.env ?? process.env
    this.dir = options.dir ?? join(dshHome(this.env), 'mind-canvas')
    this.file = join(this.dir, 'library.json')
    this.defaultRootsOverride = Array.isArray(options.defaultRoots) ? options.defaultRoots : null
    this.revealImpl = typeof options.reveal === 'function' ? options.reveal : revealInFileManager
    this.queue = Promise.resolve()
  }

  #defaultRoots() {
    if (this.defaultRootsOverride) {
      return sanitizeRoots(this.defaultRootsOverride.map(item => (
        typeof item === 'string' ? { path: item } : item
      )))
    }
    return defaultRootPaths(this.env).map(item => ({ id: rootId(item.path), path: item.path, label: item.label }))
  }

  #enqueue(run) {
    const next = this.queue.then(run, run)
    this.queue = next.then(() => {}, () => {})
    return next
  }

  async #readConfigFile() {
    let text
    try {
      text = await readFile(this.file, 'utf8')
    } catch (error) {
      if (error.code === 'ENOENT') return null
      throw error
    }
    try {
      return JSON.parse(text)
    } catch {
      return null
    }
  }

  async readConfig() {
    const raw = await this.#readConfigFile()
    const hasRoots = raw && Array.isArray(raw.roots)
    const roots = hasRoots ? sanitizeRoots(raw.roots) : this.#defaultRoots()
    const managed = sanitizeManaged(raw?.managed)
    return { version: 1, roots, managed }
  }

  async #writeConfig(config) {
    await mkdir(this.dir, { recursive: true })
    const tmp = join(this.dir, '.library-' + randomUUID() + '.tmp')
    await writeFile(tmp, JSON.stringify({ version: 1, roots: config.roots, managed: config.managed }, null, 1), 'utf8')
    await rename(tmp, this.file)
  }

  async #mutateConfig(mutator) {
    return this.#enqueue(async () => {
      const config = await this.readConfig()
      const next = await mutator(config)
      if (!next) return { config, changed: false }
      await this.#writeConfig(next)
      return { config: next, changed: true }
    })
  }

  async listRoots() {
    const config = await this.readConfig()
    const roots = []
    for (const root of config.roots) {
      let exists = false
      try { exists = (await stat(root.path)).isDirectory() } catch { exists = false }
      roots.push({
        ...root,
        name: root.label || basename(root.path) || root.path,
        exists,
      })
    }
    return roots
  }

  /** 添加扫描文件夹；已存在时幂等返回。 */
  async addRoot(input) {
    const expanded = expandHome(input, this.env)
    if (!expanded) throw httpError('请输入文件夹路径', 'invalid-root', 400)
    if (expanded.includes('\u0000')) throw httpError('路径不合法', 'invalid-root', 400)
    const resolved = resolve(expanded)
    let info
    try {
      info = await stat(resolved)
    } catch {
      throw httpError('文件夹不存在：' + resolved, 'root-not-found', 404)
    }
    if (!info.isDirectory()) throw httpError('这不是文件夹：' + resolved, 'invalid-root', 400)
    const real = await realpath(resolved)
    if (real === parsePath(real).root) throw httpError('不能把整个磁盘根目录加进来，请选一个具体文件夹', 'invalid-root', 400)

    let added = false
    await this.#mutateConfig(config => {
      if (config.roots.some(root => root.path === real)) return null
      added = true
      return { ...config, roots: [...config.roots, { id: rootId(real), path: real }] }
    })
    const roots = await this.listRoots()
    const root = roots.find(item => item.path === real) ?? { id: rootId(real), path: real, name: basename(real), exists: true }
    return { root, roots, added }
  }

  async removeRoot(id) {
    if (typeof id !== 'string' || !id) throw httpError('缺少扫描范围 id', 'invalid-root', 400)
    let removed = false
    await this.#mutateConfig(config => {
      const roots = config.roots.filter(root => root.id !== id)
      if (roots.length === config.roots.length) return null
      removed = true
      return { ...config, roots }
    })
    if (!removed) throw httpError('扫描范围里没有这个文件夹', 'root-not-found', 404)
    return { roots: await this.listRoots() }
  }

  /**
   * 扫描配置范围内所有支持的脑图文件；文件系统错误（没权限、坏链接）只跳过不抛。
   * @param {{docIds?: Iterable<string>}} [options] - 当前 state 里还存在的 doc id，用来清掉失效的纳管标记。
   */
  async scan(options = {}) {
    const config = await this.readConfig()
    const docIdSet = options.docIds ? new Set(options.docIds) : null
    const seen = new Set()
    const files = []
    const roots = []
    const startedAt = Date.now()
    const deadline = startedAt + SCAN_BUDGET_MS
    let visited = 0
    let truncated = false

    const rootCount = config.roots.length
    for (let rootIndex = 0; rootIndex < rootCount; rootIndex += 1) {
      const root = config.roots[rootIndex]
      let realRoot
      let exists = false
      try {
        const info = await stat(root.path)
        if (info.isDirectory()) {
          realRoot = await realpath(root.path)
          exists = true
        }
      } catch { exists = false }
      roots.push({ ...root, name: root.label || basename(root.path) || root.path, exists })
      if (!exists) continue
      // 每个根目录分到一份时间片，避免前一个超大目录耗尽预算导致后面的目录完全扫不到。
      const remainingRoots = Math.max(1, rootCount - rootIndex)
      const sliceEnd = Math.min(deadline, Date.now() + Math.max(50, Math.floor((deadline - Date.now()) / remainingRoots)))
      const visitCap = Math.min(MAX_SCAN_VISITS, visited + Math.max(100, Math.ceil((MAX_SCAN_VISITS - visited) / remainingRoots)))
      const dirs = [{ dir: realRoot, depth: 0 }]
      while (dirs.length > 0) {
        if (Date.now() > sliceEnd || visited >= visitCap) {
          truncated = true
          break
        }
        if (Date.now() > deadline || files.length >= MAX_SCAN_FILES || visited >= MAX_SCAN_VISITS) {
          truncated = true
          break
        }
        const current = dirs.pop()
        let handle
        try {
          handle = await opendir(current.dir)
        } catch {
          continue
        }
        try {
          for (;;) {
            let entry
            try {
              entry = await handle.read()
            } catch {
              break
            }
            if (!entry) break
            visited += 1
            if (visited > visitCap) { truncated = true; break }
            if (entry.name.startsWith('.')) continue
            if (entry.isDirectory()) {
              if (current.depth >= MAX_SCAN_DEPTH) continue
              if (SKIP_DIR_NAMES.has(entry.name)) continue
              if (SKIP_DIR_SUFFIXES.some(suffix => entry.name.endsWith(suffix))) continue
              dirs.push({ dir: join(current.dir, entry.name), depth: current.depth + 1 })
              continue
            }
            if (!entry.isFile()) continue
            const spec = formatForPath(entry.name)
            if (!spec) continue
            const full = join(current.dir, entry.name)
            if (seen.has(full)) continue
            seen.add(full)
            let info
            try { info = await stat(full) } catch { continue }
            const record = config.managed[full]
            const docId = record && record.docId && (!docIdSet || docIdSet.has(record.docId)) ? record.docId : null
            const managed = Boolean(docId)
            const stale = managed && Number.isFinite(record.mtimeMs)
              ? Math.abs(record.mtimeMs - info.mtimeMs) > 1
              : false
            files.push({
              path: full,
              name: entry.name,
              ext: spec.ext,
              format: spec.format,
              formatLabel: spec.label,
              size: info.size,
              mtimeMs: info.mtimeMs,
              modifiedAt: new Date(info.mtimeMs).toISOString(),
              dir: current.dir,
              rootId: root.id,
              managed,
              docId,
              stale,
            })
            if (files.length >= MAX_SCAN_FILES) { truncated = true; break }
          }
        } finally {
          await handle.close().catch(() => {})
        }
      }
      if (Date.now() > deadline || files.length >= MAX_SCAN_FILES || visited >= MAX_SCAN_VISITS) break
    }

    files.sort((a, b) => (b.mtimeMs - a.mtimeMs) || a.name.localeCompare(b.name))
    return {
      files,
      roots,
      scannedAt: new Date().toISOString(),
      truncated,
      limits: { maxFiles: MAX_SCAN_FILES, maxDepth: MAX_SCAN_DEPTH },
      supported: IMPORT_FORMATS,
    }
  }

  async #allowedFile(input) {
    if (typeof input !== 'string' || !input.trim()) throw httpError('缺少文件路径', 'invalid-path', 400)
    if (input.includes('\u0000')) throw httpError('路径不合法', 'invalid-path', 400)
    const spec = formatForPath(input)
    if (!spec) throw httpError('不支持的文件类型，只能导入 ' + IMPORT_FORMATS.map(item => item.ext).join(' / '), 'unsupported-format', 400)
    const config = await this.readConfig()
    const resolved = resolve(expandHome(input, this.env))
    let real
    try {
      real = await realpath(resolved)
    } catch {
      throw httpError('文件不存在：' + resolved, 'file-not-found', 404)
    }
    let info
    try {
      info = await stat(real)
    } catch {
      throw httpError('文件不存在：' + real, 'file-not-found', 404)
    }
    if (!info.isFile()) throw httpError('不是文件：' + real, 'not-a-file', 400)
    let allowed = false
    for (const root of config.roots) {
      let realRoot
      try { realRoot = await realpath(root.path) } catch { continue }
      if (isInside(realRoot, real)) { allowed = true; break }
    }
    if (!allowed) throw httpError('文件不在扫描范围里：' + real, 'outside-root', 403)
    return { file: real, spec, size: info.size, mtimeMs: info.mtimeMs }
  }

  async #recordManaged(path, record) {
    await this.#enqueue(async () => {
      const config = await this.readConfig()
      await this.#writeConfig({ ...config, managed: { ...config.managed, [path]: record } })
    })
  }

  /**
   * 解析并导入一个本地文件。同一个路径再次导入会更新此前纳管的脑图，
   * 保留用户改过的标题/主题/布局；纳管的脑图被删掉后则新建一张。
   */
  async importFile(store, input) {
    const allowed = await this.#allowedFile(input)
    if (allowed.size > MAX_IMPORT_BYTES) {
      throw httpError('文件太大（' + (allowed.size / 1024 / 1024).toFixed(1) + 'MB），上限 ' + (MAX_IMPORT_BYTES / 1024 / 1024) + 'MB', 'file-too-large', 413)
    }
    let buffer
    try {
      buffer = await readFile(allowed.file)
    } catch (error) {
      throw httpError('读取文件失败：' + error.message, 'read-failed', 500)
    }
    const now = new Date().toISOString()
    let parsed
    try {
      parsed = parseMindMapFile(buffer, extname(allowed.file), { filename: basename(allowed.file), sourcePath: allowed.file, now })
    } catch (error) {
      throw httpError('解析失败：' + error.message, 'parse-failed', 400)
    }
    if (parsed.nodes.length === 0) throw httpError('文件里没有可导入的节点', 'empty-file', 400)

    const config = await this.readConfig()
    const previous = config.managed[allowed.file]
    let report = null
    const outcome = await store.update(current => {
      const base = current && Array.isArray(current.docs) && current.docs.length > 0
        ? current
        : { version: 1, docs: [], activeId: '', revision: 0 }
      const existing = previous ? base.docs.find(doc => doc && doc.id === previous.docId) : null
      const nodes = parsed.nodes.map(node => ({
        id: String(node.id),
        text: String(node.text ?? ''),
        parentId: typeof node.parentId === 'string' && node.parentId !== node.id ? node.parentId : null,
        x: Number.isFinite(node.x) ? node.x : 0,
        y: Number.isFinite(node.y) ? node.y : 0,
        tone: TONES.includes(node.tone) ? node.tone : 'a',
        source: node.source && typeof node.source === 'object'
          ? node.source
          : { kind: 'file', path: allowed.file, format: parsed.format },
        createdAt: typeof node.createdAt === 'string' && node.createdAt ? node.createdAt : now,
      }))
      const ids = new Set(nodes.map(node => node.id))
      for (const node of nodes) {
        if (node.parentId && !ids.has(node.parentId)) node.parentId = null
      }
      const doc = existing
        ? {
          ...existing,
          nodes,
          layout: existing.layout === 'tree-down' ? 'tree-down' : 'tree-right',
          theme: existing.theme && typeof existing.theme === 'object' ? existing.theme : { preset: 'auto' },
          view: null,
          updatedAt: now,
        }
        : {
          id: newDocId(),
          title: parsed.title || basename(allowed.file, extname(allowed.file)) || '导入的脑图',
          nodes,
          layout: parsed.layout === 'tree-down' ? 'tree-down' : 'tree-right',
          theme: { preset: 'auto' },
          view: null,
          createdAt: now,
          updatedAt: now,
        }
      const docs = existing
        ? base.docs.map(item => (item.id === doc.id ? doc : item))
        : [...base.docs, doc]
      report = {
        docId: doc.id,
        title: doc.title,
        created: !existing,
        updated: Boolean(existing),
        imported: nodes.length,
        skipped: parsed.skipped ?? 0,
        warnings: parsed.warnings ?? [],
        format: parsed.format,
        path: allowed.file,
        importedAt: now,
      }
      return { version: base.version ?? 1, docs, activeId: doc.id, revision: (base.revision ?? 0) + 1 }
    })

    await this.#recordManaged(allowed.file, {
      docId: report.docId,
      mtimeMs: allowed.mtimeMs,
      importedAt: now,
      format: parsed.format,
      size: allowed.size,
    })
    return { ...report, written: outcome.written }
  }

  /** 在访达 / 文件管理器里定位文件；只允许扫描范围内受支持的文件。 */
  async revealFile(input) {
    const allowed = await this.#allowedFile(input)
    await this.revealImpl(allowed.file)
    return { path: allowed.file }
  }
}

/** 各平台打开文件位置要执行的命令（纯函数，测试不真的拉起源管理器）。 */
export function revealCommand(target, platform = process.platform) {
  if (platform === 'darwin') return { command: 'open', args: ['-R', target] }
  if (platform === 'win32') return { command: 'explorer.exe', args: ['/select,', target] }
  if (platform === 'linux') return { command: 'xdg-open', args: [dirname(target)] }
  return null
}

export async function revealInFileManager(target, options = {}) {
  const spec = revealCommand(target, options.platform ?? process.platform)
  if (!spec) throw httpError('当前系统不支持定位文件位置', 'reveal-unsupported', 501)
  try {
    await execFileAsync(spec.command, spec.args, { timeout: 5000, windowsHide: true })
  } catch (error) {
    if (error?.code === 'ENOENT') throw httpError('找不到系统文件管理器命令：' + spec.command, 'reveal-unavailable', 501)
    throw httpError('打开文件位置失败：' + (error?.message ?? error), 'reveal-failed', 500)
  }
}
