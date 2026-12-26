import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { ROUTE_PREFIX, apply } from '../index.js'
import { createSentenceStream, splitComplete } from '../host/stream.js'
import { STREAM_SYSTEM_PROMPT, buildMessages, createBrain } from '../host/persona.js'

const ORIGIN = 'http://127.0.0.1:63672'

function makeRequest({ method = 'GET', url = '/', headers = {}, body } = {}) {
  const request = new EventEmitter()
  request.method = method
  request.url = url
  request.headers = headers
  request.readableEnded = false
  process.nextTick(() => {
    if (body !== undefined) request.emit('data', Buffer.from(body, 'utf8'))
    request.readableEnded = true
    request.emit('end')
  })
  return request
}

function makeResponse() {
  const chunks = []
  const response = Object.assign(new EventEmitter(), {
    status: 0,
    headers: {},
    body: '',
    writableEnded: false,
    writableFinished: false,
    destroyed: false,
    onEnd: undefined,
    get headersSent() {
      return this.status !== 0
    },
    flushHeaders() {},
    writeHead(status, headers = {}) {
      this.status = status
      Object.assign(this.headers, headers)
      return this
    },
    write(chunk) {
      if (chunk !== undefined && chunk !== null) chunks.push(Buffer.from(chunk))
      // Live view for the "wrote a sentence before the model finished" test.
      this.body = Buffer.concat(chunks).toString('utf8')
      return true
    },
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

function call(handler, options = {}, inspect) {
  return new Promise((resolve, reject) => {
    const request = makeRequest(options)
    const response = makeResponse()
    if (typeof inspect === 'function') inspect(response)
    const timer = setTimeout(() => reject(new Error('route timed out')), 5_000)
    response.onEnd = () => {
      clearTimeout(timer)
      resolve({ status: response.status, headers: response.headers, body: response.body })
    }
    Promise.resolve(handler(request, response)).catch((error) => {
      clearTimeout(timer)
      reject(error)
    })
  })
}

function parseSse(body) {
  return body
    .split('\n\n')
    .filter((frame) => frame.trim() !== '')
    .map((frame) => {
      const lines = frame.split('\n')
      const event = (lines.find((line) => line.startsWith('event:')) || '').slice(6).trim()
      const data = lines
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n')
      return { event, data: data === '' ? undefined : JSON.parse(data) }
    })
}

function sseDelta(content) {
  return 'data: ' + JSON.stringify({ choices: [{ delta: { content } }] }) + '\n\n'
}

function streamResponse(chunks) {
  const encoder = new TextEncoder()
  return {
    ok: true,
    status: 200,
    headers: { get: () => 'text/event-stream' },
    body: new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
        controller.close()
      },
    }),
    text: async () => '',
  }
}

function createContext() {
  const routes = new Map()
  const prompts = []
  const controller = {
    async list() {
      return { items: [] }
    },
    async create() {
      return { sessionId: 's-new' }
    },
    async prompt(payload) {
      prompts.push(payload)
      return { accepted: true }
    },
  }
  const webServer = {
    register({ path, handler }) {
      routes.set(path, handler)
      return () => routes.delete(path)
    },
    getOrigin() {
      return ORIGIN
    },
  }
  const ctx = {
    logger: { info() {}, warn() {}, error() {} },
    get(name) {
      if (name === 'sessionController') return controller
      if (name === 'connection') return { requestRejection: () => undefined }
      return undefined
    },
    inject(_names, callback) {
      callback({
        webServer,
        effect(fn) {
          fn()
        },
      })
    },
    on() {
      return () => {}
    },
  }
  return { ctx, routes, prompts }
}

function setup(streams) {
  const { ctx, routes, prompts } = createContext()
  const calls = []
  const fetchImpl = async (url, init) => {
    const body = init?.body === undefined ? undefined : JSON.parse(init.body)
    calls.push({ url: String(url), body })
    if (String(url).endsWith('/chat/completions') && body?.stream === true) {
      const chunks = streams.shift()
      if (chunks === undefined) throw new Error('unexpected stream call')
      return typeof chunks === 'function' ? chunks() : streamResponse(chunks)
    }
    throw new Error('unexpected fetch: ' + url)
  }
  apply(ctx, {
    fetchImpl,
    getApiKey: async () => 'test-key',
    memoryPath: join(mkdtempSync(join(tmpdir(), 'vc-memory-test-')), 'memory.json'),
  })
  const route = (suffix) => {
    const handler = routes.get(ROUTE_PREFIX + suffix)
    assert.equal(typeof handler, 'function', 'missing route ' + suffix)
    return handler
  }
  return { route, prompts, calls }
}

