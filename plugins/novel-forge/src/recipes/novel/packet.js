// packet.js — 单章材料包：把已取出的材料按固定优先级装进 contextBudget。
// 契约：docs/architecture-v2.md §5.2。
// 本模块不读盘、不调模型、不 import canon：canonText 由调用方格式化后传入。
import { assemble } from '../../forge/budget.js'
import { KIND } from '../../forge/materials.js'
import { TRUNCATE_MARK, truncate } from '../../forge/text.js'
import { splitLaunchPrompt } from './launch-prompt.js'

const DEFAULT_BUDGET = 12000
const DEFAULT_WORDS = 3000
const DEFAULT_POV = '第三人称限知'
const DEFAULT_BANNED = ['……', '突然', '不由得']

const BEAT_FIELDS = [
  ['goal', '目标'],
  ['conflict', '冲突'],
  ['turn', '转折'],
  ['hook', '钩子'],
  ['rhythm', '节奏'],
  ['pacing', '节奏'],
]

const SCENE_FIELDS = [
  ['goal', '目标'],
  ['obstacle', '障碍'],
  ['conflict', '冲突'],
  ['turn', '转折'],
  ['detail', '细节'],
  ['payoff', '爽点'],
  ['info', '信息'],
  ['hook', '钩子'],
  ['when', '时间'],
  ['where', '地点'],
]

/** 分片固定表（实际拼装顺序由 priority 决定）。 */
export const SLICE_SPEC = [
  { name: 'brief', title: '写作要求', cap: 900, priority: 0, required: true },
  { name: 'beats', title: '本章细纲', cap: 2500, priority: 1, required: false },
  { name: 'previous', title: '上一章结尾', cap: 800, priority: 2, required: false },
  { name: 'recent', title: '最近三章', cap: 1200, priority: 2, required: false },
  { name: 'digest', title: '本卷前情', cap: 1000, priority: 3, required: false },
  { name: 'canon', title: '正典', cap: 3200, priority: 3, required: false },
  { name: 'cast', title: '本章出场人物', cap: 1500, priority: 4, required: false },
  { name: 'next', title: '下一章目标', cap: 300, priority: 5, required: false },
  { name: 'style', title: '文风', cap: 1200, priority: 6, required: false },
  // v0.3：追加而非插入。assemble() 按 priority 排序，数组下标不再代表拼装顺序，
  // 所以下面统一用 byName() 取 spec，别再写死 SLICE_SPEC[n]。
  { name: 'world', title: '世界设定', cap: 600, priority: 2, required: false },
  { name: 'pitch', title: '商业定位', cap: 300, priority: 5, required: false },
  // 追加而非插入；实际拼装顺序由 priority 决定。
  { name: 'genre', title: '类型锚', cap: 220, priority: 1, required: false },
]

/** 按名字取分片定义；拼装顺序由 priority 决定，不靠数组下标。 */
export function sliceOf(name) {
  const spec = SLICE_SPEC.find((item) => item.name === name)
  if (!spec) throw new Error(`unknown slice: ${name}`)
  return spec
}

const REVISION_SPEC = { name: 'revision', title: '需修正', cap: 1500, priority: 0, required: true }

// v0.4：到期线索独立成片（priority 2 排在 canon 的 3 之前）。与 revision 一样
// 不写进 SLICE_SPEC：那份数组是 §5.2 的固定契约，追加会改变它的严格快照。
// 文本由 chapter.js 从 canon.threads 筛好后传入，packet 不反解析 canonText。
export const DUE_THREADS_SPEC = { name: 'dueThreads', title: '到期待收线索', cap: 600, priority: 2, required: true }

export const LORE_SPEC = { name: 'lore', title: '世界书', cap: 600, priority: 2, required: false }
export const MATERIALS_SPEC = { name: 'materials', title: '素材', cap: 600, priority: 2, required: false }

export function materialsTextOf(entries) {
  if (!Array.isArray(entries)) return ''
  return entries
    .filter(entry => typeof entry?.kind === 'string' && Object.hasOwn(KIND, entry.kind)
      && typeof entry.title === 'string' && typeof entry.text === 'string' && entry.text.trim())
    .map(({ kind, title, text }) => `【${KIND[kind]}·${title}】\n${text}`)
    .join('\n\n')
}

