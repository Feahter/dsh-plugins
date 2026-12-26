// 宿主半片：落盘、校验、路由、导入、工具。
import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { Store, validateState } from '../src/store.js'
import { mapInspirations } from '../src/inspirations.js'
import { outline, addChildren, findNode, summarize } from '../src/outline.js'
import { toMarkdown } from '../src/export.js'
import { buildPrompt, normalizeIdeas, extractJson } from '../src/llm.js'
import { createTools, route, requestRejection } from '../index.js'
import plugin from '../index.js'

async function tempStore() {
  const dir = await mkdtemp(join(tmpdir(), 'mc-test-'))
  return { store: new Store(dir), dir, cleanup: () => rm(dir, { recursive: true, force: true }) }
}

function sampleState() {
  return {
    version: 1,
    activeId: 'd1',
    revision: 3,
    docs: [{
      id: 'd1',
      title: '选题',
      layout: 'tree-right',
      nodes: [
        { id: 'n1', text: 'AI 工具怎么讲', parentId: null, x: 0, y: 0, tone: 'a', createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'n2', text: '实测对比', parentId: 'n1', x: 240, y: -40, tone: 'a', createdAt: '2026-01-01T00:01:00.000Z' },
      ],
    }],
  }
}

// --------------------------------------------------------------- 存储

test('requestRejection：缺 connection 403，0.4 无方法交给载体，有方法转发状态码', () => {
  const req = { headers: { host: '127.0.0.1:53729' } }
  assert.equal(requestRejection({ get: () => undefined }, req), 403)
  assert.equal(requestRejection({ get: () => ({}) }, req), undefined)
  assert.equal(requestRejection({ get: () => ({ requestRejection: () => 401 }) }, req), 401)
  assert.equal(requestRejection({ get: () => ({ requestRejection: () => undefined }) }, req), undefined)
})

test('写入再读出是同一条数据（原子替换后文件可解析）', async () => {
  const { store, cleanup } = await tempStore()
  try {
    assert.equal(await store.read(), null)
    await store.write(sampleState())
    const back = await store.read()
    assert.deepEqual(back, sampleState())
    const onDisk = JSON.parse(await readFile(store.file, 'utf8'))
    assert.equal(onDisk.docs[0].nodes.length, 2)
    const info = await store.info()
    assert.ok(info.bytes > 0 && info.mtimeMs > 0)
  } finally {
    await cleanup()
  }
})

test('文件被写坏时退回上一份好数据，而不是把界面打空', async () => {
  const { store, cleanup } = await tempStore()
  try {
    await store.write(sampleState())
    await writeFile(store.file, '{ 这不是 json', 'utf8')
    const back = await store.read()
    assert.deepEqual(back, sampleState())
  } finally {
    await cleanup()
  }
})

test('并发写不会互相覆盖（串行队列）', async () => {
  const { store, cleanup } = await tempStore()
  try {
    const jobs = []
    for (let index = 0; index < 5; index += 1) {
      const state = sampleState()
      state.revision = index
      jobs.push(store.write(state))
    }
    await Promise.all(jobs)
    const back = await store.read()
    assert.equal(back.revision, 4)
  } finally {
    await cleanup()
  }
})

test('update 串行化读改写：两个并发 add 都不丢节点', async () => {
  const { store, cleanup } = await tempStore()
  try {
    await store.write(sampleState())
    const add = createTools(store).find(tool => tool.name === 'mind_canvas_add')
    const [first, second] = await Promise.all([
      add.execute({ parent: '实测', ideas: ['并发一'] }),
      add.execute({ parent: '实测', ideas: ['并发二'] }),
    ])
    assert.deepEqual([...first.added, ...second.added].sort(), ['并发一', '并发二'])
    const after = await store.read()
    const texts = after.docs[0].nodes.map(node => node.text)
    assert.ok(texts.includes('并发一'), texts.join('|'))
    assert.ok(texts.includes('并发二'), texts.join('|'))
    assert.equal(after.docs[0].nodes.length, 4)
    assert.equal(after.revision, 5)
  } finally {
    await cleanup()
  }
})

test('validateState 挡住坏形状', () => {
  assert.match(validateState(null), /对象/)
  assert.match(validateState({ docs: [] }), /不能为空/)
  assert.match(validateState({ activeId: 'x', docs: [{ id: '', nodes: [] }] }), /doc\.id/)
  assert.match(validateState({ activeId: 'd', docs: [{ id: 'd', nodes: [{ id: 'n', text: 'x', parentId: null, x: 'a', y: 0 }] }] }), /node\.x \/ node\.y/)
  assert.equal(validateState(sampleState()), null)
})