const post = (payload) => ({
  method: 'POST',
  headers: { origin: ORIGIN, 'content-type': 'application/json' },
  body: JSON.stringify(payload),
})

// ------------------------------------------------------------- assembler

test('splitComplete leaves the unfinished tail alone', () => {
  const out = splitComplete('你好，老板。今天想聊点什么')
  assert.deepEqual(out.sentences, ['你好，老板。'])
  assert.equal(out.rest, '今天想聊点什么')
})

test('sentence stream emits as soon as punctuation arrives', () => {
  const stream = createSentenceStream()
  assert.deepEqual(stream.push('你好').sentences, [])
  assert.deepEqual(stream.push('，老板。今天').sentences, ['你好，老板。'])
  assert.deepEqual(stream.push('想聊点什么？').sentences, ['今天想聊点什么？'])
  const final = stream.flush()
  assert.deepEqual(final.sentences, [])
  assert.equal(final.reply, '你好，老板。今天想聊点什么？')
})

test('sentence stream extracts a [TASK] line and keeps speaking around it', () => {
  const stream = createSentenceStream()
  const first = stream.push('好，我去办。\n[TASK] {"title":"查资料","text":"查一下 Node 26"}\n')
  assert.deepEqual(first.sentences, ['好，我去办。'])
  assert.deepEqual(first.task, { title: '查资料', text: '查一下 Node 26' })
  const final = stream.flush()
  assert.deepEqual(final.sentences, [])
  assert.equal(final.reply, '好，我去办。')
})

test('sentence stream accepts a split [TASK] line', () => {
  const stream = createSentenceStream()
  stream.push('好。\n[TA')
  stream.push('SK] {"title":"查","text":"去做"}')
  const final = stream.flush()
  assert.deepEqual(final.task, { title: '查', text: '去做' })
})

test('a tokenised [TASK] line is never spoken and survives punctuation', () => {
  const stream = createSentenceStream()
  const deltas = [
    '[TASK] {"title": "查天气", "text": "帮我查一下明天北京的天气。',
    '然后告诉我。"}\n',
    '好，我去办。\n',
  ]
  const said = []
  let task = null
  for (const delta of deltas) {
    const out = stream.push(delta)
    said.push(...out.sentences)
    if (out.task !== null) task = out.task
  }
  const final = stream.flush()
  said.push(...final.sentences)
  task = task ?? final.task
  assert.deepEqual(said, ['好，我去办。'])
  assert.deepEqual(task, { title: '查天气', text: '帮我查一下明天北京的天气。然后告诉我。' })
})

test('a [TASK] marker appended to a spoken line is split correctly', () => {
  const stream = createSentenceStream()
  const out = stream.push('好，我去办。[TASK] {"title":"查","text":"去做。"}\n')
  assert.deepEqual(out.sentences, ['好，我去办。'])
  assert.deepEqual(out.task, { title: '查', text: '去做。' })
})

test('the stream prompt does not carry the JSON few-shot turns', () => {
  const messages = buildMessages({ utterance: '在吗', systemPrompt: STREAM_SYSTEM_PROMPT, fewShot: false })
  assert.equal(messages.filter((message) => message.role === 'assistant').length, 0)
  const legacy = buildMessages({ utterance: '在吗' })
  assert.ok(legacy.some((message) => message.role === 'assistant'))
})

test('sentence stream falls back to JSON decisions without throwing', () => {
  const stream = createSentenceStream()
  assert.deepEqual(stream.push('{"say":"嗯，').sentences, [])
  assert.deepEqual(stream.push('我在。"}').sentences, [])
  const final = stream.flush()
  assert.deepEqual(final.sentences, ['嗯，我在。'])
  assert.equal(final.task, null)
})

// ------------------------------------------------------------ brain.stream

test('brain.stream forwards deltas and resolves with the full text', async () => {
  const fetchImpl = async () => streamResponse([
    sseDelta('你好'),
    sseDelta('，老板。'),
    'data: [DONE]\n\n',
  ])
  const brain = createBrain({ fetchImpl, apiKey: 'k' })
  const deltas = []
  const result = await brain.stream([{ role: 'user', content: 'hi' }], {
    onDelta: (delta) => deltas.push(delta),
  })
  assert.deepEqual(deltas, ['你好', '，老板。'])
  assert.equal(result.text, '你好，老板。')
})

