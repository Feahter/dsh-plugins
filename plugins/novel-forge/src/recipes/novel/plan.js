// plan.js — 长篇 v0.2 的「脚本建骨架 + 卷纲惰性展开」纯函数层。
//
// 契约：docs/architecture-v2.md §2 / §3 / §7。
// 所有导出都是确定性的、零 IO、不调模型、不 import canon/packet：
//   - 卷数/每卷章数/章节 id 由脚本发号（模型给的 id 一律丢弃）
//   - 卷纲只在要写这一卷时合并进来，重复合并幂等
//   - nextActions 只读 outline + 参数 + 已写/已审集合，给出下一步动作
import { chapterId } from './outline.js'

// 全书最多 40 卷：卷列表要能被 spine 的一次模型调用写完。
// （注意：不是「单卷最多 40 章」；3000 章时每卷 75 章、共 40 卷。）
export const VOLUME_LIMIT = 40

function toCount(value, fallback = 0) {
  const n = Math.floor(Number(value))
  return Number.isFinite(n) && n > 0 ? n : fallback
}

function text(value) {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

function textList(value) {
  if (!Array.isArray(value)) return []
  const out = []
  for (const entry of value) {
    const name = text(entry)
    if (name) out.push(name)
  }
  return [...new Set(out)]
}

/**
 * opens 允许两种写法：纯文本，或 { text, dueIn }。
 * dueIn 是「预计第几章回收」的绝对章号；缺省时由 canon 用开线卷末章兜底。
 */
export function normalizeOpens(value) {
  if (!Array.isArray(value)) return []
  const out = []
  for (const entry of value) {
    if (entry && typeof entry === 'object') {
      const body = text(entry.text ?? entry.title ?? entry.name)
      if (!body) continue
      const due = Math.floor(Number(entry.dueIn))
      out.push(Number.isFinite(due) && due >= 1 ? { text: body, dueIn: due } : body)
      continue
    }
    const body = text(entry)
    if (body) out.push(body)
  }
  return out
}

/** 卷级爽点排期：atChapter 是全局绝对章号，level 只认 medium / large。 */
export function normalizePayoffs(value) {
  if (!Array.isArray(value)) return []
  const out = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue
    const at = Math.floor(Number(entry.atChapter))
    const level = text(entry.level)
    const body = clipText(entry.text, 40)
    if (!Number.isFinite(at) || at < 1 || !body) continue
    out.push({ atChapter: at, level: level === 'large' ? 'large' : 'medium', text: body })
  }
  return out.slice(0, 3)
}

function clipText(value, max) {
  const body = text(value)
  return body.length > max ? body.slice(0, max) : body
}

function castNames(value) {
  if (!Array.isArray(value)) return []
  const names = []
  for (const entry of value) {
    if (typeof entry === 'string') {
      const name = entry.trim()
      if (name) names.push(name)
    } else if (entry && typeof entry === 'object' && typeof entry.name === 'string') {
      const name = entry.name.trim()
      if (name) names.push(name)
    }
  }
  return [...new Set(names)]
}

function chapterTotal(outline, fallback = 0) {
  return toCount(outline?.totalChapters, fallback)
}

/**
 * 章号：优先 index，其次 ch0012 里的数字。没有章号返回 0。
 * 手写的锚点卷保留自己的章号；只有完全没号的行才由合并重新发号。
 */
function chapterNumberOf(chapter) {
  const direct = Math.floor(Number(chapter?.index ?? chapter?.no))
  if (Number.isFinite(direct) && direct > 0) return direct
  const matched = /^ch(\d+)$/i.exec(String(chapter?.id ?? ''))
  return matched ? Number(matched[1]) : 0
}

/**
 * 实际每卷章数：先把入参 clamp 到 10–60；如果这样会超过 40 卷，
 * 抬到 ceil(chapters / 40)，保证卷数 ≤ 40。
 * @param {number} chapters
 * @param {number} [chaptersPerVolume=30]
 * @returns {number}
 */
export function effectivePerVolume(chapters, chaptersPerVolume = 30) {
  const total = Math.max(0, Math.floor(Number(chapters) || 0))
  let per = Math.floor(Number(chaptersPerVolume))
  if (!Number.isFinite(per)) per = 30
  per = Math.min(60, Math.max(10, per))
  if (total > 0 && total / per > VOLUME_LIMIT) {
    per = Math.max(1, Math.ceil(total / VOLUME_LIMIT))
  }
  return per
}

/** 卷数 = ceil(chapters / effectivePerVolume)。 */
export function volumeCount(chapters, chaptersPerVolume = 30) {
  const total = Math.max(0, Math.floor(Number(chapters) || 0))
  if (total <= 0) return 0
  return Math.ceil(total / effectivePerVolume(total, chaptersPerVolume))
}

