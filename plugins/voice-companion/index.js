/**
 * voice-companion — Host half.
 *
 * Every voice surface the assistant has lives here: the persona phone call
 * (health, turn, sentence TTS, event queue), the push-to-talk command lane
 * (plan, send) and the local transcription fallback (transcribe). The browser
 * half owns microphone capture and playback; this half never touches audio
 * devices.
 *
 * Routes are same-origin siblings under /api/voice-companion so the bundled
 * client can reach all of them with one prefix.
 */

import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { classifyError, getRoute, httpError, jsonRoute, streamRoute } from './host/http.js'
import { createVersionChecker, createVersionRoute } from './version-check.js'
import { STREAM_SYSTEM_PROMPT, buildMessages, createBrain, splitSentences } from './host/persona.js'
import { createSentenceStream, sseFrame } from './host/stream.js'
import { createSentenceSpeaker, VOICES } from './host/tts.js'
import { TASK_PERMISSION_PRESET, TASK_REASONING_EFFORT, createTaskBoard } from './host/tasks.js'
import { createCommandService } from './host/command.js'
import { createContextReader } from './host/context.js'
import { createMemoryStore, parseMemoryTime } from './host/memory.js'
import {
  CHARACTER_VOICES,
  normalizeVoiceMap,
  selectVoice,
  selectVoices,
  voiceCatalog,
} from './host/voice.js'
import { DEFAULT_CHARACTER, listCharacters, resolveCharacter } from './src/client/characters.js'

export const name = 'voice-companion'
export const ROUTE_PREFIX = '/api/voice-companion'
export const VERSION = '0.11.0'

const CONFIG_PATH = join(homedir(), '.deepseek', 'config.toml')
const CONFIG_TTL_MS = 60_000
const TITLES_TTL_MS = 5_000

/**
 * Where task memory lives. DSH_HOME is the profile's shared data root; tests
 * and unusual deployments can override it with the `memoryPath` apply option.
 * @returns {string}
 */
export function defaultMemoryPath() {
  const configured = process.env.DSH_HOME
  const home =
    typeof configured === 'string' && configured.trim() !== ''
      ? configured.trim()
      : join(homedir(), '.dsh')
  return join(home, 'voice-companion', 'memory.json')
}

/**
 * Read `api_key` from a config.toml. `[providers.deepseek]` wins over the
 * top-level key, matching the rest of the Host's provider resolution.
 * @param {string} text
 * @returns {string | undefined}
 */
export function parseApiKey(text) {
  let topLevel
  let provider
  let section = ''
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line.startsWith('[') && line.endsWith(']')) {
      section = line.slice(1, -1).trim().replace(/["']/g, '')
      continue
    }
    const match = /^api_key\s*=\s*"([^"]*)"\s*(?:#.*)?$/.exec(line)
    if (match === null) continue
    const value = match[1].trim()
    if (value === '') continue
    if (section === '') topLevel = value
    else if (section === 'providers.deepseek') provider = value
  }
  return provider ?? topLevel
}

/**
 * @param {string} configPath
 * @returns {Promise<string | undefined>}
 */
async function readApiKey(configPath) {
  try {
    return parseApiKey(await readFile(configPath, 'utf8'))
  } catch {
    return undefined
  }
}

/**
 * 60 s cache around the config file. A missing key is cached too: /health is
 * polled by the client, and re-reading the file every 1.5 s is pointless.
 * @param {string} configPath
 */
function createApiKeyReader(configPath) {
  let cachedAt = 0
  let cachedValue
  return async function getApiKey() {
    const current = Date.now()
    if (cachedAt !== 0 && current - cachedAt < CONFIG_TTL_MS) return cachedValue
    cachedValue = await readApiKey(configPath)
    cachedAt = current
    return cachedValue
  }
}

/**
 * @param {any} ctx
 * @returns {string[]}
 */
function asrProviderIds(ctx) {
  try {
    const service = typeof ctx.get === 'function' ? ctx.get('speechToText') : undefined
    const listed = typeof service?.listProviders === 'function' ? service.listProviders() : []
    const items = Array.isArray(listed) ? listed : Array.isArray(listed?.items) ? listed.items : []
    const ids = items
      .map((item) => (typeof item === 'string' ? item : item?.id ?? item?.providerId))
      .filter((id) => typeof id === 'string' && id !== '')
    return [...new Set(ids)].slice(0, 20)
  } catch {
    return []
  }
}

