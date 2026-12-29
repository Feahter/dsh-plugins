// 本地脑图文件解析：各格式的往返、容错与脏数据清洗。
import test from 'node:test'
import assert from 'node:assert/strict'
import { toFreeMind, toOpml, toJson, toJsonCanvas } from '../src/export.js'
import { formatForPath, decodeXml, layoutTreeNodes, parseMindMapFile } from '../src/importers.js'
import { makeZip } from './zip-fixture.mjs'

function sampleDoc() {
  return {
    id: 'd1',
    title: '选题 & <测试>',
    layout: 'tree-right',
    theme: { preset: 'auto' },
    view: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    nodes: [
      { id: 'n1', text: '根 "一" & <二>', parentId: null, x: 0, y: 0, tone: 'a', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'n2', text: '子一', parentId: 'n1', x: 300, y: -20, tone: 'b', createdAt: '2026-01-01T00:00:01.000Z' },
      { id: 'n3', text: '子二', parentId: 'n1', x: 300, y: 60, tone: 'c', createdAt: '2026-01-01T00:00:02.000Z' },
      { id: 'n4', text: '孙', parentId: 'n2', x: 600, y: -20, tone: 'd', createdAt: '2026-01-01T00:00:03.000Z' },
    ],
  }
}

function byText(parsed) {
  return new Map(parsed.nodes.map(node => [node.text, node]))
}

test('formatForPath 大小写不敏感，不支持的扩展名返回 null', () => {
  assert.equal(formatForPath('/a/B.MM').format, 'freemind')
  assert.equal(formatForPath('x.Canvas').format, 'json-canvas')
  assert.equal(formatForPath('x.OPML').format, 'opml')
  assert.equal(formatForPath('x.XMind').format, 'xmind')
  assert.equal(formatForPath('x.itmz').format, 'ithoughts')
  assert.equal(formatForPath('x.json'), null, '普通 JSON 不再当脑图扫描')
  assert.equal(formatForPath('x.md'), null)
  assert.equal(formatForPath('README'), null)
  assert.equal(formatForPath(''), null)
})

test('FreeMind 往返：标题取根文本，父子关系与 XML 实体都保留', () => {
  const doc = sampleDoc()
  const parsed = parseMindMapFile(toFreeMind(doc), '.mm', {
    filename: 'x.mm', sourcePath: '/tmp/x.mm', now: '2026-02-02T00:00:00.000Z',
  })
  assert.equal(parsed.format, 'freemind')
  assert.equal(parsed.title, '根 "一" & <二>')
  assert.equal(parsed.nodes.length, 4)
  const map = byText(parsed)
  const root = map.get('根 "一" & <二>')
  assert.equal(root.parentId, null)
  assert.equal(map.get('子一').parentId, root.id)
  assert.equal(map.get('子二').parentId, root.id)
  assert.equal(map.get('孙').parentId, map.get('子一').id)
  assert.ok(new Set(parsed.nodes.map(node => node.x)).size >= 2, '无坐标格式应生成分层位置')
  assert.ok(parsed.nodes.every(node => Number.isFinite(node.x) && Number.isFinite(node.y)))
  assert.ok(parsed.nodes.every(node => node.source.kind === 'file' && node.source.path === '/tmp/x.mm'))
  assert.equal(parsed.nodes[0].createdAt, '2026-02-02T00:00:00.000Z')
})

test('OPML 往返：标题从 head/title 读出，嵌套 outline 还原树', () => {
  const doc = sampleDoc()
  const parsed = parseMindMapFile(toOpml(doc), '.opml', { filename: 'x.opml', sourcePath: '/tmp/x.opml' })
  assert.equal(parsed.format, 'opml')
  assert.equal(parsed.title, '选题 & <测试>')
  assert.equal(parsed.nodes.length, 4)
  const map = byText(parsed)
  assert.equal(map.get('根 "一" & <二>').parentId, null)
  assert.equal(map.get('子二').parentId, map.get('根 "一" & <二>').id)
  assert.equal(parsed.nodes[0].source.format, 'opml')
  assert.ok(parsed.nodes.every(node => node.x >= 0 && Number.isFinite(node.y)))
})

test('FreeMind / OPML 解析 XML 实体与数字实体，坏输入报可读错误', () => {
  const mm = parseMindMapFile('<map><node TEXT="A &amp; B"><node TEXT="C &#x4E2D;"/><node TEXT="D"/></node></map>', '.mm', { filename: 'm.mm' })
  assert.deepEqual(mm.nodes.map(node => node.text), ['A & B', 'C 中', 'D'])
  const opml = parseMindMapFile('<opml><body><outline text="根"><outline text="子 &apos;一&apos;"/></outline></body></opml>', '.opml', { filename: 'o.opml' })
  assert.equal(opml.title, '根')
  assert.equal(byText(opml).get("子 '一'").parentId, byText(opml).get('根').id)
  assert.equal(decodeXml('&#65;&#x42;&amp;&unknown;&nbsp;'), 'AB&&unknown;\u00a0', '认不出的实体原样保留')
  assert.throws(() => parseMindMapFile('<html></html>', '.mm'), /不是 FreeMind 脑图/)
  assert.throws(() => parseMindMapFile('<html></html>', '.opml'), /不是 OPML 脑图/)
})

