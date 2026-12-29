// 本地脑图文件库：扫描范围管理、扫描过滤、导入/纳管/更新、越界校验、定位文件。
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, parse as parsePath } from 'node:path'
import { Store } from '../src/store.js'
import { toFreeMind, toJsonCanvas } from '../src/export.js'
import { Library, revealCommand, revealInFileManager, defaultRootPaths } from '../src/library.js'
import { makeZip } from './zip-fixture.mjs'

const dir = await mkdtemp(join(tmpdir(), 'mc-library-'))
const scanDir = join(dir, 'maps')
const nestedDir = join(scanDir, 'nested')
await mkdir(nestedDir, { recursive: true })

function sampleDoc() {
  return {
    id: 'd1',
    title: '选题',
    layout: 'tree-right',
    nodes: [
      { id: 'n1', text: '根', parentId: null, x: 0, y: 0, tone: 'a', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'n2', text: '子一', parentId: 'n1', x: 300, y: -20, tone: 'b', createdAt: '2026-01-01T00:00:01.000Z' },
      { id: 'n3', text: '子二', parentId: 'n1', x: 300, y: 60, tone: 'b', createdAt: '2026-01-01T00:00:02.000Z' },
      { id: 'n4', text: '孙', parentId: 'n2', x: 600, y: -20, tone: 'b', createdAt: '2026-01-01T00:00:03.000Z' },
    ],
  }
}

const files = {
  mm: join(scanDir, 'a.mm'),
  canvas: join(scanDir, 'b.canvas'),
  json: join(scanDir, 'c.json'),
  opml: join(scanDir, 'd.opml'),
  nested: join(nestedDir, 'e.mm'),
  xmind: join(scanDir, 'f.xmind'),
  itmz: join(scanDir, 'g.itmz'),
  broken: join(scanDir, 'broken.mm'),
  empty: join(scanDir, 'empty.canvas'),
  unsupported: join(scanDir, 'skip.md'),
}
await writeFile(files.mm, toFreeMind(sampleDoc()))
await writeFile(files.canvas, toJsonCanvas(sampleDoc()))
await writeFile(files.json, JSON.stringify(sampleDoc()))
await writeFile(files.opml, '<opml version="2.0"><head><title>OPML 图</title></head><body><outline text="根"><outline text="子"/></outline></body></opml>')
await writeFile(files.xmind, makeZip({
  'content.json': JSON.stringify([{
    class: 'sheet',
    rootTopic: { id: 'r', title: 'XMind 根', children: { attached: [{ id: 'a', title: '子', children: { attached: [{ id: 'b', title: '孙' }] } }] } },
  }]),
}))
await writeFile(files.itmz, makeZip({
  'mapdata.xml': '<iThoughts><topics><topic uuid="r" text="iThoughts 根"><topic uuid="a" text="子"/></topic></topics></iThoughts>',
}))
await writeFile(files.nested, toFreeMind(sampleDoc()))
await writeFile(files.broken, '<html>not a map</html>')
await writeFile(files.empty, '{"nodes":[]}')
await writeFile(files.unsupported, '# 普通文档')
await writeFile(join(scanDir, '.hidden.mm'), toFreeMind(sampleDoc()))
await mkdir(join(scanDir, 'node_modules'), { recursive: true })
await writeFile(join(scanDir, 'node_modules', 'ignored.mm'), toFreeMind(sampleDoc()))
const outsideFile = join(dir, 'outside.mm')
await writeFile(outsideFile, toFreeMind(sampleDoc()))
const extraDir = join(dir, 'extra')
await mkdir(extraDir, { recursive: true })
const plainFile = join(dir, 'plain.txt')
await writeFile(plainFile, 'x')

after(() => rm(dir, { recursive: true, force: true }))

function makeLibrary(name) {
  const revealed = []
  const library = new Library({
    dir: join(dir, 'cfg-' + name),
    env: { HOME: dir },
    defaultRoots: [scanDir],
    reveal: async path => { revealed.push(path) },
  })
  return { library, revealed }
}

function makeStore(name) {
  return new Store(join(dir, 'store-' + name))
}

