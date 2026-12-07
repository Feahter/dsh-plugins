// novel_* 工具：让助手在对话里直接开书、查进度、读章节、写正文、跑流水线、导出。
// v0.2 起「流水线」拆成一份契约两个调用方：
//   novel_next 看下一步 → novel_context 取材料 →（agent 自己写）→ novel_commit 提交
//   novel_run 批量推进（同一个 chapter.js / 同一份 packet 契约）
// 每个工具都只做一层薄封装，真正的语义在 recipes/novel 与 ForgeEngine 里。

import { readFile, stat } from 'node:fs/promises'
import { httpError } from './json.js'
import { checkLaunchReadiness, readinessDetail, unreadyMessage } from './launch-readiness.js'
import { countCjk } from '../forge/text.js'
import { KIND, validMaterialId } from '../forge/materials.js'
import { audit as auditChapters } from '../recipes/novel/consistency.js'
import { canonProblems, canonStats, emptyCanon, migrateLedger } from '../recipes/novel/canon.js'
import { chapterRequirements } from '../recipes/novel/packet.js'
import { migrateOutline, nextActions, volumeOfChapter } from '../recipes/novel/plan.js'
import { checkOpeningContract } from '../recipes/novel/outline.js'
import { commitChapter, ensureVolume, prepareChapter } from '../recipes/novel/chapter.js'
import { paramsSchema, reviewPredatesDraft } from '../recipes/novel/index.js'
import { deconstruct } from '../recipes/novel/deconstruct.js'

// 需要按 JSON 存的产物 key。ledger 保留：v1 项目还有账本，读的时候要能迁移。
const JSON_KEYS = new Set(['brief', 'pitch', 'opener', 'characters', 'spine', 'outline', 'canon', 'ledger', 'lorebook', 'blurb', 'materials'])

// chapter.js 只接受同步 read：tools 层先把这些产物并发读进内存。
const BASE_KEYS = ['brief', 'pitch', 'opener', 'bible', 'characters', 'spine', 'outline', 'canon', 'ledger', 'lorebook', 'materials']
const CHAPTER_PREFIXES = ['beats', 'summary', 'draft', 'review']

const STAGE_ORDER = ['premise', 'bible', 'characters', 'spine', 'outline', 'draft', 'review', 'revise', 'blurb']

const ACTION_LABELS = {
  'plan-volume': '展开卷纲',
  write: '写正文',
  check: '审校',
  revise: '修订',
  audit: '全书审校',
  done: '已完成',
}

function text(value) {
  return [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }]
}

function defineTool(name, description, parameters, execute, options = {}) {
  const opts = typeof options === 'number' ? { timeoutMs: options } : options
  return {
    name,
    description,
    parameters,
    output: { schema: { type: 'object' }, render: opts.render ?? ((_args, value) => text(value)) },
    execute,
    timeoutMs: opts.timeoutMs ?? 60_000,
  }
}

function fmtNum(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number.toLocaleString('zh-CN') : '0'
}