// --------------------------------------------------------------- 导入

test('灵感映射只保留标题级字段，按时间倒序', () => {
  const items = mapInspirations({
    items: [
      { id: 'a', title: '旧', createdAt: '2026-01-01T00:00:00.000Z', production: { secret: 1 } },
      { id: 'b', title: '  ', createdAt: '2026-02-01T00:00:00.000Z', kind: 'quote' },
      { id: 'c', title: '新', createdAt: '2026-03-01T00:00:00.000Z', platform: '小红书', tags: ['a', 3] },
    ],
  })
  assert.deepEqual(items.map(item => item.id), ['c', 'b', 'a'])
  assert.equal(items[1].title, '（无标题灵感）')
  assert.deepEqual(items[0].tags, ['a'])
  assert.equal('production' in items[0], false)
})

test('没有自媒体工作台时导入列表为空而不是报错', async () => {
  const { readInspirations } = await import('../src/inspirations.js')
  const items = await readInspirations({ DSH_HOME: join(tmpdir(), 'definitely-missing-home') })
  assert.deepEqual(items, [])
})

// --------------------------------------------------------------- 大纲 / 加节点

test('宿主大纲与子节点追加', () => {
  const doc = sampleState().docs[0]
  assert.match(outline(doc), /^## AI 工具怎么讲$/m)
  assert.deepEqual(summarize(doc), { nodes: 2, roots: 1, depth: 2 })
  assert.equal(findNode(doc, '实测')?.id, 'n2')

  const { doc: next, added } = addChildren(doc, { parentId: 'n1', texts: ['方法一', '  方法二  ', ''] })
  assert.deepEqual(added, ['方法一', '方法二'])
  assert.equal(next.nodes.length, 4)
  assert.ok(next.nodes.filter(node => node.parentId === 'n1').every(node => node.x > 0))
})

test('找不到父节点时落到根上', () => {
  const doc = sampleState().docs[0]
  const { doc: next } = addChildren(doc, { parentId: null, texts: ['新根'] })
  assert.equal(summarize(next).roots, 2)
})

// --------------------------------------------------------------- 模型输出

test('从模型输出里抠 JSON 的三种包装都能认', () => {
  assert.deepEqual(extractJson('{"ideas":["a"]}'), { ideas: ['a'] })
  assert.deepEqual(extractJson('好的：\n```json\n{"ideas":["a"]}\n```\n完'), { ideas: ['a'] })
  assert.deepEqual(extractJson('前言 {"ideas":["a"]} 后记'), { ideas: ['a'] })
})

test('子想法清洗：去编号、去重、限数量', () => {
  const long = 'x'.repeat(200)
  const ideas = normalizeIdeas(`{"ideas":["1. 实测对比","- 实测对比","反常识角度","", "${long}"]}`, 3)
  assert.deepEqual(ideas, ['实测对比', '反常识角度'])
})

test('提示词带上起点、已有子想法和数量', () => {
  const prompt = buildPrompt({ text: 'AI 工具', count: 3, angle: '选题', siblings: ['a'], lang: 'zh' })
  assert.match(prompt.user, /AI 工具/)
  assert.match(prompt.user, /已经有：a/)
  assert.match(prompt.user, /方向：选题/)
  assert.match(prompt.user, /给出 3 个/)
  assert.equal(prompt.count, 3)
  const english = buildPrompt({ text: 'AI tools', count: 2, lang: 'en' })
  assert.match(english.user, /Give 2 child ideas/)
})

// --------------------------------------------------------------- 大纲只有一份

test('客户端别名、导出模块、宿主工具三处生成的 Markdown 完全一致', async () => {
  const { toOutline } = await import('../client-src/model.js')
  const { renderExport } = await import('../client-src/export.js')
  const { outline } = await import('../src/outline.js')
  const doc = sampleState().docs[0]
  const a = toOutline(doc)
  const b = renderExport(doc, 'markdown')
  const c = outline(doc)
  assert.equal(a, b, 'model.toOutline 应该就是 export.toMarkdown')
  assert.equal(b, c, '宿主 outline 应该和导出格式一致')
  assert.match(b, /^  - 实测对比$/m, '子级缩进两格')
})

test('宿主大纲与界面导出同源：孤儿与环里的节点也要出现，不能静默漏掉', () => {
  const doc = {
    id: 'd1',
    title: '边界',
    nodes: [
      { id: 'n1', text: '正常根', parentId: null, x: 0, y: 0, createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'n2', text: '孤儿', parentId: 'missing', x: 0, y: 0, createdAt: '2026-01-01T00:01:00.000Z' },
      { id: 'n3', text: '环A', parentId: 'n4', x: 0, y: 0, createdAt: '2026-01-01T00:02:00.000Z' },
      { id: 'n4', text: '环B', parentId: 'n3', x: 0, y: 0, createdAt: '2026-01-01T00:03:00.000Z' },
    ],
  }
  const host = outline(doc)
  assert.equal(host, toMarkdown(doc), '宿主 outline 必须与界面导出逐字一致')
  assert.match(host, /^## 孤儿$/m)
  assert.match(host, /^## 环A$/m)
  assert.match(host, /^  - 环B$/m)
})

// --------------------------------------------------------------- 路由

function fakeReq({ method = 'GET', url = '/mind-canvas/state', body = null } = {}) {
  const req = new EventEmitter()
  req.method = method
  req.url = url
  req.headers = { host: 'localhost' }
  setImmediate(() => {
    if (body !== null) req.emit('data', Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)))
    req.emit('end')
  })
  return req
}

function fakeRes() {
  const res = {
    statusCode: 0,
    headers: {},
    body: '',
    headersSent: false,
    setHeader(name, value) { res.headers[name] = value },
    end(chunk) { res.body += chunk ?? ''; res.headersSent = true },
  }
  return res
}

async function call(ctx, store, options) {
  const res = fakeRes()
  await route(ctx, store, fakeReq(options), res, new URL(options.url ?? '/mind-canvas/state', 'http://localhost'), options.versionChecker, options.library)
  return { status: res.statusCode, json: res.body ? JSON.parse(res.body) : null, headers: res.headers }
}


test('GET /version 由版本自查返回最新版本', async () => {
  const { store, cleanup } = await tempStore()
  try {
    const versionChecker = {
      check: async ({ refresh }) => ({
        plugin: 'dsh-mind-canvas',
        current: '0.4.0',
        latest: '0.3.4',
        updateAvailable: true,
        homepage: 'https://example.test/mind-canvas',
        failed: false,
        refreshed: refresh,
      }),
    }
    const result = await call({ get: () => undefined }, store, {
      url: '/mind-canvas/version?refresh=1',
      versionChecker,
    })
    assert.equal(result.status, 200)
    assert.equal(result.json.ok, true)
    assert.equal(result.json.data.latest, '0.3.4')
    assert.equal(result.json.data.updateAvailable, true)
    assert.equal(result.json.data.refreshed, true)
  } finally {
    await cleanup()
  }
})

test('GET /state 在没有文件时返回 null 而不是报错', async () => {
  const { store, cleanup } = await tempStore()
  try {
    const result = await call({ get: () => undefined }, store, { url: '/mind-canvas/state' })
    assert.equal(result.status, 200)
    assert.equal(result.json.state, null)
  } finally {
    await cleanup()
  }
})

test('PUT /state 写入后 GET 能读回来', async () => {
  const { store, cleanup } = await tempStore()
  try {
    const put = await call({ get: () => undefined }, store, { method: 'PUT', body: sampleState() })
    assert.equal(put.status, 200)
    assert.equal(put.json.ok, true)
    const get = await call({ get: () => undefined }, store, { url: '/mind-canvas/state' })
    assert.equal(get.json.state.docs[0].title, '选题')
  } finally {
    await cleanup()
  }
})

test('PUT /state 形状不对返回 400 且不写盘', async () => {
  const { store, cleanup } = await tempStore()
  try {
    const put = await call({ get: () => undefined }, store, { method: 'PUT', body: { docs: 'nope' } })
    assert.equal(put.status, 400)
    assert.match(put.json.error.message, /docs/)
    assert.equal(await store.read(), null)
  } finally {
    await cleanup()
  }
})

test('POST /state 也接受（sendBeacon 的兜底路径）', async () => {
  const { store, cleanup } = await tempStore()
  try {
    const result = await call({ get: () => undefined }, store, { method: 'POST', body: { state: sampleState() } })
    assert.equal(result.status, 200)
    assert.ok(await store.read())
  } finally {
    await cleanup()
  }
})

test('没有模型时 /expand 返回 503，不会假装发散成功', async () => {
  const { store, cleanup } = await tempStore()
  try {
    const result = await call({ get: () => undefined }, store, { method: 'POST', url: '/mind-canvas/expand', body: { text: 'x' } })
    assert.equal(result.status, 503)
    assert.match(result.json.error.message, /模型/)
  } finally {
    await cleanup()
  }
})

test('本地文件路由：扫描/导入/定位/范围管理都转发到文件库', async () => {
  const { store, cleanup } = await tempStore()
  try {
    await store.write(sampleState())
    const calls = []
    const library = {
      async scan(options) {
        calls.push(['scan', options])
        return { files: [{ name: 'a.mm', format: 'freemind' }], roots: [], scannedAt: '2026-01-01T00:00:00.000Z', truncated: false, supported: [] }
      },
      async importFile(targetStore, path) {
        calls.push(['import', targetStore === store, path])
        return { docId: 'd1', title: '选题', created: false, updated: true, imported: 2, skipped: 0, warnings: [], format: 'freemind', path, importedAt: '2026-01-01T00:00:00.000Z', written: true }
      },
      async revealFile(path) {
        calls.push(['reveal', path])
        return { path }
      },
      async listRoots() {
        calls.push(['listRoots'])
        return [{ id: 'r1', path: '/tmp/maps', exists: true }]
      },
      async addRoot(path) {
        calls.push(['addRoot', path])
        return { root: { id: 'r2', path }, roots: [{ id: 'r1', path: '/tmp/maps' }, { id: 'r2', path }], added: true }
      },
      async removeRoot(id) {
        calls.push(['removeRoot', id])
        return { roots: [] }
      },
    }
    const ctx = { get: () => undefined }

    const scanned = await call(ctx, store, { url: '/mind-canvas/files', library })
    assert.equal(scanned.status, 200)
    assert.equal(scanned.json.files[0].name, 'a.mm')
    assert.deepEqual(calls.at(-1), ['scan', { docIds: ['d1'] }])

    const imported = await call(ctx, store, { method: 'POST', url: '/mind-canvas/files/import', body: { path: '/tmp/maps/a.mm' }, library })
    assert.equal(imported.status, 200)
    assert.equal(imported.json.ok, true)
    assert.equal(imported.json.updated, true)
    assert.equal(imported.json.docId, 'd1')
    assert.deepEqual(calls.at(-1), ['import', true, '/tmp/maps/a.mm'])

    const revealed = await call(ctx, store, { method: 'POST', url: '/mind-canvas/files/reveal', body: { path: '/tmp/maps/a.mm' }, library })
    assert.equal(revealed.status, 200)
    assert.equal(revealed.json.path, '/tmp/maps/a.mm')
    assert.deepEqual(calls.at(-1), ['reveal', '/tmp/maps/a.mm'])

    const roots = await call(ctx, store, { url: '/mind-canvas/roots', library })
    assert.equal(roots.status, 200)
    assert.equal(roots.json.roots[0].id, 'r1')

    const added = await call(ctx, store, { method: 'POST', url: '/mind-canvas/roots', body: { path: '/tmp/new' }, library })
    assert.equal(added.status, 201)
    assert.equal(added.json.ok, true)
    assert.equal(added.json.root.id, 'r2')
    assert.equal(added.json.added, true)
    assert.deepEqual(calls.at(-1), ['addRoot', '/tmp/new'])

    const removed = await call(ctx, store, { method: 'POST', url: '/mind-canvas/roots/remove', body: { id: 'r1' }, library })
    assert.equal(removed.status, 200)
    assert.equal(removed.json.ok, true)
    assert.deepEqual(removed.json.roots, [])
    assert.deepEqual(calls.at(-1), ['removeRoot', 'r1'])

  } finally {
    await cleanup()
  }
})

test('宿主路由包装：文件库错误映射成带 status/code 的 JSON', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc-route-'))
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = dir
  const handlers = []
  const ctx = {
    get(name) { return name === 'connection' ? {} : undefined },
    effect(run) { run() },
    webServer: {
      register(entry) {
        handlers.push(entry)
        return () => {}
      },
    },
  }
  try {
    plugin.apply(ctx)
    assert.equal(handlers.length, 1)
    const res = fakeRes()
    const req = fakeReq({ method: 'POST', url: '/mind-canvas/files/import', body: { path: join(dir, 'missing.mm') } })
    await handlers[0].handler(req, res)
    assert.equal(res.statusCode, 404)
    const payload = JSON.parse(res.body)
    assert.equal(payload.error.code, 'file-not-found')
    assert.match(payload.error.message, /文件不存在/)
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    await rm(dir, { recursive: true, force: true })
  }
})