test('扫描：只列受支持格式，跳过隐藏项与 node_modules，根目录带存在状态', async () => {
  const { library } = makeLibrary('scan')
  const scanned = await library.scan()
  const names = scanned.files.map(file => file.name).sort()
  assert.deepEqual(names, ['a.mm', 'b.canvas', 'broken.mm', 'd.opml', 'e.mm', 'empty.canvas', 'f.xmind', 'g.itmz'])
  assert.ok(!names.includes('c.json'), '普通 JSON 不属于脑图文件')
  assert.ok(!names.includes('skip.md'))
  assert.ok(!names.includes('.hidden.mm'))
  assert.ok(!names.includes('ignored.mm'))
  const formats = new Set(scanned.files.map(file => file.format))
  assert.deepEqual([...formats].sort(), ['freemind', 'ithoughts', 'json-canvas', 'opml', 'xmind'])
  assert.equal(scanned.truncated, false)
  assert.equal(scanned.roots.length, 1)
  assert.equal(scanned.roots[0].path, scanDir)
  assert.equal(scanned.roots[0].exists, true)
  assert.ok(scanned.supported.some(item => item.ext === '.mm' && item.format === 'freemind'))
  assert.ok(scanned.supported.some(item => item.ext === '.xmind' && item.format === 'xmind'))
  assert.ok(scanned.supported.some(item => item.ext === '.itmz' && item.format === 'ithoughts'))
  const entry = scanned.files.find(file => file.name === 'a.mm')
  assert.equal(entry.managed, false)
  assert.equal(entry.docId, null)
  assert.equal(entry.stale, false)
  assert.ok(entry.size > 0 && Number.isFinite(entry.mtimeMs))
  assert.ok(entry.modifiedAt.endsWith('Z'))
  assert.equal(entry.dir, await realpath(scanDir))
  // 根不存在时只报告存在状态，不抛错。
  const brokenLib = new Library({ dir: join(dir, 'cfg-missing'), env: { HOME: dir }, defaultRoots: [join(dir, 'nope')] })
  const missing = await brokenLib.scan()
  assert.deepEqual(missing.files, [])
  assert.equal(missing.roots[0].exists, false)
})

test('导入生命线：新建 → 纳管 → 文件更新 stale → 再导入更新同一文档 → 删文档后新建', async () => {
  const { library } = makeLibrary('import')
  const store = makeStore('import')
  const first = await library.importFile(store, files.mm)
  assert.equal(first.created, true)
  assert.equal(first.updated, false)
  assert.equal(first.imported, 4)
  assert.equal(first.format, 'freemind')
  assert.equal(first.title, '根')
  assert.equal(first.written, true)
  assert.equal(first.path, await realpath(files.mm))
  let state = await store.read()
  assert.equal(state.docs.length, 1)
  assert.equal(state.activeId, first.docId)
  assert.equal(state.revision, 1)
  const doc = state.docs[0]
  assert.equal(doc.title, '根')
  assert.equal(doc.nodes.length, 4)
  assert.equal(doc.layout, 'tree-right')
  assert.ok(doc.nodes.every(node => node.source.kind === 'file' && node.source.path === first.path && node.source.format === 'freemind'))
  assert.ok(doc.nodes.every(node => Number.isFinite(node.x) && Number.isFinite(node.y)))

  let scanned = await library.scan({ docIds: [first.docId] })
  let entry = scanned.files.find(file => file.name === 'a.mm')
  assert.equal(entry.managed, true)
  assert.equal(entry.docId, first.docId)
  assert.equal(entry.stale, false)
  // docId 不在当前状态里时，纳管标记不应再出现。
  scanned = await library.scan({ docIds: [] })
  entry = scanned.files.find(file => file.name === 'a.mm')
  assert.equal(entry.managed, false)
  assert.equal(entry.docId, null)

  // 用户先改标题/布局，再把源文件加一个节点并推进 mtime。
  await store.update(current => ({
    ...current,
    revision: current.revision + 1,
    docs: current.docs.map(item => (item.id === first.docId ? { ...item, title: '我改过的标题', layout: 'tree-down' } : item)),
  }))
  const changed = sampleDoc()
  changed.nodes.push({ id: 'n5', text: '新子', parentId: 'n1', x: 300, y: 140, tone: 'a', createdAt: '2026-01-01T00:00:04.000Z' })
  await writeFile(files.mm, toFreeMind(changed))
  const future = new Date(Date.now() + 5000)
  await utimes(files.mm, future, future)
  scanned = await library.scan({ docIds: [first.docId] })
  entry = scanned.files.find(file => file.name === 'a.mm')
  assert.equal(entry.managed, true)
  assert.equal(entry.stale, true, '源文件改动后应标记为有更新')

  const second = await library.importFile(store, files.mm)
  assert.equal(second.updated, true)
  assert.equal(second.created, false)
  assert.equal(second.title, '我改过的标题')
  assert.equal(second.imported, 5)
  assert.equal(second.docId, first.docId)
  state = await store.read()
  assert.equal(state.docs.length, 1)
  const updatedDoc = state.docs.find(item => item.id === first.docId)
  assert.equal(updatedDoc.title, '我改过的标题')
  assert.equal(updatedDoc.layout, 'tree-down')
  assert.equal(updatedDoc.nodes.length, 5)
  assert.equal(state.revision, 3)
  scanned = await library.scan({ docIds: [first.docId] })
  entry = scanned.files.find(file => file.name === 'a.mm')
  assert.equal(entry.stale, false, '重新导入后 mtime 应更新')

  // 纳管的脑图被删除后，再次导入同一个文件应新建文档。
  await store.update(current => {
    const docs = current.docs.filter(item => item.id !== first.docId)
    docs.push({
      id: 'keep', title: '保留', layout: 'tree-right', theme: { preset: 'auto' }, view: null,
      createdAt: '2026-01-02T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z',
      nodes: [{ id: 'k1', text: '保留', parentId: null, x: 0, y: 0, tone: 'a', createdAt: '2026-01-02T00:00:00.000Z' }],
    })
    return { ...current, docs, activeId: 'keep', revision: current.revision + 1 }
  })
  scanned = await library.scan({ docIds: ['keep'] })
  entry = scanned.files.find(file => file.name === 'a.mm')
  assert.equal(entry.managed, false)
  const third = await library.importFile(store, files.mm)
  assert.equal(third.created, true)
  assert.equal(third.updated, false)
  assert.notEqual(third.docId, first.docId)
  state = await store.read()
  assert.equal(state.docs.length, 2)
  assert.equal(state.activeId, third.docId)
})