/** 1 → 'v01'；>99 时自然变宽（v100），不截断。 */
export function volumeId(index) {
  const n = Math.max(1, Math.floor(Number(index) || 1))
  return `v${String(n).padStart(2, '0')}`
}

/**
 * 纯脚本建骨架：0 次模型调用。
 * 章数按卷均分（前 n-1 卷 floor，最后一卷拿余数），章表为空、planned:false。
 * @param {{chapters:number, chaptersPerVolume?:number, spine?:object, language?:string, midpointChapter?:number}} input
 * @returns {object} outline v2
 */
export function buildOutlineSkeleton({ chapters, chaptersPerVolume = 30, spine, language = 'zh', midpointChapter } = {}) {
  const total = Math.max(0, Math.floor(Number(chapters) || 0))
  const count = volumeCount(total, chaptersPerVolume)
  const spineVolumes = Array.isArray(spine?.volumes) ? spine.volumes : []
  const base = count > 0 ? Math.floor(total / count) : 0

  const volumes = []
  for (let i = 0; i < count; i += 1) {
    const source = spineVolumes[i] && typeof spineVolumes[i] === 'object' ? spineVolumes[i] : {}
    const target = i === count - 1 ? total - base * (count - 1) : base
    volumes.push({
      id: volumeId(i + 1),
      index: i + 1,
      title: text(source.title) || `第 ${i + 1} 卷`,
      goal: text(source.goal ?? source.purpose),
      arc: text(source.arc),
      cast: castNames(source.cast),
      opens: normalizeOpens(source.opens),
      closes: textList(source.closes),
      payoffs: normalizePayoffs(source.payoffs),
      cliffhanger: clipText(source.cliffhanger, 40),
      unitArcs: textList(source.unitArcs).slice(0, 3),
      targetChapters: target,
      planned: false,
      chapterIds: [],
    })
  }

  // midpointChapter 是全书字段（章节号），不写进章表/卷表；缺省或非法时完全不出现。
  const midpoint = Number(midpointChapter)

  return {
    version: 2,
    totalChapters: total,
    language: text(language) || 'zh',
    volumes,
    chapters: [],
    ...(Number.isFinite(midpoint) && midpoint > 0 ? { midpointChapter: midpoint } : {}),
  }
}

/** 按卷 id 找卷；找不到返回 null。 */
export function volumeById(outline, id) {
  if (!outline || !id) return null
  return (outline.volumes ?? []).find((volume) => volume?.id === id) ?? null
}

/** 章节所属卷；找不到返回 null。 */
export function volumeOfChapter(outline, chapterIdValue) {
  if (!outline || !chapterIdValue) return null
  const chapter = (outline.chapters ?? []).find((item) => item?.id === chapterIdValue)
  if (!chapter) return null
  if (chapter.volume) {
    const byField = volumeById(outline, chapter.volume)
    if (byField) return byField
  }
  return (outline.volumes ?? []).find((volume) => (volume?.chapterIds ?? []).includes(chapterIdValue)) ?? null
}

const HOOK_TYPES = ['悬念', '危机', '反转', '期待', '情感', '信息差']
const TRACKS = ['unit', 'main', 'both']
const PAYOFF_LEVELS = ['none', 'small', 'medium', 'large']

function hookStrengthOf(value) {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return 0
  return Math.min(5, Math.max(1, n))
}

function payoffOf(value) {
  if (value && typeof value === 'object') {
    const level = text(value.level)
    const body = text(value.text)
    if (!level && !body) return null
    return { level: PAYOFF_LEVELS.includes(level) ? level : 'small', text: body }
  }
  const body = text(value)
  return body ? { level: 'small', text: body } : null
}

function infoDropOf(value) {
  if (value && typeof value === 'object') {
    const readerLearns = text(value.readerLearns)
    const characterLoses = text(value.characterLoses)
    return readerLearns || characterLoses ? { readerLearns, characterLoses } : null
  }
  const body = text(value)
  return body ? { readerLearns: body, characterLoses: '' } : null
}

/**
 * 章级字段的单一白名单：卷纲合并与后续读盘都走这里。
 * v0.3 新增的网文节奏字段全部可选；旧数据没有就返回空值，读侧不报错。
 */