test('未知接口 404', async () => {
  const { store, cleanup } = await tempStore()
  try {
    const result = await call({ get: () => undefined }, store, { url: '/mind-canvas/nope' })
    assert.equal(result.status, 404)
  } finally {
    await cleanup()
  }
})

// --------------------------------------------------------------- 工具

test('mind_canvas_read / mind_canvas_add 能读能写', async () => {
  const { store, cleanup } = await tempStore()
  try {
    await store.write(sampleState())
    const tools = createTools(store)
    const read = tools.find(tool => tool.name === 'mind_canvas_read')
    const add = tools.find(tool => tool.name === 'mind_canvas_add')

    const readOut = await read.execute({})
    assert.equal(readOut.title, '选题')
    assert.match(readOut.outline, /实测对比/)

    const addOut = await add.execute({ parent: '实测', ideas: ['对比一', '对比二'] })
    assert.deepEqual(addOut.added, ['对比一', '对比二'])
    assert.equal(addOut.parent, '实测对比')

    const after = await store.read()
    assert.equal(after.docs[0].nodes.length, 4)
    assert.equal(after.revision, 4)
    assert.ok(after.docs[0].nodes.some(node => node.text === '对比二'))
  } finally {
    await cleanup()
  }
})

test('没有脑图时工具给出可读的错误', async () => {
  const { store, cleanup } = await tempStore()
  try {
    const tools = createTools(store)
    const read = tools.find(tool => tool.name === 'mind_canvas_read')
    await assert.rejects(() => read.execute({}), /还没有任何脑图/)
  } finally {
    await cleanup()
  }
})