test('JSON 单文档往返：标题、布局、坐标和来源保留', () => {
  const doc = { ...sampleDoc(), layout: 'tree-down' }
  const parsed = parseMindMapFile(toJson(doc), '.json', { filename: 'x.json', sourcePath: '/tmp/x.json' })
  assert.equal(parsed.format, 'json')
  assert.equal(parsed.title, '选题 & <测试>')
  assert.equal(parsed.layout, 'tree-down')
  assert.equal(parsed.nodes.length, 4)
  const map = byText(parsed)
  assert.equal(map.get('孙').x, 600)
  assert.equal(map.get('孙').y, -20)
  assert.equal(map.get('子二').tone, 'c')
  assert.ok(parsed.positions)
  assert.ok(parsed.nodes.every(node => node.source.kind === 'file' && node.source.format === 'json'))
})

test('XMind：content.json 与旧版 content.xml 都能导入成树', () => {
  const modern = makeZip({
    'content.json': JSON.stringify([{
      class: 'sheet',
      rootTopic: {
        id: 'r', title: '现代 XMind',
        children: { attached: [{ id: 'a', title: '子', children: { attached: [{ id: 'b', title: '孙' }] } }] },
      },
    }]),
    'content.xml': '<xmap-content><sheet><topic id="ignored"><title>旧版</title></topic></sheet></xmap-content>',
  })
  const parsed = parseMindMapFile(modern, '.xmind', { filename: 'modern.xmind', sourcePath: '/tmp/modern.xmind' })
  assert.equal(parsed.format, 'xmind')
  assert.equal(parsed.title, '现代 XMind')
  assert.equal(parsed.nodes.length, 3)
  const map = byText(parsed)
  assert.equal(map.get('子').parentId, map.get('现代 XMind').id)
  assert.equal(map.get('孙').parentId, map.get('子').id)
  assert.ok(parsed.nodes.every(node => node.source.format === 'xmind' && node.source.path === '/tmp/modern.xmind'))
  assert.ok(parsed.nodes.every(node => Number.isFinite(node.x) && Number.isFinite(node.y)))

  const legacy = makeZip({
    'content.xml': '<?xml version="1.0"?><xmap-content><sheet><topic id="r"><title>旧版 XMind</title><children><topics type="attached"><topic id="a"><title>子 &amp; 一</title></topic><topic id="b"><title></title></topic></topics></children></topic></sheet></xmap-content>',
  })
  const old = parseMindMapFile(legacy, '.xmind', { filename: 'old.xmind' })
  assert.equal(old.title, '旧版 XMind')
  assert.deepEqual(old.nodes.map(node => node.text), ['旧版 XMind', '子 & 一', '（未命名）'])
  assert.equal(old.nodes[1].parentId, old.nodes[0].id)
  assert.throws(() => parseMindMapFile(makeZip({ other: 'x' }), '.xmind'), /content\.json 或 content\.xml/)
  assert.throws(() => parseMindMapFile(Buffer.from('not a zip'), '.xmind'), /不是 XMind 脑图/)
})

test('iThoughts：mapdata.xml 的 topic 嵌套与实体解码', () => {
  const zip = makeZip({
    'mapdata.xml': '<iThoughts version="4.0"><topics><topic uuid="r" text="身心 &amp; 五行"><topic uuid="a" text="子一"><topic uuid="b" text="孙"/></topic></topic></topics></iThoughts>',
  })
  const parsed = parseMindMapFile(zip, '.itmz', { filename: '五行.itmz', sourcePath: '/tmp/五行.itmz' })
  assert.equal(parsed.format, 'ithoughts')
  assert.equal(parsed.title, '身心 & 五行')
  assert.equal(parsed.nodes.length, 3)
  const map = byText(parsed)
  assert.equal(map.get('子一').parentId, map.get('身心 & 五行').id)
  assert.equal(map.get('孙').parentId, map.get('子一').id)
  assert.ok(parsed.nodes.every(node => node.source.format === 'ithoughts'))
  assert.throws(() => parseMindMapFile(makeZip({ other: 'x' }), '.itmz'), /没有 mapdata\.xml/)
  assert.throws(() => parseMindMapFile('<iThoughts></iThoughts>', '.itmz'), /不是 iThoughts 脑图/)
})

test('JSON 状态文件：取 activeId 指向的文档！', () => {
  const active = { ...sampleDoc(), id: 'd2', title: '选中的图' }
  const state = {
    version: 1,
    activeId: 'd2',
    revision: 2,
    docs: [{ id: 'd1', title: '旧图', nodes: [{ id: 'x', text: '旧', parentId: null, x: 0, y: 0, tone: 'a' }] }, active],
  }
  const parsed = parseMindMapFile(JSON.stringify(state), '.json', { filename: 'state.json' })
  assert.equal(parsed.title, '选中的图')
  assert.equal(parsed.nodes.length, 4)
  // activeId 对不上时退回第一份有节点的文档。
  const fallback = parseMindMapFile(JSON.stringify({ ...state, activeId: 'missing' }), '.json', { filename: 'state.json' })
  assert.equal(fallback.title, '旧图')
  assert.throws(() => parseMindMapFile(JSON.stringify({ version: 1, docs: [] }), '.json'), /不是可识别的脑图 JSON/)
  assert.throws(() => parseMindMapFile('{ 坏 json', '.json'), /不是合法 JSON/)
})

