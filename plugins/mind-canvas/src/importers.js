// 本地脑图文件解析：.canvas / .mm / .opml / .json 四种导入格式。
// 纯函数、零第三方依赖，宿主（扫描/导入）和单元测试共用这一份。
import { importJsonCanvas, estimateHeight } from './export.js'

export const IMPORT_FORMATS = [
  { ext: '.canvas', format: 'json-canvas', label: 'JSON Canvas' },
  { ext: '.mm', format: 'freemind', label: 'FreeMind' },
  { ext: '.opml', format: 'opml', label: 'OPML' },
  { ext: '.json', format: 'json', label: 'JSON' },
]

export const MAX_IMPORT_NODES = 5000
const MAX_TREE_DEPTH = 240
const TONES = ['a', 'b', 'c', 'd', 'e', 'f']
const CARD_WIDTH = 208
const COL_GAP = 92
const ROW_GAP = 22

/** 按扩展名查格式；大小写不敏感，不支持的返回 null。 */
export function formatForPath(filePath) {
  const name = String(filePath ?? '')
  const dot = name.lastIndexOf('.')
  if (dot < 0) return null
  const ext = name.slice(dot).toLowerCase()
  return IMPORT_FORMATS.find(item => item.ext === ext) ?? null
}

function baseName(filePath) {
  const name = String(filePath ?? '').split(/[\\/]/).pop() ?? ''
  return name.replace(/\.[^.]+$/, '') || name || '导入的脑图'
}

/** XML / HTML 实体解码：最常见命名实体 + 十进制/十六进制数字实体，认不出的原样保留。 */
export function decodeXml(text) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' }
  return String(text ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X'
        ? Number.parseInt(body.slice(2), 16)
        : Number.parseInt(body.slice(1), 10)
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return whole
      try { return String.fromCodePoint(code) } catch { return whole }
    }
    return named[body.toLowerCase()] ?? whole
  })
}

/** 扫出指定标签的开始/结束记号，跳过注释、CDATA、处理指令；属性里的 > 不截断标签。 */
function scanTags(text, wanted) {
  const tokens = []
  let index = 0
  const source = String(text ?? '')
  while (index < source.length) {
    const lt = source.indexOf('<', index)
    if (lt < 0) break
    if (source.startsWith('<!--', lt)) {
      const end = source.indexOf('-->', lt + 4)
      index = end < 0 ? source.length : end + 3
      continue
    }
    if (source.startsWith('<![CDATA[', lt)) {
      const end = source.indexOf(']]>', lt + 9)
      index = end < 0 ? source.length : end + 3
      continue
    }
    let cursor = lt + 1
    let quote = null
    for (; cursor < source.length; cursor += 1) {
      const char = source[cursor]
      if (quote) {
        if (char === quote) quote = null
      } else if (char === '"' || char === "'") {
        quote = char
      } else if (char === '>') {
        break
      }
    }
    if (cursor >= source.length) break
    const raw = source.slice(lt + 1, cursor)
    index = cursor + 1
    if (!raw || raw[0] === '!' || raw[0] === '?') continue
    let body = raw.trim()
    const closing = body.startsWith('/')
    if (closing) body = body.slice(1).trimStart()
    const nameMatch = /^([A-Za-z_][\w:.-]*)/.exec(body)
    if (!nameMatch) continue
    if (nameMatch[1].toLowerCase() !== wanted) continue
    if (closing) {
      tokens.push({ kind: 'close' })
      continue
    }
    let attributes = body.slice(nameMatch[1].length)
    const selfClosing = /\/\s*$/.test(attributes)
    if (selfClosing) attributes = attributes.replace(/\/\s*$/, '')
    const attrs = {}
    const attrPattern = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
    let match
    while ((match = attrPattern.exec(attributes))) {
      attrs[match[1].toLowerCase()] = decodeXml(match[2] ?? match[3] ?? '')
    }
    tokens.push({ kind: 'open', self: selfClosing, attrs })
  }
  return tokens
}