test('mind_canvas_export_json_canvas 输出可解析、可复现的 JSON Canvas', async () => {
  const { store, cleanup } = await tempStore()
  try {
    await store.write(sampleState())
    const tools = createTools(store)
    const exportTool = tools.find(tool => tool.name === 'mind_canvas_export_json_canvas')

    const compact = await exportTool.execute({ pretty: false })
    assert.equal(compact.doc, '选题')
    assert.equal(compact.format, 'json-canvas')
    assert.equal(compact.specVersion, '1.0')
    assert.equal(compact.nodes, 2)
    assert.equal(compact.edges, 1)
    assert.equal(compact.bytes, Buffer.byteLength(compact.json, 'utf8'))
    const parsed = JSON.parse(compact.json)
    assert.equal(parsed.nodes.length, 2)
    assert.equal(parsed.edges.length, 1)
    assert.equal(parsed.edges[0].fromNode, 'n1')
    assert.equal(parsed.edges[0].toNode, 'n2')

    const again = await exportTool.execute({ pretty: false })
    assert.equal(again.json, compact.json)
    const pretty = await exportTool.execute({ pretty: true })
    assert.notEqual(pretty.json, compact.json)
    assert.deepEqual(JSON.parse(pretty.json), parsed)
  } finally {
    await cleanup()
  }
})