/** 黄金三章契约要 opener 工件：preload 之后可能给已解析对象，也可能是原始 JSON 串。 */
function openerOf(read) {
  const raw = read('opener')
  if (!raw) return null
  if (typeof raw === 'object') return raw
  if (typeof raw !== 'string') return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/** 契约检查结果折成统一 finding 形状（severity/kind/where/issue/fix 5 键），与全书体检同构。 */
function openingFindings(outline, read) {
  try {
    const result = checkOpeningContract({ outline, opener: openerOf(read) })
    return Array.isArray(result?.issues) ? result.issues : []
  } catch {
    return []
  }
}

function fmtDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/** 章 id 补零宽度跟随项目规模（大纲总章数）与已落盘的产物 key。新项目没有草稿时，
 *  300 章的项目也要按 ch005 解析，不能退回两位。 */
function outlineChapterTotal(outline, params = {}) {
  const chapters = Array.isArray(outline?.chapters) ? outline.chapters.length : 0
  return Math.max(
    Number(params?.chapters) || 0,
    Number(outline?.totalChapters) || 0,
    chapters,
  )
}

function chapterIdWidth(keys = [], total = 0) {
  let width = Math.max(2, String(Math.max(0, Math.floor(Number(total) || 0))).length)
  for (const key of keys) {
    // 任何章节级产物都能决定补零宽度：先写细纲（beats/ch005）但还没草稿时，
    // novel_read chapter=5 也必须解析成 ch005，而不是退回两位的 ch05。
    const matched = String(key ?? '').match(/^(?:beats|draft|review|summary)\/ch(\d+)$/)
    if (matched) width = Math.max(width, matched[1].length)
  }
  return width
}

function chapterIdOf(raw, keys = [], total = 0) {
  const match = String(raw ?? '').match(/(\d+)/)
  if (!match) return null
  return `ch${String(Number(match[1])).padStart(chapterIdWidth(keys, total), '0')}`
}

/** 先按大纲里的章 id / 序号定位，再退回补零推断（v1 项目没有 volume 章表时也能用）。 */
function resolveChapterId(raw, outline, keys = [], params = {}) {
  const input = String(raw ?? '').trim()
  if (!input) return null
  const chapters = Array.isArray(outline?.chapters) ? outline.chapters : []
  if (chapters.some(chapter => chapter?.id === input)) return input
  const matched = input.match(/(\d+)/)
  if (!matched) return null
  const num = Number(matched[1])
  const byIndex = chapters.find(chapter => Number(chapter?.index) === num)
  if (byIndex?.id) return byIndex.id
  const byOrder = chapters[num - 1]
  if (byOrder?.id) return byOrder.id
  return chapterIdOf(input, keys, outlineChapterTotal(outline, params))
}

/** 第一条未展开的卷里，第一章的 id 大概长什么样（还没落卷表时给 novel_context 一个目标）。 */
function predictNextChapterId(outline) {
  const volumes = Array.isArray(outline?.volumes) ? outline.volumes : []
  const width = Math.max(2, String(outline?.totalChapters ?? 0).length)
  let before = 0
  for (const volume of volumes) {
    const ids = Array.isArray(volume?.chapterIds) ? volume.chapterIds.filter(Boolean) : []
    if (!volume?.planned && Number(volume?.targetChapters) > 0) {
      return `ch${String(before + 1).padStart(width, '0')}`
    }
    before += ids.length || Number(volume?.targetChapters) || 0
  }
  return null
}

function outlineSummary(outline) {
  const volumes = Array.isArray(outline?.volumes) ? outline.volumes : []
  const chapters = Array.isArray(outline?.chapters) ? outline.chapters : []
  return {
    plannedChapters: chapters.length,
    totalChapters: Number(outline?.totalChapters) || chapters.length,
    plannedVolumes: volumes.filter(volume => volume?.planned).length,
    totalVolumes: volumes.length,
  }
}

const projectParam = {
  type: 'string',
  description: '项目 id、id 前缀或书名的一部分。省略时用最近更新的项目。',
}

const materialActions = ['list', 'get', 'add', 'update', 'remove', 'seed', 'attach', 'detach']
const materialIdParam = { type: 'string', minLength: 1, maxLength: 40 }
const materialSources = ['system', 'user', 'community']

const loreFields = {
  id: { type: 'string', minLength: 1, maxLength: 40 },
  title: { type: 'string', maxLength: 60 },
  text: { type: 'string', minLength: 1, maxLength: 2000 },
  keywords: { type: 'array', maxItems: 20, items: { type: 'string', maxLength: 40 } },
  regex: { type: 'string', maxLength: 200 },
  constant: { type: 'boolean' },
}

const badLore = message => httpError(400, 'BAD_PARAMS', message)
const validLoreId = id => typeof id === 'string' && id.trim() && Array.from(id).length <= 40

function validateLorebook(book) {
  if (!Array.isArray(book?.entries) || book.entries.length > 200) throw badLore('世界书 entries 必须是数组，最多 200 条')
  const ids = new Set()
  for (const entry of book.entries) {
    if (!validLoreId(entry?.id) || ids.has(entry.id)) throw badLore('世界书 id 必须非空、唯一且不超过 40 字')
    ids.add(entry.id)
    for (const [field, schema] of Object.entries(loreFields)) {
      const value = entry[field]
      if (value === undefined && ['keywords', 'regex', 'constant'].includes(field)) continue
      if (schema.type === 'string') {
        const length = typeof value === 'string' ? Array.from(value).length : -1
        if (length < (schema.minLength ?? 0) || length > schema.maxLength) throw badLore(`世界书 ${field} 不符合长度或类型要求`)
      } else if (schema.type === 'array') {
        if (!Array.isArray(value) || value.length > schema.maxItems || value.some(
          key => typeof key !== 'string' || Array.from(key).length > schema.items.maxLength,
        )) throw badLore('世界书 keywords 最多 20 个，每个不超过 40 字')
      } else if (typeof value !== 'boolean') {
        throw badLore('世界书 constant 必须是布尔值')
      }
    }
    if (entry.regex !== undefined) {
      try {
        new RegExp(entry.regex)
      } catch {
        throw badLore('世界书 regex 无法编译')
      }
    }
  }
}

async function resolve(engine, hint) {
  return engine.resolveProject(hint || 'active')
}

async function writeMaterialsSnapshot(engine, { action, project: hint, ids, all }) {
  const detach = action === 'detach'
  const clear = detach && all === true
  if (hint !== undefined && (typeof hint !== 'string' || !hint.trim())) {
    throw httpError(400, 'BAD_PARAMS', 'project 必须是非空字符串')
  }
  if (all !== undefined && (!detach || typeof all !== 'boolean')) {
    throw httpError(400, 'BAD_PARAMS', 'all 仅用于 detach，且必须是布尔值')
  }
  if (clear ? ids !== undefined : !Array.isArray(ids) || !ids.length || !Array.from(ids).every(validMaterialId)) {
    throw httpError(400, 'BAD_PARAMS', '需要非空素材 ids 数组，或用 detach + all:true 清空（两者互斥）')
  }

  const project = await resolve(engine, hint)
  return engine.store.withLock(`materials:${project.id}`, async () => {
    const current = (await engine.getArtifact(project.id, 'materials'))?.content?.entries
    const snapshots = new Map(Array.isArray(current) ? current.map(entry => [entry.id, entry]) : [])
    const save = async () => {
      const content = { entries: [...snapshots.values()], attachedAt: engine.clock().toISOString() }
      await engine.writeArtifact(project.id, 'materials', { kind: 'json', content }, { stage: 'manual' })
    }
    if (detach) {
      if (clear) snapshots.clear()
      else for (const id of ids) snapshots.delete(id)
      await save()
    } else {
      await engine.materials.bumpUses(ids, async entries => {
        for (const { id, kind, title, tags, text } of entries) snapshots.set(id, { id, kind, title, tags, text })
        await save()
      })
    }
    return { ok: true, attached: snapshots.size }
  })
}

/** 引擎注册的导出格式集合（模型/前端都能传错格式）；取不到时是空集合，调用方据此跳过校验。 */
function exportFormats(engine) {
  const recipes = typeof engine?.listRecipes === 'function'
    ? engine.listRecipes()
    : engine?.recipes instanceof Map
      ? [...engine.recipes.values()]
      : Array.isArray(engine?.recipes) ? engine.recipes : []
  const formats = new Set()
  for (const recipe of recipes ?? []) {
    for (const key of Object.keys(recipe?.exports ?? {})) formats.add(key)
  }
  return formats
}

/** 读一个产物；优先走 store 的 knownMeta 快路径，长书不用每个 key 重解析一次 project.json。 */
async function readArtifact(engine, project, key) {
  const store = engine?.store
  if (store && typeof store.readArtifact === 'function') {
    try {
      return await store.readArtifact(project.id, key, undefined, project.artifacts ?? undefined)
    } catch {
      return null
    }
  }
  try {
    return await engine.getArtifact(project.id, key)
  } catch {
    return null
  }
}

/** 从 project.artifacts 索引 + stages.items 里收集章节级产物 key。 */
function artifactKeysOf(project, prefixes = CHAPTER_PREFIXES) {
  const wanted = new Set(prefixes)
  const keys = new Set()
  for (const key of Object.keys(project.artifacts ?? {})) {
    const slash = key.indexOf('/')
    if (slash > 0 && wanted.has(key.slice(0, slash))) keys.add(key)
  }
  for (const [id, state] of Object.entries(project.stages ?? {})) {
    if (!wanted.has(id)) continue
    for (const item of Object.keys(state?.items ?? {})) keys.add(`${id}/${item}`)
  }
  return [...keys]
}

/** 章节级产物里已经存在的章 id（written / reviewed 的判定只靠索引，不读正文）。 */
function chapterIdsIn(project, prefix, extra = []) {
  const ids = new Set(extra)
  const head = `${prefix}/`
  for (const key of Object.keys(project.artifacts ?? {})) {
    if (!key.startsWith(head)) continue
    const id = key.slice(head.length)
    if (/^ch\d+$/.test(id)) ids.add(id)
  }
  for (const raw of Object.keys(project.stages?.[prefix]?.items ?? {})) {
    const id = raw.includes('/') ? raw.slice(raw.indexOf('/') + 1) : raw
    if (/^ch\d+$/.test(id)) ids.add(id)
  }
  if (prefix === 'review') {
    for (const id of ids) {
      const meta = project.artifacts?.[`review/${id}`]
      // 0.9 之前的 novel_commit 会把确定性检查写成 review/<章>（by.stage=agent）。
      // 那不是模型审校，读取时不计入 reviewed；新提交已改写到 check/<章>。
      const deterministic = meta?.by?.deterministic === true || meta?.by?.stage === 'agent'
      if (deterministic || reviewPredatesDraft(project, id)) ids.delete(id)
    }
  }
  return ids
}

/**
 * chapter.js 的 read(key) 是同步的。先并发把可能用到的产物读进内存，再给一个同步闭包。
 * read.load(keys) 可以增量补读；read.put 用于刚落盘的产物回填。
 */
async function preloadProject(engine, project, { prefixes = CHAPTER_PREFIXES } = {}) {
  const cache = new Map()
  const read = key => (cache.has(key) ? cache.get(key) : null)
  read.put = (key, content) => {
    cache.set(key, content)
    return read
  }
  read.keys = () => [...cache.keys()]
  read.load = async keys => {
    const missing = [...new Set(keys ?? [])].filter(key => key && !cache.has(key))
    const loaded = await Promise.all(missing.map(async key => [key, await readArtifact(engine, project, key)]))
    for (const [key, artifact] of loaded) {
      if (artifact) cache.set(key, artifact.content)
    }
    return read
  }
  await read.load([...BASE_KEYS, ...artifactKeysOf(project, prefixes)])
  return read
}

/** outline 统一迁到 v2 内存视图；没有就返回 null。 */
function outlineOf(read, params = {}) {
  const raw = read('outline')
  if (!raw || typeof raw !== 'object') return null
  try {
    return migrateOutline(raw, { params })
  } catch {
    return null
  }
}

/** canon 缺失时从 v1 ledger 迁移（纯内存，提交时才落盘）。 */
function canonOf(read) {
  const canon = read('canon')
  if (canon && typeof canon === 'object') return canon
  const ledger = read('ledger')
  if (!ledger) return emptyCanon()
  try {
    return migrateLedger(ledger, { characters: read('characters') })
  } catch {
    return emptyCanon()
  }
}

function actionsOf({ project, outline, written, reviewed }) {
  const params = project.params ?? {}
  const audited = params.audited === true || outline?.audited === true || Boolean(outline?.auditedAt)
  return nextActions({
    outline,
    params: { ...params, audited },
    written: written ?? chapterIdsIn(project, 'draft'),
    reviewed: reviewed ?? chapterIdsIn(project, 'review'),
    audited,
  })
}

function actionLine(action) {
  const target = action.chapter || action.volume || ''
  const estimate = Number(action.estimate?.calls) > 0
    ? `约 ${action.estimate.calls} 次模型调用`
    : '不调模型'
  return `· ${ACTION_LABELS[action.action] ?? action.action}${target ? ` ${target}` : ''} —— ${action.why}（${estimate}）`
}

function actionsText(actions = []) {
  return actions.length ? actions.map(actionLine).join('\n') : '· 没有待办动作'
}

function canonLine(stats) {
  const safe = stats ?? {}
  return `正典：${fmtNum(safe.facts)} 条事实 · ${fmtNum(safe.notes)} 条笔记 · ${fmtNum(safe.threads)} 条线索（${fmtNum(safe.openThreads)} 未回收）· ${fmtNum(safe.entities)} 个人物（${fmtNum(safe.dead)} 已亡）`
}

function projectLine(project) {
  const stats = project.stats ?? {}
  const params = project.params ?? {}
  return `《${project.title}》 ${params.genre ?? ''} · ${fmtNum(stats.drafted)}/${fmtNum(stats.chapters)} 章 · ${fmtNum(stats.words)} 字 · ${fmtDate(project.updatedAt)}`
}

function stageLines(project) {
  const stages = project.stages ?? {}
  const mark = { done: '✓', running: '…', partial: '◐', error: '✗', paused: 'Ⅱ', idle: '·' }
  return STAGE_ORDER
    .filter(id => stages[id])
    .map(id => {
      const state = stages[id] ?? {}
      const items = state.items ?? {}
      const ids = Object.keys(items)
      const done = ids.filter(key => items[key] === 'done').length
      const suffix = ids.length ? ` ${done}/${ids.length}` : ''
      return `${mark[state.status] ?? '·'} ${id}${suffix}`
    })
    .join('  ')
}

/** 章号 → 所在卷。章还没落表时按各卷 targetChapters 累加定位（与 merge 的预留章号一致）。 */
function volumeForChapterId(outline, chapterId) {
  const chapter = (outline?.chapters ?? []).find(item => item?.id === chapterId)
  if (chapter) return volumeOfChapter(outline, chapterId)
  const matched = String(chapterId ?? '').match(/(\d+)/)
  const num = matched ? Number(matched[1]) : 0
  if (!num) return null
  let before = 0
  for (const volume of outline?.volumes ?? []) {
    const span = Math.max(0, Math.floor(Number(volume?.targetChapters) || 0))
    if (num > before && num <= before + span) return volume
    before += span
  }
  return null
}

/**
 * 卷纲懒展开：只展开目标章所在的那一卷，不把前面的卷一起拉进 outline。
 * ensureVolume 支持点名卷（options.volume），展开后立刻落盘，下次不用重算。
 */
async function expandVolumeFor(engine, project, read, outline, chapterId, params) {
  const llm = engine.llm
  const chapter = (outline?.chapters ?? []).find(item => item?.id === chapterId)
  const volume = volumeForChapterId(outline, chapterId)
  const empty = { outline, calls: 0, persisted: false, expandedVolumes: 0, volume: volume?.id ?? null }
  if (!volume || volume.planned) return { ...empty, chapterReady: Boolean(chapter) }
  if (!llm || typeof llm.generate !== 'function') {
    throw httpError(
      409,
      'VOLUME_NOT_PLANNED',
      `第 ${chapterId} 章所在卷还没展开，而当前没有可用模型。先用 novel_plan 展开卷纲（会调引擎的模型），再用 novel_context 取材料。`,
    )
  }
  const result = await ensureVolume(
    { outline, params, read, llm, language: params.language || 'zh' },
    { volume: volume.id },
  )
  const calls = Number(result.calls) || 0
  if (!result.created) return { ...empty, calls }
  await engine.writeArtifact(project.id, 'outline', { kind: 'json', content: result.outline }, { stage: 'agent' })
  read.put('outline', result.outline)
  return {
    outline: result.outline,
    calls,
    persisted: true,
    expandedVolumes: 1,
    volume: volume.id,
    chapterReady: (result.outline?.chapters ?? []).some(item => item?.id === chapterId),
  }
}

export function createTools(engine) {
  return [
    defineTool(
      'novel_list',
      '列出本机所有小说项目：书名、类型、已写章数、字数、最近更新。用户问“我有哪些书/写到哪了”时先用它。',
      { type: 'object', properties: {}, additionalProperties: false },
      async () => {
        const projects = await engine.listProjects()
        return {
          ok: true,
          count: projects.length,
          projects: projects.map(project => ({
            id: project.id,
            title: project.title,
            genre: project.params?.genre ?? '',
            chapters: project.stats?.chapters ?? project.params?.chapters ?? 0,
            drafted: project.stats?.drafted ?? 0,
            words: project.stats?.words ?? 0,
            updatedAt: project.updatedAt,
            running: Boolean(project.activeRunId),
          })),
          hint: projects.length ? '用 novel_status 看某一本的阶段进度。' : '还没有项目：用 novel_create 给一句话故事核开书。',
        }
      },
      { render: (_args, value) => text(value.projects.length
        ? value.projects.map(project => `${project.running ? '▶ ' : ''}《${project.title}》 ${project.genre} · ${fmtNum(project.drafted)}/${fmtNum(project.chapters)} 章 · ${fmtNum(project.words)} 字 · ${fmtDate(project.updatedAt)} · ${project.id}`).join('\n')
        : '还没有小说项目。用 novel_create 开一本。') },
    ),

    defineTool(
      'novel_create',
      '新建一个小说项目。只需一句话故事核（premise）或一份开书 prompt（launchPrompt），其他参数可选。创建后不会自动开写，需要 novel_run 启动流水线。',
      paramsSchema,
      async args => {
        const params = { ...args, title: args.title ?? '' }
        for (const key of Object.keys(params)) if (params[key] === undefined) delete params[key]
        const readiness = await checkLaunchReadiness({ engine, recipeId: 'novel', params })
        if (readiness.status !== 'ready') {
          throw httpError(422, 'LAUNCH_NOT_READY', unreadyMessage(readiness), {
            readiness: readinessDetail(readiness),
          })
        }
        const project = await engine.createProject({ recipeId: 'novel', title: args.title, params })
        const estimate = await engine.estimate(project.id)
        return { ok: true, project: { id: project.id, title: project.title }, estimate }
      },
      { render: (_args, value) => text(`已开书：《${value.project.title}》（${value.project.id}）\n预估：${value.estimate.calls ?? '?'} 次模型调用，约 ${fmtNum(value.estimate.estTokensIn)} tokens 输入。\n下一步：novel_run 启动；或先在墨炉面板里看看设定。`) },
    ),

    defineTool(
      'novel_status',
      '看某个项目的详细进度：九个阶段的完成情况、计划章数与已展开卷数、正典规模（事实/线索/死亡人物）、每章状态、当前运行、是否有等待确认的审稿门。v1 项目（没有 canon）也能读。',
      { type: 'object', properties: { project: projectParam }, additionalProperties: false },
      async args => {
        const project = await resolve(engine, args.project)
        const runs = await engine.listRuns(project.id)
        const active = project.activeRunId ? runs.find(run => run.id === project.activeRunId) ?? null : null
        const read = await preloadProject(engine, project, { prefixes: [] })
        const outline = outlineOf(read, project.params ?? {})
        const canon = canonOf(read)
        return {
          ok: true,
          project: {
            id: project.id,
            title: project.title,
            params: project.params,
            stats: project.stats,
            stages: project.stages,
            pendingReview: project.pendingReview,
            lastError: project.lastError,
          },
          outline: outline ? outlineSummary(outline) : null,
          canon: { stats: canonStats(canon) },
          activeRun: active ? { id: active.id, status: active.status, current: active.current, progress: active.progress } : null,
          recentRuns: runs.slice(0, 5).map(run => ({ id: run.id, status: run.status, startedAt: run.startedAt, endedAt: run.endedAt })),
        }
      },
      { render: (_args, value) => {
        const project = value.project
        const lines = [projectLine(project)]
        if (value.outline) {
          lines.push(`计划 ${fmtNum(value.outline.totalChapters)} 章 · 已展开 ${fmtNum(value.outline.plannedVolumes)} 卷（章表 ${fmtNum(value.outline.plannedChapters)} 章）`)
        }
        lines.push(canonLine(value.canon?.stats))
        lines.push(`阶段：${stageLines(project)}`)
        if (project.pendingReview) lines.push(`等待确认：${project.pendingReview.stage}（继续用面板或 novel_run from=${project.pendingReview.nextStages?.[0] ?? ''}）`)
        if (value.activeRun) {
          const run = value.activeRun
          lines.push(`运行中：${run.current?.label ?? run.current?.stage ?? ''} · ${fmtNum(run.progress?.done)}/${fmtNum(run.progress?.total)} · ${run.status}`)
        }
        if (project.lastError) lines.push(`上次错误：${project.lastError.message ?? project.lastError}`)
        return text(lines.join('\n'))
      } },
    ),

    defineTool(
      'novel_next',
      '看这本书的下一步该做什么（最多 5 条，按顺序）：展开卷纲 / 写某章 / 审校某章 / 全书审校。不调模型。agent-first 分工：先用这个判断；要自己写正文就走 novel_context → 写 → novel_commit；想让引擎批量写就用 novel_run（长篇每轮只展开一卷）。',
      { type: 'object', properties: { project: projectParam }, additionalProperties: false },
      async args => {
        const project = await resolve(engine, args.project)
        const read = await preloadProject(engine, project, { prefixes: [] })
        const outline = outlineOf(read, project.params ?? {})
        if (!outline) {
          throw httpError(409, 'NO_OUTLINE', '项目还没有大纲：先 novel_run 跑 premise→outline，或 novel_create 重新开书。')
        }
        const written = chapterIdsIn(project, 'draft')
        const reviewed = chapterIdsIn(project, 'review')
        const actions = actionsOf({ project, outline, written, reviewed })
        // 黄金三章契约：写第 1–3 章之前就要看见，写到第 4 章才发现代价太大。
        const openingIssues = openingFindings(outline, read)
        return {
          ok: true,
          project: { id: project.id, title: project.title },
          outline: outlineSummary(outline),
          progress: { written: written.size, reviewed: reviewed.size },
          actions,
          opening: { ok: openingIssues.length === 0, issues: openingIssues },
          hint: actions.some(action => action.action === 'write')
            ? '要自己写：novel_context 取材料 → 写正文 → novel_commit 提交。交给引擎：novel_run（长篇每轮只展开一卷）。'
            : '按上面的顺序推进；批量跑可以用 novel_run。',
        }
      },
      { render: (_args, value) => text([
        `《${value.project.title}》 计划 ${fmtNum(value.outline.totalChapters)} 章 · 已展开 ${fmtNum(value.outline.plannedVolumes)} 卷 · 已写 ${fmtNum(value.progress.written)} 章 · 已审 ${fmtNum(value.progress.reviewed)} 章`,
        ...(value.opening && value.opening.ok === false
          ? [
              `黄金三章契约未满足 ${value.opening.issues.length} 条：`,
              ...value.opening.issues.slice(0, 3).map(issue => `· ${issue.where ?? ''}：${issue.issue ?? ''}`),
            ]
          : []),
        '下一步：',
        actionsText(value.actions),
      ].join('\n')) },
    ),

    defineTool(
      'novel_context',
      '取某一章的材料包（材料包 + 该章要求 + 正典 + 下一步），给 agent 自己写正文用。缺省章节 = 下一步要写的章。准备过程中新展开的卷纲/细纲会立刻落盘。写完用 novel_commit 提交。长篇（>60 章）每轮只展开一卷，需要多轮 novel_plan/novel_context。',
      {
        type: 'object',
        properties: {
          project: projectParam,
          chapter: { type: 'string', description: '章号，如 ch03 或 3。省略时取下一步要写的章。' },
        },
        additionalProperties: false,
      },
      async args => {
        const project = await resolve(engine, args.project)
        const params = project.params ?? {}
        const read = await preloadProject(engine, project, { prefixes: ['summary'] })
        const outline = outlineOf(read, params)
        if (!outline) {
          throw httpError(409, 'NO_OUTLINE', '项目还没有大纲：先 novel_run 跑 premise→outline，再取材料。')
        }
        const knownKeys = Object.keys(project.artifacts ?? {})
        let chapterId = args.chapter
          ? resolveChapterId(args.chapter, outline, knownKeys, params)
          : null
        if (args.chapter && !chapterId) throw httpError(400, 'BAD_PARAMS', `看不懂章节号：${args.chapter}`)
        if (!chapterId) {
          const actions = actionsOf({ project, outline })
          const write = actions.find(action => action.action === 'write')
          const check = actions.find(action => action.action === 'check')
          chapterId = write?.chapter ?? check?.chapter ?? predictNextChapterId(outline)
        }
        if (!chapterId) {
          throw httpError(404, 'CHAPTER_NOT_FOUND', '全书都已经写完，没有下一步要写的章；用 novel_audit 检查全书。')
        }

        // 目标章可能还没落卷表：先补读它的细纲和前两章正文，再按需展开卷纲。
        const chapters = Array.isArray(outline.chapters) ? outline.chapters : []
        const at = chapters.findIndex(chapter => chapter?.id === chapterId)
        const styleKeys = at > 0 ? chapters.slice(Math.max(0, at - 2), at).map(chapter => `draft/${chapter.id}`) : []
        await read.load([`beats/${chapterId}`, ...styleKeys])

        const expanded = await expandVolumeFor(engine, project, read, outline, chapterId, params)
        const chapter = (expanded.outline.chapters ?? []).find(item => item?.id === chapterId) ?? null
        if (!chapter) {
          throw httpError(409, 'CHAPTER_NOT_PLANNED', `第 ${chapterId} 章还不在章表里；先 novel_plan 展开它所在的卷。`)
        }
        const volume = volumeOfChapter(expanded.outline, chapterId)
        if (!volume?.planned) {
          throw httpError(409, 'VOLUME_NOT_PLANNED', `第 ${chapterId} 章所在卷还没展开；先 novel_plan。`)
        }
        // 刚展开的卷会带来新的「前两章」：补读它们的正文当风格样本。
        const expandedChapters = Array.isArray(expanded.outline.chapters) ? expanded.outline.chapters : []
        const expandedAt = expandedChapters.findIndex(item => item?.id === chapterId)
        if (expandedAt > 0) {
          await read.load(
            expandedChapters.slice(Math.max(0, expandedAt - 2), expandedAt).map(item => `draft/${item.id}`),
          )
        }

        const prepared = await prepareChapter({
          outline: expanded.outline,
          params,
          chapterId,
          read,
          llm: engine.llm,
          language: params.language || 'zh',
        })
        let beatsPersisted = false
        if (prepared.calls > 0 && prepared.beats) {
          await engine.writeArtifact(project.id, `beats/${chapterId}`, { kind: 'json', content: prepared.beats }, { stage: 'agent' })
          read.put(`beats/${chapterId}`, prepared.beats)
          beatsPersisted = true
        }
        const requirements = chapterRequirements({ params, chapter: prepared.chapter })
        const conflicts = canonProblems(prepared.canon, { atChapter: prepared.chapter?.index })
        const actions = actionsOf({ project, outline: expanded.outline })
        return {
          ok: true,
          project: { id: project.id, title: project.title },
          chapter: {
            id: prepared.chapter.id,
            index: prepared.chapter.index,
            title: prepared.chapter.title,
            goal: prepared.chapter.goal ?? '',
            pov: requirements.pov,
          },
          packet: { text: prepared.packet.text, report: prepared.packet.report },
          requirements,
          canon: { stats: canonStats(prepared.canon), conflicts },
          nextActions: actions,
          calls: expanded.calls + prepared.calls,
          persisted: {
            outline: expanded.persisted,
            beats: beatsPersisted,
            volume: expanded.volume,
            expandedVolumes: expanded.expandedVolumes,
          },
        }
      },
      {
        timeoutMs: 180_000,
        render: (_args, value) => {
          const report = value.packet.report ?? {}
          const slices = (report.slices ?? [])
            .filter(slice => Number(slice.allocated) > 0)
            .map(slice => `${slice.name} ${fmtNum(slice.allocated)}`)
            .join(' · ')
          const lines = [
            `《${value.project.title}》 第 ${fmtNum(value.chapter.index)} 章《${value.chapter.title || value.chapter.id}》`,
            `视角：${value.requirements.pov} · 目标 ${fmtNum(value.requirements.words)} 字 · 禁用：${value.requirements.banned.join('、')}`,
            canonLine(value.canon.stats),
            `材料包：${fmtNum(value.packet.text.length)} 字 / 预算 ${fmtNum(report.budget)}${report.hardTruncated ? '（硬截断）' : ''}`,
            `分片：${slices || '（空）'}`,
            value.persisted.outline || value.persisted.beats
              ? `已落盘：${[value.persisted.outline ? '卷纲' : '', value.persisted.beats ? '细纲' : ''].filter(Boolean).join('、')}`
              : '材料包已就绪（没有新生成的内容需要落盘）',
            '写完用 novel_commit 提交。',
            '下一步：',
            actionsText(value.nextActions),
          ]
          return text(lines.join('\n'))
        },
      },
    ),

    defineTool(
      'novel_commit',
      '提交一章正文（agent 自己写的）：写 draft/<章>、summary/<章> 和 canon，并跑确定性校验。正文里可以带 <<<SUMMARY>>> / <<<CANON>>> 内联块；summary 参数优先于内联摘要。空正文会报错。返回 verdict（pass/revise）与下一步。',
      {
        type: 'object',
        properties: {
          project: projectParam,
          chapter: { type: 'string', description: '章号，如 ch03 或 3。省略时必须能从正文上下文推断——建议总是给。' },
          text: { type: 'string', description: '整章正文（可含内联 SUMMARY/CANON 块）。' },
          summary: { type: 'string', description: '本章摘要，200–400 字；省略时用内联摘要或正文前 240 字兜底。' },
          canonPatch: { type: 'object', description: '正典补丁（可选）；省略时用内联 CANON 块。', additionalProperties: true },
        },
        required: ['text'],
        additionalProperties: false,
      },
      async args => {
        if (!String(args.text ?? '').trim()) {
          throw httpError(400, 'EMPTY_TEXT', '正文为空：novel_commit 需要整章正文（可以带 <<<SUMMARY>>> / <<<CANON>>> 内联块）。')
        }
        const initialProject = await resolve(engine, args.project)
        return await engine.withProjectCommitLock(initialProject.id, async () => {
          const project = await resolve(engine, initialProject.id)
          const params = project.params ?? {}
          const read = await preloadProject(engine, project, { prefixes: [] })
          const outline = outlineOf(read, params)
          const knownKeys = Object.keys(project.artifacts ?? {})
          const chapterId = resolveChapterId(args.chapter, outline, knownKeys, params)
          if (!chapterId) throw httpError(400, 'BAD_PARAMS', `看不懂章节号：${args.chapter ?? '（未给）'}；给 chapter，如 ch03 或 3。`)
          // 显式章号必须已经在大纲里（v1 会在 outlineOf 里内存迁移成 v2）。否则允许落盘等于
          // 把正文写进一本还没有这章的书：novel_next / 正典 / 审校全都对不上。
          const inOutline = (outline?.chapters ?? []).some(chapter => chapter?.id === chapterId)
          if (!inOutline) {
            throw httpError(
              404,
              'CHAPTER_NOT_FOUND',
              `大纲里没有第 ${chapterId} 章；先 novel_plan 展开所在卷，再提交。`,
              { chapter: chapterId },
            )
          }
          const beatsKey = `beats/${chapterId}`
          await read.load([beatsKey])
          const beats = read(beatsKey)
          const hasScenes = Array.isArray(beats?.scenes) && beats.scenes.length > 0
          const hasBeats = Array.isArray(beats?.beats) && beats.beats.length > 0
          if (!beats || typeof beats !== 'object' || Array.isArray(beats) || (!hasScenes && !hasBeats)) {
            throw httpError(409, 'MISSING_BEATS', `第 ${chapterId} 章缺少有效细纲；先跑 novel_context 生成细纲再提交。`, { chapter: chapterId })
          }

          const result = commitChapter({
            read,
            params,
            outline,
            chapterId,
            text: args.text,
            summary: args.summary,
            canonPatch: args.canonPatch,
          })
          const draftArtifact = await engine.writeArtifact(project.id, `draft/${chapterId}`, result.artifacts.draft, { stage: 'agent' })
          const summaryArtifact = await engine.writeArtifact(project.id, `summary/${chapterId}`, result.artifacts.summary, { stage: 'agent' })
          const canonArtifact = await engine.writeArtifact(project.id, 'canon', { kind: 'json', content: result.canon }, { stage: 'agent' })
          // 确定性校验独立存入 check，不代表模型审校已完成。
          await engine.writeArtifact(
            project.id,
            `check/${chapterId}`,
            { kind: 'json', content: { findings: result.findings, counts: result.counts, verdict: result.verdict, deterministic: true } },
            { stage: 'agent' },
          )

          const written = chapterIdsIn(project, 'draft', [chapterId])
          const actions = outline ? actionsOf({ project, outline, written }) : []
          const chapterMeta = (outline?.chapters ?? []).find(chapter => chapter?.id === chapterId) ?? null
          return {
            ok: true,
            project: { id: project.id, title: project.title },
            chapter: { id: chapterId, title: chapterMeta?.title ?? '' },
            written: {
              draft: { key: `draft/${chapterId}`, version: draftArtifact?.meta?.version ?? null },
              summary: { key: `summary/${chapterId}`, version: summaryArtifact?.meta?.version ?? null },
              canon: { key: 'canon', version: canonArtifact?.meta?.version ?? null },
            },
            words: countCjk(result.artifacts.draft.content),
            findings: result.findings,
            counts: result.counts,
            verdict: result.verdict,
            canon: { stats: result.stats },
            nextActions: actions,
          }
        })
      },
      {
        timeoutMs: 60_000,
        render: (_args, value) => {
          const lines = [
            `已提交 ${value.written.draft.key} · ${fmtNum(value.words)} 字 · verdict ${value.verdict}`,
            canonLine(value.canon.stats),
          ]
          if (value.findings?.length) {
            lines.push(`校验发现 ${value.findings.length} 条：`)
            for (const finding of value.findings.slice(0, 5)) {
              lines.push(`· [${finding.severity}] ${finding.where ?? ''}：${finding.issue ?? ''}`)
            }
            if (value.findings.length > 5) lines.push(`· …还有 ${value.findings.length - 5} 条`)
          } else {
            lines.push('校验：没有发现硬伤。')
          }
          lines.push('下一步：', actionsText(value.nextActions))
          return text(lines.join('\n'))
        },
      },
    ),

    defineTool(
      'novel_audit',
      '全书确定性审校：读全部已写正文 + 正典 + 大纲，跑 consistency.audit 与 canonProblems，并给统计（章数/字数/未回收线索/最久未回收）。不调模型；没有 block 时把 outline.auditedAt 记上，这样 novel_next 不再反复提 audit。用在整卷写完、或 novel_next 提示 audit 时。',
      { type: 'object', properties: { project: projectParam }, additionalProperties: false },
      async args => {
        const project = await resolve(engine, args.project)
        const params = project.params ?? {}
        const read = await preloadProject(engine, project, { prefixes: ['draft', 'beats'] })
        const outline = outlineOf(read, params)
        const canon = canonOf(read)
        const chapters = (outline?.chapters ?? []).map(chapter => {
          const draft = read(`draft/${chapter.id}`)
          return {
            ...chapter,
            text: typeof draft === 'string' ? draft : '',
            beats: read(`beats/${chapter.id}`) ?? null,
          }
        })
        const findings = [...auditChapters({ chapters, canon, outline, params }), ...openingFindings(outline, read)]
        const problems = canonProblems(canon)
        const drafted = chapters.filter(chapter => chapter.text.trim())
        const words = drafted.reduce((sum, chapter) => sum + countCjk(chapter.text), 0)
        const stats = canonStats(canon)
        const stale = openThreadRows(canon, chapters.length)
        // 干净的一次体检才记账：有 block 还标「已审」会让 novel_next 提前放行。
        const blocking = findings.filter(finding => finding?.severity === 'block')
        let markedAudited = false
        if (!blocking.length && outline) {
          try {
            await engine.writeArtifact(
              project.id,
              'outline',
              { kind: 'json', content: { ...outline, auditedAt: new Date().toISOString() } },
              { stage: 'agent' },
            )
            markedAudited = true
          } catch {
            // 记不上不影响这次体检的结论
          }
        }
        return {
          ok: true,
          project: { id: project.id, title: project.title },
          outline: outline ? outlineSummary(outline) : null,
          stats: {
            chapters: chapters.length,
            drafted: drafted.length,
            words,
            avgWords: drafted.length ? Math.round(words / drafted.length) : 0,
            openThreads: stats.openThreads,
            oldestOpen: stale[0] ?? null,
          },
          canon: { stats, problems },
          findings,
          markedAudited,
        }
      },
      {
        timeoutMs: 60_000,
        render: (_args, value) => {
          const stats = value.stats
          const lines = [
            `《${value.project.title}》 已写 ${fmtNum(stats.drafted)}/${fmtNum(stats.chapters)} 章 · ${fmtNum(stats.words)} 字（平均 ${fmtNum(stats.avgWords)}）`,
            canonLine(value.canon.stats),
          ]
          if (stats.oldestOpen) lines.push(`最久未回收：${stats.oldestOpen.text}（自 ${stats.oldestOpen.opened || '?'} 起${stats.oldestOpen.distance != null ? `，${stats.oldestOpen.distance} 章` : ''}）`)
          const openingHits = value.findings.filter(finding => finding?.kind === 'opening-contract')
          if (openingHits.length) {
            lines.push(`黄金三章契约：${openingHits.length} 条未满足`)
            for (const finding of openingHits.slice(0, 3)) {
              lines.push(`· ${finding.where ?? ''}：${finding.issue ?? ''}`)
            }
          }
          if (!value.findings.length) {
            lines.push(value.markedAudited ? '审校：没有发现问题。（已记 outline.auditedAt）' : '审校：没有发现问题。')
          } else {
            const order = { block: 0, warn: 1, note: 2 }
            const sorted = value.findings.slice().sort((a, b) => (order[a.severity] ?? 9) - (order[b.severity] ?? 9))
            lines.push(`审校发现 ${sorted.length} 条：`)
            for (const finding of sorted.slice(0, 12)) {
              lines.push(`· [${finding.severity}] ${finding.where ?? ''}：${finding.issue ?? ''}`)
            }
            if (sorted.length > 12) lines.push(`· …还有 ${sorted.length - 12} 条`)
          }
          return text(lines.join('\n'))
        },
      },
    ),

    defineTool(
      'novel_plan',
      '展开某一卷（或第一条未计划的卷）的章表：幂等，已计划就空跑。tools 层没有模型直连，实际用 engine.startRun(project, {stages:["outline"]}) 触发；长篇每轮只展开一卷。返回 run id，用 novel_status 看进度。',
      {
        type: 'object',
        properties: {
          project: projectParam,
          volume: { type: 'string', description: '卷号，如 v02 或 2。省略时取第一条未计划的卷。' },
        },
        additionalProperties: false,
      },
      async args => {
        const project = await resolve(engine, args.project)
        const params = project.params ?? {}
        const read = await preloadProject(engine, project, { prefixes: [] })
        const outline = outlineOf(read, params)
        if (!outline) {
          throw httpError(409, 'NO_OUTLINE', '项目还没有大纲：先 novel_run 跑 premise→outline，再展开卷纲。')
        }
        const volumes = Array.isArray(outline.volumes) ? outline.volumes : []
        const pending = volumes.find(volume => volume && !volume.planned && Number(volume.targetChapters) > 0) ?? null
        let chosen = pending
        if (args.volume) {
          const matched = String(args.volume).match(/(\d+)/)
          if (!matched) throw httpError(400, 'BAD_PARAMS', `看不懂卷号：${args.volume}`)
          const wanted = `v${String(Number(matched[1])).padStart(2, '0')}`
          chosen = volumes.find(volume => volume?.id === wanted || Number(volume?.index) === Number(matched[1])) ?? null
          if (!chosen) throw httpError(404, 'VOLUME_NOT_FOUND', `大纲里没有 ${wanted}；共 ${volumes.length} 卷。`)
        }
        if (!chosen) {
          return { ok: true, project: { id: project.id, title: project.title }, planned: true, hint: '所有卷都已展开；用 novel_status 看进度，或 novel_context 取材料。' }
        }
        if (chosen.planned) {
          return {
            ok: true,
            project: { id: project.id, title: project.title },
            planned: true,
            volume: { id: chosen.id, title: chosen.title, chapters: chosen.chapterIds?.length ?? 0 },
            hint: `${chosen.id} 的章表已经在了；用 novel_context 取下一章材料。`,
          }
        }
        const warning = pending && pending.id !== chosen.id
          ? `卷纲只能按顺序展开：这轮先展开 ${pending.id}（${pending.title || ''}），${chosen.id} 要等后续轮次。`
          : null
        // 卷纲要接在已写剧情之后：还有章节没写时先拒绝并说明还差几章，
        // 比启动一个什么也不做的 run 更诚实（章号已按卷窗口固定，不再重排）。
        const written = new Set(
          Object.keys(project.artifacts ?? {})
            .filter(key => key.startsWith('draft/'))
            .map(key => key.slice('draft/'.length)),
        )
        const listed = Array.isArray(outline.chapters) ? outline.chapters : []
        const missing = listed.filter(chapter => chapter?.id && !written.has(String(chapter.id)))
        if (missing.length) {
          return {
            ok: true,
            skipped: true,
            project: { id: project.id, title: project.title },
            volume: { id: chosen.id, title: chosen.title, targetChapters: chosen.targetChapters },
            blockedBy: { chapter: missing[0].id, remaining: missing.length },
            warning,
            hint: `${chosen.id} 还不能展开：还有 ${missing.length} 章没写（从 ${missing[0].id} 起）。先写完再展开，卷纲才能接上剧情；章号已固定，不会重排。用 novel_next 继续写。`,
          }
        }
        const run = await engine.startRun(project.id, { stages: ['outline'] })
        return {
          ok: true,
          project: { id: project.id, title: project.title },
          volume: { id: chosen.id, title: chosen.title, targetChapters: chosen.targetChapters },
          run: { id: run.id, status: run.status, options: run.options },
          warning,
          hint: '卷纲在后台跑；用 novel_status 看进度，完成后用 novel_context 取该卷第一章的材料。',
        }
      },
      {
        timeoutMs: 180_000,
        render: (_args, value) => {
          if (value.skipped) {
            return text(`这轮先不展开：${value.blockedBy.chapter} 等 ${fmtNum(value.blockedBy.remaining)} 章还没写。\n${value.hint}`)
          }
          if (value.planned) {
            const volume = value.volume ? `${value.volume.id}《${value.volume.title || ''}》` : ''
            return text(`${volume ? `${volume} ` : ''}已经计划好，无需再展开。\n${value.hint}`)
          }
          const lines = [
            `已触发卷纲展开：${value.volume.id}《${value.volume.title || ''}》· ${fmtNum(value.volume.targetChapters)} 章`,
            `run ${value.run.id} · ${value.run.status}`,
          ]
          if (value.warning) lines.push(`注意：${value.warning}`)
          lines.push('用 novel_status 看进度；完成后 novel_context 取材料。')
          return text(lines.join('\n'))
        },
      },
    ),

    defineTool(
      'novel_read',
      '读项目里的产物：给 key 读单个产物（brief/bible/characters/spine/outline/canon/ledger/blurb/manuscript），给 chapter 读该章的细纲、草稿、审校、摘要。',
      {
        type: 'object',
        properties: {
          project: projectParam,
          key: { type: 'string', description: '产物 key，如 outline、bible、draft/ch03。' },
          chapter: { type: 'string', description: '章节，如 ch03 或 3。' },
        },
        additionalProperties: false,
      },
      async args => {
        const project = await resolve(engine, args.project)
        if (args.chapter) {
          const knownKeys = Object.keys(project.artifacts ?? {})
          const id = chapterIdOf(args.chapter, knownKeys)
          if (!id) throw httpError(400, 'BAD_PARAMS', `看不懂章节号：${args.chapter}`)
          const kinds = ['beats', 'draft', 'review', 'summary']
          const out = { ok: true, project: project.title, chapter: id }
          for (const kind of kinds) {
            const artifact = await engine.getArtifact(project.id, `${kind}/${id}`)
            out[kind] = artifact ? artifact.content : null
          }
          if (kinds.every(kind => out[kind] == null)) {
            const chapterKeys = knownKeys.filter(key => /^(beats|draft|review|summary)\/ch\d+$/.test(key))
            const width = chapterIdWidth(knownKeys)
            throw httpError(
              404,
              'CHAPTER_NOT_FOUND',
              `第 ${args.chapter} 章映射为 ${id}，但项目里没有这一章的产物。` +
                (chapterKeys.length
                  ? `已有章节产物：${chapterKeys.slice(0, 8).join('、')}${chapterKeys.length > 8 ? ' …' : ''}`
                  : '项目还没有任何章节产物。'),
              { chapter: id, width },
            )
          }
          return out
        }
        if (args.key) {
          const artifact = await engine.getArtifact(project.id, args.key)
          if (!artifact) {
            // v2 项目没有 ledger（换成了 canon）：给一句说明，别让人以为项目坏了。
            if (args.key === 'ledger') {
              return {
                ok: true,
                project: project.title,
                key: args.key,
                kind: 'md',
                content: '这个项目没有 ledger：v0.2 起连续性状态存在 canon（读 key=canon）。老的 ledger 会在下次运行时自动迁移。',
              }
            }
            // 和 HTTP 路由同口径：产物不存在是 404 ARTIFACT_MISSING，不是无 code 的 Error（会被当成 500）。
            throw httpError(404, 'ARTIFACT_MISSING', `没有这个产物：${args.key}`)
          }
          return { ok: true, project: project.title, key: args.key, kind: artifact.kind, content: artifact.content }
        }
        const keys = Object.keys(project.artifacts ?? {})
        return { ok: true, project: project.title, keys, hint: '给 key 或 chapter 再读具体内容。' }
      },
      { render: (_args, value) => {
        if (value.keys) return text(`《${value.project}》现有产物：\n${value.keys.join('\n')}`)
        if (value.content !== undefined) {
          const body = typeof value.content === 'string' ? value.content : JSON.stringify(value.content, null, 2)
          return text(body.length > 20000 ? `${body.slice(0, 20000)}\n…（已截断）` : body)
        }
        const parts = []
        for (const key of ['beats', 'draft', 'review', 'summary']) {
          if (value[key] == null) continue
          const body = typeof value[key] === 'string' ? value[key] : JSON.stringify(value[key], null, 2)
          parts.push(`===== ${key} =====\n${body.length > 8000 ? `${body.slice(0, 8000)}\n…（已截断）` : body}`)
        }
        return text(parts.join('\n\n'))
      } },
    ),

    defineTool(
      'novel_write',
      '手改一个产物（比如用户说“把第三章开头改成……”“这段设定不对”）。跑流水线时不能改。',
      {
        type: 'object',
        properties: {
          project: projectParam,
          key: { type: 'string', description: '产物 key，如 draft/ch03、bible。' },
          content: { type: 'string', description: '新内容：markdown 或 JSON 字符串。' },
        },
        required: ['key', 'content'],
        additionalProperties: false,
      },
      async args => {
        const project = await resolve(engine, args.project)
        // content 缺省时存储层会写成字面量 "null"，等于用一次缺参调用覆盖掉整篇产物。
        if (typeof args.content !== 'string') {
          throw httpError(400, 'BAD_PARAMS', 'content 必须是字符串')
        }
        const declared = project.artifacts?.[args.key]?.kind
        const kind = declared === 'json' || JSON_KEYS.has(args.key) || args.key.startsWith('beats/') || args.key.startsWith('review/')
          ? 'json'
          : 'md'
        let content = args.content
        if (kind === 'json') {
          try {
            content = JSON.parse(args.content)
          } catch {
            throw httpError(400, 'BAD_PARAMS', `${args.key} 需要 JSON 字符串`)
          }
        }
        if (args.key === 'lorebook') validateLorebook(content)
        const artifact = await engine.writeArtifact(project.id, args.key, { kind, content }, { stage: 'manual' })
        return { ok: true, key: args.key, bytes: artifact?.meta?.bytes ?? null, version: artifact?.meta?.version ?? null }
      },
      { render: (_args, value) => text(`已保存 ${value.key}${value.version ? `（v${value.version}）` : ''}。`) },
    ),

    defineTool(
      'novel_run',
      '把流水线往前推：后台跑、立刻返回 runId。默认按当前进度最多推进 window 章（默认 10）；长篇每轮只展开一卷。可选 from/to/stages 只跑一段；force 强制重跑已完成的部分；dryRun 只校验不调模型。',
      {
        type: 'object',
        properties: {
          project: projectParam,
          window: { type: 'integer', minimum: 1, maximum: 200, description: '最多推进多少章，1–200，默认 10；长篇每轮只展开一卷。' },
          from: { type: 'string', description: '从哪个阶段开始：premise/bible/characters/spine/outline/draft/review/revise/blurb。' },
          to: { type: 'string', description: '到哪个阶段为止（含）。' },
          stages: { type: 'array', items: { type: 'string' }, description: '显式阶段列表，按 recipe 顺序执行。' },
          items: { type: 'array', items: { type: 'string' }, description: '只跑这些章节，如 ["ch03"]。' },
          force: { type: 'boolean', description: '已完成也重跑。' },
          autoApprove: { type: 'boolean', description: '跳过审稿门。' },
          dryRun: { type: 'boolean', description: '只校验，不调模型。' },
        },
        additionalProperties: false,
      },
      async args => {
        const project = await resolve(engine, args.project)
        // window 声明是 1–200 的整数；引擎会把非正整数静默归一成 null（= 不限章数），
        // 所以不能把负数透传下去，也不能把它原样回显给调用方。
        if (args.window !== undefined && args.window !== null && (!Number.isInteger(args.window) || args.window < 1)) {
          throw httpError(400, 'BAD_PARAMS', 'window 必须是 ≥ 1 的整数')
        }
        const options = { window: args.window ?? 10 }
        for (const key of ['from', 'to', 'stages', 'items', 'force', 'autoApprove', 'dryRun']) {
          if (args[key] !== undefined) options[key] = args[key]
        }
        const run = await engine.startRun(project.id, options)
        return {
          ok: true,
          project: { id: project.id, title: project.title },
          window: options.window,
          run: { id: run.id, status: run.status, options: run.options },
        }
      },
      {
        timeoutMs: 120_000,
        render: (_args, value) => text(`已开炉：《${value.project.title}》\nrun ${value.run.id} · ${value.run.status} · 本轮最多 ${fmtNum(value.window)} 章（长篇每轮只展开一卷）\n用 novel_status 看进度；面板里能看实时事件。`),
      },
    ),

    defineTool(
      'novel_cancel',
      '取消当前正在跑的写作任务。已完成的章节保留。',
      { type: 'object', properties: { project: projectParam }, additionalProperties: false },
      async args => {
        const project = await resolve(engine, args.project)
        if (!project.activeRunId) return { ok: false, message: '没有正在运行的任务' }
        const run = await engine.cancelRun(project.activeRunId)
        return { ok: true, run: { id: run.id, status: run.status } }
      },
      { render: (_args, value) => text(value.ok ? `已取消 ${value.run.id}。` : value.message) },
    ),

    defineTool(
      'novel_continue',
      '接着某一章已有正文的断点往下写（不重写整章、不续跑下一章）。目标字数是 wordsPerChapter 减已有字数；撞输出上限会自动再续，最多再续 2 段。',
      {
        type: 'object',
        properties: {
          project: projectParam,
          chapter: { type: 'string', description: '章节，如 ch03 或 3。' },
        },
        required: ['chapter'],
        additionalProperties: false,
      },
      async args => {
        const project = await resolve(engine, args.project)
        const params = project.params ?? {}
        const read = await preloadProject(engine, project, { prefixes: [] })
        const outline = outlineOf(read, params)
        if (!outline) {
          throw httpError(409, 'NO_OUTLINE', '项目还没有大纲：先 novel_run 跑 premise→outline，再续写这一章。')
        }
        const knownKeys = Object.keys(project.artifacts ?? {})
        const chapterId = resolveChapterId(args.chapter, outline, knownKeys, params)
        if (!chapterId) throw httpError(400, 'BAD_PARAMS', `看不懂章节号：${args.chapter}`)
        if (!knownKeys.includes(`draft/${chapterId}`)) {
          throw httpError(
            409,
            'NO_DRAFT',
            `第 ${chapterId} 章还没有正文：先 novel_run 写这一章（或 novel_commit 提交正文）再续写。`,
          )
        }
        const result = await engine.continueChapter(project.id, chapterId)
        return {
          ok: true,
          project: project.title,
          chapter: result?.chapterId ?? chapterId,
          beforeChars: result?.beforeChars ?? 0,
          afterChars: result?.afterChars ?? 0,
          truncated: result?.truncated === true,
        }
      },
      {
        timeoutMs: 240_000,
        render: (_args, value) => text(
          value.afterChars === value.beforeChars
            ? `《${value.project}》${value.chapter} 已有 ${fmtNum(value.beforeChars)} 字，达到目标字数，没有再续写。`
            : `已续写《${value.project}》${value.chapter}：${fmtNum(value.beforeChars)} → ${fmtNum(value.afterChars)} 字${value.truncated ? '（仍撞输出上限，已保存写出的部分）' : ''}。`,
        ),
      },
    ),

    defineTool(
      'novel_lorebook',
      '管理项目世界书。支持常驻、关键词、正则三种触发。命中条目按录入顺序进入材料包，世界书合计 600 字预算。update 只更新给出的字段。',
      {
        type: 'object',
        properties: {
          project: projectParam,
          action: { type: 'string', enum: ['list', 'add', 'update', 'remove'] },
          ...loreFields,
        },
        required: ['action'],
        additionalProperties: false,
      },
      async args => {
        const { action, id } = args
        if (!['list', 'add', 'update', 'remove'].includes(action)) throw badLore('无效的世界书 action')
        if (action !== 'list' && !validLoreId(id)) throw badLore('世界书 id 必须非空且不超过 40 字')
        const project = await resolve(engine, args.project)
        const load = async () => (await engine.getArtifact(project.id, 'lorebook'))?.content?.entries ?? []
        if (action === 'list') {
          const entries = (await load()).map(({ id, title, text, keywords = [], regex = '', constant = false }) => ({
            id, title, preview: Array.from(text).slice(0, 80).join(''), keywords, regex, constant,
          }))
          return { ok: true, entries }
        }
        return engine.store.withLock(`lorebook:${project.id}`, async () => {
          const entries = [...await load()]
          const index = entries.findIndex(entry => entry.id === id)
          if (action === 'add' && index >= 0) throw badLore(`世界书 id 已存在：${id}`)
          if (action !== 'add' && index < 0) throw httpError(404, 'NOT_FOUND', `世界书条目不存在：${id}`)
          if (action === 'remove') {
            entries.splice(index, 1)
          } else {
            const fields = Object.fromEntries(Object.keys(loreFields).filter(key => args[key] !== undefined).map(key => [key, args[key]]))
            if (action === 'add') entries.push(fields)
            else entries[index] = { ...entries[index], ...fields }
          }
          const content = { entries }
          validateLorebook(content)
          await engine.writeArtifact(project.id, 'lorebook', { kind: 'json', content }, { stage: 'manual' })
          return { ok: true, entries: entries.length }
        })
      },
    ),

    defineTool(
      'novel_materials',
      `管理跨书素材库。类别：${Object.entries(KIND).map(([key, label]) => `${key}（${label}）`).join('、')}。来源：system（系统）、user（用户）、community（社区）。attach 保存项目快照，库中条目的后续修改不会回溯到已附着的书。`,
      {
        type: 'object',
        properties: {
          action: { type: 'string', enum: materialActions },
          kind: { type: 'string', enum: Object.keys(KIND) },
          tag: { type: 'string', minLength: 1, maxLength: 20 },
          source: { type: 'string', enum: materialSources, description: '用于 list 筛选，add 创建用户素材。' },
          query: { type: 'string' },
          id: materialIdParam,
          title: { type: 'string', minLength: 1, maxLength: 60 },
          tags: { type: 'array', maxItems: 12, items: { type: 'string', minLength: 1, maxLength: 20 } },
          text: { type: 'string', minLength: 1, maxLength: 4000 },
          project: projectParam,
          ids: { type: 'array', minItems: 1, items: materialIdParam },
          all: { type: 'boolean', description: 'detach 时用 true 清空项目快照。' },
        },
        required: ['action'],
        additionalProperties: false,
      },
      async args => {
        const { action, id, kind, title, tags, text, tag, source, query } = args
        const library = engine.materials
        switch (action) {
          case 'list': return { ok: true, entries: await library.list({ kind, tag, source, query }) }
          case 'get': return { ok: true, entry: await library.get(id) }
          case 'add': {
            if (source !== undefined) throw httpError(400, 'BAD_PARAMS', 'add 的素材来源固定为 user')
            await library.add({ kind, id, title, tags, text })
            return { ok: true, id }
          }
          case 'update': {
            const patch = Object.fromEntries(Object.entries({ title, tags, text }).filter(([, value]) => value !== undefined))
            const { version } = await library.update(id, patch)
            return { ok: true, id, version }
          }
          case 'remove': {
            await library.remove(id)
            return { ok: true, removed: true }
          }
          case 'seed': return { ok: true, ...await library.seed() }
          case 'attach':
          case 'detach': return writeMaterialsSnapshot(engine, args)
          default: throw httpError(400, 'BAD_PARAMS', '无效的素材 action')
        }
      },
    ),

    defineTool(
      'novel_deconstruct',
      '拆书（本地确定性解析，不调模型）：把一本现成小说的纯文本拆成骨架与文风指纹——章节切分、章长曲线、对话比、场景密度、章末钩子类型、平均句长、高频二字组。text 与 file 二选一；给 project 时把完整结果落成 deconstruct 产物。整本送模型不在本工具范围内。',
      {
        type: 'object',
        properties: {
          project: projectParam,
          text: { type: 'string', description: '小说全文（与 file 二选一）。' },
          file: { type: 'string', description: '本地 UTF-8 文本路径（与 text 二选一），上限 8MB。' },
          title: { type: 'string', description: '书名；省略时用项目标题或文件名。' },
        },
        required: [],
        additionalProperties: false,
      },
      async args => {
        const text = String(args.text ?? '')
        const file = String(args.file ?? '').trim()
        if (text.trim() && file) throw httpError(400, 'BAD_PARAMS', 'text 与 file 只能给一个。')
        if (!text.trim() && !file) throw httpError(400, 'BAD_PARAMS', 'novel_deconstruct 需要 text 或 file 之一。')
        const project = args.project ? await resolve(engine, args.project) : null
        let source = text
        let title = String(args.title ?? '').trim() || String(project?.title ?? '').trim()
        if (file) {
          let info
          try {
            info = await stat(file)
          } catch {
            throw httpError(404, 'NOT_FOUND', `读不到文件：${file}`)
          }
          if (!info.isFile()) throw httpError(400, 'BAD_PARAMS', `不是文件：${file}`)
          if (info.size > 8 * 1024 * 1024) {
            throw httpError(413, 'TOO_LARGE', `文件 ${(info.size / 1024 / 1024).toFixed(1)}MB 超过 8MB：先分卷，再逐卷拆。`)
          }
          source = await readFile(file, 'utf8')
          title = title || (file.split('/').pop() ?? '').replace(/\.[^.]+$/, '')
        }
        const result = deconstruct({ text: source, title })
        let saved = null
        if (project) {
          const written = await engine.writeArtifact(
            project.id,
            'deconstruct',
            { kind: 'json', content: result },
            { stage: 'deconstruct' },
          )
          saved = { key: written.key, version: written.meta?.version ?? null }
        }
        const hookKinds = result.chapters.reduce((acc, chapter) => {
          const kind = chapter.hooks?.kind ?? 'none'
          acc[kind] = (acc[kind] ?? 0) + 1
          return acc
        }, {})
        return {
          ok: true,
          title: result.meta.title,
          chars: result.meta.chars,
          chapters: result.chapters.map(chapter => ({
            index: chapter.index,
            title: chapter.title,
            chars: chapter.chars,
            dialogueRatio: chapter.dialogueRatio,
            sceneCount: chapter.sceneCount,
            hook: chapter.hooks?.kind ?? 'none',
            hookText: String(chapter.hooks?.text ?? '').slice(0, 120),
          })),
          style: result.style,
          density: result.density,
          curve: { longest: result.curve.longest, shortest: result.curve.shortest, openingHookKinds: result.curve.openingHookKinds, endingHookKinds: result.curve.endingHookKinds },
          hookKinds,
          saved,
        }
      },
      {
        timeoutMs: 60_000,
        render: (_args, value) => text(
          `拆完《${value.title}》：${value.chapters.length} 章 / ${fmtNum(value.chars)} 字；对话比 ${(value.style.dialogueRatio * 100).toFixed(1)}%，平均句长 ${value.style.avgSentenceLen} 字，章末钩子 ${Object.entries(value.hookKinds).map(([kind, count]) => `${kind} ${count}`).join(' / ')}${value.saved ? `；已存 deconstruct（v${value.saved.version}）` : ''}。`,
        ),
      },
    ),

    defineTool(
      'novel_export',
      '把书导出成文件：markdown（全书正文）、epub（阅读器）、outline-editor（编辑审稿单，同时落 md 与 csv）。返回落盘路径。',
      {
        type: 'object',
        properties: {
          project: projectParam,
          format: { type: 'string', enum: ['markdown', 'epub', 'outline-editor'], description: '导出格式，默认 markdown；outline-editor 是逐章的编辑审稿单（纯表格，不调模型）。' },
        },
        additionalProperties: false,
      },
      async args => {
        const project = await resolve(engine, args.project)
        const format = args.format ?? 'markdown'
        // 未知格式在引擎里是 EXPORT_FAILED(500)，而它其实是参数错误。
        const formats = exportFormats(engine)
        if (formats.size && !formats.has(format === 'md' ? 'markdown' : format)) {
          throw httpError(400, 'BAD_PARAMS', `不支持的导出格式：${String(format)}；可用：${[...formats].join(' / ')}`)
        }
        const result = await engine.exportProject(project.id, format)
        return { ok: true, export: result }
      },
      {
        timeoutMs: 120_000,
        render: (_args, value) => text([
          `已导出：${value.export.path}`,
          `${fmtNum(value.export.bytes)} 字节 · ${value.export.mime}`,
          ...(value.export.extras ?? []).map(extra => `同时导出：${extra.path}（${fmtNum(extra.bytes)} 字节）`),
        ].join('\n')),
      },
    ),
  ]
}

/** canon 里还没回收的线索，按「自哪章起多久没动」倒序。 */
function openThreadRows(canon, currentChapter) {
  const threads = Array.isArray(canon?.threads) ? canon.threads : []
  const rows = []
  for (const thread of threads) {
    if (!thread || typeof thread !== 'object') continue
    if (String(thread.status ?? '').trim() === 'closed' || thread.closedIn) continue
    const opened = String(thread.opened ?? '').trim()
    const matched = opened.match(/(\d+)/)
    const distance = matched && currentChapter ? currentChapter - Number(matched[1]) : null
    rows.push({
      text: String(thread.text ?? thread.title ?? thread.id ?? opened ?? '').trim() || opened,
      opened,
      distance,
    })
  }
  rows.sort((a, b) => (b.distance ?? -1) - (a.distance ?? -1))
  return rows
}

export function registerNovelTools(tools, engine, options = {}) {
  const offs = []
  const activation = options?.activation
  // 有 activation 且宿主支持条件注册时，17 个工具默认不激活：
  // when 返回 false 就不进提示、不能执行，闲置成本是 0 token。
  const register = activation && typeof tools.register === 'function'
    ? definition => tools.register(definition, {
        when: ({ agent }) => {
          activation.observe(agent)
          return activation.isActive(agent)
        },
      })
    : definition => tools.register?.(definition)
  for (const definition of createTools(engine)) {
    const off = register(definition)
    if (typeof off === 'function') offs.push(off)
  }
  return offs
}
