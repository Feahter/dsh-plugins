import React from 'react'
import { deleteProject, listProjects, startRun } from '../api.js'
import { resumeStage } from './use-run.js'

export function useShelf(onOpen, notify) {
  const [projects, setProjects] = React.useState([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState('')
  const [busyId, setBusyId] = React.useState(null)

  const load = React.useCallback(async () => {
    setError('')
    const payload = await listProjects()
    // api 层已经取过 projects 字段；两种形状都接住。
    setProjects(Array.isArray(payload) ? payload : payload?.projects ?? [])
  }, [])

  React.useEffect(() => {
    let alive = true
    setLoading(true)
    load()
      .catch(cause => { if (alive) setError(cause.message) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [load])

  const retry = () => {
    setLoading(true)
    load().catch(cause => setError(cause.message)).finally(() => setLoading(false))
  }

  const onContinue = async project => {
    if (project.activeRunId) {
      onOpen(project.id)
      return
    }
    setBusyId(project.id)
    try {
      await startRun(project.id, {
        from: resumeStage(project.raw ?? project),
        autoApprove: !project.raw?.params?.reviewGate,
        window: 10,
      })
      notify(`《${project.title}》已开炉`, 'ok')
    } catch (cause) {
      notify(cause.message, 'error')
    } finally {
      setBusyId(null)
    }
    onOpen(project.id)
  }

  const onDelete = async project => {
    try {
      await deleteProject(project.id)
      setProjects(list => list.filter(item => item.id !== project.id))
      notify(`《${project.title}》已删除`, 'ok')
    } catch (cause) {
      notify(cause.message, 'error')
      throw cause
    }
  }

  return { projects, loading, error, busyId, onContinue, onDelete, retry }
}