test('其他格式导入：Canvas 保留坐标，OPML 读出标题，XMind/iThoughts 可导入，空文件报错', async () => {
  const { library } = makeLibrary('formats')
  const store = makeStore('formats')
  const canvasImport = await library.importFile(store, files.canvas)
  assert.equal(canvasImport.format, 'json-canvas')
  assert.equal(canvasImport.created, true)
  const sampled = sampleDoc()
  assert.equal(canvasImport.imported, sampled.nodes.length)
  let state = await store.read()
  const canvasDoc = state.docs.find(item => item.id === canvasImport.docId)
  const grandchild = canvasDoc.nodes.find(node => node.text === '孙')
  assert.equal(grandchild.x, 600)
  assert.equal(grandchild.y, -20)
  const opmlImport = await library.importFile(store, files.opml)
  assert.equal(opmlImport.format, 'opml')
  assert.equal(opmlImport.title, 'OPML 图')
  assert.equal(opmlImport.imported, 2)
  state = await store.read()
  assert.equal(state.activeId, opmlImport.docId)
  const xmindImport = await library.importFile(store, files.xmind)
  assert.equal(xmindImport.format, 'xmind')
  assert.equal(xmindImport.title, 'XMind 根')
  assert.equal(xmindImport.imported, 3)
  const itmzImport = await library.importFile(store, files.itmz)
  assert.equal(itmzImport.format, 'ithoughts')
  assert.equal(itmzImport.title, 'iThoughts 根')
  assert.equal(itmzImport.imported, 2)
  await assert.rejects(() => library.importFile(store, files.json), error => error.status === 400 && error.code === 'unsupported-format')
  await assert.rejects(() => library.importFile(store, files.empty), error => error.status === 400 && error.code === 'parse-failed')
  await assert.rejects(() => library.importFile(store, files.broken), error => error.status === 400 && error.code === 'parse-failed')
  // 失败不应写入新文档
  state = await store.read()
  assert.equal(state.docs.length, 4)
})

test('越界、缺失、不支持的类型和目录路径都被拒绝', async () => {
  const { library } = makeLibrary('errors')
  const store = makeStore('errors')
  const rejectsWith = async (promise, status, code) => {
    await assert.rejects(promise, error => {
      assert.equal(error.status, status)
      assert.equal(error.code, code)
      assert.ok(error.message)
      return true
    })
  }
  await rejectsWith(library.importFile(store, outsideFile), 403, 'outside-root')
  await rejectsWith(library.importFile(store, files.unsupported), 400, 'unsupported-format')
  await rejectsWith(library.importFile(store, join(scanDir, 'missing.mm')), 404, 'file-not-found')
  await rejectsWith(library.importFile(store, ''), 400, 'invalid-path')
  await rejectsWith(library.importFile(store, scanDir), 400, 'unsupported-format')
  await rejectsWith(library.importFile(store, files.broken), 400, 'parse-failed')
  await rejectsWith(library.importFile(store, files.empty), 400, 'parse-failed')
  assert.equal(await store.read(), null, '全部失败时不应创建状态文件')
})

