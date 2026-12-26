/**
 * Sentence-level TTS with a tiny in-memory cache.
 *
 * The client asks for one sentence at a time and immediately starts playing it
 * while requesting the next one. Repeats ("嗯", "好呀") are extremely common in
 * a phone call, so caching by sentence is worth it; concurrent calls for the
 * same sentence must not fan out into duplicate upstream requests.
 *
 * The DeepSeek endpoint only accepts `stella` and `tide`. The rest of the voice
 * catalog is produced by `host/voice-style.js`: synthesize a base voice, then
 * reshape the PCM locally. The Cantonese entry additionally tries macOS `say`
 * first (real Cantonese, no network) and falls back to the shaped base voice
 * when that local voice is unavailable.
 *
 * This module is self-contained on purpose: the voice-companion plugin must not
 * import from the voice-control plugin.
 */

import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { VOICE_IDS } from './voice.js'
import { VOICE_STYLES, applyVoiceStyle, styleFor } from './voice-style.js'

export const VOICES = Object.freeze([...VOICE_IDS])
export const DEFAULT_VOICE = 'stella'
export const DEFAULT_BASE_URL = 'https://api.deepseek.com'
const SAY_TIMEOUT_MS = 30_000

const BYTES_PER_SECOND = 24_000 * 2 // 24 kHz, 16-bit mono PCM
const TTS_PATH = '/v1/tools/tts'
const TTS_TIMEOUT_MS = 30_000

/**
 * @param {number} status
 * @param {string} code
 * @param {string} message
 */
function abortedError() {
  const error = new Error('aborted')
  error.name = 'AbortError'
  return error
}

function ttsError(status, code, message) {
  return Object.assign(new Error(message), { status, code })
}

/**
 * Rewrite the RIFF and data chunk sizes so browsers accept the clip.
 *
 * The upstream service streams PCM WAV with placeholder sizes; without this,
 * `<audio>` may refuse to play or report a bogus duration.
 * @param {Buffer} wav
 * @returns {Buffer}
 */
export function patchWavHeader(wav) {
  if (
    wav.length >= 44 &&
    wav.toString('ascii', 0, 4) === 'RIFF' &&
    wav.toString('ascii', 8, 12) === 'WAVE' &&
    wav.toString('ascii', 36, 40) === 'data'
  ) {
    wav.writeUInt32LE(wav.length - 8, 4)
    wav.writeUInt32LE(wav.length - 44, 40)
  }
  return wav
}

/**
 * @param {Buffer} wav
 * @returns {number}
 */
export function wavDurationMs(wav) {
  const dataBytes = Math.max(0, wav.length - 44)
  return Math.round((dataBytes / BYTES_PER_SECOND) * 1000)
}

/**
 * Run macOS `say` to a temporary WAV. Only the Cantonese entry uses this; on
 * other platforms, missing voices, or any failure the caller falls back to the
 * DeepSeek base voice plus the same style pass.
 * @param {string} text
 * @param {string} sayVoice
 * @param {AbortSignal} [signal]
 * @returns {Promise<Buffer>}
 */
export async function synthesizeWithSay(text, sayVoice, signal) {
  if (process.platform !== 'darwin') throw new Error('say is only available on macOS')
  const dir = await mkdtemp(join(tmpdir(), 'dsh-voice-'))
  const out = join(dir, 'speech.wav')
  try {
    await new Promise((resolve, reject) => {
      const child = spawn('say', ['-v', sayVoice, '--data-format=LEI16@24000', '-o', out, '--', text], { stdio: 'ignore' })
      let settled = false
      const finish = (error) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        signal?.removeEventListener('abort', onAbort)
        if (error) reject(error)
        else resolve()
      }
      const timer = setTimeout(() => {
        child.kill('SIGKILL')
        finish(new Error('say timed out'))
      }, SAY_TIMEOUT_MS)
      const onAbort = () => {
        child.kill('SIGKILL')
        const error = new Error('aborted')
        error.name = 'AbortError'
        finish(error)
      }
      if (signal?.aborted) onAbort()
      else signal?.addEventListener('abort', onAbort, { once: true })
      child.on('error', (error) => finish(error))
      child.on('close', (code) => finish(code === 0 ? undefined : new Error(`say exited with code ${code}`)))
    })
    const wav = await readFile(out)
    if (wav.length <= 44) throw new Error('say returned no audio')
    return wav
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}

/**
 * @param {object} options
 * @param {string | (() => string | Promise<string | undefined> | undefined)} [options.apiKey]
 * @param {string} [options.baseUrl]
 * @param {string} [options.voiceId]
 * @param {number} [options.maxEntries]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {(text: string, sayVoice: string, signal?: AbortSignal) => Promise<Buffer>} [options.sayImpl]
 */