const foldAscii = value => value.replace(/[A-Z]/g, letter => letter.toLowerCase())

export function loreHaystack(chapter, beats) {
  return [chapter?.title ?? '', chapter?.goal ?? '', JSON.stringify(beats ?? null)].join('\n')
}

export function loreTextOf(entries, haystack) {
  if (!Array.isArray(entries)) return ''
  const folded = foldAscii(haystack)
  const cap = sliceBodyCap(LORE_SPEC)
  const blocks = []
  let remaining = cap
  for (const entry of entries) {
    if (typeof entry?.title !== 'string' || typeof entry.text !== 'string' || !entry.text) continue
    const keywordHit = Array.isArray(entry.keywords) && entry.keywords.some(
      key => typeof key === 'string' && key.trim() && folded.includes(foldAscii(key)),
    )
    if (entry.constant !== true && !keywordHit) {
      if (typeof entry.regex !== 'string' || !entry.regex) continue
      try {
        if (!new RegExp(entry.regex).test(haystack)) continue
      } catch {
        continue
      }
    }
    const title = `【${entry.title}】`
    const separatorCost = blocks.length ? 2 : 0
    const room = remaining - separatorCost
    const block = title + entry.text
    if (block.length <= room) {
      blocks.push(block)
      remaining -= block.length + separatorCost
      continue
    }
    if (room >= title.length + TRUNCATE_MARK.length) {
      blocks.push(title + truncate(entry.text, room - title.length))
    } else {
      // 给截断标记留空间，避免在分片末尾出现半个条目标题。
      if (room >= TRUNCATE_MARK.length) blocks.push(TRUNCATE_MARK)
      else if (remaining >= TRUNCATE_MARK.length) return blocks.join('\n\n') + TRUNCATE_MARK
    }
    break
  }
  return blocks.join('\n\n')
}