/** 把 XML 脑图（FreeMind / OPML）的嵌套 outline 变成扁平节点。 */
function parseOutlineXml(text, ext, context) {
  const tag = ext === '.mm' ? 'node' : 'outline'
  const tokens = scanTags(text, tag)
  if (tokens.length === 0) {
    throw new Error(ext === '.mm' ? '不是 FreeMind 脑图：没有找到 <node> 元素' : '不是 OPML 脑图：没有找到 <outline> 元素')
  }
  const nodes = []
  const stack = []
  let rootCount = 0
  let truncated = false
  for (const token of tokens) {
    if (token.kind === 'close') {
      if (stack.length > 0) stack.pop()
      continue
    }
    if (nodes.length >= MAX_IMPORT_NODES) {
      truncated = true
      break
    }
    const parentId = stack.length > 0 ? stack[stack.length - 1] : null
    const rawText = token.attrs.text ?? token.attrs.title ?? token.attrs._text ?? ''
    const id = 'n' + (nodes.length + 1)
    const tone = parentId
      ? (nodes.find(node => node.id === parentId)?.tone ?? 'a')
      : TONES[rootCount++ % TONES.length]
    nodes.push({
      id,
      text: String(rawText).trim() || '（未命名）',
      parentId,
      x: 0,
      y: 0,
      tone,
      source: { kind: 'file', path: context.sourcePath ?? null, format: ext === '.mm' ? 'freemind' : 'opml' },
      createdAt: context.now,
    })
    if (!token.self) stack.push(id)
  }

  const warnings = truncated ? ['节点超过 ' + MAX_IMPORT_NODES + ' 个，后面的已忽略'] : []
  let title = ''
  if (ext === '.opml') {
    const head = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(text)
    if (head) title = decodeXml(head[1].replace(/<[^>]*>/g, '')).trim()
  }
  if (!title) {
    const roots = nodes.filter(node => !node.parentId)
    if (roots.length === 1 && roots[0].text) title = roots[0].text
  }
  return {
    format: ext === '.mm' ? 'freemind' : 'opml',
    title: title || baseName(context.filename),
    nodes,
    positions: false,
    skipped: 0,
    warnings,
  }
}

function parseCanvas(raw, context) {
  const parsed = importJsonCanvas(raw, { now: context.now })
  if (parsed.nodes.length === 0) {
    throw new Error('JSON Canvas 里没有可导入的 text 节点')
  }
  return {
    format: 'json-canvas',
    title: typeof raw?.title === 'string' && raw.title.trim() ? raw.title.trim() : baseName(context.filename),
    nodes: parsed.nodes.map(node => ({
      id: node.id,
      text: typeof node.text === 'string' ? node.text : '',
      parentId: node.parentId ?? null,
      x: node.x,
      y: node.y,
      tone: node.tone ?? 'a',
      source: { kind: 'file', path: context.sourcePath ?? null, format: 'json-canvas' },
      createdAt: context.now,
    })),
    positions: true,
    skipped: parsed.skipped,
    warnings: parsed.warnings,
  }
}

/** 原始 JSON 节点：补 id、去重、修父引用、断环，并丢掉形状不对的条目。 */
function sanitizeRawNodes(rawNodes, format, context) {
  const nodes = []
  const meta = []
  const taken = new Set()
  for (let index = 0; index < rawNodes.length && nodes.length < MAX_IMPORT_NODES; index += 1) {
    const item = rawNodes[index]
    if (!item || typeof item !== 'object') continue
    let id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : 'n' + (nodes.length + 1)
    if (taken.has(id)) {
      const base = id
      let suffix = 2
      while (taken.has(base + '_' + suffix)) suffix += 1
      id = base + '_' + suffix
    }
    taken.add(id)
    nodes.push({
      id,
      text: typeof item.text === 'string' ? item.text : String(item.text ?? ''),
      parentId: null,
      x: Number.isFinite(item.x) ? item.x : undefined,
      y: Number.isFinite(item.y) ? item.y : undefined,
      tone: TONES.includes(item.tone) ? item.tone : 'a',
      source: { kind: 'file', path: context.sourcePath ?? null, format },
      createdAt: typeof item.createdAt === 'string' && item.createdAt ? item.createdAt : context.now,
    })
    meta.push({
      originalId: typeof item.id === 'string' && item.id ? item.id : null,
      originalParent: typeof item.parentId === 'string' ? item.parentId : null,
    })
  }
  const byOriginal = new Map()
  for (let index = 0; index < nodes.length; index += 1) {
    const original = meta[index].originalId
    if (original && !byOriginal.has(original)) byOriginal.set(original, nodes[index].id)
  }
  const byId = new Map(nodes.map(node => [node.id, node]))
  for (let index = 0; index < nodes.length; index += 1) {
    const parent = meta[index].originalParent
    const target = parent ? byOriginal.get(parent) : null
    nodes[index].parentId = target && target !== nodes[index].id && byId.has(target) ? target : null
  }
  for (const node of nodes) {
    const seen = new Set([node.id])
    let cursor = node.parentId
    while (cursor) {
      if (seen.has(cursor)) {
        node.parentId = null
        break
      }
      seen.add(cursor)
      cursor = byId.get(cursor)?.parentId ?? null
    }
  }
  return nodes
}

