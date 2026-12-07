import React from 'react'

const KEY_OF = { beats: 'beats', draft: 'draft', review: 'review', summary: 'summary' }

export function countChars(text) {
  return (text ?? '').replace(/\s/g, '').length
}

export function useChapter({ chapterId, initialTab, project, notify, registerFlush, readArtifact, writeArtifact, continueChapter }) {
  const [tab, setTab] = React.useState(initialTab)
  const [loaded, setLoaded] = React.useState({})
  const [loading, setLoading] = React.useState(true)
  const [draft, setDraft] = React.useState('')
  const [original, setOriginal] = React.useState('')
  const [editing, setEditing] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [continuing, setContinuing] = React.useState(false)
  const [loadError, setLoadError] = React.useState('')

  React.useEffect(() => {
    let alive = true
    setLoading(true)
    setLoadError('')
    const requests = Object.keys(KEY_OF).map(id => {
      const key = `${KEY_OF[id]}/${chapterId}`
      return readArtifact(key)
        .then(payload => [id, payload?.content ?? null])
        .catch(error => {
          // 产物还没生成（ARTIFACT_MISSING）是正常空态，不是错误。
          // 其它失败（宿主断了、响应不是 JSON）不能也变成「这一章还没写」，否则用户
          // 看到的是空态、点「继续炼」也没用——真实原因必须浮上来。
          const missing = error?.code === 'ARTIFACT_MISSING' || /没有这个产物/.test(error?.message ?? '')
          if (alive && !missing) setLoadError(error?.message || '取这一章失败')
          return [id, null]
        })
    })
    Promise.all(requests).then(entries => {
      if (!alive) return
      const next = Object.fromEntries(entries)
      setLoaded(next)
      const text = typeof next.draft === 'string' ? next.draft : ''
      setDraft(text)
      setOriginal(text)
    }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [readArtifact, chapterId])

  React.useEffect(() => { setTab(initialTab) }, [initialTab, chapterId])

  const dirty = draft !== original

  // 离开章节页前由工作台调用：把最新草稿写回，避免未保存内容静默丢失。
  // 用 ref 保存最新编辑态，注册一次即可，不用因每次输入重注册。
  const flushStateRef = React.useRef(null)
  flushStateRef.current = { draft, original, chapterId }

  React.useEffect(() => {
    if (!registerFlush) return undefined
    const flush = async () => {
      const state = flushStateRef.current
      if (!state || state.draft === state.original) return false
      await writeArtifact({ key: `draft/${state.chapterId}`, kind: 'md', content: state.draft })
      setOriginal(state.draft)
      setLoaded(previous => ({ ...previous, draft: state.draft }))
      return true
    }
    return registerFlush(flush)
  }, [registerFlush, writeArtifact])

  const save = async () => {
    setSaving(true)
    try {
      await writeArtifact({ key: `draft/${chapterId}`, kind: 'md', content: draft })
      setOriginal(draft)
      setLoaded(previous => ({ ...previous, draft }))
      setEditing(false)
      notify('草稿已保存', 'ok')
    } catch (error) {
      notify(error.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  // 一键续写：接着本章已有正文的断点往下写，不是重写整章、也不是写下一章。
  // 目标字数 = wordsPerChapter − 已有字数；正文够了就没必要再点。
  const targetWords = Number(project?.params?.wordsPerChapter) || 3000
  const hasDraft = countChars(original) > 0 || countChars(draft) > 0
  const continueTitle = !hasDraft
    ? '这一章还没有正文：先跑一次草稿，再续写'
    : dirty
      ? '有未保存的修改：先保存草稿再续写'
      : continuing
        ? '正在接着写…'
        : `从已有正文的断点接着写，目标约 ${targetWords} 字`

  const continueWriting = async () => {
    if (!hasDraft || continuing || dirty) return
    setContinuing(true)
    notify('正在接着写这一章…', 'info')
    try {
      const result = await continueChapter(chapterId)
      const payload = await readArtifact(`draft/${chapterId}`)
      const text = typeof payload?.content === 'string' ? payload.content : draft
      setDraft(text)
      setOriginal(text)
      setLoaded(previous => ({ ...previous, draft: text }))
      setEditing(false)
      setTab('draft')
      if (!result || result.afterChars === result.beforeChars) {
        notify('这一章已经达到目标字数，没有再续写', 'info')
      } else if (result.truncated) {
        notify(`已续写到 ${countChars(text)} 字，仍撞输出上限；写出的部分已保存，可再点一次`, 'ok')
      } else {
        notify(`已续写到 ${countChars(text)} 字`, 'ok')
      }
    } catch (error) {
      notify(error.message, 'error')
    } finally {
      setContinuing(false)
    }
  }

  return { tab, setTab, loaded, loading, loadError, draft, setDraft, original, editing, setEditing,
    saving, save, continuing, continueWriting, continueTitle, hasDraft, dirty }
}