test('brain.stream rejects with AbortError when the caller aborts', async () => {
  let upstream
  let started
  const startedPromise = new Promise((resolve) => {
    started = resolve
  })
  const fetchImpl = async (_url, init) => {
    upstream = init.signal
    started()
    return {
      ok: true,
      status: 200,
      headers: { get: () => 'text/event-stream' },
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(sseDelta('半句')))
          init.signal.addEventListener('abort', () => {
            controller.error(new DOMException('Aborted', 'AbortError'))
          })
        },
      }),
    }
  }
  const brain = createBrain({ fetchImpl, apiKey: 'k' })
  const controller = new AbortController()
  const pending = brain.stream([{ role: 'user', content: 'hi' }], {
    signal: controller.signal,
    onDelta: () => {},
  })
  await startedPromise
  controller.abort()
  await assert.rejects(pending, (error) => error.name === 'AbortError')
  assert.equal(upstream.aborted, true)
})

// ------------------------------------------------------------ route

test('POST /turn/stream emits sentence frames while the model writes', async () => {
  const app = setup([[
    sseDelta('你好'),
    sseDelta('，老板。今天想聊点什么？'),
    'data: [DONE]\n\n',
  ]])
  const response = await call(app.route('/turn/stream'), post({ utterance: '你好' }))
  assert.equal(response.status, 200)
  assert.match(String(response.headers['content-type']), /text\/event-stream/)
  const frames = parseSse(response.body)
  assert.deepEqual(frames.map((frame) => frame.event), ['sentence', 'sentence', 'done'])
  assert.equal(frames[0].data.text, '你好，老板。')
  assert.equal(frames[0].data.voiceId, 'tide')
  assert.equal(frames[1].data.text, '今天想聊点什么？')
  const done = frames.at(-1).data
  assert.equal(done.reply, '你好，老板。今天想聊点什么？')
  assert.deepEqual(done.say, ['你好，老板。', '今天想聊点什么？'])
  assert.equal(done.kind, 'chat')
})

test('POST /turn/stream dispatches a task line and reports it', async () => {
  const app = setup([[
    sseDelta('好，我去办。\n[TASK] {"title":"查资料","text":"查一下 Node 26"}\n'),
    'data: [DONE]\n\n',
  ]])
  const response = await call(app.route('/turn/stream'), post({ utterance: '帮我查下 Node 26', sessionId: 's-1' }))
  assert.equal(response.status, 200)
  const frames = parseSse(response.body)
  assert.equal(frames[0].event, 'sentence')
  assert.equal(frames[0].data.text, '好，我去办。')
  const taskFrame = frames.find((frame) => frame.event === 'task')
  assert.equal(taskFrame.data.title, '查资料')
  assert.equal(taskFrame.data.sessionId, 's-1')
  const done = frames.at(-1).data
  assert.equal(done.kind, 'task')
  assert.equal(done.task.text, '查一下 Node 26')
  assert.equal(app.prompts.length, 1)
  assert.deepEqual(app.prompts[0].content, [{ type: 'text', text: '查一下 Node 26' }])
})

test('POST /turn/stream keeps the JSON decision path as a fallback', async () => {
  const app = setup([[
    sseDelta('{"say":"嗯，我在。","task":null}'),
    'data: [DONE]\n\n',
  ]])
  const response = await call(app.route('/turn/stream'), post({ utterance: '在吗' }))
  const frames = parseSse(response.body)
  assert.deepEqual(frames.map((frame) => frame.event), ['sentence', 'done'])
  assert.equal(frames[0].data.text, '嗯，我在。')
})

test('a sentence frame is written before the model stream ends', async () => {
  const encoder = new TextEncoder()
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  const factory = () => ({
    ok: true,
    status: 200,
    headers: { get: () => 'text/event-stream' },
    body: new ReadableStream({
      async start(controller) {
        controller.enqueue(encoder.encode(sseDelta('第一句。')))
        await gate
        controller.enqueue(encoder.encode(sseDelta('第二句。')))
        controller.enqueue(encoder.encode('data: [DONE]\n\n'))
        controller.close()
      },
    }),
    text: async () => '',
  })
  const app = setup([factory])
  let during = ''
  const pending = call(app.route('/turn/stream'), post({ utterance: '说两句' }), (response) => {
    setTimeout(() => {
      during = response.body
    }, 25)
  })
  setTimeout(() => release(), 60)
  const response = await pending
  assert.match(during, /event: sentence/)
  assert.doesNotMatch(during, /event: done/)
  assert.match(response.body, /event: done/)
})

test('POST /turn/stream rejects an empty utterance with 400', async () => {
  const app = setup([])
  const response = await call(app.route('/turn/stream'), post({ utterance: '  ' }))
  assert.equal(response.status, 400)
  assert.match(response.body, /utterance/)
})
