/**
 * Minimal HTTP plumbing for the voice-control routes.
 *
 * Mirrors the contract the realtime-voice Host half already uses on this
 * profile: Node `(request, response)` handlers registered through
 * `ctx.webServer.register`, JSON in, JSON out, `no-store`, same-origin only.
 */

/** @type {const} */
const JSON_TYPE = 'application/json; charset=utf-8'

/** Hard cap for any request body on these routes. */
export const MAX_BODY_BYTES = 4 * 1024 * 1024

/**
 * @param {import('node:http').ServerResponse} response
 * @param {number} status
 * @param {unknown} payload
 */
export function sendJson(response, status, payload) {
  if (response.writableEnded || response.destroyed) return
  const body = Buffer.from(JSON.stringify(payload), 'utf8')
  response.writeHead(status, {
    'content-type': JSON_TYPE,
    'cache-control': 'no-store',
    'content-length': String(body.length),
  })
  response.end(body)
}

/**
 * @param {import('node:http').ServerResponse} response
 * @param {number} status
 * @param {string} code
 * @param {string} message
 * @param {Record<string, unknown>} [extra]
 */
export function sendFailure(response, status, code, message, extra = {}) {
  sendJson(response, status, { ok: false, code, message, ...extra })
}

/**
 * Read a request body with a hard size cap.
 * @param {import('node:http').IncomingMessage} request
 * @param {number} [limit]
 * @returns {Promise<{ ok: true, body: Buffer } | { ok: false, status: number, code: string, message: string }>}
 */
export function readBody(request, limit = MAX_BODY_BYTES) {
  return new Promise((resolve) => {
    if (request.readableEnded) {
      resolve({ ok: true, body: Buffer.alloc(0) })
      return
    }
    /** @type {Buffer[]} */
    const chunks = []
    let size = 0
    let settled = false
    const settle = (result) => {
      if (settled) return
      settled = true
      request.off('data', onData)
      request.off('end', onEnd)
      request.off('error', onError)
      request.off('aborted', onAborted)
      resolve(result)
    }
    const onData = (chunk) => {
      size += chunk.length
      if (size > limit) {
        settle({ ok: false, status: 413, code: 'too-long', message: `request body exceeds ${limit} bytes` })
        return
      }
      chunks.push(chunk)
    }
    const onEnd = () => settle({ ok: true, body: Buffer.concat(chunks) })
    const onError = () => settle({ ok: false, status: 400, code: 'invalid', message: 'request body could not be read' })
    const onAborted = () => settle({ ok: false, status: 0, code: 'cancelled', message: 'client disconnected' })
    request.on('data', onData)
    request.on('end', onEnd)
    request.on('error', onError)
    request.on('aborted', onAborted)
  })
}

/**
 * Only accept a request whose Origin matches the serving Host. A missing Origin
 * header (same-origin fetch in some browsers, curl without the header) is
 * allowed, because these routes are already behind the Host's own auth.
 * @param {import('node:http').IncomingMessage} request
 * @param {() => string | undefined} getOrigin
 * @returns {boolean}
 */
export function originAllowed(request, getOrigin) {
  const origin = request.headers?.origin
  if (typeof origin !== 'string' || origin === '') return true
  let expected
  try {
    expected = getOrigin()
  } catch {
    expected = undefined
  }
  if (expected === undefined || expected === '') return true
  try {
    return new URL(origin).host === new URL(expected).host
  } catch {
    return false
  }
}

/**
 * Older Harness versions do not authenticate plugin routes themselves, so
 * these routes check the connection service. A missing service fails closed;
 * Harness 0.4 removed requestRejection and authenticates in the Web carrier,
 * so an existing connection without that method defers to the carrier.
 * @param {import('node:http').IncomingMessage} request
 * @param {any} connection
 * @returns {{ status: number, code: string, message: string } | undefined}
 */
export function admissionRejection(request, connection) {
  if (!connection) return { status: 503, code: 'unavailable', message: 'the Harness connection service is unavailable' }
  if (typeof connection.requestRejection !== 'function') return undefined
  const status = connection.requestRejection({ headers: request.headers || {} })
  if (!status) return undefined
  return { status, code: 'unauthorized', message: 'request rejected' }
}

/**
 * Wrap a JSON POST handler with method, origin and body parsing.
 * @param {object} options
 * @param {(payload: any, request: import('node:http').IncomingMessage) => Promise<{ status?: number, body: unknown }>} options.handle
 * @param {() => string | undefined} [options.getOrigin]
 * @param {() => any} [options.getConnection]
 * @param {string} [options.method]
 */
export function jsonRoute({ handle, getOrigin = () => undefined, getConnection = () => undefined, method = 'POST' }) {
  return async function route(request, response) {
    try {
      if (request.method !== method) {
        if (!response.writableEnded) response.writeHead(405, { allow: method }).end()
        return
      }
      const admission = admissionRejection(request, getConnection())
      if (admission) {
        sendFailure(response, admission.status, admission.code, admission.message)
        return
      }
      if (!originAllowed(request, getOrigin)) {
        sendFailure(response, 403, 'forbidden', 'cross-origin request rejected')
        return
      }
      const raw = await readBody(request)
      if (!raw.ok) {
        if (raw.code === 'cancelled') return
        sendFailure(response, raw.status, raw.code, raw.message)
        return
      }
      let payload = {}
      const text = raw.body.toString('utf8').trim()
      if (text !== '') {
        try {
          payload = JSON.parse(text)
        } catch {
          sendFailure(response, 400, 'invalid', 'request body is not valid JSON')
          return
        }
      }
      const result = await handle(payload, request)
      sendJson(response, result.status ?? 200, result.body)
    } catch (error) {
      const failure = classifyError(error)
      sendFailure(response, failure.status, failure.code, failure.message)
    }
  }
}

/**
 * Map a thrown handler error onto a client-actionable status.
 *
 * `sessionController` reports a missing Session as a plain Error whose message
 * says "not found"; that is the caller's mistake, not a broken Host, so it must
 * not surface as 500 and read like a crash in the HUD.
 * @param {unknown} error
 * @returns {{ status: number, code: string, message: string }}
 */
export function classifyError(error) {
  const message = error instanceof Error ? error.message : String(error)
  if (/\bnot found\b/i.test(message)) return { status: 404, code: 'not-found', message }
  if (/\binvalid\b.*\b(wav|audio)\b/i.test(message)) return { status: 415, code: 'unsupported-audio', message: 'audio must be 16 kHz mono 16-bit PCM WAV' }
  return { status: 500, code: 'failed', message }
}

/**
 * Wrap a plain GET handler.
 * @param {(request: import('node:http').IncomingMessage) => Promise<{ status?: number, body: unknown }>} handle
 * @param {{ getConnection?: () => any }} [options]
 */
export function getRoute(handle, { getConnection = () => undefined } = {}) {
  return async function route(request, response) {
    try {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        if (!response.writableEnded) response.writeHead(405, { allow: 'GET' }).end()
        return
      }
      const admission = admissionRejection(request, getConnection())
      if (admission) {
        sendFailure(response, admission.status, admission.code, admission.message)
        return
      }
      const result = await handle(request)
      sendJson(response, result.status ?? 200, result.body)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      sendFailure(response, 500, 'failed', message)
    }
  }
}