export function createSentenceSpeaker({
  apiKey,
  baseUrl = DEFAULT_BASE_URL,
  voiceId = DEFAULT_VOICE,
  maxEntries = 64,
  fetchImpl = globalThis.fetch,
  sayImpl = synthesizeWithSay,
} = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('createSentenceSpeaker needs a fetch implementation')

  const cacheLimit = Number.isFinite(maxEntries) && maxEntries >= 1 ? Math.floor(maxEntries) : 64
  /** @type {Map<string, { wav: Buffer, durationMs: number, voiceId: string }>} */
  const cache = new Map()
  /** @type {Map<string, Promise<{ wav: Buffer, durationMs: number, voiceId: string }>>} */
  const inflight = new Map()

  async function readKey() {
    const value = typeof apiKey === 'function' ? await apiKey() : apiKey
    return typeof value === 'string' ? value.trim() : ''
  }

  /**
   * Synthesize the base voice and apply the catalog style.
   * @param {string} text
   * @param {string} voice canonical catalog id
   * @param {AbortSignal} [signal]
   */
  async function synthesize(text, voice, signal) {
    const style = styleFor(voice)
    if (style.engine === 'say' && style.sayVoice) {
      try {
        const local = await (typeof sayImpl === 'function' ? sayImpl : synthesizeWithSay)(text, style.sayVoice, signal)
        const wav = applyVoiceStyle(local, voice)
        return { wav, durationMs: wavDurationMs(wav), voiceId: voice }
      } catch (error) {
        if (error && error.name === 'AbortError') throw ttsError(499, 'aborted', '合成已取消')
        // The local dialect voice is optional: fall through to the base voice.
      }
    }

    const key = await readKey()
    if (key === '') throw ttsError(503, 'service-missing', '没有配置 DeepSeek API key')

    const url = `${String(baseUrl).replace(/\/+$/, '')}${TTS_PATH}`
    let response
    try {
      response = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({ text, voice_id: style.base, format: 'wav' }),
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(TTS_TIMEOUT_MS)]) : AbortSignal.timeout(TTS_TIMEOUT_MS),
      })
    } catch (error) {
      if (error && error.name === 'AbortError') throw ttsError(499, 'aborted', '合成已取消')
      const detail = error instanceof Error ? error.message : String(error)
      throw ttsError(502, 'upstream', `连不上语音服务：${detail}`)
    }

    if (!response.ok) {
      let detail = ''
      try {
        detail = (await response.text()).slice(0, 200)
      } catch {
        detail = ''
      }
      throw ttsError(502, 'upstream', `语音服务返回 HTTP ${response.status}${detail === '' ? '' : `：${detail}`}`)
    }

    const contentType = response.headers?.get?.('content-type') ?? ''
    if (/application\/json/i.test(contentType)) {
      let detail = ''
      try {
        detail = (await response.text()).slice(0, 200)
      } catch {
        detail = ''
      }
      throw ttsError(502, 'upstream', `语音服务返回了错误：${detail || 'unknown error'}`)
    }

    let bytes
    try {
      bytes = Buffer.from(await response.arrayBuffer())
    } catch {
      throw ttsError(502, 'upstream', '语音服务的响应读取失败')
    }
    if (bytes.length <= 44) throw ttsError(502, 'upstream', 'synthesis returned no audio')

    const wav = applyVoiceStyle(patchWavHeader(bytes), voice)
    return { wav, durationMs: wavDurationMs(wav), voiceId: voice }
  }

  return {
    voices: [...VOICES],
    defaultVoice: voiceId || DEFAULT_VOICE,

    /**
     * @param {unknown} text
     * @param {{ voiceId?: string, signal?: AbortSignal }} [options]
     * @returns {Promise<{ wav: Buffer, durationMs: number, cached: boolean, voiceId: string }>}
     */
    async speak(text, options = {}) {
      const sentence = typeof text === 'string' ? text.trim() : ''
      if (sentence === '') throw ttsError(400, 'invalid', 'text 不能为空')
      const requested =
        typeof options.voiceId === 'string' && options.voiceId.trim() !== ''
          ? options.voiceId.trim()
          : voiceId || DEFAULT_VOICE
      const voice = Object.prototype.hasOwnProperty.call(VOICE_STYLES, requested) ? requested : DEFAULT_VOICE
      const key = `${voice}\u0000${sentence}`

      const hit = cache.get(key)
      if (hit !== undefined) {
        // Refresh insertion order so the hottest sentences survive eviction.
        cache.delete(key)
        cache.set(key, hit)
        return { wav: hit.wav, durationMs: hit.durationMs, cached: true, voiceId: hit.voiceId }
      }

      // Share one upstream synthesis between concurrent callers. Each caller's
      // wait follows its own signal, and the shared fetch is only aborted when the
      // last waiter leaves: a barge-in must not cancel a sentence another turn is
      // waiting for.
      let entry = inflight.get(key)
      const creator = entry === undefined
      if (creator) {
        const controller = new AbortController()
        const promise = synthesize(sentence, voice, controller.signal)
        entry = { promise, controller, waiters: 0 }
        inflight.set(key, entry)
        const settle = () => {
          if (inflight.get(key) === entry) inflight.delete(key)
        }
        promise.then(settle, settle)
      }
      entry.waiters += 1
      const mine = new AbortController()
      const onAbort = () => mine.abort()
      if (options.signal && options.signal.aborted) mine.abort()
      else if (options.signal) options.signal.addEventListener('abort', onAbort, { once: true })
      const ownAbort = new Promise((_resolve, reject) => {
        if (mine.signal.aborted) reject(abortedError())
        else mine.signal.addEventListener('abort', () => reject(abortedError()), { once: true })
      })
      try {
        const result = await Promise.race([entry.promise, ownAbort])
        cache.set(key, result)
        while (cache.size > cacheLimit) {
          const oldest = cache.keys().next().value
          if (oldest === undefined) break
          cache.delete(oldest)
        }
        return { wav: result.wav, durationMs: result.durationMs, cached: !creator, voiceId: result.voiceId }
      } catch (error) {
        if (mine.signal.aborted) throw ttsError(499, 'aborted', '合成已取消')
        throw error
      } finally {
        if (options.signal) options.signal.removeEventListener('abort', onAbort)
        entry.waiters -= 1
        if (entry.waiters === 0 && inflight.get(key) === entry) {
          inflight.delete(key)
          try {
            entry.controller.abort()
          } catch {
            /* already aborted */
          }
        }
      }
    },
  }
}