test('原始 JSON 节点清洗：去重 id、修补坏父引用、断环、缺坐标时补布局', () => {
  const raw = {
    title: '脏数据',
    nodes: [
      { id: 'a', text: 'A', parentId: 'missing', x: 0, y: 0 },
      { id: 'a', text: '重复', parentId: 'a', x: 10, y: 10 },
      { id: 'b', text: 'B', parentId: 'c', x: 20, y: 20 },
      { id: 'c', text: 'C', parentId: 'b', x: 30, y: 30 },
      { id: 'd', text: 'D', parentId: 'd' },
      'junk',
    ],
  }
  const parsed = parseMindMapFile(JSON.stringify(raw), '.json', { filename: 'dirty.json' })
  assert.equal(parsed.nodes.length, 5)
  assert.equal(new Set(parsed.nodes.map(node => node.id)).size, 5)
  const map = byText(parsed)
  assert.equal(map.get('A').parentId, null)
  assert.equal(map.get('重复').parentId, map.get('A').id)
  assert.equal(map.get('B').parentId, null, '环上的一个节点应被断成根')
  assert.equal(map.get('C').parentId, map.get('B').id)
  assert.equal(map.get('D').parentId, null)
  assert.ok(parsed.nodes.every(node => Number.isFinite(node.x) && Number.isFinite(node.y)))
})

test('JSON Canvas：往返保留文字、边与坐标；绕过文件 title 时用文件名', () => {
  const doc = sampleDoc()
  const parsed = parseMindMapFile(toJsonCanvas(doc), '.canvas', { filename: '测试图.canvas' })
  assert.equal(parsed.format, 'json-canvas')
  assert.equal(parsed.title, '测试图')
  assert.equal(parsed.nodes.length, 4)
  assert.equal(parsed.skipped, 0)
  const map = byText(parsed)
  assert.equal(map.get('子一').parentId, map.get('根 "一" & <二>').id)
  assert.equal(map.get('孙').x, 600)
  assert.equal(map.get('孙').tone, 'd')
  const titled = parseMindMapFile(JSON.stringify({ title: '画布标题', nodes: [{ id: 'a', type: 'text', text: '根', x: 0, y: 0, width: 100, height: 40 }], edges: [] }), '.canvas', { filename: 'x.canvas' })
  assert.equal(titled.title, '画布标题')
})

test('JSON Canvas 的嵌入 .json 能识别，file 节点跳过并留 warning', () => {
  const raw = {
    nodes: [
      { id: 'a', type: 'text', text: '根', x: 0, y: 0, width: 100, height: 40 },
      { id: 'b', type: 'text', text: '子', x: 100, y: 0, width: 100, height: 40 },
      { id: 'f', type: 'file', file: 'x.png', x: 0, y: 100, width: 100, height: 100 },
    ],
    edges: [{ fromNode: 'a', toNode: 'b' }],
  }
  const parsed = parseMindMapFile(JSON.stringify(raw), '.json', { filename: 'obs.json' })
  assert.equal(parsed.format, 'json-canvas')
  assert.equal(parsed.title, 'obs')
  assert.equal(parsed.nodes.length, 2)
  assert.equal(parsed.skipped, 1)
  assert.equal(parsed.warnings.length, 1)
  assert.ok(parsed.warnings[0].includes('file'))
  assert.equal(byText(parsed).get('子').parentId, byText(parsed).get('根').id)
})

test('layoutTreeNodes 对无坐标节点稳定分层，空输入不炸', () => {
  const nodes = [
    { id: 'r', text: '根', parentId: null },
    { id: 'a', text: '甲', parentId: 'r' },
    { id: 'b', text: '乙', parentId: 'r' },
    { id: 'c', text: '丙', parentId: 'a' },
  ]
  layoutTreeNodes(nodes)
  const map = new Map(nodes.map(node => [node.id, node]))
  assert.ok(map.get('a').x > map.get('r').x)
  assert.ok(map.get('c').x > map.get('a').x)
  assert.notEqual(map.get('b').y, map.get('a').y)
  assert.doesNotThrow(() => layoutTreeNodes([]))
})

test('空 JSON Canvas、非法顶层与不支持的扩展名都有明确错误', () => {
  assert.throws(() => parseMindMapFile('{"nodes":[]}', '.canvas'), /没有可导入的 text 节点/)
  assert.throws(() => parseMindMapFile('[]', '.canvas'), /顶层必须是一个对象/)
  assert.throws(() => parseMindMapFile('{}', '.json'), /不是可识别的脑图 JSON/)
  assert.throws(() => parseMindMapFile('x', '.txt'), /不支持的脑图格式/)
})
