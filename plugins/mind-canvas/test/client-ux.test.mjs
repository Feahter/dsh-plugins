// 客户端行为回归（源码级）：这两处都曾造成用户输入/数据静默丢失，
// 但渲染路径需要 React Flow + 浏览器，交给 dev/verify.mjs 做真实点击验证；
// 这里锁住「表单提交必须读输入框」「首屏必须恢复本地快照」两个实现点。
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const source = await readFile(new URL('../client-src/app.jsx', import.meta.url), 'utf8')
const entry = await readFile(new URL('../client-src/index.jsx', import.meta.url), 'utf8')
const panel = await readFile(new URL('../client-src/panel.jsx', import.meta.url), 'utf8')
const style = await readFile(new URL('../client-src/style.js', import.meta.url), 'utf8')

test('空态表单提交读输入框文字，而不是固定建一颗空节点', () => {
  assert.match(
    source,
    /const submitEmpty = React\.useCallback\(event => \{[\s\S]*?emptyInputRef\.current[\s\S]*?addNode\(null, value, null\)/,
    '提交按钮应把输入框内容交给 addNode',
  )
  assert.match(source, /onSubmit: submitEmpty/, '空态表单应绑定 submitEmpty')
})

test('首屏选状态时优先恢复浏览器里的未同步快照', () => {
  assert.match(
    source,
    /pickInitialState\(payload\?\.state \?\? payload, readLocalSnapshot\(\)\)/,
    'GET /state 成功后要与本地快照一起判定',
  )
  assert.match(source, /if \(picked\.recovered\) notify\(t\('localRecovered'\)/, '恢复后要告知用户并回写宿主')
})

// 启动成本回归：首屏入口只注册侧栏/主面板，重画布实现必须留在动态 chunk 里，
// 由首次打开面板时 require.async 加载。若有人把画布 import 回入口，这条会挂。
test('首屏入口不静态引入画布本体，面板走 require.async 懒加载', () => {
  assert.doesNotMatch(entry, /from '\.\/app\.jsx'/, '入口不应再静态 import 画布实现')
  assert.match(entry, /__DSH_REQUIRE__\.async\('\.\/client\.panel\.js'\)/, '入口应通过 require.async 加载面板 chunk')
  assert.match(entry, /ctx\.slots\.register\(\{[\s\S]*?name: 'sidebar\.panellist'/, '侧栏入口仍要在首屏注册')
  assert.match(entry, /name: 'main',[\s\S]*?key: PANEL_KEY/, '主面板 key 仍要首屏注册')
})


test('返回对话：优先 ctx.get，另有 ctx.layout / reflect 两层兜底并显式报错', () => {
  assert.match(entry, /ctx\.get\('layout'\)/, '首选 Cordis 的 ctx.get')
  assert.match(entry, /const layout = ctx\.layout/, 'get 被吞时退回 ctx.layout')
  assert.match(entry, /ctx\.reflect\?\.get\?\.\('layout'\)/, '再退到 reflect.get')
  assert.match(entry, /layout\.selectPanel\(null\)/, '选中主面板 null 才是回到对话')
  assert.match(entry, /没有找到 layout 服务/, '找不到服务时不能静默无反应')
  assert.doesNotMatch(entry, /export const inject = \[[^\]]*'layout'/, '不能硬依赖 layout 注入，否则被裁掉组合时整个入口不加载')
})

test('本地文件库：扫描/导入/定位/根目录管理都走宿主 API', () => {
  assert.match(source, /api\.listFiles\(\)/, '打开抽屉/启动后要扫描')
  assert.match(source, /api\.importLocalFile\(entry\.path\)/, '导入本地文件')
  assert.match(source, /api\.revealLocalFile\(entry\.path\)/, '在访达/文件管理器定位')
  assert.match(source, /api\.addRoot\(value\)/, '添加扫描文件夹')
  assert.match(source, /api\.removeRoot\(root\.id\)/, '移除扫描文件夹')
  assert.match(source, /function LocalFilesDrawer\(props\)/, '抽屉组件要在源码里')
  assert.match(source, /'data-action': 'local-files'/, '顶栏要有入口按钮')
  assert.match(source, /'data-action': 'reveal'/, '文件行要有定位按钮')
  assert.match(source, /'data-action': 'import'/, '文件行要有导入按钮')
  assert.match(source, /localScannedRef\.current = true/, '自动扫描只触发一次')
  assert.match(source, /if \(dirtyRef\.current\) throw new Error\(t\('localSaveBlocked'\)\)/, '导入前必须先保存当前编辑')
})

test('样式：macOS 顶部安全区与抽屉样式都在，窄屏不覆盖顶部 padding', () => {
  assert.match(style, /html\[data-platform='darwin'\] \.mc-bar\{[\s\S]*?padding-top: calc\(10px \+ var\(--dsh-frame-top-clearance, 0px\)\)/, 'darwin 顶栏要避开红绿灯')
  assert.match(style, /\.mc-drawer-wrap\{/, '抽屉遮罩样式')
  assert.match(style, /\.mc-drawer\{/, '抽屉样式')
  assert.match(style, /\.mc-drawer-toolbar\{/, '搜索/重扫工具条样式')
  assert.match(style, /\.mc-file-actions\{/, '文件行操作样式')
  // 窄屏规则只调左右和底部，不能再写 padding 简写把顶部安全区冲掉。
  const narrow = style.slice(style.indexOf('@container (max-width: 620px)'))
  assert.match(narrow, /\.mc-bar\{ padding-left: 10px; padding-right: 10px; padding-bottom: 8px; gap: 6px; \}/)
  assert.doesNotMatch(narrow.slice(0, 300), /\.mc-bar\{ padding:/)
})

test('面板 chunk 导出 Panel，并带画布样式与语音桥', () => {
  assert.match(panel, /export function Panel/, 'chunk 要导出 Panel')
  assert.match(panel, /injectStylesOnce\(document\)/, '样式应在面板打开时才注入')
  assert.match(panel, /export function startVoice/, '语音桥应随面板加载')
})