/**
 * @param {any} row
 * @returns {string}
 */
function sessionTitle(row) {
  if (row === null || typeof row !== 'object') return ''
  if (typeof row.title === 'string' && row.title.trim() !== '') return row.title.trim()
  const projected = row.projections?.values?.title
  return typeof projected === 'string' ? projected.trim() : ''
}

/**
 * Session titles give the persona a little memory of what the boss has been
 * doing. Kept best-effort and cached: a broken title projection must never
 * break the phone call.
 * @param {any} ctx
 */
function createTitleLister(ctx) {
  let cachedAt = 0
  /** @type {string[]} */
  let cached = []
  return async function listTitles() {
    const current = Date.now()
    if (cachedAt !== 0 && current - cachedAt < TITLES_TTL_MS) return cached
    const controller = typeof ctx.get === 'function' ? ctx.get('sessionController') : undefined
    if (controller === null || typeof controller !== 'object' || typeof controller.list !== 'function') {
      return []
    }
    try {
      const result = await controller.list({})
      const items = Array.isArray(result?.items) ? result.items : []
      cached = items.map(sessionTitle).filter((title) => title !== '').slice(0, 12)
      cachedAt = current
      return cached
    } catch {
      return []
    }
  }
}

/**
 * @param {any} ctx
 * @param {object} [options] Test seams; Cordis calls `apply(ctx)` with no options.
 */