test('定位文件：只允许扫描范围内受支持的文件，命令按平台生成', async () => {
  const { library, revealed } = makeLibrary('reveal')
  const result = await library.revealFile(files.canvas)
  assert.equal(result.path, await realpath(files.canvas))
  assert.deepEqual(revealed, [await realpath(files.canvas)])
  await assert.rejects(() => library.revealFile(outsideFile), error => error.status === 403 && error.code === 'outside-root')
  await assert.rejects(() => library.revealFile(files.unsupported), error => error.status === 400 && error.code === 'unsupported-format')
  await assert.rejects(() => library.revealFile(join(scanDir, 'nope.mm')), error => error.status === 404 && error.code === 'file-not-found')
  assert.equal(revealed.length, 1, '被拒绝的路径不能触发系统命令')
  assert.deepEqual(revealCommand('/a/b.mm', 'darwin'), { command: 'open', args: ['-R', '/a/b.mm'] })
  assert.deepEqual(revealCommand('/a/b.mm', 'win32'), { command: 'explorer.exe', args: ['/select,', '/a/b.mm'] })
  assert.deepEqual(revealCommand('/a/b.mm', 'linux'), { command: 'xdg-open', args: ['/a'] })
  assert.equal(revealCommand('/a/b.mm', 'freebsd'), null)
  await assert.rejects(() => revealInFileManager('/a/b.mm', { platform: 'freebsd' }), error => error.status === 501 && error.code === 'reveal-unsupported')
})

test('扫描范围管理：添加/去重/~/展开/移除/拒绝文件与磁盘根目录，配置可重新读出', async () => {
  const configDir = join(dir, 'cfg-roots')
  const library = new Library({ dir: configDir, env: { HOME: dir }, defaultRoots: [scanDir], reveal: async () => {} })
  let roots = await library.listRoots()
  assert.equal(roots.length, 1)
  assert.equal(roots[0].name, 'maps')
  assert.equal(roots[0].exists, true)
  const added = await library.addRoot(extraDir)
  assert.equal(added.added, true)
  assert.equal(added.roots.length, 2)
  const duplicate = await library.addRoot('~/extra')
  assert.equal(duplicate.added, false)
  assert.equal(duplicate.roots.length, 2)
  const realExtra = await realpath(extraDir)
  const extraRoot = duplicate.roots.find(item => item.path === realExtra)
  assert.equal(extraRoot.exists, true)
  const again = new Library({ dir: configDir, env: { HOME: dir }, defaultRoots: [], reveal: async () => {} })
  roots = await again.listRoots()
  assert.equal(roots.length, 2, '配置应持久化到 library.json')
  const removed = await again.removeRoot(extraRoot.id)
  assert.equal(removed.roots.length, 1)
  await assert.rejects(() => again.removeRoot(extraRoot.id), error => error.status === 404 && error.code === 'root-not-found')
  await assert.rejects(() => again.addRoot(join(dir, 'does-not-exist')), error => error.status === 404 && error.code === 'root-not-found')
  await assert.rejects(() => again.addRoot(plainFile), error => error.status === 400 && error.code === 'invalid-root')
  await assert.rejects(() => again.addRoot(parsePath(scanDir).root), error => error.status === 400 && error.code === 'invalid-root')
  await assert.rejects(() => again.removeRoot(''), error => error.status === 400 && error.code === 'invalid-root')
  // 根目录被移除后，扫描列表变空但仍然成功。
  const afterRemoval = await again.scan()
  assert.deepEqual(afterRemoval.roots.map(item => item.path), [scanDir])
  const emptyLib = new Library({ dir: join(dir, 'cfg-empty'), env: { HOME: dir }, defaultRoots: [], reveal: async () => {} })
  const emptyScan = await emptyLib.scan()
  assert.deepEqual(emptyScan.files, [])
  assert.deepEqual(emptyScan.roots, [])
})

test('defaultRootPaths：只收真实存在的默认目录并带标签', async () => {
  const home = join(dir, 'home')
  await mkdir(join(home, 'Documents'), { recursive: true })
  await mkdir(join(home, 'Desktop'), { recursive: true })
  const defaults = defaultRootPaths({ HOME: home })
  assert.deepEqual(defaults.map(item => item.label), ['Documents', 'Desktop'])
  assert.ok(defaults.every(item => item.path.startsWith(home)))
})
