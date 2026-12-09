/**
 * Incremental assembly for the realtime turn.
 *
 * The streaming persona speaks plain text, one line per sentence, and appends a
 * `[TASK] {...}` line when it wants to hand work to a background session. This
 * module releases a sentence the moment its terminal punctuation arrives, so the
 * client can start speaking long before the model finishes.
 *
 * It never throws on a malformed reply: a JSON-looking answer falls back to the
 * existing `parseDecision` path (spoken only once complete), and a broken
 * `[TASK]` line is simply not dispatched.
 */

import { MAX_SENTENCE_CHARS, normalizeTask, parseDecision, splitSentences } from './persona.js'

const TERMINAL = '。！？!?；;…'
const TASK_MARKER = '[TASK]'

/**
 * @param {unknown} value
 * @returns {string}
 */
function trimSentence(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

/**
 * Split off every complete sentence in `text`, leaving the unfinished tail.
 * Punctuation stays with the sentence it closes.
 * @param {unknown} text
 * @returns {{ sentences: string[], rest: string }}
 */
export function splitComplete(text) {
  const source = typeof text === 'string' ? text : ''
  /** @type {string[]} */
  const sentences = []
  let start = 0
  for (let index = 0; index < source.length; index += 1) {
    if (!TERMINAL.includes(source[index])) continue
    let end = index + 1
    while (end < source.length && TERMINAL.includes(source[end])) end += 1
    const piece = trimSentence(source.slice(start, end))
    if (piece !== '') sentences.push(piece)
    start = end
    index = end - 1
  }
  return { sentences, rest: source.slice(start) }
}

/**
 * A speech unit that never grows past `MAX_SENTENCE_CHARS` forever: when the
 * model forgets punctuation, cut the tail at a comma near the limit.
 * @param {string} rest
 * @returns {{ sentences: string[], rest: string }}
 */
function cutLong(rest) {
  if (rest.length <= MAX_SENTENCE_CHARS * 2) return { sentences: [], rest }
  const windowEnd = MAX_SENTENCE_CHARS * 2
  let cut = -1
  for (let index = windowEnd; index > MAX_SENTENCE_CHARS; index -= 1) {
    if (/[，,、：:\s]/.test(rest[index] ?? '')) {
      cut = index + 1
      break
    }
  }
  if (cut <= 0) cut = MAX_SENTENCE_CHARS
  const head = trimSentence(rest.slice(0, cut))
  return { sentences: head === '' ? [] : [head], rest: rest.slice(cut) }
}

/**
 * @returns {{
 *   push(delta: unknown): { sentences: string[], task: { title: string, text: string } | null },
 *   flush(): { sentences: string[], task: { title: string, text: string } | null, reply: string },
 * }}
 */
export function createSentenceStream() {
  let raw = ''
  let buffer = ''
  // unknown until the first non-space character tells us text vs JSON.
  let mode = 'unknown'
  /** @type {{ title: string, text: string } | null} */
  let task = null
  /** @type {string[]} */
  let spoken = []
  /** @type {string[]} */
  let pending = []

  function emit(value) {
    const sentence = trimSentence(value)
    if (sentence === '') return
    pending.push(sentence)
    spoken.push(sentence)
  }

  /** @param {string} line */
  function takeTask(line) {
    const candidate = line.slice(TASK_MARKER.length).trim()
    const start = candidate.indexOf('{')
    const end = candidate.lastIndexOf('}')
    if (start === -1 || end <= start) return
    try {
      task = normalizeTask(JSON.parse(candidate.slice(start, end + 1)))
    } catch {
      /* a broken marker line is not a task */
    }
  }

  /**
   * Where a `[TASK]` control line begins in the buffer, including a marker that
   * is still being typed (`[TA`). Returns -1 when the buffer is pure speech.
   * @param {string} text
   * @returns {number}
   */
  function markerStart(text) {
    const index = text.indexOf(TASK_MARKER)
    if (index !== -1) return index
    const most = Math.min(TASK_MARKER.length - 1, text.length)
    for (let length = most; length > 0; length -= 1) {
      if (text.slice(-length) === TASK_MARKER.slice(0, length)) return text.length - length
    }
    return -1
  }

  /** @param {string} line */
  function consumeLine(line) {
    const trimmed = line.trim()
    if (trimmed === '') return
    // The marker can be appended after speech on the same line; everything from
    // the marker on is control data, never spoken.
    const at = trimmed.indexOf(TASK_MARKER)
    if (at !== -1) {
      const head = trimmed.slice(0, at)
      if (head.trim() !== '') {
        const { sentences, rest } = splitComplete(head)
        for (const sentence of sentences) emit(sentence)
        if (rest !== '') emit(rest)
      }
      takeTask(trimmed.slice(at))
      return
    }
    const { sentences, rest } = splitComplete(trimmed)
    for (const sentence of sentences) emit(sentence)
    // The line ended, so the tail is a sentence even without punctuation.
    if (rest !== '') emit(rest)
  }

  function drain() {
    let newline = buffer.indexOf('\n')
    while (newline !== -1) {
      consumeLine(buffer.slice(0, newline))
      buffer = buffer.slice(newline + 1)
      newline = buffer.indexOf('\n')
    }
    // Release complete sentences while the current line is still growing, but
    // never look inside a [TASK] payload: its JSON text contains punctuation and
    // commas that the sentence splitter would otherwise cut into spoken pieces.
    const at = markerStart(buffer)
    const head = at === -1 ? buffer : buffer.slice(0, at)
    const tail = at === -1 ? '' : buffer.slice(at)
    const { sentences, rest } = splitComplete(head)
    for (const sentence of sentences) emit(sentence)
    const long = cutLong(rest)
    for (const sentence of long.sentences) emit(sentence)
    buffer = long.rest + tail
  }

  function take() {
    if (pending.length === 0) return { sentences: [], task }
    const sentences = pending
    pending = []
    return { sentences, task }
  }

  return {
    push(delta) {
      const text = typeof delta === 'string' ? delta : ''
      if (text === '') return take()
      raw += text
      if (mode === 'unknown') {
        const head = raw.trimStart()
        if (head.startsWith('{') || head.startsWith('```')) mode = 'json'
        else if (head !== '') mode = 'text'
      }
      if (mode === 'json') return take()
      buffer += text
      drain()
      return take()
    },

    flush() {
      if (mode === 'unknown') return { sentences: [], task: null, reply: '' }
      if (mode === 'json') {
        const decision = parseDecision(raw)
        for (const sentence of splitSentences(decision.say)) emit(sentence)
        if (decision.task !== null) task = decision.task
        const out = take()
        return { ...out, reply: spoken.join('') }
      }
      if (buffer.trim() !== '') consumeLine(buffer)
      buffer = ''
      const out = take()
      return { ...out, reply: spoken.join('') }
    },
  }
}

/**
 * One Server-Sent Events frame. Kept here (not in http.js) so the wire format
 * used by the client is described next to the meaning of each event.
 * @param {string} event
 * @param {unknown} data
 * @returns {string}
 */
export function sseFrame(event, data) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
}
