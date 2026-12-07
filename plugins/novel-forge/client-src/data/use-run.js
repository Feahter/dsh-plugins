import React from 'react'
import { cancelRun, continueReview, getRun, startRun } from '../api.js'
import { STAGES } from '../strings.js'

const EVENT_LIMIT = 400
/** 合并增量事件：按 seq 去重，旧事件不丢；没有新事件时返回原数组（引用不变）。 */
function mergeEvents(prev, incoming) {
  if (!incoming?.length) return prev
  const seen = new Set(prev.map(event => event.seq))
  const next = prev.slice()
  let added = 0
  for (const event of incoming) {
    if (event.seq != null && seen.has(event.seq)) continue
    if (event.seq != null) seen.add(event.seq)
    next.push(event)
    added += 1
  }
  if (!added) return prev
  next.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0))
  return next.length > EVENT_LIMIT ? next.slice(-EVENT_LIMIT) : next
}

/** 续跑起点：审稿门优先，否则第一个没完成的阶段。 */
export function resumeStage(project) {
  const gate = project?.pendingReview?.nextStages?.[0]
  if (gate) return gate
  const pending = STAGES.find(stage => (project?.stages?.[stage.id]?.status ?? 'idle') !== 'done')
  return pending?.id ?? 'premise'
}

export function useRun(projectId, onSettled) {
  const [run, setRun] = React.useState(null)
  const [events, setEvents] = React.useState([])
  const [runError, setRunError] = React.useState('')
  const [starting, setStarting] = React.useState(false)
  const [cancelling, setCancelling] = React.useState(false)
  // 取消后服务端还在给当前 item 收尾，轮询要延续到 run 真正落终态。
  const [settling, setSettling] = React.useState(false)
  const seqRef = React.useRef(0)
  // run 落终态会重建轮询 effect；收尾全量拉取不能跟着 effect 的 alive 一起作废，
  // 用组件级标记判断，否则最后一次 run-end 事件会被误丢。
  const mountedRef = React.useRef(true)
  React.useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])
  const generation = React.useRef(0)

  const refreshRun = React.useCallback(next => {
    if (!next) return
    seqRef.current = next.events?.length ? Math.max(...next.events.map(event => event.seq ?? 0)) : 0
    setRun(next)
    setEvents(next.events ?? [])
  }, [])

  const load = React.useCallback(async isCurrent => {
    const { run: current } = (await getRun(projectId, 0)) ?? {}
    if (!isCurrent()) return null
    refreshRun(current)
    return current
  }, [projectId, refreshRun])

  // 轮询：运行中每 1200ms 增量拉；取消后继续拉到收尾完成，然后刷新项目。
  React.useEffect(() => {
    const active = run?.status === 'running' || settling
    if (!active) return undefined
    let alive = true
    let inFlight = false
    const currentGeneration = generation.current
    const timer = setInterval(() => {
      if (inFlight) return
      inFlight = true
      getRun(projectId, seqRef.current)
        .then(payload => {
          if (!alive || currentGeneration !== generation.current) return
          const next = payload?.run
          if (!next) return
          setRun(next)
          setRunError('')
          if (next.events?.length) {
            seqRef.current = Math.max(seqRef.current, ...next.events.map(event => event.seq ?? 0))
            setEvents(previous => mergeEvents(previous, next.events))
          }
          if (next.status !== 'running') {
            setSettling(false)
            // 收尾补一次全量拉取：run-end 常在最后一次增量之后才落盘，
            // 只靠增量轮询会漏掉它，抽屉停在「已完成」。
            getRun(projectId, 0)
              .then(payload => {
                if (!mountedRef.current || currentGeneration !== generation.current || payload?.run?.id !== next.id) return
                setRun(payload.run)
                setEvents(payload.run.events ?? [])
                seqRef.current = payload.run.events?.length
                  ? Math.max(...payload.run.events.map(event => event.seq ?? 0))
                  : seqRef.current
              })
              .catch(() => {})
            onSettled()
            if (next.status === 'error') setRunError(next.error?.message ?? '运行中断')
          }
        })
        .catch(error => { if (alive) setRunError(error.message) })
        .finally(() => { inFlight = false })
    }, 1200)
    return () => { alive = false; clearInterval(timer) }
  }, [projectId, run?.id, run?.status, settling, onSettled])

  const start = async options => {
    setStarting(true)
    setRunError('')
    setSettling(false)
    try {
      const created = await startRun(projectId, { window: 10, ...options })
      generation.current += 1
      refreshRun(created)
    } catch (error) {
      setRunError(error.message)
      throw error
    } finally {
      setStarting(false)
    }
  }

  const resume = project => start({ from: resumeStage(project), autoApprove: !project?.params?.reviewGate })

  const approveReview = async options => {
    setRunError('')
    try {
      const created = await continueReview(projectId, options)
      generation.current += 1
      refreshRun(created)
    } catch (error) {
      // 放行失败也要能被主区的常驻错误条看到，不能只闪一条 toast。
      setRunError(error.message)
      throw error
    }
  }

  const cancel = async () => {
    setCancelling(true)
    try {
      const cancelled = await cancelRun(projectId)
      if (cancelled) setRun(cancelled)
      setSettling(true)
    } finally {
      setCancelling(false)
    }
  }

  return { run, events, starting, cancelling, settling, error: runError, start, cancel, resume, load, approveReview }
}
