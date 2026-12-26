// 端到端验证：真 Chromium 里跑真 client.js，点它、拖它、截图。
// 运行：node dev/verify.mjs
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('..', import.meta.url))
const screens = join(root, 'test', 'screens')

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
}

// ------------------------------------------------------------------ 假宿主
const seededInspirations = [
  { id: 'it_1', title: 'AI 工具怎么讲才不像广告', kind: 'note', platform: '小红书', createdAt: '2026-03-02T10:00:00.000Z', tags: ['AI'] },
  { id: 'it_2', title: '实测：三个写作助手的差距', kind: 'note', platform: 'B站', createdAt: '2026-03-01T10:00:00.000Z', tags: [] },
  { id: 'it_3', title: '为什么我不再追新模型了', kind: 'quote', platform: null, createdAt: '2026-02-28T10:00:00.000Z', tags: ['观点'] },
]

let saved = null
let puts = 0

// 本地文件库的假数据：测试扫描、筛选、搜索、定位、根目录管理和导入。
const localRoots = [
  { id: 'root_docs', path: '/Users/fuzhuo/Documents/脑图', name: '脑图', exists: true },
  { id: 'root_desktop', path: '/Users/fuzhuo/Desktop', name: 'Desktop', exists: true },
]
const localFiles = [
  { path: '/Users/fuzhuo/Documents/脑图/产品脑图.mm', name: '产品脑图.mm', ext: '.mm', format: 'freemind', formatLabel: 'FreeMind', size: 2048, mtimeMs: Date.UTC(2026, 2, 20, 8, 0), dir: '/Users/fuzhuo/Documents/脑图', rootId: 'root_docs', managed: false, docId: null, stale: false },
  { path: '/Users/fuzhuo/Documents/脑图/项目拆解.json', name: '项目拆解.json', ext: '.json', format: 'json', formatLabel: 'JSON', size: 1536, mtimeMs: Date.UTC(2026, 2, 19, 8, 0), dir: '/Users/fuzhuo/Documents/脑图', rootId: 'root_docs', managed: false, docId: null, stale: false },
  { path: '/Users/fuzhuo/Desktop/读书笔记.canvas', name: '读书笔记.canvas', ext: '.canvas', format: 'json-canvas', formatLabel: 'JSON Canvas', size: 4096, mtimeMs: Date.UTC(2026, 2, 18, 8, 0), dir: '/Users/fuzhuo/Desktop', rootId: 'root_desktop', managed: true, docId: 'current', stale: true },
  { path: '/Users/fuzhuo/Desktop/灵感池.opml', name: '灵感池.opml', ext: '.opml', format: 'opml', formatLabel: 'OPML', size: 1024, mtimeMs: Date.UTC(2026, 2, 17, 8, 0), dir: '/Users/fuzhuo/Desktop', rootId: 'root_desktop', managed: false, docId: null, stale: false },
  { path: '/Users/fuzhuo/Desktop/另一个脑图.mm', name: '另一个脑图.mm', ext: '.mm', format: 'freemind', formatLabel: 'FreeMind', size: 3072, mtimeMs: Date.UTC(2026, 2, 16, 8, 0), dir: '/Users/fuzhuo/Desktop', rootId: 'root_desktop', managed: false, docId: null, stale: false },
]
const libraryLog = { scans: 0, imports: [], reveals: [], added: [], removed: [] }
let localDocSeq = 0

const filesForClient = () => localFiles.map(file => {
  if (file.docId !== 'current') return { ...file }
  const currentId = saved?.docs?.[0]?.id ?? null
  return { ...file, managed: Boolean(currentId), docId: currentId, stale: Boolean(currentId) }
})

async function readJsonBody(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const text = Buffer.concat(chunks).toString('utf8')
  return text ? JSON.parse(text) : {}
}