function chapterFields(entry) {
  const source = entry && typeof entry === 'object' ? entry : {}
  const hookType = text(source.hookType)
  const track = text(source.track)
  const threadDue = Array.isArray(source.threadDue)
    ? source.threadDue.map((item) => text(item)).filter(Boolean).slice(0, 3)
    : []
  return {
    title: text(source.title),
    goal: text(source.goal),
    conflict: text(source.conflict),
    turn: text(source.turn),
    hook: text(source.hook),
    pov: text(source.pov),
    when: text(source.when),
    where: text(source.where),
    cast: castNames(source.cast),
    hookType: HOOK_TYPES.includes(hookType) ? hookType : '',
    hookStrength: hookStrengthOf(source.hookStrength),
    payoff: payoffOf(source.payoff),
    infoDrop: infoDropOf(source.infoDrop),
    track: TRACKS.includes(track) ? track : '',
    unitArc: text(source.unitArc),
    threadDue,
  }
}

function normalizeVolumeChapters(list) {
  if (!Array.isArray(list)) return []
  const out = []
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue
    out.push({ ...chapterFields(entry), no: chapterNumberOf(entry) })
  }
  return out
}

function existingChaptersOf(outline, volume) {
  const byId = new Map((outline.chapters ?? []).filter(Boolean).map((chapter) => [chapter.id, chapter]))
  const ids = Array.isArray(volume.chapterIds) ? volume.chapterIds : []
  const fromIds = ids.map((id) => byId.get(id)).filter(Boolean)
  if (fromIds.length > 0) return fromIds
  return (outline.chapters ?? []).filter((chapter) => chapter?.volume === volume.id)
}

/**
 * 合并某卷的章表：先剔除该卷旧章节，再从该卷起点续号，保持全局按 index 升序。
 * 模型给的 id 一律丢弃。纯函数，重复调用幂等。
 * @param {object} outline v2 outline
 * @param {string} volumeIdValue 目标卷 id（v01…）
 * @param {Array<object>} chapters 该卷章表
 * @returns {object} 新 outline
 */
export function mergeVolumeChapters(outline, volumeIdValue, chapters) {
  if (!isV2(outline)) return outline
  const volumes = Array.isArray(outline.volumes) ? outline.volumes : []
  const targetIndex = volumes.findIndex((volume) => volume?.id === volumeIdValue)
  if (targetIndex < 0) return outline

  const incoming = normalizeVolumeChapters(chapters)
  const perVolume = volumes.map((volume, index) => {
    if (index === targetIndex) return incoming
    return existingChaptersOf(outline, volume).map((chapter) => ({
      ...chapterFields(chapter),
      no: chapterNumberOf(chapter),
    }))
  })

  const total = chapterTotal(
    outline,
    perVolume.reduce((sum, list) => sum + list.length, 0),
  )
  // 卷窗口（序章号到卷末）：未完成的锚点卷保留 targetChapters 的整卷容量，
  // 手写锚点（例如 51–60、65…100）不会被后续卷的展开挤掉编号；
  // 重新规划（旧卷已 planned:true）则按本次给的行数收缩，与 volumePromptContext
  // 的 startChapter 口径一致。
  const nextChapters = []
  const nextVolumes = []
  const used = new Set()
  let start = 0
  for (let index = 0; index < volumes.length; index += 1) {
    const volume = volumes[index]
    const list = perVolume[index].map((row) => ({ ...row }))
    const plannedBefore = volume?.planned === true
    const oldTarget = Math.max(0, Math.floor(Number(volume?.targetChapters) || 0))
    const window = index === targetIndex && plannedBefore
      ? Math.max(1, list.length)
      : Math.max(1, oldTarget, list.length)
    const explicit = list.map((row) => Number(row.no))
    const fits = list.length > 0
      && explicit.every((no) => Number.isFinite(no) && no >= start + 1 && no <= start + window && !used.has(no))
      && new Set(explicit).size === list.length
    if (fits) {
      for (const no of explicit) used.add(no)
    } else {
      let next = start + 1
      for (const row of list) {
        while (used.has(next)) next += 1
        row.no = next
        used.add(next)
      }
    }
    list.sort((a, b) => Number(a.no) - Number(b.no))
    const merged = list.map((chapter) => {
      const no = Number(chapter.no)
      return {
        id: chapterId(no - 1, total),
        index: no,
        volume: volume.id,
        title: chapter.title || `第 ${no} 章`,
        goal: chapter.goal,
        conflict: chapter.conflict,
        turn: chapter.turn,
        hook: chapter.hook,
        pov: chapter.pov,
        when: chapter.when,
        where: chapter.where,
        cast: chapter.cast,
        hookType: chapter.hookType,
        hookStrength: chapter.hookStrength,
        payoff: chapter.payoff,
        infoDrop: chapter.infoDrop,
        track: chapter.track,
        unitArc: chapter.unitArc,
        threadDue: chapter.threadDue,
      }
    })
    nextChapters.push(...merged)
    const { anchored: _anchored, ...volumeRest } = volume
    nextVolumes.push({
      ...volumeRest,
      targetChapters: window,
      planned: merged.length > 0 && merged.length >= window,
      chapterIds: merged.map((chapter) => chapter.id),
      ...(merged.length > 0 && merged.length < window ? { anchored: true } : {}),
    })
    start += window
  }

  return {
    ...outline,
    version: 2,
    totalChapters: total,
    volumes: nextVolumes,
    chapters: nextChapters,
  }
}

