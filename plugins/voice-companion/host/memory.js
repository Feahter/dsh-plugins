/**
 * Persistent task memory for the voice companion.
 *
 * One small JSON file keeps the last N task results. It is deliberately boring:
 * a human can open it, a backup is a copy, and no database process is needed.
 * Writes go through a temp file + rename so a crash can never leave half a
 * JSON document, and a single in-process queue keeps concurrent task
 * completions from overwriting each other's records.
 *
 * The file shape is:
 *   { "version": 1, "records": [MemoryRecord, ...] }
 *
 * MemoryRecord:
 *   id, taskId, sessionId, title, at, dispatchedAt, status, summary,
 *   feedback, feedbackAt, task, utterance
 */

import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

export const MEMORY_VERSION = 1
export const MEMORY_RECORD_LIMIT = 500
export const MEMORY_QUERY_LIMIT = 100
export const MEMORY_QUERY_DEFAULT = 20

const TITLE_MAX = 120
const SUMMARY_MAX = 2_000
const FEEDBACK_MAX = 1_000
const TASK_MAX = 4_000
const UTTERANCE_MAX = 1_000
const ID_MAX = 200
const QUERY_TERM_MAX = 200
const STATUSES = new Set(['done', 'failed', 'running', 'recorded'])
// ISO 8601 date or date-time. Date.parse alone accepts impossible days such as
// 2026-02-30 and rolls them into March; the date components are checked below.
const ISO_TIMESTAMP =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?)?$/
// Writes from every store sharing a path are serialized inside this process.
// (Separate Host processes writing the same file are not supported.)
const writeQueues = new Map()

/**
 * @param {unknown} value
 * @returns {string}
 */
function asString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * @param {unknown} value
 * @param {number} max
 * @returns {string}
 */
function clamp(value, max) {
  const text = asString(value)
  return text.length <= max ? text : text.slice(0, max).trimEnd()
}

/**
 * Accept either an ISO/date string or epoch milliseconds and return a canonical
 * ISO timestamp. Invalid input returns null so callers can report a 400.
 * @param {unknown} value
 * @returns {string | null}
 */
