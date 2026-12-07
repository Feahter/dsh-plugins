import React from 'react'
import { getToolState, getVersion, setToolState } from '../api.js'
import { zh } from '../strings.js'

export function useVersion() {
  const [version, setVersion] = React.useState(null)
  React.useEffect(() => {
    let alive = true
    getVersion().then(data => { if (alive) setVersion(data) }).catch(() => {})
    return () => { alive = false }
  }, [])
  return version
}

export function useTools(notify) {
  // 对话工具开关：宿主存的是 { active, latest }。开关只反映「最近一次对话」在不在名单里，
  // 不看全局面——否则在 A 对话点开、切到 B，按钮会显示「开」而 B 其实没有工具。
  const [tools, setTools] = React.useState(null)
  const [toolsBusy, setToolsBusy] = React.useState(false)
  const [toolsError, setToolsError] = React.useState('')
  const activeTools = tools && Array.isArray(tools.active) ? tools.active : []
  const latestConversation = tools && typeof tools.latest === 'string' ? tools.latest : ''
  const toolsOn = Boolean(latestConversation && activeTools.includes(latestConversation))

  React.useEffect(() => {
    let alive = true
    getToolState()
      .then(next => { if (alive) setTools(next) })
      .catch(() => {
        // 拉不到初始状态就静默按「关」显示，不打扰用户。
        if (alive) setTools(null)
      })
    return () => { alive = false }
  }, [])

  const toggleTools = React.useCallback(async () => {
    if (toolsBusy) return
    setToolsBusy(true)
    try {
      // 关的时候只关「最近一次对话」，不再清空所有会话；开的时候宿主自己认最近的活跃对话。
      const next = toolsOn
        ? await setToolState({ enabled: false, conversationId: latestConversation })
        : await setToolState({ enabled: true })
      setTools(next)
      setToolsError('')
      notify(toolsOn ? zh.toolsClosed : zh.toolsOpened)
    } catch (error) {
      const message = error?.code === 'NO_SESSION' ? zh.toolsNeedSession : (error?.message || '切换对话工具失败')
      setToolsError(message)
      notify(message, 'error')
    } finally {
      setToolsBusy(false)
    }
  }, [latestConversation, notify, toolsBusy, toolsOn])

  return { toolsOn, toolsBusy, toolsError, toggleTools }
}