export function apply(ctx, options = {}) {
  const logger = ctx.logger ?? console
  const configPath = typeof options.configPath === 'string' ? options.configPath : CONFIG_PATH
  const getApiKey = typeof options.getApiKey === 'function' ? options.getApiKey : createApiKeyReader(configPath)
  const fetchImpl = typeof options.fetchImpl === 'function' ? options.fetchImpl : globalThis.fetch
  const now = typeof options.now === 'function' ? options.now : () => Date.now()
  const versionChecker = options.versionChecker ?? createVersionChecker({ pluginName: 'dsh-voice-companion-feahter' })

  const brain = createBrain({
    fetchImpl,
    apiKey: getApiKey,
    model: options.model,
    baseUrl: options.baseUrl,
  })
  const speaker = createSentenceSpeaker({
    apiKey: getApiKey,
    baseUrl: options.baseUrl,
    fetchImpl,
    sayImpl: options.sayImpl,
  })
  const memoryStore =
    options.memoryStore ??
    createMemoryStore({
      path:
        typeof options.memoryPath === 'string' && options.memoryPath.trim() !== ''
          ? options.memoryPath.trim()
          : defaultMemoryPath(),
      now,
      logger,
      limit: options.memoryLimit,
    })
  const board = createTaskBoard({
    ctx,
    now,
    // Every settled task leaves a durable record before its completion event is
    // queued, so the next conversation can recall it even after a Host restart.
    onSettled: async ({ entry }) => {
      await memoryStore.add({
        taskId: entry.taskId,
        sessionId: entry.sessionId,
        title: entry.title,
        at: entry.settledAt,
        dispatchedAt: entry.dispatchedAt,
        status: entry.status,
        summary: entry.summary,
        task: entry.text,
        utterance: entry.utterance,
      })
    },
  })
  // Recent-conversation context for dictation correction. The reader throws a
  // 503-shaped error when the profile has no sessionQuery service, which the
  // client treats as "no context" and keeps dictating with the local pipeline.
  const contextReader = createContextReader({
    getSessionQuery: () => (typeof ctx.get === 'function' ? ctx.get('sessionQuery') : undefined),
  })
  const commands = createCommandService({ ctx, now })
  const listTitles = createTitleLister(ctx)
  const getConnection = () => {
    try {
      return ctx.get?.('connection')
    } catch {
      return undefined
    }
  }
  /**
   * Which voice speaks which sentence. The Host decides so every client (panel,
   * hotkey, future surfaces) hears the same voice; an explicit `voiceId` from
   * the caller still wins.
   * @param {string[]} sentences
   * @param {any} payload
   */
  function planVoices(sentences, payload) {
    const requested = typeof payload?.voiceId === 'string' ? payload.voiceId.trim() : ''
    if (requested !== '') return sentences.map(() => requested)
    return selectVoices({
      character: payload?.character,
      sentences,
      mode: payload?.voiceMode,
      available: VOICES,
      voiceMap: normalizeVoiceMap(payload?.voiceMap, VOICES),
    })
  }

  /**
   * The latest task memories injected into the persona prompt. Best-effort: a
   * broken memory file must never break the phone call.
   * @param {number} [limit]
   * @returns {Promise<any[]>}
   */
  async function recentTaskMemories(limit = 5) {
    try {
      const result = await memoryStore.list({ limit })
      return result.records
    } catch (error) {
      logger.warn?.(
        `[voice-companion] task memory read failed: ${error instanceof Error ? error.message : String(error)}`,
      )
      return []
    }
  }

  /** @param {any} payload @param {any} _request @param {AbortSignal} [signal] */
  async function handleTurn(payload, _request, signal) {
    const utterance = typeof payload.utterance === 'string' ? payload.utterance.trim() : ''
    if (utterance === '') throw httpError(400, 'invalid', 'utterance 不能为空')
    if (
      payload.sessionId !== undefined &&
      payload.sessionId !== null &&
      (typeof payload.sessionId !== 'string' || payload.sessionId.trim() === '')
    ) {
      throw httpError(400, 'invalid', 'sessionId 必须是非空字符串')
    }
    const sessionId = typeof payload.sessionId === 'string' ? payload.sessionId.trim() : undefined
    const history = Array.isArray(payload.history) ? payload.history : []
    const [sessionTitles, memories] = await Promise.all([listTitles(), recentTaskMemories()])
    signal?.throwIfAborted()

    const decision = await brain.decide({ utterance, history, sessionTitles, memories, signal })
    signal?.throwIfAborted()
    const sentences = splitSentences(decision.say)
    const say = sentences.length > 0 ? sentences : [decision.say || '嗯，我在。']

    let task = null
    let kind = 'chat'
    if (decision.task !== null) {
      const dispatched = await board.dispatch({
        text: decision.task.text,
        sessionId,
        title: decision.task.title,
        utterance,
        signal,
      })
      task = {
        taskId: dispatched.taskId,
        sessionId: dispatched.sessionId,
        title: dispatched.title,
        text: decision.task.text,
      }
      kind = 'task'
    }

    return { body: { ok: true, reply: decision.say, say, voices: planVoices(say, payload), task, kind } }
  }

  /** @param {any} payload @param {any} _request @param {AbortSignal} [signal] */
  async function handleSpeak(payload, _request, signal) {
    const text = typeof payload.text === 'string' ? payload.text.trim() : ''
    if (text === '') throw httpError(400, 'invalid', 'text 不能为空')
    let requestedVoice =
      typeof payload.voiceId === 'string' && payload.voiceId.trim() !== ''
        ? payload.voiceId.trim()
        : ''
    if (requestedVoice === '') {
      requestedVoice = selectVoice({
        character: payload.character,
        text,
        index: payload.index,
        total: payload.total,
        mode: payload.voiceMode,
        available: VOICES,
        voiceMap: normalizeVoiceMap(payload.voiceMap, VOICES),
      })
    }
    const result = await speaker.speak(text, { voiceId: requestedVoice, signal })
    return {
      body: {
        ok: true,
        audioBase64: result.wav.toString('base64'),
        mimeType: 'audio/wav',
        durationMs: result.durationMs,
        voiceId: result.voiceId,
        cached: result.cached,
      },
    }
  }

  /**
   * Realtime turn: stream the persona's words as Server-Sent Events so the
   * client can synthesise and speak sentence 1 while the model writes sentence
   * 2. A client disconnect aborts the upstream model call (barge-in), and a
   * sentence that has not been emitted yet is never spoken.
   * @param {any} payload
   * @param {any} _request
   * @param {AbortSignal} signal
   * @param {any} response
   */
  async function handleTurnStream(payload, _request, signal, response) {
    const utterance = typeof payload.utterance === 'string' ? payload.utterance.trim() : ''
    if (utterance === '') throw httpError(400, 'invalid', 'utterance 不能为空')
    if (
      payload.sessionId !== undefined &&
      payload.sessionId !== null &&
      (typeof payload.sessionId !== 'string' || payload.sessionId.trim() === '')
    ) {
      throw httpError(400, 'invalid', 'sessionId 必须是非空字符串')
    }
    const sessionId = typeof payload.sessionId === 'string' ? payload.sessionId.trim() : undefined
    const history = Array.isArray(payload.history) ? payload.history : []
    // No session-title lookup on the realtime path: listing sessions costs
    // hundreds of ms on a cold cache and the phone call must start talking now.
    const memories = await recentTaskMemories()
    signal?.throwIfAborted()

    const stream = createSentenceStream()
    const explicitVoice =
      typeof payload.voiceId === 'string' && payload.voiceId.trim() !== '' ? payload.voiceId.trim() : ''
    const voiceMap = normalizeVoiceMap(payload.voiceMap, VOICES)
    const say = []
    const voices = []
    let index = 0
    /** @type {{ title: string, text: string } | null} */
    let task = null
    let kind = 'chat'

    /**
     * @param {string} text
     * @param {number} position
     */
    function pickVoice(text, position) {
      if (explicitVoice !== '') return explicitVoice
      if (position === 0) {
        const base = selectVoices({
          character: payload.character,
          sentences: [text],
          mode: payload.voiceMode,
          available: VOICES,
          voiceMap,
        })[0]
        return base ?? VOICES[0]
      }
      return selectVoice({
        character: payload.character,
        text,
        mode: payload.voiceMode,
        available: VOICES,
        voiceMap,
      })
    }

    function write(event, data) {
      if (response.writableEnded || response.destroyed) return
      response.write(sseFrame(event, data))
    }

    /** @param {string[]} sentences */
    function emitSentences(sentences) {
      for (const text of sentences) {
        if (signal?.aborted) return
        const voiceId = pickVoice(text, index)
        write('sentence', { index, text, voiceId })
        say.push(text)
        voices.push(voiceId)
        index += 1
      }
    }

    response.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    })
    if (typeof response.flushHeaders === 'function') response.flushHeaders()

    try {
      const reply = await brain.stream(
        buildMessages({ utterance, history, sessionTitles: [], memories, systemPrompt: STREAM_SYSTEM_PROMPT, fewShot: false }),
        {
          signal,
          onDelta: (delta) => {
            if (signal?.aborted) return
            const out = stream.push(delta)
            emitSentences(out.sentences)
            if (out.task !== null && task === null) task = out.task
          },
        },
      )
      signal?.throwIfAborted()
      const final = stream.flush()
      emitSentences(final.sentences)
      if (task === null && final.task !== null) task = final.task

      let dispatched = null
      if (task !== null) {
        signal?.throwIfAborted()
        dispatched = await board.dispatch({
          text: task.text,
          sessionId,
          title: task.title,
          utterance,
          signal,
        })
        task = {
          taskId: dispatched.taskId,
          sessionId: dispatched.sessionId,
          title: dispatched.title,
          text: task.text,
        }
        kind = 'task'
        write('task', task)
      }

      write('done', { reply: final.reply || say.join(''), say, voices, task, kind, model: reply.model })
    } catch (error) {
      if (signal?.aborted) {
        if (!response.writableEnded) response.end()
        return
      }
      if (response.headersSent) {
        const failure = classifyError(error)
        write('error', { status: failure.status, code: failure.code, message: failure.message })
      } else {
        throw error
      }
    } finally {
      if (!response.writableEnded) response.end()
    }
  }

  /**
   * Push-to-talk routing: which Session should this utterance reach, and how.
   * @param {any} payload
   */
  async function handlePlan(payload) {
    return { body: await commands.plan(payload) }
  }

  /** @param {any} payload */
  async function handleSend(payload) {
    return { body: await commands.send(payload) }
  }

  /**
   * The cast the browser half can render, plus the voice each one prefers. The
   * client uses this to draw the picker without hardcoding names.
   */
  async function handleCharacters() {
    return {
      body: {
        ok: true,
        defaultCharacter: DEFAULT_CHARACTER,
        characters: listCharacters().map((entry) => ({
          ...entry,
          voice: CHARACTER_VOICES[entry.id]?.base ?? entry.voice,
        })),
        voices: voiceCatalog(),
        speed: { min: 0.75, max: 1.35 },
      },
    }
  }

  /** @param {any} payload */
  async function handleDispatch(payload) {
    const text = typeof payload.text === 'string' ? payload.text.trim() : ''
    if (text === '') throw httpError(400, 'invalid', 'text 不能为空')
    if (
      payload.sessionId !== undefined &&
      payload.sessionId !== null &&
      (typeof payload.sessionId !== 'string' || payload.sessionId.trim() === '')
    ) {
      throw httpError(400, 'invalid', 'sessionId 必须是非空字符串')
    }
    const sessionId = typeof payload.sessionId === 'string' ? payload.sessionId.trim() : undefined
    const title = typeof payload.title === 'string' ? payload.title.trim() : undefined
    // The spoken wording, when the caller knows it, is what the task view shows
    // as the first node; fall back to the task text otherwise.
    const utterance = typeof payload.utterance === 'string' ? payload.utterance.trim() : undefined
    const dispatched = await board.dispatch({ text, sessionId, title, utterance })
    return { body: { ok: true, taskId: dispatched.taskId, sessionId: dispatched.sessionId } }
  }

  /** @param {import('node:http').IncomingMessage} request */
  async function handleEvents(request) {
    const url = new URL(request.url ?? '/', 'http://localhost')
    const raw = url.searchParams.get('since')
    let since = 0
    if (raw !== null && raw !== '') {
      if (!/^\d+$/.test(raw)) throw httpError(400, 'invalid', 'since 必须是非负整数')
      since = Number(raw)
      if (!Number.isSafeInteger(since)) throw httpError(400, 'invalid', 'since 超出范围')
    }
    const { events, cursor, dropped } = board.poll(since)
    return {
      body: {
        ok: true,
        events: events.map((event) => ({
          id: event.id,
          type: event.type,
          text: event.text,
          summary: event.summary,
          sessionId: event.sessionId,
          title: event.title,
        })),
        cursor,
        ...(dropped > 0 ? { dropped } : {}),
      },
    }
  }

  /**
   * The task view's data source: no `taskId` lists every task this Host
   * dispatched (newest first); with `taskId` it returns that task's node chain.
   * `live=0` skips the session-log read for a running task.
   * @param {import('node:http').IncomingMessage} request
   */
  async function handleTasks(request) {
    const url = new URL(request.url ?? '/', 'http://localhost')
    const taskId = (url.searchParams.get('taskId') ?? '').trim()
    const live = url.searchParams.get('live') !== '0'
    if (taskId === '') {
      return { body: { ok: true, tasks: board.list(), tracked: board.tracked } }
    }
    const detail = await board.detail({ taskId, live })
    return { body: { ok: true, ...detail } }
  }

  /**
   * Parse an integer query parameter with a bounded range.
   * @param {URL} url
   * @param {string} name
   * @param {number} fallback
   * @param {number} min
   * @param {number} max
   * @returns {number}
   */
  function memoryQueryInteger(url, name, fallback, min, max) {
    const raw = url.searchParams.get(name)
    if (raw === null || raw.trim() === '') return fallback
    const text = raw.trim()
    if (!/^\d+$/.test(text)) throw httpError(400, 'invalid', `${name} 必须是非负整数`)
    const value = Number(text)
    if (!Number.isSafeInteger(value) || value < min || value > max) {
      throw httpError(400, 'invalid', `${name} 超出范围（${min}–${max}）`)
    }
    return value
  }

  /**
   * @param {URL} url
   * @param {string} name
   * @returns {string | undefined}
   */
  function memoryQueryTime(url, name) {
    const raw = url.searchParams.get(name)
    if (raw === null || raw.trim() === '') return undefined
    const iso = parseMemoryTime(raw.trim())
    if (iso === null) throw httpError(400, 'invalid', `${name} 必须是 ISO 时间或毫秒时间戳`)
    return iso
  }

  /**
   * Read task memory newest first. Filters:
   *   q      whitespace-separated keywords, ALL must match
   *   from   inclusive start of `at` (ISO or epoch ms)
   *   to     inclusive end of `at`
   *   limit  1..100, default 20
   *   offset default 0
   * @param {import('node:http').IncomingMessage} request
   */
  async function handleMemory(request) {
    const url = new URL(request.url ?? '/', 'http://localhost')
    const q = (url.searchParams.get('q') ?? '').trim()
    if (q.length > 200) throw httpError(400, 'invalid', 'q 不能超过 200 个字符')
    const from = memoryQueryTime(url, 'from')
    const to = memoryQueryTime(url, 'to')
    if (from !== undefined && to !== undefined && Date.parse(from) > Date.parse(to)) {
      throw httpError(400, 'invalid', 'from 不能晚于 to')
    }
    const limit = memoryQueryInteger(url, 'limit', 20, 1, 100)
    const offset = memoryQueryInteger(url, 'offset', 0, 0, 1_000_000)
    const result = await memoryStore.list({
      q,
      ...(from === undefined ? {} : { from }),
      ...(to === undefined ? {} : { to }),
      limit,
      offset,
    })
    return {
      body: {
        ok: true,
        records: result.records,
        total: result.total,
        limit,
        offset,
        path: memoryStore.path ?? undefined,
      },
    }
  }

  /**
   * Manual memory write for callers outside the task board. Automatic task
   * settlement uses the same store without going through HTTP.
   * @param {any} payload
   */
  async function handleMemoryWrite(payload) {
    const title = typeof payload.title === 'string' ? payload.title.trim() : ''
    const summary = typeof payload.summary === 'string' ? payload.summary.trim() : ''
    if (title === '') throw httpError(400, 'invalid', 'title 不能为空')
    if (summary === '') throw httpError(400, 'invalid', 'summary 不能为空')
    let at
    if (payload.at !== undefined && payload.at !== null && payload.at !== '') {
      at = parseMemoryTime(payload.at)
      if (at === null) throw httpError(400, 'invalid', 'at 必须是 ISO 时间或毫秒时间戳')
    }
    let dispatchedAt
    if (payload.dispatchedAt !== undefined && payload.dispatchedAt !== null && payload.dispatchedAt !== '') {
      dispatchedAt = parseMemoryTime(payload.dispatchedAt)
      if (dispatchedAt === null) throw httpError(400, 'invalid', 'dispatchedAt 必须是 ISO 时间或毫秒时间戳')
    }
    const status = typeof payload.status === 'string' ? payload.status.trim() : undefined
    if (status !== undefined && !['done', 'failed', 'running', 'recorded'].includes(status)) {
      throw httpError(400, 'invalid', 'status 只能是 done / failed / running / recorded')
    }
    const record = await memoryStore.add({
      title,
      summary,
      ...(at === undefined ? {} : { at }),
      ...(dispatchedAt === undefined ? {} : { dispatchedAt }),
      ...(status === undefined ? {} : { status }),
      taskId: payload.taskId,
      sessionId: payload.sessionId,
      feedback: payload.feedback,
      task: payload.task,
      utterance: payload.utterance,
    })
    return { status: 201, body: { ok: true, record } }
  }

  /**
   * Attach the boss's feedback to one task memory, by memory id or taskId.
   * @param {any} payload
   */
  async function handleMemoryFeedback(payload) {
    const feedback = typeof payload.feedback === 'string' ? payload.feedback.trim() : ''
    if (feedback === '') throw httpError(400, 'invalid', 'feedback 不能为空')
    const id = typeof payload.id === 'string' ? payload.id.trim() : ''
    const taskId = typeof payload.taskId === 'string' ? payload.taskId.trim() : ''
    if (id === '' && taskId === '') throw httpError(400, 'invalid', '需要 id 或 taskId')
    const record = await memoryStore.updateFeedback({
      ...(id === '' ? {} : { id }),
      ...(taskId === '' ? {} : { taskId }),
      feedback,
    })
    if (record === null) throw httpError(404, 'not-found', '没有找到对应的任务记忆')
    return { body: { ok: true, record } }
  }

  /**
   * Local speech recognition for the browser half's fallback path: when the
   * speech Remote is unavailable the client posts base64 WAV here instead.
   * @param {any} payload
   */
  async function handleTranscribe(payload) {
    const audioBase64 = typeof payload.audioBase64 === 'string' ? payload.audioBase64 : ''
    if (audioBase64 === '') throw httpError(400, 'invalid', 'audioBase64 不能为空')
    const service = typeof ctx.get === 'function' ? ctx.get('speechToText') : undefined
    if (!service) throw httpError(503, 'unavailable', '语音识别服务不可用')
    const providerId =
      typeof payload.providerId === 'string' && payload.providerId !== ''
        ? payload.providerId
        : asrProviderIds(ctx)[0]
    if (!providerId) throw httpError(503, 'unavailable', '没有可用的语音识别 provider')
    try {
      await Promise.resolve(service.prepare(providerId)).catch(() => {})
      const spec = await service.resolve({ audio: Buffer.from(audioBase64, 'base64'), providerId })
      const text = await service.transcribe?.(spec, AbortSignal.timeout(60_000))
      return {
        body: {
          ok: true,
          text: typeof text === 'string' ? text : String(text?.text ?? ''),
          providerId,
        },
      }
    } catch (error) {
      throw httpError(502, 'upstream-failed', error instanceof Error ? error.message : String(error))
    }
  }

  async function handleHealth() {
    const key = await getApiKey()
    return {
      body: {
        ok: true,
        version: VERSION,
        character: DEFAULT_CHARACTER,
        characters: listCharacters().map((entry) => entry.id),
        tts: {
          voices: [...VOICES],
          catalog: voiceCatalog(),
          apiKeyConfigured: typeof key === 'string' && key.trim() !== '',
        },
        asr: { providers: asrProviderIds(ctx) },
        tasks: {
          tracked: board.tracked,
          defaults: {
            permission: TASK_PERMISSION_PRESET,
            reasoningEffort: TASK_REASONING_EFFORT,
          },
        },
        commands: {
          sessions:
            typeof ctx.get === 'function' &&
            ctx.get('sessionController') !== undefined &&
            ctx.get('sessionController') !== null,
        },
      },
    }
  }

  /**
   * Recent conversation turns for the dictation corrector.
   * GET /context?sessionId=&turns=&chars= — bounded, read-only, same-origin.
   * @param {import('node:http').IncomingMessage} request
   */
  async function handleContext(request) {
    const url = new URL(request.url ?? '/', 'http://localhost')
    const sessionId = (url.searchParams.get('sessionId') ?? '').trim()
    const turns = Number.parseInt(url.searchParams.get('turns') ?? '', 10)
    const chars = Number.parseInt(url.searchParams.get('chars') ?? '', 10)
    const result = await contextReader.read({
      ...(sessionId === '' ? {} : { sessionId }),
      ...(Number.isFinite(turns) ? { turns } : {}),
      ...(Number.isFinite(chars) ? { chars } : {}),
    })
    return {
      body: {
        ok: true,
        ...result,
        count: result.turns.length,
      },
    }
  }

  ctx.inject(['webServer'], (serverCtx) => {
    serverCtx.effect(() => {
      const server = serverCtx.webServer
      const origin = () => {
        try {
          return serverCtx.webServer.getOrigin()
        } catch {
          return undefined
        }
      }
      const stopWatch = board.watch()
      /** @type {Array<() => void>} */
      const disposers = []
      const register = (suffix, handler) => {
        const off = server.register({ kind: 'exact', path: `${ROUTE_PREFIX}${suffix}`, handler })
        if (typeof off === 'function') disposers.push(off)
        else if (typeof off?.dispose === 'function') disposers.push(() => off.dispose())
      }

      register('/health', getRoute(handleHealth, { getConnection }))
      register('/version', createVersionRoute({
        checker: versionChecker,
        getConnection,
      }))
      register('/turn', jsonRoute({ handle: handleTurn, getOrigin: origin, getConnection, cancelOnDisconnect: true }))
      register('/turn/stream', streamRoute({ handle: handleTurnStream, getOrigin: origin, getConnection }))
      register('/speak', jsonRoute({ handle: handleSpeak, getOrigin: origin, getConnection, cancelOnDisconnect: true }))
      register('/dispatch', jsonRoute({ handle: handleDispatch, getOrigin: origin, getConnection }))
      register('/events', getRoute(handleEvents, { getConnection }))
      register('/tasks', getRoute(handleTasks, { getConnection }))
      const getMemory = getRoute(handleMemory, { getConnection })
      const postMemory = jsonRoute({ handle: handleMemoryWrite, getOrigin: origin, getConnection })
      register('/memory', (request, response) => {
        if (request.method === 'POST') return postMemory(request, response)
        return getMemory(request, response)
      })
      register('/memory/feedback', jsonRoute({ handle: handleMemoryFeedback, getOrigin: origin, getConnection }))
      register('/transcribe', jsonRoute({ handle: handleTranscribe, getOrigin: origin, getConnection }))
      register('/context', getRoute(handleContext, { getConnection }))
      register('/plan', jsonRoute({ handle: handlePlan, getOrigin: origin, getConnection }))
      register('/send', jsonRoute({ handle: handleSend, getOrigin: origin, getConnection }))
      register('/characters', getRoute(handleCharacters, { getConnection }))

      logger.info?.('[voice-companion] routes registered')
      return () => {
        try {
          stopWatch?.()
        } catch {
          // best effort
        }
        for (const dispose of disposers) {
          try {
            dispose()
          } catch {
            // best effort
          }
        }
      }
    }, 'voice-companion routes')
  })
}
