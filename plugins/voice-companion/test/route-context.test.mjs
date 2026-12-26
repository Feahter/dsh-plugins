import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'

import { ROUTE_PREFIX, apply } from '../index.js'

const ORIGIN = 'http://127.0.0.1:63672'

function makeRequest({ method = 'GET', url = '/', headers = {} } = {}) {
  const request = new EventEmitter()
  request.method = method
  request.url = url
  request.headers = headers
  request.readableEnded = true
  return request
}

function makeResponse() {
  const chunks = []
  const response = Object.assign(new EventEmitter(), {
    status: 0,
    headers: {},
    body: '',
    get headersSent() { return this.status !== 0 },
    flushHeaders() {},
    writeHead(status, headers = {}) { this.status = status; Object.assign(this.headers, headers); return this },
    write(chunk) { if (chunk !== undefined && chunk !== null) chunks.push(Buffer.from(chunk)); return true },
    end(chunk) {
      if (chunk !== undefined && chunk !== null) chunks.push(Buffer.from(chunk))
      this.body = Buffer.concat(chunks).toString('utf8')
      this.writableEnded = true
      this.writableFinished = true
      this.onEnd?.()
      return this
    },
  })
  return response
}

function call(handler, options = {}) {
  return new Promise((resolve, reject) => {
    const request = makeRequest(options)
    const response = makeResponse()
    const timer = setTimeout(() => reject(new Error('route timed out')), 5000)
    response.onEnd = () => {
      clearTimeout(timer)
      let json
      try { json = response.body === '' ? undefined : JSON.parse(response.body) } catch { json = undefined }
      resolve({ status: response.status, json })
    }
    Promise.resolve(handler(request, response)).catch((error) => { clearTimeout(timer); reject(error) })
  })
}

function mount(sessionQuery) {
  const routes = new Map()
  const webServer = {
    register({ path, handler }) { routes.set(path, handler); return () => routes.delete(path) },
    getOrigin() { return ORIGIN },
  }
  const ctx = {
    logger: { info() {}, warn() {}, error() {} },
    get(name) {
      if (name === 'sessionQuery') return sessionQuery
      if (name === 'connection') return { requestRejection: () => undefined }
      return undefined
    },
    inject(names, callback) {
      assert.deepEqual(names, ['webServer'])
      callback({ webServer, effect(fn) { return fn() } })
    },
    on() { return () => {} },
    off() {},
    emit() {},
  }
  apply(ctx, { versionChecker: { check: async () => ({ updateAvailable: false }) } })
  return routes
}

const SESSIONS = [{ sessionId: 'session-a', updatedAt: 10 }, { sessionId: 'session-b', updatedAt: 20 }]

function fakeSessionQuery(events) {
  return {
    listSessions: async () => SESSIONS,
    readSurface: async () => ({ events }),
  }
}

const EVENTS = [
  { type: 'user/message', data: { role: 'user', content: [{ type: 'text', text: '何书宇周三看灵犀的接口。' }] } },
  { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: '我把何书宇的灵犀文档准备好。' }] } } },
]

test('GET /context returns recent turns from the newest session', async () => {
  const routes = mount(fakeSessionQuery(EVENTS))
  const handler = routes.get(ROUTE_PREFIX + '/context')
  assert.ok(handler, 'route must be registered')
  const response = await call(handler, { url: ROUTE_PREFIX + '/context?turns=4&chars=80' })
  assert.equal(response.status, 200)
  assert.equal(response.json.ok, true)
  assert.equal(response.json.sessionId, 'session-b')
  assert.equal(response.json.count, 2)
  assert.equal(response.json.turns[0].role, 'user')
})

test('GET /context with an explicit session skips the session list', async () => {
  const routes = mount(fakeSessionQuery(EVENTS))
  const handler = routes.get(ROUTE_PREFIX + '/context')
  const response = await call(handler, { url: ROUTE_PREFIX + '/context?sessionId=session-a&turns=1' })
  assert.equal(response.status, 200)
  assert.equal(response.json.sessionId, 'session-a')
  assert.equal(response.json.count, 1)
})

test('GET /context degrades to 503 when the profile has no session service', async () => {
  const routes = mount(undefined)
  const handler = routes.get(ROUTE_PREFIX + '/context')
  const response = await call(handler, { url: ROUTE_PREFIX + '/context' })
  assert.equal(response.status, 503)
  assert.equal(response.json.ok, false)
})