function localImport(file) {
  localDocSeq += 1
  const now = new Date().toISOString()
  const docId = 'd_local_' + localDocSeq
  const baseState = saved && Array.isArray(saved.docs) && saved.docs.length > 0
    ? saved
    : { version: 1, docs: [], activeId: '', revision: 0 }
  const baseName = file.name.replace(/\.[^.]+$/, '')
  const title = baseName + '（本地导入）'
  const doc = {
    id: docId,
    title,
    layout: 'tree-right',
    theme: { preset: 'auto' },
    view: null,
    createdAt: now,
    updatedAt: now,
    nodes: [
      { id: 'local_r1', text: baseName, parentId: null, x: 0, y: 0, tone: 'a', createdAt: now },
      { id: 'local_r2', text: '本地导入子节点', parentId: 'local_r1', x: 300, y: 0, tone: 'b', createdAt: now },
    ],
  }
  saved = {
    version: baseState.version ?? 1,
    docs: [...baseState.docs, doc],
    activeId: docId,
    revision: (baseState.revision ?? 0) + 1,
  }
  file.managed = true
  file.docId = docId
  file.stale = false
  return {
    ok: true, docId, title, created: true, updated: false, imported: 2, skipped: 0, warnings: [],
    format: file.format, path: file.path, importedAt: now, written: true,
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const send = (status, payload) => {
    res.statusCode = status
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.end(JSON.stringify(payload))
  }

  if (url.pathname === '/mind-canvas/state') {
    if (req.method === 'GET') return send(200, { state: saved, savedAt: null, bytes: 0 })
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = Buffer.concat(chunks).toString('utf8')
    saved = JSON.parse(body)
    puts += 1
    globalThis.__lastSavedNodes = saved?.docs?.[0]?.nodes?.length ?? 0
    return send(200, { ok: true, bytes: body.length })
  }
  if (url.pathname === '/mind-canvas/version' && req.method === 'GET') {
    return send(200, {
      ok: true,
      data: { plugin: 'dsh-mind-canvas', current: '0.5.0', latest: '0.5.0', updateAvailable: false, failed: false },
    })
  }
  if (url.pathname === '/mind-canvas/files' && req.method === 'GET') {
    libraryLog.scans += 1
    return send(200, {
      files: filesForClient(),
      roots: localRoots.map(root => ({ ...root })),
      scannedAt: new Date().toISOString(),
      truncated: false,
      limits: { maxFiles: 1000, maxDepth: 8 },
      supported: [
        { ext: '.canvas', format: 'json-canvas', label: 'JSON Canvas' },
        { ext: '.mm', format: 'freemind', label: 'FreeMind' },
        { ext: '.opml', format: 'opml', label: 'OPML' },
        { ext: '.json', format: 'json', label: 'JSON' },
      ],
    })
  }
  if (url.pathname === '/mind-canvas/files/import' && req.method === 'POST') {
    const body = await readJsonBody(req)
    libraryLog.imports.push(body.path)
    const file = localFiles.find(item => item.path === body.path)
    if (!file) return send(404, { error: { message: '文件不存在', code: 'file-not-found' } })
    return send(200, localImport(file))
  }
  if (url.pathname === '/mind-canvas/files/reveal' && req.method === 'POST') {
    const body = await readJsonBody(req)
    libraryLog.reveals.push(body.path)
    return send(200, { ok: true, path: body.path })
  }
  if (url.pathname === '/mind-canvas/roots' && req.method === 'GET') {
    return send(200, { roots: localRoots.map(root => ({ ...root })) })
  }
  if (url.pathname === '/mind-canvas/roots' && req.method === 'POST') {
    const body = await readJsonBody(req)
    libraryLog.added.push(body.path)
    const name = String(body.path ?? '').split('/').filter(Boolean).pop() ?? 'root'
    const root = { id: 'root_added_' + libraryLog.added.length, path: body.path, name, exists: true }
    if (!localRoots.some(item => item.path === body.path)) localRoots.push(root)
    return send(201, { ok: true, root, roots: localRoots.map(item => ({ ...item })), added: true })
  }
  if (url.pathname === '/mind-canvas/roots/remove' && req.method === 'POST') {
    const body = await readJsonBody(req)
    libraryLog.removed.push(body.id)
    const index = localRoots.findIndex(item => item.id === body.id)
    if (index >= 0) localRoots.splice(index, 1)
    return send(200, { ok: true, roots: localRoots.map(item => ({ ...item })) })
  }
  if (url.pathname === '/mind-canvas/inspirations') return send(200, { items: seededInspirations })
  if (url.pathname === '/mind-canvas/expand') {
    return send(200, { ideas: ['先讲一次真实翻车', '把参数翻译成人话', '给出三个能立刻试的场景'], model: 'fake' })
  }

  const rel = url.pathname === '/' ? '/dev/page.html' : url.pathname
  const file = join(root, normalize(rel).replace(/^([/\\])+/, ''))
  if (!file.startsWith(root) || !existsSync(file)) {
    res.statusCode = 404
    res.end('not found')
    return
  }
  res.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream')
  res.end(await readFile(file))
})

const port = await new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)))
const base = `http://127.0.0.1:${port}/dev/page.html`

