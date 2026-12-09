/**
 * Recent-conversation context for dictation correction.
 *
 * The recognizer is blind to the chat it is being typed into. This module reads
 * the last few messages of the active Session through the Host's `sessionQuery`
 * service and reduces them to plain { role, text } turns the browser can use as
 * a glossary.
 *
 * Everything here is Cordis-free: the route hands in `getSessionQuery`, so the
 * extraction and session choice can be driven by `node --test`.
 */

/** How many turns the client gets when it does not ask for a number. */
export const DEFAULT_CONTEXT_TURNS = 6
/** Default per-turn character cap; names repeat early in a turn. */
export const DEFAULT_TURN_CHARS = 300
/** Upper bounds so one request can never drag a whole transcript over HTTP. */
export const MAX_CONTEXT_TURNS = 12
export const MAX_TURN_CHARS_LIMIT = 800

/** Route-level errors carry their HTTP shape, mirroring host/http.js. */
function httpError(status, code, message) {
  return Object.assign(new Error(message), { status, code })
}

function clip(value, limit) {
  const text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim()
  return text.length > limit ? text.slice(0, limit) : text
}

/** Join the text blocks of a model message; reasoning/tool blocks are skipped. */
export function messageText(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (!block || typeof block !== 'object') continue
    if (block.type !== 'text' || typeof block.text !== 'string') continue
    parts.push(block.text)
  }
  return parts.join('\n')
}

/**
 * Read one surface event as a conversational turn.
 * Handles the two shapes the Session log uses (user/message, assistant/message)
 * and the already-folded shape some projections return.
 * @param {any} event
 * @returns {{role: 'user'|'assistant', text: string}|null}
 */
export function eventTurn(event) {
  if (!event || typeof event !== 'object') return null
  const type = typeof event.type === 'string' ? event.type : ''
  const data = event.data && typeof event.data === 'object' ? event.data : event
  let role = ''
  if (type === 'user/message') role = 'user'
  else if (type === 'assistant/message') role = 'assistant'
  else if (typeof data.role === 'string') role = data.role
  if (role !== 'user' && role !== 'assistant') return null
  const message = data.message && typeof data.message === 'object' ? data.message : data
  if (message.role === 'tool') return null
  const text = messageText(message.content)
  if (!text.trim()) return null
  return { role, text }
}

// The transcript stores injected context (system reminders, runtime snapshots)
// as ordinary user messages. They are not conversation: they would flood the
// glossary with English tooling words.
const INJECTED_BLOCK = /<system-reminder>[\s\S]*?<\/system-reminder>/g
const INJECTED_LEAD = /^(?:Current runtime context\.|Time sampled while|Elapsed since|Current working directory:|Current DSH file policy:|Approval prompts)/

/**
 * Strip runtime-injected context from one message and say whether anything a
 * person actually said is left.
 * @param {string} text
 * @returns {string} the human part, or '' when the message was injected
 */
export function stripInjected(text) {
  const body = String(text == null ? '' : text).replace(INJECTED_BLOCK, '').trim()
  if (body === '' || INJECTED_LEAD.test(body)) return ''
  return body
}

/**
 * Turn the surface event list into the last `turns` ready for a glossary.
 * @param {any[]} events
 * @param {{turns?: number, chars?: number}} [options]
 * @returns {Array<{role: 'user'|'assistant', text: string}>}
 */
export function recentTurns(events, options = {}) {
  const limit = Number.isInteger(options.turns) ? options.turns : DEFAULT_CONTEXT_TURNS
  const chars = Number.isInteger(options.chars) ? options.chars : DEFAULT_TURN_CHARS
  const collected = []
  for (const event of Array.isArray(events) ? events : []) {
    const turn = eventTurn(event)
    if (!turn) continue
    const text = clip(stripInjected(turn.text), chars)
    if (!text) continue
    collected.push({ role: turn.role, text })
  }
  return collected.slice(-limit)
}

/**
 * Newest-first session rows → the id the user is almost certainly typing in.
 *
 * The real rows are { header: { id, createdAt }, live, persisted } ordered by
 * createdAt; the composer never tells the browser its session id, so "the open
 * session in this app, newest first" is the closest honest guess.
 */
export function pickSessionId(rows) {
  const list = Array.isArray(rows) ? rows : []
  let best = null
  for (const row of list) {
    if (!row || typeof row !== 'object') continue
    const header = row.header && typeof row.header === 'object' ? row.header : null
    const id = typeof row.sessionId === 'string'
      ? row.sessionId
      : typeof row.id === 'string'
        ? row.id
        : (header && typeof header.id === 'string' ? header.id : '')
    if (!id) continue
    const createdAt = header && typeof header.createdAt === 'number'
      ? header.createdAt
      : (typeof row.updatedAt === 'number' ? row.updatedAt : 0)
    // A live session is open in this window right now, so it outranks any
    // merely persisted one regardless of creation time.
    const score = (row.live === true ? Number.MAX_SAFE_INTEGER : 0) + createdAt
    if (!best || score > best.score) best = { id, score }
  }
  return best ? best.id : undefined
}

/**
 * Build the reader the /context route uses.
 * @param {{getSessionQuery: () => any}} options
 */
export function createContextReader({ getSessionQuery }) {
  function query() {
    let service
    try {
      service = getSessionQuery()
    } catch {
      service = undefined
    }
    if (!service || typeof service.readSurface !== 'function') {
      throw httpError(503, 'unavailable', '会话上下文服务不可用')
    }
    return service
  }

  return {
    /**
     * @param {{sessionId?: string, turns?: number, chars?: number}} [request]
     * @returns {Promise<{sessionId?: string, turns: Array<{role: string, text: string}>, source: string}>}
     */
    async read(request = {}) {
      const service = query()
      const turns = Math.min(MAX_CONTEXT_TURNS, Math.max(1, Number.isInteger(request.turns) ? request.turns : DEFAULT_CONTEXT_TURNS))
      const chars = Math.min(MAX_TURN_CHARS_LIMIT, Math.max(40, Number.isInteger(request.chars) ? request.chars : DEFAULT_TURN_CHARS))
      let sessionId = typeof request.sessionId === 'string' && request.sessionId !== '' ? request.sessionId : ''
      let source = 'request'
      if (sessionId === '') {
        // The composer does not expose its Session id to plugins, so the
        // newest session in this workspace is the best available guess: it is
        // the one the user was just interacting with.
        const rows = typeof service.listSessions === 'function' ? await service.listSessions() : []
        sessionId = pickSessionId(rows) || ''
        source = 'latest'
      }
      if (sessionId === '') return { turns: [], source: 'none' }
      const surface = await service.readSurface(sessionId)
      return {
        sessionId,
        turns: recentTurns(surface && surface.events, { turns, chars }),
        source,
      }
    },
  }
}