function textOf(value) {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function clipValue(value, max = 600) {
  const text = textOf(value)
  return text.length > max ? `${text.slice(0, max)}…` : text
}

function render(slice) {
  return slice.title ? `## ${slice.title}\n${slice.text}` : slice.text
}

/**
 * 分片正文的可用字符数：`cap` 记在「渲染后的整块」上（`## 标题\n` 这层也算），
 * 而 canonTextFor / characterBrief / dueThreadsText / fit(styleSample) 都是按 cap 生成的，
 * 直接塞进来会在分片填满时被 assemble 再切掉末尾几字——把「…（已截断）」标记或
 * 到期线索的提示语切成半句，且不带任何截断标记。所以在这里先把标题开销让出来。
 */
export function sliceBodyCap(spec) {
  const cap = Number(spec?.cap)
  if (!Number.isFinite(cap)) return Infinity
  const overhead = spec?.title ? `## ${spec.title}\n`.length : 0
  return Math.max(0, Math.floor(cap) - overhead)
}

function normalizeBeats(beats) {
  if (beats === undefined || beats === null) return ''
  if (typeof beats === 'string') return beats.trim()
  if (Array.isArray(beats)) return renderScenes(beats)
  if (typeof beats !== 'object') return textOf(beats)

  const lines = []
  const seen = new Set()
  for (const [key, label] of BEAT_FIELDS) {
    if (seen.has(label)) continue
    const value = beats[key]
    if (value === undefined || value === null || value === '') continue
    seen.add(label)
    lines.push(`${label}：${textOf(value)}`)
  }
  if (Array.isArray(beats.beats) && beats.beats.length > 0) {
    lines.push(`节拍：\n${renderScenes(beats.beats)}`)
  }
  if (Array.isArray(beats.scenes) && beats.scenes.length > 0) {
    lines.push(`场景：\n${renderScenes(beats.scenes)}`)
  }
  // 未知字段 JSON 化后截断，保证材料不丢但也不撑爆分片。
  const known = new Set(['goal', 'conflict', 'turn', 'hook', 'rhythm', 'pacing', 'beats', 'scenes'])
  for (const [key, value] of Object.entries(beats)) {
    if (known.has(key)) continue
    if (value === undefined || value === null) continue
    lines.push(`${key}：${clipValue(value, 400)}`)
  }
  return lines.join('\n')
}

function renderScenes(scenes) {
  return scenes
    .map((scene, index) => {
      if (typeof scene === 'string') return `- 场景 ${index + 1}：${scene}`
      if (!scene || typeof scene !== 'object') return `- 场景 ${index + 1}：${textOf(scene)}`
      const parts = []
      for (const [key, label] of SCENE_FIELDS) {
        if (scene[key] === undefined || scene[key] === null || scene[key] === '') continue
        parts.push(`${label}：${clipValue(scene[key], 200)}`)
      }
      const body = parts.length > 0 ? parts.join('；') : clipValue(scene, 400)
      return `- 场景 ${index + 1}：${body}`
    })
    .join('\n')
}

function formatFindings(findings) {
  if (findings === undefined || findings === null) return ''
  if (typeof findings === 'string') return findings.trim()
  if (Array.isArray(findings)) {
    return findings
      .map((item, index) => {
        if (typeof item === 'string') return `${index + 1}. ${item}`
        return `${index + 1}. ${clipValue(item, 400)}`
      })
      .join('\n')
  }
  if (typeof findings === 'object') {
    const lines = []
    for (const [key, value] of Object.entries(findings)) {
      if (value === undefined || value === null) continue
      if (Array.isArray(value)) lines.push(`${key}：\n${value.map((v) => `- ${clipValue(v, 300)}`).join('\n')}`)
      else lines.push(`${key}：${clipValue(value, 500)}`)
    }
    return lines.join('\n')
  }
  return textOf(findings)
}

/**
 * 本章硬性写作要求。
 * @param {{params?:object, chapter?:object}} input
 * @returns {{words:number, pov:string, banned:string[]}}
 */
export function chapterRequirements({ params, chapter } = {}) {
  const p = params && typeof params === 'object' ? params : {}
  const c = chapter && typeof chapter === 'object' ? chapter : {}
  const rawWords = Number(c.words ?? p.wordsPerChapter)
  const words = Number.isFinite(rawWords) && rawWords > 0 ? Math.round(rawWords) : DEFAULT_WORDS
  const pov = textOf(c.pov ?? p.pov).trim() || DEFAULT_POV
  return { words, pov, banned: [...DEFAULT_BANNED] }
}

function renderBrief({ params, chapter, volume, mode }) {
  const c = chapter && typeof chapter === 'object' ? chapter : {}
  const req = chapterRequirements({ params, chapter })
  const lines = []
  const id = textOf(c.id).trim()
  const title = textOf(c.title).trim()
  lines.push(id ? `章号：${id}` : '章号：（待定）')
  lines.push(`标题：${title || '（未命名）'}`)
  const volumeTitle = textOf(volume?.title).trim()
  if (volumeTitle) lines.push(`所属卷：${volumeTitle}`)
  lines.push(`本章目标：${textOf(c.goal).trim() || '（未给出，按细纲推进）'}`)
  if (c.conflict) lines.push(`核心冲突：${textOf(c.conflict)}`)
  if (c.turn) lines.push(`关键转折：${textOf(c.turn)}`)
  // v0.3：卷纲排好的钩子/爽点/信息差，必须写进正文作者的写作要求里，否则只是账本字段。
  const hookText = textOf(c.hook).trim()
  if (hookText) {
    const kind = textOf(c.hookType).trim()
    const strength = Number(c.hookStrength) || 0
    const tag = [kind, strength ? `强度 ${strength}/5` : ''].filter(Boolean).join('，')
    lines.push(`本章钩子：${hookText}${tag ? `（${tag}）` : ''}`)
  }
  const payoffText = textOf(c.payoff?.text).trim()
  if (payoffText) {
    const level = textOf(c.payoff?.level).trim()
    lines.push(`本章爽点：${payoffText}${level ? `（${level}）` : ''}`)
  }
  const readerLearns = textOf(c.infoDrop?.readerLearns).trim()
  const characterLoses = textOf(c.infoDrop?.characterLoses).trim()
  if (readerLearns || characterLoses) {
    const parts = []
    if (readerLearns) parts.push(`读者知道：${readerLearns}`)
    if (characterLoses) parts.push(`主角失去：${characterLoses}`)
    lines.push(`信息差：${parts.join('；')}`)
  }
  if (Array.isArray(c.threadDue) && c.threadDue.length) {
    const due = c.threadDue.map((item) => textOf(item).trim()).filter(Boolean)
    if (due.length) lines.push(`本章回收：${due.join('、')}`)
  }
  lines.push(`视角：${req.pov}`)
  lines.push(
    `字数要求：${req.words} 字左右（${Math.round(req.words * 0.9)}–${Math.round(req.words * 1.15)} 字之间，不足则补场景与人物反应，不要注水）`,
  )
  lines.push(`禁语：${req.banned.join('、')}（正文中不得出现）`)
  lines.push('输出格式：先写正文；正文结束后输出 <<<SUMMARY>>> 与本章摘要；摘要结束后输出 <<<CANON>>> 与正典补丁 JSON。')
  if (mode === 'revise') lines.push('本次为修订：优先落实【需修正】中的问题，保留原文骨架，不要整章重写。')
  lines.push('不要写下一章的内容，也不要提前解决下一章的悬念。')
  return lines.join('\n')
}

function renderPrevious(previous, previousSummary) {
  const p = previous && typeof previous === 'object' ? previous : {}
  const summary = textOf(previousSummary).trim()
  const hook = textOf(p.hook).trim()
  if (!summary && !hook && !p.id && !p.title) return ''
  const head = [textOf(p.id).trim(), textOf(p.title).trim()].filter(Boolean).join(' · ')
  const lines = []
  if (head) lines.push(head)
  if (summary) lines.push(summary)
  if (hook) lines.push(`钩子：${hook}`)
  return lines.join('\n')
}

function renderRecent(recentSummaries) {
  if (!Array.isArray(recentSummaries)) return ''
  const items = recentSummaries.slice(-3)
  if (items.length === 0) return ''
  return items
    .map((item, index) => {
      if (item && typeof item === 'object') {
        const id = textOf(item.id ?? item.chapter).trim()
        const body = textOf(item.text ?? item.summary ?? item.text).trim()
        return `- ${id || `前第 ${items.length - index} 章`}：${body}`
      }
      return `- ${textOf(item)}`
    })
    .join('\n')
}

function renderStyle(params, styleSample) {
  const p = params && typeof params === 'object' ? params : {}
  const lines = []
  const guide = truncate(splitLaunchPrompt(p.launchPrompt).style, 400) || textOf(p.styleGuide).trim()
  const tone = textOf(p.tone).trim()
  if (guide) lines.push(`风格要求：${guide}`)
  else if (tone) lines.push(`文风：${tone}`)
  const sample = textOf(styleSample).trim()
  if (sample) lines.push(`风格样本：\n${sample}`)
  return lines.join('\n')
}

/**
 * 拼装单章材料包。
 * @param {object} [input]
 * @returns {{text:string, report:object, sections:Record<string,string>}}
 */
export function buildPacket(input = {}) {
  const source = input && typeof input === 'object' ? input : {}
  const params = source.params && typeof source.params === 'object' ? source.params : {}
  const chapter = source.chapter && typeof source.chapter === 'object' ? source.chapter : {}
  const volume = source.volume && typeof source.volume === 'object' ? source.volume : null
  const mode = source.mode === 'revise' ? 'revise' : 'draft'
  const budgetRaw = Number(params.contextBudget)
  const budget = Number.isFinite(budgetRaw) && budgetRaw > 0 ? budgetRaw : DEFAULT_BUDGET

  const slices = []
  const push = (spec, text) => {
    if (!text) return
    slices.push({
      name: spec.name,
      title: spec.title,
      text: truncate(text, sliceBodyCap(spec)),
      cap: spec.cap,
      priority: spec.priority,
      required: spec.required,
    })
  }

  const loreText = textOf(source.loreText).trim()
  const loreSize = loreText ? Math.min(LORE_SPEC.cap, render({ ...LORE_SPEC, text: loreText }).length) : 0
  // 满额写作要求与世界书加分隔符共 1502 字。紧预算时让出至多两字。
  const brief = sliceOf('brief')
  const dueThreadsText = textOf(source.dueThreads)
  const dueThreadsSize = dueThreadsText
    ? render({ ...DUE_THREADS_SPEC, text: truncate(dueThreadsText, DUE_THREADS_SPEC.cap) }).length + 2
    : 0
  const briefCap = budget >= 1500 && mode === 'draft' && loreSize
    ? Math.min(brief.cap, Math.floor(budget) - loreSize - dueThreadsSize - 2)
    : brief.cap
  push({ ...brief, cap: briefCap }, renderBrief({ params, chapter, volume, mode }))
  if (mode === 'revise') {
    const findings = formatFindings(source.revisionFindings)
    if (findings) push(REVISION_SPEC, findings)
  }
  push(sliceOf('genre'), textOf(source.genreText))
  push(sliceOf('beats'), normalizeBeats(source.beats))
  push(sliceOf('previous'), renderPrevious(source.previous, source.previousSummary))
  push(sliceOf('recent'), renderRecent(source.recentSummaries))
  if (source.dueThreads) push(DUE_THREADS_SPEC, textOf(source.dueThreads))
  push(LORE_SPEC, loreText)
  push(MATERIALS_SPEC, textOf(source.materialsText).trim())
  if (source.worldBrief) push(sliceOf('world'), textOf(source.worldBrief))
  if (source.volumeDigest) push(sliceOf('digest'), textOf(source.volumeDigest))
  if (source.canonText) push(sliceOf('canon'), textOf(source.canonText))
  if (source.castBrief) push(sliceOf('cast'), textOf(source.castBrief))
  if (source.nextChapterGoal) push(sliceOf('next'), textOf(source.nextChapterGoal))
  if (source.pitchText) push(sliceOf('pitch'), textOf(source.pitchText))
  push(sliceOf('style'), renderStyle(params, source.styleSample))

  const required = slices.filter(slice => slice.required)
  const roomForLore = budget - required.reduce((used, slice) => used + render(slice).length + 2, 0)
  // 空间足够时先锁定世界书的预算，输出位置仍由 slices 的顺序决定。
  const allocatedSlices = loreSize && loreSize <= roomForLore
    ? slices.map(slice => slice.name === LORE_SPEC.name ? { ...slice, required: true } : slice)
    : slices
  let { text, report } = assemble({ slices: allocatedSlices, budget })
  const loreRow = report.slices.find(slice => slice.name === LORE_SPEC.name)
  if (loreRow?.truncated) {
    // 比硬预算还紧时整块让出，避免正文中出现半个标题或半条世界书。
    ;({ text, report } = assemble({ slices: slices.filter(slice => slice.name !== LORE_SPEC.name), budget }))
    report.slices.splice(slices.findIndex(slice => slice.name === LORE_SPEC.name), 0, {
      ...loreRow, chars: 0, allocated: 0, truncated: false, dropped: true,
    })
  }

  // 超预算被裁的判据：分片被整片丢掉，或整块被预算（而不是自己的 cap）截短。
  // index.js 的两条 warn 读的就是这个字段——在此之前它从没被生产过，那两条提示是死的。
  const overBudget = Boolean(
    report.hardTruncated || report.slices.some((slice) => slice.dropped || slice.truncated),
  )

  // sections 只保留真正进入正文的片段，值与正文中的块逐字一致（含标题行）。
  const sections = {}
  for (const slice of slices) {
    const row = report.slices.find((item) => item.name === slice.name)
    if (!row || row.allocated <= 0) continue
    sections[slice.name] = render(slice).slice(0, row.allocated)
  }

  return { text, report: { ...report, overBudget }, sections }
}
