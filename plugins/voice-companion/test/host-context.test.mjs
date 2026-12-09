import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  DEFAULT_CONTEXT_TURNS,
  MAX_CONTEXT_TURNS,
  createContextReader,
  eventTurn,
  messageText,
  pickSessionId,
  recentTurns,
} from '../host/context.js'

const USER_EVENT = {
  type: 'user/message',
  seq: 8,
  data: { content: [{ type: 'text', text: '我们下周三和飞书的何书宇对一下灵犀项目的迁移方案。' }], role: 'user' },
}
const ASSISTANT_EVENT = {
  type: 'assistant/message',
  seq: 20,
  data: {
    message: {
      role: 'assistant',
      content: [
        { type: 'reasoning', text: 'hidden chain of thought' },
        { type: 'text', text: '好的，我会准备飞书文档，并约何书宇周三上午十点过一遍。' },
      ],
    },
  },
}

test('messageText keeps text blocks and drops reasoning', () => {
  assert.equal(messageText(ASSISTANT_EVENT.data.message.content), '好的，我会准备飞书文档，并约何书宇周三上午十点过一遍。')
  assert.equal(messageText([{ type: 'reasoning', text: 'x' }]), '')
  assert.equal(messageText('plain'), 'plain')
})

test('eventTurn reads user/assistant messages and ignores tools', () => {
  assert.deepEqual(eventTurn(USER_EVENT), { role: 'user', text: '我们下周三和飞书的何书宇对一下灵犀项目的迁移方案。' })
  assert.equal(eventTurn(ASSISTANT_EVENT).role, 'assistant')
  assert.equal(eventTurn({ type: 'tool/result', data: { message: { role: 'tool', content: [{ type: 'text', text: 'x' }] } } }), null)
  assert.equal(eventTurn({ type: 'session', data: {} }), null)
  assert.equal(eventTurn(null), null)
})

test('recentTurns keeps the tail, newest-last, and clips long turns', () => {
  const events = [USER_EVENT, { type: 'step/start', data: {} }, ASSISTANT_EVENT, USER_EVENT]
  const turns = recentTurns(events, { turns: 2, chars: 10 })
  assert.equal(turns.length, 2)
  assert.equal(turns[1].role, 'user')
  assert.ok(turns.every((turn) => turn.text.length <= 10))
  assert.equal(recentTurns(events).length, 3)
})

test('pickSessionId takes the most recently updated row', () => {
  assert.equal(pickSessionId([
    { sessionId: 'session-old', updatedAt: 10 },
    { sessionId: 'session-new', updatedAt: 30 },
    { id: 'session-mid', updatedAt: 20 },
  ]), 'session-new')
  assert.equal(pickSessionId([]), undefined)
  assert.equal(pickSessionId([{ updatedAt: 5 }]), undefined)
  // Real rows: { header: { id, createdAt }, live, persisted } newest first.
  assert.equal(pickSessionId([
    { header: { id: 'session-persisted', createdAt: 9 }, live: false },
    { header: { id: 'session-open', createdAt: 5 }, live: true },
  ]), 'session-open', 'a session open in this window beats a newer persisted one')
  assert.equal(pickSessionId([
    { header: { id: 'session-a', createdAt: 9 } },
    { header: { id: 'session-b', createdAt: 11 } },
  ]), 'session-b')
})

function fakeService({ sessions = [{ sessionId: 'session-new', updatedAt: 30 }], events = [USER_EVENT, ASSISTANT_EVENT], fail } = {}) {
  const calls = []
  return {
    calls,
    listSessions: async () => { calls.push(['list']); return sessions },
    readSurface: async (sessionId) => {
      calls.push(['read', sessionId])
      if (fail) throw fail
      return { session: { id: sessionId }, events }
    },
  }
}

test('reader resolves the newest session when the client sends none', async () => {
  const service = fakeService()
  const reader = createContextReader({ getSessionQuery: () => service })
  const result = await reader.read({})
  assert.equal(result.sessionId, 'session-new')
  assert.equal(result.source, 'latest')
  assert.equal(result.turns.length, 2)
  assert.deepEqual(service.calls[0], ['list'])
})

test('reader honours an explicit session id and the requested window', async () => {
  const service = fakeService()
  const reader = createContextReader({ getSessionQuery: () => service })
  const result = await reader.read({ sessionId: 'session-explicit', turns: 1, chars: 120 })
  assert.equal(result.sessionId, 'session-explicit')
  assert.equal(result.source, 'request')
  assert.equal(result.turns.length, 1)
  assert.deepEqual(service.calls, [['read', 'session-explicit']])
})

test('the requested window is clamped to the hard limits', async () => {
  const service = fakeService()
  const reader = createContextReader({ getSessionQuery: () => service })
  const result = await reader.read({ turns: 999, chars: 99999 })
  assert.ok(result.turns.length <= MAX_CONTEXT_TURNS)
  const defaults = await reader.read({})
  assert.ok(defaults.turns.length <= DEFAULT_CONTEXT_TURNS)
})

test('a profile without sessionQuery fails with a 503 shape', async () => {
  const reader = createContextReader({ getSessionQuery: () => undefined })
  await assert.rejects(reader.read({}), (error) => error.status === 503 && error.code === 'unavailable')
})

test('a requested session that cannot be read propagates its failure', async () => {
  const service = fakeService({ fail: Object.assign(new Error('not found'), { status: 404 }) })
  const reader = createContextReader({ getSessionQuery: () => service })
  await assert.rejects(reader.read({ sessionId: 'session-missing' }), (error) => error.status === 404)
})

test('no sessions at all degrades to an empty context', async () => {
  const service = fakeService({ sessions: [] })
  const reader = createContextReader({ getSessionQuery: () => service })
  assert.deepEqual(await reader.read({}), { turns: [], source: 'none' })
})