test('mind_canvas_import_json_canvas 新建/合并脑图，脏数据跳过并计数', async () => {
  const { store, cleanup } = await tempStore()
  try {
    const tools = createTools(store)
    const importTool = tools.find(tool => tool.name === 'mind_canvas_import_json_canvas')
    const dirty = JSON.stringify({
      title: 'JSON 里的未知字段，应当被忽略',
      nodes: [
        { id: 'a', type: 'text', text: '根', x: 0, y: 0, width: 100, height: 50 },
        { id: 'b', type: 'text', text: '子', x: 240, y: 0, width: 100, height: 50 },
        { id: 'f', type: 'file', file: 'note.md', x: 0, y: 0, width: 10, height: 10 },
      ],
      edges: [
        { id: 'e1', fromNode: 'a', toNode: 'b' },
        { id: 'e2', fromNode: 'a', toNode: 'f' },
      ],
    })

    const first = await importTool.execute({ json: dirty, doc: '导入的图' })
    assert.equal(first.created, true)
    assert.equal(first.written, true)
    assert.equal(first.imported, 2)
    assert.equal(first.skipped, 2)
    assert.equal(first.skippedNodes, 1)
    assert.equal(first.skippedEdges, 1)
    assert.ok(first.warnings.length >= 2)
    const after = await store.read()
    assert.equal(after.docs.length, 1)
    assert.equal(after.docs[0].title, '导入的图')
    assert.equal(after.activeId, after.docs[0].id)
    assert.equal(after.docs[0].nodes.length, 2)
    assert.equal(after.docs[0].nodes.find(node => node.id === 'b').parentId, 'a')

    const merged = await importTool.execute({
      json: JSON.stringify({ nodes: [{ id: 'c', type: 'text', text: '合并进来的', x: 480, y: 0, width: 100, height: 50 }] }),
      doc: '导入的图',
    })
    assert.equal(merged.created, false)
    assert.equal(merged.imported, 1)
    assert.equal((await store.read()).docs[0].nodes.length, 3)

    await assert.rejects(() => importTool.execute({ json: '{ 坏 json' }), /JSON Canvas 解析失败/)
  } finally {
    await cleanup()
  }
})