/** 无坐标的树格式：用稳定的分层布局排好，叶子按顺序往下排，父节点居中。 */
export function layoutTreeNodes(nodes) {
  const byId = new Map(nodes.map(node => [node.id, node]))
  const children = new Map(nodes.map(node => [node.id, []]))
  const roots = []
  for (const node of nodes) {
    if (node.parentId && byId.has(node.parentId)) children.get(node.parentId).push(node)
    else roots.push(node)
  }
  const depth = new Map()
  for (const root of roots) {
    const stack = [{ id: root.id, level: 0 }]
    while (stack.length) {
      const entry = stack.pop()
      if (depth.has(entry.id)) continue
      depth.set(entry.id, Math.min(entry.level, MAX_TREE_DEPTH))
      for (const child of children.get(entry.id) ?? []) {
        stack.push({ id: child.id, level: entry.level + 1 })
      }
    }
  }
  const order = []
  const seen = new Set()
  for (const root of roots) {
    const stack = [root.id]
    while (stack.length) {
      const id = stack.pop()
      if (seen.has(id)) continue
      seen.add(id)
      order.push(id)
      const kids = children.get(id) ?? []
      for (let index = kids.length - 1; index >= 0; index -= 1) stack.push(kids[index].id)
    }
  }
  const positions = new Map()
  let cursorY = 0
  for (let index = order.length - 1; index >= 0; index -= 1) {
    const id = order[index]
    const node = byId.get(id)
    const kids = children.get(id) ?? []
    let y
    if (kids.length === 0) {
      y = cursorY
      cursorY += Math.max(44, estimateHeight(node?.text)) + ROW_GAP
    } else {
      const first = positions.get(kids[0].id)
      const last = positions.get(kids[kids.length - 1].id)
      y = ((first?.y ?? 0) + (last?.y ?? 0)) / 2
    }
    positions.set(id, { x: (depth.get(id) ?? 0) * (CARD_WIDTH + COL_GAP), y })
  }
  for (const node of nodes) {
    const pos = positions.get(node.id) ?? { x: 0, y: 0 }
    node.x = pos.x
    node.y = pos.y
  }
  return nodes
}

function parseJsonFile(raw, context) {
  let doc = null
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    if (Array.isArray(raw.docs) && raw.docs.length > 0) {
      doc = raw.docs.find(item => item && item.id === raw.activeId) ?? raw.docs.find(item => item && typeof item === 'object') ?? null
    } else if (Array.isArray(raw.nodes) && (Array.isArray(raw.edges) || raw.nodes.some(item => item && typeof item.type === 'string'))) {
      return parseCanvas(raw, context)
    } else if (Array.isArray(raw.nodes)) {
      doc = raw
    }
  }
  if (!doc) throw new Error('不是可识别的脑图 JSON：里面没有 nodes 或 docs')
  const rawNodes = Array.isArray(doc.nodes) ? doc.nodes : []
  if (rawNodes.length === 0) throw new Error('JSON 里没有可导入的节点')
  const nodes = sanitizeRawNodes(rawNodes, 'json', context)
  if (nodes.length === 0) throw new Error('JSON 里没有可导入的节点')
  const positions = nodes.every(node => Number.isFinite(node.x) && Number.isFinite(node.y))
  if (!positions) layoutTreeNodes(nodes)
  return {
    format: 'json',
    title: typeof doc.title === 'string' && doc.title.trim() ? doc.title.trim() : baseName(context.filename),
    nodes,
    positions,
    layout: doc.layout === 'tree-down' ? 'tree-down' : 'tree-right',
    skipped: 0,
    warnings: [],
  }
}

/**
 * 解析一份本地脑图文件。
 * @param {string} text - 文件内容（UTF-8）。
 * @param {string} ext - 扩展名，如 ".canvas"。
 * @param {{filename?: string, sourcePath?: string, now?: string}} [options]
 */
export function parseMindMapFile(text, ext, options = {}) {
  const normalizedExt = String(ext ?? '').toLowerCase()
  const context = {
    now: typeof options.now === 'string' ? options.now : new Date().toISOString(),
    filename: options.filename ?? ('mindmap' + normalizedExt),
    sourcePath: options.sourcePath ?? null,
  }
  const content = String(text ?? '').replace(/^\uFEFF/, '')
  switch (normalizedExt) {
    case '.canvas': {
      let raw
      try { raw = JSON.parse(content) } catch (error) { throw new Error('不是合法 JSON：' + error.message) }
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('JSON Canvas 顶层必须是一个对象')
      return parseCanvas(raw, context)
    }
    case '.json': {
      let raw
      try { raw = JSON.parse(content) } catch (error) { throw new Error('不是合法 JSON：' + error.message) }
      return parseJsonFile(raw, context)
    }
    case '.mm':
    case '.opml': {
      const parsed = parseOutlineXml(content, normalizedExt, context)
      layoutTreeNodes(parsed.nodes)
      return parsed
    }
    default:
      throw new Error('不支持的脑图格式：' + (normalizedExt || '(无扩展名)'))
  }
}