/** 是否 v2 卷章大纲。 */
export function isV2(outline) {
  return Boolean(outline) && typeof outline === 'object' && Number(outline.version) === 2
}

function chunk(list, size) {
  const out = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

function v1Chapter(chapter) {
  return {
    // v1 章 id 是草稿的落盘键：迁移必须原样保留，不能按 params.chapters 重算宽度。
    id: text(chapter?.id),
    title: text(chapter?.title),
    goal: text(chapter?.goal),
    conflict: text(chapter?.conflict),
    turn: text(chapter?.turn),
    hook: text(chapter?.hook),
    pov: text(chapter?.pov),
    when: text(chapter?.when),
    where: text(chapter?.where),
    cast: castNames(chapter?.cast),
  }
}

/**
 * v1 outline → v2（幂等）。v1 已有的章 id 原样保留（草稿按 id 落盘）；
 * 只有原本没有 id 的章才发号。卷归属优先沿用 `volumes[].chapters`，
 * 没有归属时按 effectivePerVolume 均分。
 * @param {object} outline
 * @param {{params?:object}} [options]
 * @returns {object} outline v2
 */
export function migrateOutline(outline, { params = {} } = {}) {
  if (isV2(outline)) return outline
  const source = outline && typeof outline === 'object' ? outline : {}
  const v1Volumes = Array.isArray(source.volumes) ? source.volumes : []

  let rawChapters = Array.isArray(source.chapters) ? source.chapters.slice() : null
  if (!rawChapters) {
    rawChapters = []
    for (const volume of v1Volumes) {
      if (Array.isArray(volume?.chapters)) rawChapters.push(...volume.chapters)
    }
  }

  const counts = v1Volumes.map((volume) => (Array.isArray(volume?.chapters) ? volume.chapters.length : 0))
  const assigned = counts.reduce((sum, n) => sum + n, 0)
  const hasOwnership = rawChapters.length > 0 && assigned === rawChapters.length

  const per = effectivePerVolume(rawChapters.length, params?.chaptersPerVolume ?? 30)
  const groups = []
  if (hasOwnership) {
    let offset = 0
    for (let i = 0; i < v1Volumes.length; i += 1) {
      groups.push({ meta: v1Volumes[i], chapters: rawChapters.slice(offset, offset + counts[i]) })
      offset += counts[i]
    }
  } else if (rawChapters.length > 0) {
    const chunks = chunk(rawChapters, per)
    for (let i = 0; i < chunks.length; i += 1) {
      groups.push({ meta: v1Volumes[i] ?? {}, chapters: chunks[i] })
    }
  } else {
    for (let i = 0; i < v1Volumes.length; i += 1) {
      groups.push({ meta: v1Volumes[i], chapters: [] })
    }
  }

  const plannedTotal = toCount(params?.chapters)
  const total = plannedTotal > 0 ? Math.max(plannedTotal, rawChapters.length) : rawChapters.length
  // v1 outline 里已有 id 的章原样沿用（草稿按 id 落盘）；只有 v2 才展开出来的新章
  // 需要发新号，这时才用 total 决定宽度。整份 v1 outline 都没有 id 时按实际章数
  // 生成（max(2, 位数)），避免 params 与实际章数不一致时把 ch01… 写成 ch001…。
  const hasAnyId = rawChapters.some((chapter) => text(chapter?.id))
  const fallbackTotal = hasAnyId ? total : rawChapters.length

  const chapters = []
  const volumes = groups.map((group, index) => {
    const normalized = group.chapters.map(v1Chapter)
    const start = chapters.length
    const merged = normalized.map((chapter, offset) => {
      const globalIndex = start + offset
      return {
        ...chapter,
        id: chapter.id || chapterId(globalIndex, fallbackTotal),
        index: globalIndex + 1,
        volume: volumeId(index + 1),
        title: chapter.title || `第 ${globalIndex + 1} 章`,
      }
    })
    chapters.push(...merged)
    return {
      id: volumeId(index + 1),
      index: index + 1,
      title: text(group.meta?.title) || `第 ${index + 1} 卷`,
      goal: text(group.meta?.goal ?? group.meta?.purpose),
      arc: text(group.meta?.arc),
      cast: castNames(group.meta?.cast),
      opens: textList(group.meta?.opens),
      closes: textList(group.meta?.closes),
      targetChapters: merged.length,
      planned: merged.length > 0,
      chapterIds: merged.map((chapter) => chapter.id),
    }
  })

  return {
    version: 2,
    totalChapters: total,
    language: text(source.language) || text(params?.language) || 'zh',
    volumes,
    chapters,
  }
}

function idSet(input) {
  const out = new Set()
  if (input instanceof Set) {
    for (const entry of input) {
      const id = typeof entry === 'string' ? entry : entry?.id ?? entry?.chapter
      if (id) out.add(String(id))
    }
    return out
  }
  if (Array.isArray(input)) {
    for (const entry of input) {
      const id = typeof entry === 'string' ? entry : entry?.id ?? entry?.chapter
      if (id) out.add(String(id))
    }
    return out
  }
  if (input && typeof input === 'object') {
    for (const [key, value] of Object.entries(input)) {
      if (value) out.add(key)
    }
  }
  return out
}

/**
 * 纯判定下一步动作（最多 5 条），不调模型。
 * @param {{outline:object, params?:object, written?:Set|Array|object, reviewed?:Set|Array|object}} input
 * @returns {Array<{action:string, chapter?:string, volume?:string, why:string, estimate:{calls:number}}>}
 */
export function nextActions({ outline, params = {}, written, reviewed } = {}) {
  const volumes = Array.isArray(outline?.volumes) ? outline.volumes : []
  const chapters = Array.isArray(outline?.chapters) ? outline.chapters : []
  const writtenSet = idSet(written)
  const reviewedSet = idSet(reviewed)
  const actions = []

  const allWritten = chapters.length > 0 && chapters.every((chapter) => writtenSet.has(chapter.id))
  const allReviewed = chapters.length > 0 && chapters.every((chapter) => reviewedSet.has(chapter.id))
  const firstUnplanned = volumes.find(
    (volume) => !volume?.planned && !(Array.isArray(volume?.chapterIds) && volume.chapterIds.length > 0),
  )
  const plannedEmpty = chapters.length === 0

  // 1. 该展开下一卷了吗：还没有任何章表，或已计划的章全写完并审完了。
  //    审校没做完就展开下一卷会把「已写未审」的章永远留在队列后面。
  if (firstUnplanned && (plannedEmpty || (allWritten && allReviewed))) {
    actions.push({
      action: 'plan-volume',
      volume: firstUnplanned.id,
      why: plannedEmpty
        ? `全书还没有章表，先展开第 ${firstUnplanned.index ?? 1} 卷（${firstUnplanned.id}）才能开写。`
        : `已计划的章节都写完并审过了，展开下一卷（${firstUnplanned.id}）继续。`,
      estimate: { calls: 1 },
    })
  }

  // 2. 下一章还没写。
  const nextWrite = chapters.find((chapter) => !writtenSet.has(chapter.id))
  if (nextWrite) {
    actions.push({
      action: 'write',
      chapter: nextWrite.id,
      why: `${nextWrite.id} 还没有草稿，先写这一章。`,
      estimate: { calls: 1 },
    })
  }

  // 3. 已写但还没审校。
  const nextCheck = chapters.find((chapter) => writtenSet.has(chapter.id) && !reviewedSet.has(chapter.id))
  if (nextCheck) {
    actions.push({
      action: 'check',
      chapter: nextCheck.id,
      why: `${nextCheck.id} 已写但还没审校。`,
      estimate: { calls: 1 },
    })
  }

  const audited = params?.audited === true || outline?.audited === true || Boolean(outline?.auditedAt)
  const openVolumes = volumes.some((volume) => !volume?.planned)

  if (!openVolumes && allWritten && allReviewed) {
    if (audited) {
      actions.push({
        action: 'done',
        why: '全书已写完、审过并做过全书体检，没有下一步动作。',
        estimate: { calls: 0 },
      })
    } else {
      actions.push({
        action: 'audit',
        why: '全部章节已写完并审过，做一次全书一致性体检。',
        estimate: { calls: 0 },
      })
    }
  }

  return actions.slice(0, 5)
}

export default {
  VOLUME_LIMIT,
  effectivePerVolume,
  volumeCount,
  volumeId,
  buildOutlineSkeleton,
  volumeById,
  volumeOfChapter,
  mergeVolumeChapters,
  isV2,
  migrateOutline,
  nextActions,
}