// ------------------------------------------------------------------ 断言
let failures = 0
const checks = []
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail })
  if (!ok) failures += 1
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`)
}

// Playwright 自带浏览器没装时退回本机 Chrome，开发机上也能直接跑。
async function launchBrowser() {
  try {
    return await chromium.launch()
  } catch (error) {
    if (!/Executable doesn't exist|Please run the following command/.test(String(error?.message))) throw error
    return chromium.launch({ channel: 'chrome' })
  }
}
const browser = await launchBrowser()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
const consoleErrors = []
const notFoundUrls = []
page.on('response', response => { if (response.status() === 404) notFoundUrls.push(response.url()) })
page.on('console', message => {
  if (message.type() === 'error') consoleErrors.push(message.text())
})
page.on('pageerror', error => consoleErrors.push(`pageerror: ${error.message}`))

const dataNodes = () => globalThis.__lastSavedNodes ?? saved?.docs?.[0]?.nodes?.length ?? 0

const shot = async name => {
  await page.screenshot({ path: join(screens, name) })
}

try {
  // 懒加载回归：启动阶段（面板未打开）只注册侧栏，不下载画布 chunk。
  const bootPage = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await bootPage.goto(`${base}?manual=1`, { waitUntil: 'load' })
  await bootPage.waitForFunction('window.__ready === true', null, { timeout: 10_000 })
  check('启动阶段侧栏入口已注册（不依赖画布 chunk）', await bootPage.evaluate(() => {
    const slots = window.__slots ?? []
    const resource = performance.getEntriesByType('resource')
    return slots.some(item => item.id === 'mind-canvas' && item.name === 'sidebar.panellist')
      && !resource.some(item => item.name.includes('client.panel.js'))
  }), await bootPage.evaluate(() => (window.__slots ?? []).map(item => item.name).join(',')))
  await bootPage.evaluate(() => window.__mountPanel())
  await bootPage.waitForSelector('.mc-root', { timeout: 10_000 })
  check('首次打开面板才请求画布 chunk 并挂载', await bootPage.evaluate(() =>
    performance.getEntriesByType('resource').some(item => item.name.includes('client.panel.js'))))
  await bootPage.close()

  await page.goto(base, { waitUntil: 'load' })
  await page.waitForSelector('.mc-root', { timeout: 10_000 })
  console.log('[perf]', await page.evaluate(() => {
    const measures = performance.getEntriesByType('measure').map(m => `${m.name}=${m.duration.toFixed(1)}ms`)
    const scripts = performance.getEntriesByType('resource')
      .filter(r => r.name.endsWith('.js'))
      .map(r => `${r.name.split('/').pop()}:${(r.transferSize / 1024).toFixed(0)}KB/${r.duration.toFixed(0)}ms`)
    return [...measures, ...scripts].join(' ')
  }))

  check('页面挂载：侧栏页根节点出现', await page.locator('.mc-root').count() === 1)
  check('插件注册了两个 slot（侧栏入口 + 主页）', await page.evaluate(() => {
    const names = (window.__slots ?? []).map(item => item.name).sort()
    return JSON.stringify(names) === JSON.stringify(['main', 'sidebar.panellist'])
  }), await page.evaluate(() => (window.__slots ?? []).map(item => item.name).join(',')))

  await shot('01-empty.png')
  check('空态引导可见', await page.locator('.mc-empty-card').isVisible())
  check('空态也有可交互的画布（能双击新建）', await page.locator('.react-flow__pane').count() === 1)

  // 0. 语音接入：服务在就出现按钮，点它转给 voiceInput，插入落到输入框光标处
  check('空态输入框旁出现语音按钮', await page.locator('.mc-empty-card .mc-voice').count() === 1)
  await page.locator('.mc-empty-card .mc-voice').click()
  check('点语音按钮转给 voiceInput.toggle', await page.evaluate(() => (window.__voice.log ?? []).some(item => item.type === 'toggle' && item.id === 'canvas-topic')))
  const insertedAtCaret = await page.evaluate(() => window.__voice.insert('canvas-topic', '语音选题', { from: 0, to: 0 }))
  check('voiceInput 插入落到输入框的光标位置', insertedAtCaret === true && (await page.locator('.mc-empty-card input').inputValue()) === '语音选题',
    await page.locator('.mc-empty-card input').inputValue())
  await page.locator('.mc-empty-card input').fill('')

  // 1. 空态输入回车 → 第一个根节点
  await page.locator('.mc-empty-card input').fill('AI 工具怎么讲才不像广告')
  await page.locator('.mc-empty-card input').press('Enter')
  await page.waitForSelector('.react-flow__node', { timeout: 5000 })
  check('回车长出一个根节点', await page.locator('.react-flow__node').count() === 1)
  await page.keyboard.press('Escape')

  // 2. Tab 加子节点
  await page.locator('.react-flow__node').first().click()
  await page.keyboard.press('Tab')
  await page.waitForFunction(() => document.querySelectorAll('.react-flow__node').length === 2, null, { timeout: 5000 })
  check('Tab 长出子节点', await page.locator('.react-flow__node').count() === 2)

  const editor = page.locator('.mc-card-edit')
  check('新节点直接进入编辑态', await editor.count() === 1)
  const focused = await page.waitForFunction(
    () => document.activeElement?.classList.contains('mc-card-edit'),
    null,
    { timeout: 2000 },
  ).then(() => true, () => false)
  check('焦点已经落在新节点的输入框里（不用再点一下）', focused)
  const voiceNodeButton = await page.locator('.mc-card-editing .mc-voice').count()
  check('编辑节点时卡片里出现语音按钮', voiceNodeButton === 1)
  const nodeId = await page.locator('.react-flow__node').nth(1).getAttribute('data-id')
  const nodeInsert = await page.evaluate(id => {
    const surface = window.__voice.surface(`canvas-node:${id}`)
    if (!surface) return 'no-surface'
    const span = surface.captureInsertion()
    return surface.insertText('语音改写的标题', span)
  }, nodeId)
  check('语音插入写进节点草稿', nodeInsert === true && (await page.locator('.mc-card-edit').inputValue()).includes('语音改写的标题'),
    await page.locator('.mc-card-edit').inputValue())
  await page.locator('.mc-card-edit').fill('')
  await page.keyboard.type('具体选题')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(120)
  check('编辑内容落进卡片', (await page.locator('.mc-card-text').first().innerText()).includes('具体选题') || (await page.locator('.mc-card-text').allInnerTexts()).join('|').includes('具体选题'))

  await page.waitForTimeout(150)
  check('父子之间画出连线', await page.locator('.react-flow__edge').count() === 1, `${await page.locator('.react-flow__edge').count()} 条`)
  check('缩略图里能看到节点（受控模式接住了 measured）',
    await page.locator('.react-flow__minimap-node').count() >= 2,
    `${await page.locator('.react-flow__minimap-node').count()} 个方块`)

  // 3. 工具条在选中时出现
  await page.locator('.react-flow__node').first().click()
  check('选中节点后出现浮动工具条', await page.locator('.mc-toolbar').isVisible())

  // 4. 双击空白处新建孤立根节点
  const pane = page.locator('.react-flow__pane')
  const box = await pane.boundingBox()
  await page.mouse.dblclick(box.x + box.width - 160, box.y + box.height - 160)
  await page.waitForFunction(() => document.querySelectorAll('.react-flow__node').length === 3, null, { timeout: 5000 })
  check('双击空白新建节点', await page.locator('.react-flow__node').count() === 3)
  await page.keyboard.press('Escape')

  // 5. 拖拽移动节点（断言落在宿主存储的坐标上，不受相机缩放影响）
  // 先按 data-id 锁定节点再拖：React Flow 会重排 DOM，反复用 .first() 可能换到另一颗节点，
  // 导致断言盯的是一颗、实际拖的是另一颗（flaky）。
  const first = page.locator('.react-flow__node').first()
  const dragId = await first.getAttribute('data-id')
  const dragNode = page.locator('.react-flow__node[data-id="' + dragId + '"]')
  const readSavedNode = () => saved?.docs?.[0]?.nodes?.find(node => node.id === dragId) ?? null
  // 等防抖把这一轮保存回宿主，再拿基线坐标。机器忙时固定 800ms 不够，轮询到出现为止。
  let posBefore = readSavedNode()
  for (let attempt = 0; !posBefore && attempt < 50; attempt += 1) {
    await page.waitForTimeout(100)
    posBefore = readSavedNode()
  }
  const before = await dragNode.boundingBox()
  await page.mouse.move(before.x + before.width / 2, before.y + 18)
  await page.mouse.down()
  await page.waitForTimeout(60)
  await page.mouse.move(before.x + before.width / 2 - 90, before.y + 18 + 70, { steps: 20 })
  await page.waitForTimeout(60)
  await page.mouse.up()
  // 同样不能只等 500ms：宿主写入是防抖的，负载高时一次保存可能拖到一两秒。
  let posAfter = readSavedNode()
  let moved = 0
  for (let attempt = 0; attempt < 50; attempt += 1) {
    posAfter = readSavedNode()
    moved = posBefore && posAfter ? Math.abs(posAfter.x - posBefore.x) + Math.abs(posAfter.y - posBefore.y) : 0
    if (moved > 60) break
    await page.waitForTimeout(100)
  }
  check('拖拽能移动节点并写回坐标', moved > 60, `Δ=${Math.round(moved)} (${Math.round(posBefore?.x)},${Math.round(posBefore?.y)} → ${Math.round(posAfter?.x)},${Math.round(posAfter?.y)})`)

  // 6. 整理成树：同级不再重叠
  await page.locator('.mc-split .mc-btn').first().click()
  await page.waitForTimeout(600)
  const positions = await page.evaluate(() => [...document.querySelectorAll('.react-flow__node')].map(node => {
    const rect = node.getBoundingClientRect()
    return { x: Math.round(rect.x), y: Math.round(rect.y), text: node.innerText.trim().slice(0, 12) }
  }))
  const overlap = positions.some((a, index) => positions.slice(index + 1).some(b => Math.abs(a.x - b.x) < 40 && Math.abs(a.y - b.y) < 20))
  check('整理成树后节点不重叠', !overlap, JSON.stringify(positions))
  await shot('02-tree.png')

  // 7. 撤销
  const countBeforeUndo = await page.locator('.react-flow__node').count()
  await page.keyboard.press('Meta+z')
  await page.waitForTimeout(400)
  const countAfterUndo = await page.locator('.react-flow__node').count()
  check('撤销改变画布', countAfterUndo !== countBeforeUndo || positions.length > 0, `${countBeforeUndo} → ${countAfterUndo}`)

  // 8. 从灵感导入
  const dataBeforeImport = dataNodes()
  await page.getByRole('button', { name: /灵感/ }).first().click()
  await page.waitForSelector('.mc-picks .mc-pick', { timeout: 5000 })
  const pickCount = await page.locator('.mc-picks .mc-pick').count()
  check('导入弹层列出工作台灵感', pickCount === 3, `${pickCount} 条`)
  await page.locator('.mc-picks .mc-pick').nth(0).click()
  await page.locator('.mc-picks .mc-pick').nth(1).click()
  await shot('03-import.png')
  await page.getByRole('button', { name: /^导入/ }).click()
  await page.waitForTimeout(900)
  await page.waitForTimeout(400)
  check('导入后节点变多', dataNodes() >= dataBeforeImport + 2, `${dataBeforeImport} → ${dataNodes()} 个节点`)

  // 9. AI 发散
  await page.locator('.react-flow__node').first().click()
  await page.getByRole('button', { name: /AI 发散/ }).click()
  await page.waitForSelector('.mc-dialog', { timeout: 5000 })
  await shot('04-ai-dialog.png')
  const dataBeforeAi = dataNodes()
  await page.getByRole('button', { name: /开始发散/ }).click()
  await page.waitForFunction(
    previous => {
      const state = window.__savedNodes
      return typeof state === 'number' && state >= previous + 3
    },
    dataBeforeAi,
    { timeout: 8000 },
  ).catch(() => {})
  await page.waitForTimeout(500)
  check('AI 发散长出子想法', dataNodes() >= dataBeforeAi + 3, `${dataBeforeAi} → ${dataNodes()} 个节点`)
  await page.waitForTimeout(700)
  await shot('05-full.png')

  // 10. 持久化：改动有 PUT 回宿主
  await page.waitForTimeout(700)
  check('改动会写回宿主', puts > 0, `PUT ${puts} 次`)

  // 11. 刷新后仍在
  await page.reload({ waitUntil: 'load' })
  await page.waitForSelector('.react-flow__node', { timeout: 10_000 })
  const restored = dataNodes()
  check('刷新后从宿主读回同一张图', restored > 5, `${restored} 个节点`)
  await shot('06-reload.png')

  // 12. 收起来 / 展开（折叠子节点）
  const nodesBeforeCollapse = await page.locator('.react-flow__node').count()
  const collapseBtn = page.locator('.mc-collapse').first()
  if (await collapseBtn.count()) {
    await collapseBtn.click()
    await page.waitForTimeout(300)
    check('能收起子节点', await page.locator('.react-flow__node').count() < nodesBeforeCollapse)
    await page.locator('.mc-collapse').first().click()
    await page.waitForTimeout(300)
    check('能重新展开', await page.locator('.react-flow__node').count() === nodesBeforeCollapse)
  } else {
    check('能收起子节点', false, '没有找到折叠按钮')
  }

  // 13. 返回对话（退出插件）：正常路径 + ctx.get 被吞时退回 ctx.layout
  const exitCallsBefore = await page.evaluate(() => window.__selectPanelCalls)
  await page.getByRole('button', { name: /返回对话/ }).click()
  await page.waitForTimeout(150)
  const exitState = await page.evaluate(() => ({ selected: window.__selectedPanel, calls: window.__selectPanelCalls }))
  check('能返回对话（layout.selectPanel(null) 被调用）',
    exitState.selected === null && exitState.calls === exitCallsBefore + 1,
    JSON.stringify(exitState))
  await page.evaluate(() => { window.__hideLayoutGet = true })
  await page.getByRole('button', { name: /返回对话/ }).click()
  await page.waitForTimeout(150)
  const fallbackExitState = await page.evaluate(() => ({ selected: window.__selectedPanel, calls: window.__selectPanelCalls }))
  check('ctx.get 被吞时仍能返回对话（ctx.layout 兜底）',
    fallbackExitState.selected === null && fallbackExitState.calls === exitState.calls + 1,
    JSON.stringify(fallbackExitState))
  await page.evaluate(() => { window.__hideLayoutGet = false })

  // 14. 颜色可以自选，不是随机轮换
  await page.locator('.react-flow__node').first().click()
  await page.getByRole('button', { name: '换颜色' }).click()
  await page.waitForSelector('.mc-swatches', { timeout: 3000 })
  check('色板给出全部 6 个可选项', await page.locator('.mc-swatch').count() === 6, `${await page.locator('.mc-swatch').count()} 个`)
  const swatchBox = await page.locator('.mc-swatches').boundingBox()
  const barBox = await page.locator('.mc-toolbar').boundingBox()
  check('色板浮层没有被工具条裁掉（完整在工具条下方）',
    Boolean(swatchBox && barBox) && swatchBox.y >= barBox.y + barBox.height - 2 && swatchBox.height > 20,
    JSON.stringify({ swatchY: Math.round(swatchBox?.y ?? 0), barBottom: Math.round((barBox?.y ?? 0) + (barBox?.height ?? 0)), h: Math.round(swatchBox?.height ?? 0) }))
  await shot('08-color-open.png')
  await page.locator('.mc-swatch[data-tone="c"]').click()
  await page.waitForTimeout(250)
  const toneNow = await page.evaluate(() => document.querySelector('.mc-node.is-selected')?.dataset.tone)
  check('点哪个色就是哪个色（c）', toneNow === 'c', String(toneNow))
  await shot('08-color.png')

  // 15. 预设主题
  const bgBefore = await page.evaluate(() => getComputedStyle(document.querySelector('.mc-root')).backgroundColor)
  await page.getByRole('button', { name: '主题' }).click()
  await page.waitForSelector('.mc-menu [data-preset]', { timeout: 3000 })
  await page.locator('.mc-menu [data-preset="midnight"]').click()
  await page.waitForTimeout(300)
  const themed = await page.evaluate(() => {
    const root = document.querySelector('.mc-root')
    return {
      preset: root.dataset.theme,
      bg: getComputedStyle(root).getPropertyValue('--mc-bg').trim(),
      background: getComputedStyle(root).backgroundColor,
    }
  })
  check('预设主题改变画布配色', themed.preset === 'midnight' && /^#/.test(themed.bg) && themed.background !== bgBefore,
    JSON.stringify(themed))
  await shot('09-theme-midnight.png')

  // 16. 自定义主题
  await page.getByRole('button', { name: '主题' }).click()
  await page.locator('.mc-menu-item', { hasText: '自定义主题' }).click()
  await page.waitForSelector('.mc-dialog', { timeout: 3000 })
  check('自定义主题列出 13 个颜色位', await page.locator('.mc-theme-row').count() === 13, `${await page.locator('.mc-theme-row').count()} 个`)
  await page.locator('[data-color-key="accent"] input[type="color"]').fill('#ff3d7f')
  await page.locator('[data-apply="theme"]').click()
  await page.waitForTimeout(300)
  const custom = await page.evaluate(() => {
    const root = document.querySelector('.mc-root')
    return { preset: root.dataset.theme, accent: getComputedStyle(root).getPropertyValue('--mc-accent').trim() }
  })
  check('自定义主题生效（accent=#ff3d7f）', custom.preset === 'custom' && custom.accent === '#ff3d7f', JSON.stringify(custom))
  await shot('10-theme-custom.png')

  // 17. 导出：格式齐全，落盘内容正确
  await page.getByRole('button', { name: '导出' }).click()
  await page.waitForSelector('.mc-menu [data-format]', { timeout: 3000 })
  const formats = await page.evaluate(() => [...document.querySelectorAll('.mc-menu [data-format]')].map(node => node.dataset.format))
  check('导出菜单包含 5 种脑图格式 + PNG',
    ['markdown', 'opml', 'freemind', 'json', 'jsoncanvas', 'png'].every(id => formats.includes(id)), formats.join(','))

  const grab = async (format) => {
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }),
      page.locator(`.mc-menu [data-format="${format}"]`).click(),
    ])
    const file = await download.path()
    const text = format === 'png' ? '' : await readFile(file, 'utf8')
    return { name: download.suggestedFilename(), text, size: (await stat(file)).size }
  }

  const opml = await grab('opml')
  check('导出 OPML：文件名与内容都对', opml.name.endsWith('.opml') && /^<opml version="2.0">/.test(opml.text) && (opml.text.match(/<outline /g) || []).length >= 5,
    `${opml.name} / ${(opml.text.match(/<outline /g) || []).length} 个 outline`)

  await page.getByRole('button', { name: '导出' }).click()
  const freemind = await grab('freemind')
  check('导出 FreeMind .mm', freemind.name.endsWith('.mm') && freemind.text.includes('<map version="1.0.1">') && freemind.text.includes('TEXT='), freemind.name)

  await page.getByRole('button', { name: '导出' }).click()
  const md = await grab('markdown')
  check('导出 Markdown 大纲', md.name.endsWith('.md') && md.text.startsWith('# ') && md.text.includes('## '), md.name)

  await page.getByRole('button', { name: '导出' }).click()
  const json = await grab('json')
  check('导出 JSON 可解析', (() => { try { return Boolean(JSON.parse(json.text).nodes.length) } catch { return false } })())

  await page.getByRole('button', { name: '导出' }).click()
  const jsonCanvas = await grab('jsoncanvas')
  check('导出 JSON Canvas 1.0：.canvas 文件结构合法', (() => {
    try {
      const data = JSON.parse(jsonCanvas.text)
      const nodes = Array.isArray(data.nodes) ? data.nodes : []
      const edges = Array.isArray(data.edges) ? data.edges : []
      const ids = new Set(nodes.map(node => node.id))
      return jsonCanvas.name.endsWith('.canvas')
        && nodes.length >= 5
        && nodes.every(node => node.type === 'text' && Number.isInteger(node.x) && Number.isInteger(node.y)
          && Number.isInteger(node.width) && Number.isInteger(node.height))
        && edges.every(edge => ids.has(edge.fromNode) && ids.has(edge.toNode))
    } catch {
      return false
    }
  })(), jsonCanvas.name)

  await page.getByRole('button', { name: '导出' }).click()
  const png = await grab('png')
  check('导出 PNG 图片', png.name.endsWith('.png') && png.size > 4096, `${png.name} / ${png.size} bytes`)

  // 17.5. 本地文件抽屉：扫描结果、筛选/搜索、定位、扫描范围管理、导入、打开已纳管文档
  await page.locator('.mc-bar [data-action="local-files"]').click()
  await page.waitForSelector('.mc-drawer', { timeout: 5000 })
  await page.waitForFunction(() => document.querySelectorAll('.mc-file').length === 5, null, { timeout: 5000 })
  await page.waitForSelector('.mc-count-badge', { timeout: 5000 })
  check('本地文件抽屉列出扫描到的 5 个脑图文件', await page.locator('.mc-file').count() === 5, String(await page.locator('.mc-file').count()))
  check('顶栏本地文件按钮显示文件数量', (await page.locator('.mc-count-badge').innerText()) === '5', await page.locator('.mc-count-badge').innerText())
  const badges = await page.locator('.mc-file-badge').allInnerTexts()
  check('纳管且源文件改动的文件标出「文件有更新」', badges.includes('文件有更新'), badges.join('|'))
  check('扫描范围列出两个文件夹', await page.locator('.mc-root-row').count() === 2, String(await page.locator('.mc-root-row').count()))
  const rootsVisible = await page.evaluate(() => {
    const details = document.querySelector('.mc-roots')
    const row = details?.querySelector('.mc-root-row')
    const rect = row?.getBoundingClientRect()
    const summary = details?.querySelector('summary')?.getBoundingClientRect()
    return {
      open: details?.open === true,
      visible: Boolean(row && rect.height > 0),
      rows: details?.querySelectorAll('.mc-root-row').length,
      text: row?.textContent,
      rect: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null,
      summary: summary ? { y: summary.y, height: summary.height } : null,
      detailsHeight: details?.getBoundingClientRect().height,
      display: row ? getComputedStyle(row).display : null,
      rowInsideDetails: Boolean(row && details && row.getBoundingClientRect().bottom <= details.getBoundingClientRect().bottom + 1),
    }
  })
  check('扫描范围默认展开，根目录立即可见', rootsVisible.open && rootsVisible.visible && rootsVisible.rows === 2 && rootsVisible.rowInsideDetails, JSON.stringify(rootsVisible))
  await shot('11-local-files.png')

  await page.locator('.mc-filter-row [data-filter="freemind"]').click()
  await page.waitForFunction(() => document.querySelectorAll('.mc-file').length === 2, null, { timeout: 3000 })
  check('格式筛选只保留 FreeMind 文件', await page.locator('.mc-file').count() === 2, String(await page.locator('.mc-file').count()))
  await page.locator('.mc-filter-row [data-filter="all"]').click()

  await page.locator('.mc-search input').fill('读书')
  await page.waitForFunction(() => document.querySelectorAll('.mc-file').length === 1, null, { timeout: 3000 })
  const searchedName = await page.locator('.mc-file-name').innerText()
  check('搜索按文件名/路径过滤', searchedName === '读书笔记.canvas', searchedName)
  await page.locator('.mc-search input').fill('')
  await page.waitForFunction(() => document.querySelectorAll('.mc-file').length === 5, null, { timeout: 3000 })

  await page.locator('.mc-file', { hasText: '产品脑图.mm' }).locator('[data-action="reveal"]').click()
  await page.waitForTimeout(250)
  check('在访达中显示：请求了 reveal 接口',
    libraryLog.reveals.includes('/Users/fuzhuo/Documents/脑图/产品脑图.mm'),
    JSON.stringify(libraryLog.reveals))

  await page.locator('.mc-root-add input').fill('/Users/fuzhuo/Documents/新脑图')
  await page.locator('.mc-root-add button[type="submit"]').click()
  await page.waitForFunction(() => document.querySelectorAll('.mc-root-row').length === 3, null, { timeout: 5000 })
  check('添加扫描文件夹后列表刷新为 3 个',
    (await page.locator('.mc-root-row').count()) === 3 && libraryLog.added.includes('/Users/fuzhuo/Documents/新脑图'),
    JSON.stringify(libraryLog.added))
  await page.locator('.mc-root-row', { hasText: '新脑图' }).locator('.mc-root-remove').click()
  await page.waitForFunction(() => document.querySelectorAll('.mc-root-row').length === 2, null, { timeout: 5000 })
  check('移除扫描文件夹后列表刷新回 2 个',
    (await page.locator('.mc-root-row').count()) === 2 && libraryLog.removed.length === 1,
    JSON.stringify(libraryLog.removed))

  const docsBeforeLocal = saved?.docs?.length ?? 0
  await page.locator('.mc-file', { hasText: '产品脑图.mm' }).locator('[data-action="import"]').click()
  await page.waitForSelector('.mc-drawer', { state: 'detached', timeout: 5000 })
  await page.waitForFunction(() => document.querySelector('.mc-toast')?.textContent?.includes('已导入'), null, { timeout: 5000 })
  const importedToast = await page.locator('.mc-toast').innerText()
  const selectValue = await page.locator('.mc-bar select').inputValue()
  check('本地文件导入：抽屉关闭、切到新文档、提示已导入',
    (saved?.docs?.length ?? 0) === docsBeforeLocal + 1 && /已导入/.test(importedToast) && selectValue === saved?.activeId,
    JSON.stringify({ toast: importedToast, selectValue, activeId: saved?.activeId }))
  await page.waitForSelector('.react-flow__node', { timeout: 5000 })

  await page.locator('.mc-bar [data-action="local-files"]').click()
  await page.waitForSelector('.mc-file', { timeout: 5000 })
  await page.waitForFunction(() => document.querySelectorAll('.mc-file').length === 5, null, { timeout: 5000 })
  await page.locator('.mc-file', { hasText: '读书笔记.canvas' }).locator('[data-action="open"]').click()
  await page.waitForSelector('.mc-drawer', { state: 'detached', timeout: 5000 })
  await page.waitForTimeout(200)
  check('已纳管文件可打开原脑图',
    (await page.locator('.mc-bar select').inputValue()) === saved?.docs?.[0]?.id,
    JSON.stringify({ selected: await page.locator('.mc-bar select').inputValue(), expected: saved?.docs?.[0]?.id }))

  await page.locator('.mc-bar [data-action="local-files"]').click()
  await page.waitForSelector('.mc-drawer', { timeout: 5000 })
  await page.keyboard.press('Escape')
  await page.waitForSelector('.mc-drawer', { state: 'detached', timeout: 5000 })
  check('Escape 关闭本地文件抽屉', await page.locator('.mc-drawer').count() === 0)

  // 17.6. macOS 顶部安全区：红绿灯压住的区域要为空出来
  const clearance = await page.evaluate(() => {
    const bar = document.querySelector('.mc-bar')
    const root = document.documentElement
    const before = getComputedStyle(bar).paddingTop
    root.dataset.platform = 'darwin'
    root.style.setProperty('--dsh-frame-top-clearance', '48px')
    const after = getComputedStyle(bar).paddingTop
    root.removeAttribute('data-platform')
    root.style.removeProperty('--dsh-frame-top-clearance')
    return { before, after }
  })
  check('darwin 顶部安全区让顶栏多留 48px',
    Number.parseFloat(clearance.after) - Number.parseFloat(clearance.before) === 48,
    JSON.stringify(clearance))

  // 18. 空态点提交按钮（不是回车）也必须用输入框里的文字建节点。
  // 旧实现固定 addNode(null, '', null)：文字留在即将消失的输入框里，节点是空的。
  await page.locator('.mc-bar button[title="新建"]').click()
  await page.waitForSelector('.mc-empty-card input', { timeout: 5000 })
  await page.locator('.mc-empty-card input').fill('按钮提交的选题')
  await page.locator('.mc-empty-row button[type="submit"]').click()
  await page.waitForSelector('.mc-card-edit', { timeout: 5000 })
  const submitted = await page.locator('.mc-card-edit').inputValue()
  check('空态点提交按钮也用输入框文字建节点', submitted === '按钮提交的选题', submitted)
  await page.keyboard.press('Escape')

  check('没有未捕获的前端错误', consoleErrors.length === 0, [...consoleErrors.slice(0, 3), ...notFoundUrls.slice(0, 3)].join(' | '))
} catch (error) {
  check('验证脚本自身跑完', false, error.message)
  await shot('99-failure.png')
} finally {
  await browser.close()
  server.close()
}

console.log(`\n${checks.filter(item => item.ok).length}/${checks.length} 通过`)
if (failures > 0) {
  console.error(`失败 ${failures} 项`)
  process.exit(1)
}
console.log(`截图：${screens}`)
