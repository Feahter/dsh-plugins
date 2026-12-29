import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  TASK_PERMISSION_POLICY,
  TASK_REASONING_EFFORT,
  createTaskBoard,
} from '../host/tasks.js'

/** Let the board's fire-and-forget `agent/created` handler finish. */
function tick() {
  return new Promise((resolve) => setImmediate(resolve))
}

/**
 * Minimal Host context: no HTTP, no index.js. Every service can be switched off
 * to mirror a Host that does not expose it.
 * @param {object} [options]
 */
function createHarness({
  efforts = ['off', 'low', 'medium', 'high'],
  reasoning = undefined,
  missingServices = [],
  selectThrows = false,
} = {}) {
  const order = []
  const logs = { prompts: [], set: [], select: [], warn: 0 }
  const listeners = new Map()
  const agent = {
    id: 's1',
    session: { id: 's1' },
    model: {
      current: () => ({ provider: 'deepseek', model: 'deepseek-chat' }),
      select: async (input) => {
        order.push('select')
        logs.select.push(input)
        if (selectThrows) throw new Error('select boom')
      },
    },
  }
  const session = { id: 's1' }
  const controller = {
    create: async () => ({ sessionId: 's1', id: 's1' }),
    prompt: async (request) => {
      order.push('prompt')
      logs.prompts.push(request)
      return {}
    },
    events: async () => ({ records: [] }),
  }
  const services = {
    sessionController: controller,
    sessions: { get: (sessionId) => (sessionId === 's1' ? session : undefined) },
    agents: { get: (sessionId) => (sessionId === 's1' ? agent : undefined) },
    llm: {
      resolveModelInfo: async () =>
        reasoning !== undefined ? reasoning : { reasoning: { efforts } },
    },
    permissionPresets: {
      names: ['ask', 'danger-full-access'],
      resolve: (name) => ({ sandbox: name === 'danger-full-access' ? 'danger-full-access' : 'workspace-write' }),
      current: () => 'ask',
      set(targetSession, name) {
        order.push('set')
        logs.set.push([targetSession, name])
      },
    },
  }
  const ctx = {
    logger: {
      info() {},
      warn() {
        logs.warn += 1
      },
      error() {},
    },
    get(name) {
      if (missingServices.includes(name)) return undefined
      return services[name]
    },
    on(event, listener) {
      if (!listeners.has(event)) listeners.set(event, new Set())
      listeners.get(event).add(listener)
      return () => listeners.get(event)?.delete(listener)
    },
    emit(event, payload) {
      for (const listener of listeners.get(event) ?? []) listener(payload)
    },
  }
  const board = createTaskBoard({ ctx, now: () => 1_000 })
  return { board, ctx, logs, order, agent, session }
}

test('dispatch preserves the session permission and sets medium effort before prompting', async () => {
  assert.equal(TASK_PERMISSION_POLICY, 'preserve')
  assert.equal(TASK_REASONING_EFFORT, 'medium')
  const { board, logs, order } = createHarness()

  const result = await board.dispatch({ text: '做点事', title: '干活' })

  assert.equal(result.sessionId, 's1')
  assert.equal(logs.set.length, 0, 'dispatch must never switch the permission preset')
  assert.deepEqual(logs.select, [
    { provider: 'deepseek', model: 'deepseek-chat', reasoningEffort: 'medium' },
  ])
  assert.equal(logs.prompts.length, 1)
  assert.equal(logs.prompts[0].sessionId, 's1')
  assert.deepEqual(order, ['select', 'prompt'])
  assert.equal(logs.warn, 0)
})

test('effort falls back to low when medium is unavailable', async () => {
  const { board, logs } = createHarness({ efforts: ['off', 'low', 'high'] })

  await board.dispatch({ text: 'x' })

  assert.equal(logs.select.length, 1)
  assert.equal(logs.select[0].reasoningEffort, 'low')
})

test('empty effort list still attempts the default effort', async () => {
  const { board, logs } = createHarness({ efforts: [] })

  await board.dispatch({ text: 'x' })

  assert.equal(logs.select.length, 1)
  assert.equal(logs.select[0].reasoningEffort, 'medium')
})

test('missing reasoning info still attempts the default effort', async () => {
  const { board, logs } = createHarness({ reasoning: {} })

  await board.dispatch({ text: 'x' })

  assert.equal(logs.select.length, 1)
  assert.equal(logs.select[0].reasoningEffort, 'medium')
})

test('dispatch on a session already in another preset never touches permissions', async () => {
  const { board, logs, order } = createHarness()

  await board.dispatch({ text: 'x' })

  assert.equal(logs.set.length, 0)
  assert.deepEqual(order, ['select', 'prompt'])
})

test('missing optional services never block dispatch', async () => {
  const { board, logs } = createHarness({
    missingServices: ['permissionPresets', 'sessions', 'agents', 'llm'],
  })

  const result = await board.dispatch({ text: 'x' })

  assert.equal(result.sessionId, 's1')
  assert.equal(logs.prompts.length, 1)
  assert.equal(logs.set.length, 0)
  assert.equal(logs.select.length, 0)
  assert.equal(logs.warn, 0)
})

test('agent/created applies effort defaults to tracked sessions only and never permissions', async () => {
  const { board, ctx, logs } = createHarness()
  board.watch()
  await board.dispatch({ text: 'x' })

  const selectsAfterDispatch = logs.select.length

  ctx.emit('agent/created', { agent: { id: 's1' }, source: 'test' })
  await tick()
  await tick()

  assert.equal(logs.set.length, 0)
  assert.equal(logs.select.length, selectsAfterDispatch + 1)

  ctx.emit('agent/created', { agent: { id: 's2' }, source: 'test' })
  await tick()
  await tick()

  assert.equal(logs.set.length, 0)
  assert.equal(logs.select.length, selectsAfterDispatch + 1)
})

test('failing effort selection warns instead of throwing', async () => {
  const { board, logs } = createHarness({ selectThrows: true })

  const result = await board.dispatch({ text: 'x' })

  assert.equal(result.sessionId, 's1')
  assert.equal(logs.prompts.length, 1)
  assert.ok(logs.warn >= 1, `expected at least 1 warning, got ${logs.warn}`)
})
