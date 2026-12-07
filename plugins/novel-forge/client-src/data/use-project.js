import React from 'react'
import {
  continueChapter as continueChapterRequest, exportProject as exportProjectRequest,
  getArtifact, getProject, openBook as openBookRequest, putArtifact,
} from '../api.js'
import { useRun } from './use-run.js'

export function isArtifactMissingError(error) {
  return error?.code === 'ARTIFACT_MISSING' || /没有这个产物/.test(error?.message ?? '')
}

export function useProject(projectId, artifactKey) {
  const [project, setProject] = React.useState(null)
  const [bookPath, setBookPath] = React.useState('')
  const [bookReady, setBookReady] = React.useState(false)
  const [opening, setOpening] = React.useState(false)
  const [artifacts, setArtifacts] = React.useState({})
  const [brief, setBrief] = React.useState(null)
  const [outline, setOutline] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [loadError, setLoadError] = React.useState('')

  const [artifact, setArtifact] = React.useState(null)
  const [artifactLoading, setArtifactLoading] = React.useState(false)
  const [artifactError, setArtifactError] = React.useState('')
  const [artifactVersion, setArtifactVersion] = React.useState(0)

  const readArtifact = React.useCallback(key => getArtifact(projectId, key), [projectId])
  const writeArtifact = React.useCallback(artifact => putArtifact(projectId, artifact), [projectId])
  const continueChapter = React.useCallback(chapterId => continueChapterRequest(projectId, chapterId), [projectId])
  const exportProject = format => exportProjectRequest(projectId, format)
  const refreshArtifact = () => setArtifactVersion(value => value + 1)

  // 打开书稿目录：路径由服务端按项目 id 推导。
  const openBook = async () => {
    setOpening(true)
    try {
      await openBookRequest(projectId)
    } finally {
      setOpening(false)
    }
  }

  const reload = React.useCallback(async () => {
    const data = await getProject(projectId)
    setProject(data.project)
    setBookPath(data.bookPath ?? '')
    setBookReady(data.bookReady === true)
    // GET /projects/:id 返回 { project, run, runs }，产物清单在 project.artifacts 里。
    const artifactMap = data.project?.artifacts ?? data.artifacts ?? {}
    setArtifacts(artifactMap)
    const keys = Object.keys(artifactMap)
    const readOptionalArtifact = key => readArtifact(key).catch(error => {
      if (isArtifactMissingError(error)) return null
      throw error
    })
    const [briefArtifact, outlineArtifact] = await Promise.all([
      keys.includes('brief') ? readOptionalArtifact('brief') : null,
      keys.includes('outline') ? readOptionalArtifact('outline') : null,
    ])
    setBrief(briefArtifact?.content ?? null)
    setOutline(outlineArtifact?.content ?? null)
    return data
  }, [projectId, readArtifact])

  const onSettled = React.useCallback(() => {
    setArtifactVersion(value => value + 1)
    reload().catch(error => setLoadError(error.message))
  }, [reload])
  const runData = useRun(projectId, onSettled)
  const { load } = runData

  // 首屏：项目 + 当前运行
  React.useEffect(() => {
    let alive = true
    setLoading(true)
    setLoadError('')
    reload()
      .then(() => alive && load(() => alive))
      .then(current => {
        // 挂载时 run 已经结束：再刷项目，保证产物与统计已经落盘。
        if (alive && current && current.status !== 'running') return reload()
      })
      .catch(error => { if (alive) setLoadError(error.message) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [reload, load])

  // 阶段产物
  React.useEffect(() => {
    if (!artifactKey) { setArtifact(null); setArtifactError(''); return undefined }
    if (!artifacts[artifactKey]) {
      // 项目里没有这个产物：就是空态，不发请求也不报红。
      setArtifact(null)
      setArtifactError('')
      setArtifactLoading(false)
      return undefined
    }
    let alive = true
    setArtifactLoading(true)
    setArtifactError('')
    readArtifact(artifactKey)
      .then(payload => { if (alive) setArtifact(payload ?? null) })
      .catch(error => {
        if (!alive) return
        setArtifact(null)
        // 产物还没生成（ARTIFACT_MISSING）是正常空态，不是错误；
        // 否则跑完一轮后点任意未到的阶段都会看到红条。
        if (isArtifactMissingError(error)) setArtifactError('')
        else setArtifactError(error.message)
      })
      .finally(() => { if (alive) setArtifactLoading(false) })
    return () => { alive = false }
  }, [readArtifact, artifactKey, artifactVersion, artifacts])

  const retry = () => {
    setLoading(true)
    reload().catch(error => setLoadError(error.message)).finally(() => setLoading(false))
  }

  return {
    project, artifacts, brief, outline, loading, error: loadError, reload, retry,
    readArtifact, writeArtifact, continueChapter, openBook, exportProject,
    bookPath, bookReady, opening, artifact, artifactLoading, artifactError, refreshArtifact, runData,
  }
}