export function parseMemoryTime(value) {
  let ms
  if (typeof value === 'number') {
    ms = value
  } else if (typeof value === 'string') {
    const text = value.trim()
    if (text === '') return null
    if (/^\d+$/.test(text)) {
      ms = Number(text)
    } else {
      const match = ISO_TIMESTAMP.exec(text)
      if (match === null) return null
      const year = Number(match[1])
      const month = Number(match[2])
      const day = Number(match[3])
      const probe = new Date(Date.UTC(year, month - 1, day))
      if (
        probe.getUTCFullYear() !== year ||
        probe.getUTCMonth() !== month - 1 ||
        probe.getUTCDate() !== day
      ) {
        return null
      }
      ms = Date.parse(text)
    }
  } else {
    return null
  }
  if (!Number.isFinite(ms)) return null
  const date = new Date(ms)
  const time = date.getTime()
  return Number.isFinite(time) ? date.toISOString() : null
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function normalizeStatus(value) {
  const status = asString(value).toLowerCase()
  return STATUSES.has(status) ? status : 'done'
}

/**
 * @param {unknown} value
 * @returns {number}
 */
function recordTime(value) {
  const at = parseMemoryTime(value?.at)
  return at === null ? 0 : Date.parse(at)
}

/**
 * @param {any} record
 * @returns {any}
 */
function copyRecord(record) {
  return { ...record }
}

/**
 * Normalize a record read from disk. Records missing an id or a usable time are
 * dropped instead of corrupting every later query.
 * @param {any} raw
 * @returns {any | null}
 */
function normalizeStoredRecord(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const id = clamp(raw.id, ID_MAX)
  const at = parseMemoryTime(raw.at ?? raw.createdAt)
  if (id === '' || at === null) return null
  return {
    id,
    taskId: clamp(raw.taskId, ID_MAX) || null,
    sessionId: clamp(raw.sessionId, ID_MAX) || null,
    title: clamp(raw.title, TITLE_MAX),
    at,
    dispatchedAt: parseMemoryTime(raw.dispatchedAt),
    status: normalizeStatus(raw.status),
    summary: clamp(raw.summary, SUMMARY_MAX),
    feedback: clamp(raw.feedback, FEEDBACK_MAX),
    feedbackAt: parseMemoryTime(raw.feedbackAt),
    task: clamp(raw.task, TASK_MAX),
    utterance: clamp(raw.utterance, UTTERANCE_MAX),
  }
}

/**
 * @param {unknown} error
 * @returns {string}
 */
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Create the file-backed memory store.
 *
 * @param {object} options
 * @param {string} options.path Absolute path to the JSON file.
 * @param {() => number} [options.now]
 * @param {number} [options.limit] Maximum records kept; the oldest are dropped.
 * @param {{ warn?: (message: string) => void }} [options.logger]
 */
export function createMemoryStore({
  path,
  now = () => Date.now(),
  limit = MEMORY_RECORD_LIMIT,
  logger = console,
} = {}) {
  if (typeof path !== 'string' || path.trim() === '') {
    throw new Error('createMemoryStore needs a file path')
  }
  const recordLimit = Number.isSafeInteger(limit) && limit > 0 ? limit : MEMORY_RECORD_LIMIT
  const queueKey = resolve(path)

  /**
   * @returns {Promise<{ state: { version: number, records: any[] }, corrupt: boolean }>}
   */
  async function load() {
    let raw
    try {
      raw = await readFile(path, 'utf8')
    } catch (error) {
      if (error && error.code === 'ENOENT') {
        return { state: { version: MEMORY_VERSION, records: [] }, corrupt: false }
      }
      throw error
    }
    try {
      const parsed = JSON.parse(raw)
      if (parsed === null || typeof parsed !== 'object' || !Array.isArray(parsed.records)) {
        throw new Error('missing records array')
      }
      const records = parsed.records
        .map((entry) => normalizeStoredRecord(entry))
        .filter((entry) => entry !== null)
      return { state: { version: MEMORY_VERSION, records }, corrupt: false }
    } catch (error) {
      logger.warn?.('[voice-companion] memory file is unreadable (' + errorMessage(error) + '); treating it as empty')
      return { state: { version: MEMORY_VERSION, records: [] }, corrupt: true }
    }
  }

  /**
   * @param {{ version: number, records: any[] }} state
   */
  async function save(state) {
    await mkdir(dirname(path), { recursive: true })
    const temp = path + '.tmp-' + process.pid + '-' + randomUUID()
    const body = JSON.stringify({ version: MEMORY_VERSION, records: state.records }, null, 2) + '\n'
    await writeFile(temp, body, 'utf8')
    await rename(temp, path)
  }

  /**
   * Keep a broken file instead of silently overwriting a user's only copy.
   * @returns {Promise<boolean>} true when the path is safe to recreate.
   */
  async function preserveCorrupt() {
    const backup = path + '.corrupt-' + now()
    try {
      await rename(path, backup)
      logger.warn?.('[voice-companion] moved unreadable memory file to ' + backup)
      return true
    } catch (error) {
      if (error && error.code === 'ENOENT') return true
      logger.warn?.('[voice-companion] could not preserve unreadable memory file: ' + errorMessage(error))
      return false
    }
  }

  /**
   * @param {number} status
   * @param {string} code
   * @param {string} message
   */
  function memoryError(status, code, message) {
    return Object.assign(new Error(message), { status, code })
  }

  /**
   * Serialize mutations so two completions settling together cannot drop one
   * record. Each mutation re-reads the file; reads never wait for this chain.
   * @template T
   * @param {() => Promise<T>} task
   * @returns {Promise<T>}
   */
  function enqueue(task) {
    const previous = writeQueues.get(queueKey) ?? Promise.resolve()
    const run = previous.then(task, task)
    const tail = run.then(
      () => undefined,
      () => undefined,
    )
    writeQueues.set(queueKey, tail)
    void tail.then(() => {
      if (writeQueues.get(queueKey) === tail) writeQueues.delete(queueKey)
    })
    return run
  }

  /**
   * @param {any} input
   * @returns {any}
   */
  function makeRecord(input) {
    const stamp = now()
    const at =
      input.at === undefined || input.at === null || input.at === ''
        ? new Date(stamp).toISOString()
        : parseMemoryTime(input.at)
    if (at === null) throw memoryError(400, 'invalid', 'at 必须是 ISO 时间或毫秒时间戳')
    let dispatchedAt = null
    if (input.dispatchedAt !== undefined && input.dispatchedAt !== null && input.dispatchedAt !== '') {
      dispatchedAt = parseMemoryTime(input.dispatchedAt)
      if (dispatchedAt === null) {
        throw memoryError(400, 'invalid', 'dispatchedAt 必须是 ISO 时间或毫秒时间戳')
      }
    }
    const feedback = clamp(input.feedback, FEEDBACK_MAX)
    return {
      id: 'mem-' + stamp + '-' + Math.random().toString(16).slice(2, 8),
      taskId: clamp(input.taskId, ID_MAX) || null,
      sessionId: clamp(input.sessionId, ID_MAX) || null,
      title: clamp(input.title, TITLE_MAX),
      at,
      dispatchedAt,
      status: normalizeStatus(input.status),
      summary: clamp(input.summary, SUMMARY_MAX),
      feedback,
      feedbackAt: feedback === '' ? null : new Date(stamp).toISOString(),
      task: clamp(input.task, TASK_MAX),
      utterance: clamp(input.utterance, UTTERANCE_MAX),
    }
  }

  return {
    /** Absolute location of the JSON file. */
    path,

    /**
     * Append one record. 'title' and 'summary' are required.
     * @param {any} input
     * @returns {Promise<any>}
     */
    async add(input = {}) {
      const record = makeRecord(input)
      if (record.title === '') throw new Error('title 不能为空')
      if (record.summary === '') throw new Error('summary 不能为空')
      return enqueue(async () => {
        const { state, corrupt } = await load()
        if (corrupt) {
          const preserved = await preserveCorrupt()
          if (!preserved) {
            throw memoryError(
              500,
              'memory-corrupt',
              '任务记忆文件损坏且备份失败；为保护原文件，本次不写入',
            )
          }
        }
        state.records.push(record)
        state.records.sort((a, b) => recordTime(a) - recordTime(b))
        if (state.records.length > recordLimit) {
          state.records.splice(0, state.records.length - recordLimit)
        }
        if (!state.records.some((entry) => entry.id === record.id)) {
          throw memoryError(
            409,
            'memory-evicted',
            `任务记忆已满（最多 ${recordLimit} 条），这条记录比现有的都旧，未保存`,
          )
        }
        await save(state)
        return copyRecord(record)
      })
    },

    /**
     * Attach the boss's feedback to a record by id, or to the newest record with
     * the given taskId. Returns null when no record matches.
     * @param {{ id?: unknown, taskId?: unknown, feedback?: unknown }} input
     * @returns {Promise<any | null>}
     */
    async updateFeedback({ id, taskId, feedback } = {}) {
      const recordId = asString(id)
      const linkedTaskId = asString(taskId)
      const text = clamp(feedback, FEEDBACK_MAX)
      if (text === '') throw new Error('feedback 不能为空')
      if (recordId === '' && linkedTaskId === '') throw new Error('需要 id 或 taskId')
      return enqueue(async () => {
        const { state, corrupt } = await load()
        if (corrupt) {
          const preserved = await preserveCorrupt()
          throw memoryError(
            500,
            'memory-corrupt',
            preserved
              ? '任务记忆文件损坏，原文件已改名备份；本次无法附加反馈'
              : '任务记忆文件损坏且备份失败；为保护原文件，本次无法附加反馈',
          )
        }
        let target
        if (recordId !== '') {
          target = state.records.find((record) => record.id === recordId)
        } else {
          for (let index = state.records.length - 1; index >= 0; index -= 1) {
            if (state.records[index].taskId === linkedTaskId) {
              target = state.records[index]
              break
            }
          }
        }
        if (target === undefined) return null
        target.feedback = text
        target.feedbackAt = new Date(now()).toISOString()
        await save(state)
        return copyRecord(target)
      })
    },

    /**
     * Read records newest first. 'q' matches ALL whitespace-separated terms
     * against title, summary, feedback, task and utterance (case-insensitive).
     * 'from'/'to' are inclusive and filter on 'at'.
     * @param {{ q?: unknown, from?: unknown, to?: unknown, limit?: unknown, offset?: unknown }} [query]
     * @returns {Promise<{ records: any[], total: number }>}
     */
    async list(query = {}) {
      const { state } = await load()
      const q = clamp(query.q, QUERY_TERM_MAX).toLowerCase()
      const terms = q === '' ? [] : q.split(/\s+/).filter((term) => term !== '')
      const fromISO = query.from === undefined || query.from === null || query.from === '' ? null : parseMemoryTime(query.from)
      const toISO = query.to === undefined || query.to === null || query.to === '' ? null : parseMemoryTime(query.to)
      const fromMs = fromISO === null ? null : Date.parse(fromISO)
      const toMs = toISO === null ? null : Date.parse(toISO)
      const numericLimit = Number(query.limit)
      const numericOffset = Number(query.offset)
      const pageLimit =
        Number.isSafeInteger(numericLimit) && numericLimit > 0
          ? Math.min(numericLimit, MEMORY_QUERY_LIMIT)
          : MEMORY_QUERY_DEFAULT
      const pageOffset =
        Number.isSafeInteger(numericOffset) && numericOffset >= 0 ? numericOffset : 0

      const matched = state.records
        .filter((record) => {
          const ms = recordTime(record)
          if (fromMs !== null && ms < fromMs) return false
          if (toMs !== null && ms > toMs) return false
          if (terms.length === 0) return true
          const haystack = [record.title, record.summary, record.feedback, record.task, record.utterance]
            .join('\n')
            .toLowerCase()
          return terms.every((term) => haystack.includes(term))
        })
        .sort((a, b) => recordTime(b) - recordTime(a) || (a.id < b.id ? 1 : -1))

      return {
        records: matched.slice(pageOffset, pageOffset + pageLimit).map(copyRecord),
        total: matched.length,
      }
    },

    /**
     * Current number of stored records.
     * @returns {Promise<number>}
     */
    async count() {
      const { state } = await load()
      return state.records.length
    },
  }
}
