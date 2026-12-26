import React from 'react'
import { en, zh } from './strings.js'

const NS = 'mind-canvas'
const PANEL_KEY = 'mind-canvas'

let runtime = {
  t: key => key,
  lang: 'zh',
}

/** 由 apply 里绑定：返回对话（activePanelId = null）。 */
let exitPanel = () => {}
let pluginCtx = null
let stopVoice = null

/** 找布局服务：宿主 0.4 正常都能 ctx.get；再留两条兜底，避免某层代理吞掉 get。 */
function resolveLayout(ctx) {
  if (!ctx) return null
  try {
    const layout = typeof ctx.get === 'function' ? ctx.get('layout') : null
    if (layout && typeof layout.selectPanel === 'function') return layout
  } catch { /* 继续试下一条路 */ }
  try {
    const layout = ctx.layout
    if (layout && typeof layout.selectPanel === 'function') return layout
  } catch { /* 继续试下一条路 */ }
  try {
    const layout = ctx.reflect?.get?.('layout')
    if (layout && typeof layout.selectPanel === 'function') return layout
  } catch { /* 没有 reflect 也不致命 */ }
  return null
}

/**
 * 画布本体放在 package-local 动态 chunk 里，首次打开面板才下载/执行。
 * require.async 由宿主模块系统注入（build.mjs 的 __DSH_REQUIRE__ 定义）。
 */
let panelPromise
function loadPanel() {
  panelPromise ??= __DSH_REQUIRE__.async('./client.panel.js').catch(error => {
    panelPromise = null
    throw error
  })
  return panelPromise
}

function PanelIcon({ size = 16 }) {
  return React.createElement('svg', {
    width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
    'aria-hidden': true,
  },
  React.createElement('rect', { x: 1.5, y: 6, width: 4.2, height: 4.2, rx: 1.2 }),
  React.createElement('rect', { x: 10.3, y: 1.5, width: 4.2, height: 4.2, rx: 1.2 }),
  React.createElement('rect', { x: 10.3, y: 10.3, width: 4.2, height: 4.2, rx: 1.2 }),
  React.createElement('path', { d: 'M5.7 8h2.2a1 1 0 0 0 1-1V4.6' }),
  React.createElement('path', { d: 'M5.7 8h2.2a1 1 0 0 1 1 1v2.4' }),
  )
}

function Page() {
  const [Panel, setPanel] = React.useState(null)

  React.useEffect(() => {
    let alive = true
    loadPanel().then(module => {
      if (!alive) return
      stopVoice = module.startVoice(pluginCtx)
      setPanel(() => module.Panel)
    }).catch(error => {
      console.error('[mind-canvas] 面板加载失败：', error)
    })
    return () => {
      alive = false
      if (stopVoice) stopVoice()
      stopVoice = null
    }
  }, [])

  if (!Panel) {
    return React.createElement('div', {
      style: { padding: '24px', color: 'var(--dsw-alias-label-secondary, #666)' },
    }, '加载画布…')
  }
  return React.createElement(Panel, { t: runtime.t, lang: runtime.lang, onExit: exitPanel, ctx: runtime.ctx })
}

/**
 * 浏览器半片：注册侧栏入口和主页面。
 * 所有注册都放进 ctx.effect / ctx.slots.inject，HMR 重跑 apply 时才能干净地拆掉。
 */
export function apply(ctx) {
  runtime.ctx = ctx
  runtime.t = typeof ctx.locale?.bind === 'function' ? ctx.locale.bind(NS) : key => key
  runtime.lang = (() => {
    try {
      return ctx.locale?.getLocale?.()?.active ?? 'zh'
    } catch {
      return 'zh'
    }
  })()

  // 布局服务可能没注入（比如被裁掉的组合里），所以用 ctx.get 探测而不是硬依赖；
  // 返回对话自己再兜底两层，保证按钮不会静默失效。
  exitPanel = () => {
    const layout = resolveLayout(ctx)
    if (!layout) {
      console.error('[mind-canvas] 返回对话失败：没有找到 layout 服务')
      return false
    }
    try {
      layout.selectPanel(null)
      return true
    } catch (error) {
      console.error('[mind-canvas] 返回对话失败：', error)
      return false
    }
  }

  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'mind-canvas: dictionaries')

  pluginCtx = ctx
  ctx.effect(() => () => {
    runtime = { t: key => key, lang: 'zh' }
    exitPanel = () => {}
  }, 'mind-canvas: teardown')

  // 一个插件入口挂掉不该把整个页面带崩（宿主会整页报「Failed to load plugins」），
  // 所以两条注册各自兜底：失败就只是少一个入口，并把原因留在控制台。
  const guard = (label, register) => {
    try {
      register()
    } catch (error) {
      console.error(`[mind-canvas] ${label} 注册失败：`, error)
    }
  }

  guard('侧栏入口', () => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_KEY,
    order: 6,
    label: () => runtime.t('panelTitle'),
  }, PanelIcon)))

  guard('主页面', () => ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_KEY,
  }, Page)))
}

export const inject = ['slots', 'locale']
