import React from 'react'
import { Button, Field, Switch, Icon, formatNumber, formatTokens } from './bits.jsx'
import { POVS } from '../strings.js'
import { listTemplates, saveTemplate, updateTemplate, deleteTemplate, isBuiltin } from '../promptTemplates.js'
import { MAX_LAUNCH_PROMPT, normalizeLaunchPrompt, validateLaunchPrompt } from '../../src/recipes/novel/launch-prompt.js'
import { createProject, startRun, useEstimate } from '../data/create-project.js'
import { assist } from '../api.js'

const DEFAULT = {
  chapters: 100,
  wordsPerChapter: 3000,
  chaptersPerVolume: 30,
  contextBudget: 12000,
  pov: '第三人称限知',
  protagonistGender: 'auto',
  reviewGate: true,
}

const PLACEHOLDER = '邮差失踪了，她的最后一封信却每天准时送达。\n\n## 创作偏好\n- 类型：悬疑\n\n## 持续文风\n- 短句，少形容词'

function duration(minutes) {
  if (minutes < 60) return `${minutes} 分钟`
  const hours = minutes / 60
  return hours < 10 ? `${hours.toFixed(1).replace(/\.0$/, '')} 小时` : `${Math.round(hours)} 小时`
}

function NumberField({ label, hint, value, onChange, min, max, presets, suffix, presetLabel }) {
  return <Field label={label} hint={hint}>
    <div className="nf-actions nf-flex nf-items-center nf-gap-[10px] nf-mt-[8px] nf-create-wrap">
      <input className="nf-input" type="number" value={value} min={min} max={max} aria-label={label}
        onChange={event => onChange(Number(event.target.value))} style={{ flex: '0 0 108px' }} />
      {presets.map(preset => <Button key={preset} size="sm" variant="quiet"
        aria-pressed={value === preset} onClick={() => onChange(preset)}>
        {presetLabel ? presetLabel(preset) : `${preset}${suffix}`}
      </Button>)}
    </div>
  </Field>
}

function TemplateBar({ launchPrompt, selectedId, undo, busy, onLoad, onUndo, onSelected }) {
  const [templates, setTemplates] = React.useState([])
  const [error, setError] = React.useState('')
  const [openSave, setOpenSave] = React.useState(false)
  const [name, setName] = React.useState('')

  const refresh = () => {
    try {
      setTemplates(listTemplates())
      setError('')
      return true
    } catch (caught) {
      setError(caught.message)
      return false
    }
  }
  React.useEffect(() => { refresh() }, [])

  const selected = templates.find(item => item.id === selectedId) ?? null
  const duplicate = name.trim() && templates.some(item => item.id !== selected?.id && item.name === name.trim())

  function choose(id) {
    if (!id) {
      onSelected('')
      setOpenSave(false)
      return
    }
    const template = templates.find(item => item.id === id)
    if (!template) return
    onLoad(template)
    setOpenSave(false)
    setError('')
  }

  function showSave() {
    setName(selected ? (isBuiltin(selected.id) ? `${selected.name} 副本` : selected.name) : '')
    setOpenSave(true)
  }

  function persist(mode) {
    try {
      const entry = mode === 'update'
        ? updateTemplate(selected.id, name, launchPrompt)
        : saveTemplate(name, launchPrompt)
      onSelected(entry.id)
      setOpenSave(false)
      setError('')
      refresh()
    } catch (caught) {
      setError(caught.message)
    }
  }

  function remove() {
    if (!selected || !window.confirm(`删除模板「${selected.name}」？`)) return
    try {
      deleteTemplate(selected.id)
      onSelected('')
      setOpenSave(false)
      refresh()
    } catch (caught) {
      setError(caught.message)
    }
  }

  return <section className="nf-template-bar" aria-label="模板">
    <div className="nf-template-row nf-flex nf-items-center nf-gap-[8px] nf-flex-wrap nf-min-w-0">
      <label className="nf-label" htmlFor="nf-template-select">模板</label>
      <select id="nf-template-select" className="nf-select nf-template-select" aria-label="选择模板"
        value={selectedId} disabled={busy} onChange={event => choose(event.target.value)}>
        <option value="">当前正文（不套模板）</option>
        <optgroup label="内置">
          {templates.filter(item => isBuiltin(item.id)).map(item =>
            <option key={item.id} value={item.id}>{item.name}</option>)}
        </optgroup>
        <optgroup label="我的">
          {templates.filter(item => !isBuiltin(item.id)).map(item =>
            <option key={item.id} value={item.id}>{item.name}</option>)}
        </optgroup>
      </select>
      <Button size="sm" onClick={showSave} disabled={busy}>保存模板</Button>
      {undo && <div className="nf-template-undo" role="status">
        <span>已替换为「{undo.name}」</span>
        <Button size="sm" variant="quiet" disabled={busy} onClick={onUndo}>撤销替换</Button>
      </div>}
    </div>
    {openSave && <div className="nf-template-row nf-flex nf-items-center nf-gap-[8px] nf-flex-wrap nf-min-w-0 nf-template-save">
      <input className="nf-input" aria-label="模板名称" placeholder="模板名称" value={name} maxLength={40}
        disabled={busy} onChange={event => setName(event.target.value)} onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.preventDefault()
        }} />
      {selected && !isBuiltin(selected.id) ? <>
        <Button size="sm" disabled={busy} onClick={() => persist('update')}>更新模板</Button>
        <Button size="sm" variant="quiet" disabled={busy} onClick={() => persist('copy')}>另存副本</Button>
      </> : <Button size="sm" disabled={busy} onClick={() => persist('copy')}>
        {selected ? '另存副本' : '保存为模板'}
      </Button>}
      <Button size="sm" variant="quiet" disabled={busy} onClick={() => setOpenSave(false)}>取消</Button>
    </div>}
    {duplicate && <span role="status" className="nf-muted">已有同名模板，仍可保存。</span>}
    {error && <div role="alert" className="nf-error">{error}</div>}
    {selected && !isBuiltin(selected.id) && <details className="nf-template-manage">
      <summary>管理模板</summary>
      <Button size="sm" variant="quiet" disabled={busy} onClick={remove}>删除这个模板</Button>
    </details>}
  </section>
}

function Estimate({ params, reviewGate }) {
  const current = useEstimate(params)
  const estimate = current?.value
  const status = current?.error ? '估算暂不可用，请稍后重试或调整参数。' : '估算中…'

  return <aside className="nf-estimate nf-estimate-inline">
    <h3>这本大概要</h3>
    <div className="nf-est-row"><span>篇幅</span><b>{params.chapters} 章 · {formatNumber(params.wordsPerChapter * params.chapters)} 字</b></div>
    <div className="nf-est-row"><span>模型调用</span><b>{estimate ? `约 ${formatNumber(estimate.calls)} 次模型调用` : status}</b></div>
    <div className="nf-est-row"><span>token 量级</span><b>{estimate ? formatTokens(estimate.estTokensIn + estimate.estTokensOut) : status}</b></div>
    <div className="nf-est-row"><span>预计耗时</span><b>{estimate ? duration(estimate.calls * 2) : status}</b></div>
    <p className="nf-est-note">
      {estimate?.note || '调用数与 token 由服务端按当前参数估算，耗时按每次调用约 2 分钟粗估。'}
      {reviewGate && ' 审稿门打开后，中途停下的时间不算在内。'}
    </p>
  </aside>
}

export function CreateWizard({ onCreated, onCancel, notify }) {
  const [form, setForm] = React.useState(DEFAULT)
  const [title, setTitle] = React.useState('')
  const [launchPrompt, setLaunchPrompt] = React.useState('')
  const [showSettings, setShowSettings] = React.useState(false)
  const [selectedTemplateId, setSelectedTemplateId] = React.useState('')
  const [undoReplace, setUndoReplace] = React.useState(null)
  const [busy, setBusy] = React.useState(false)
  const [polishing, setPolishing] = React.useState(false)
  const [polishUndo, setPolishUndo] = React.useState(null)
  const [error, setError] = React.useState(null)
  const [issues, setIssues] = React.useState([])
  const editor = React.useRef(null)

  const estimateParams = React.useMemo(() => ({
    chapters: form.chapters || DEFAULT.chapters,
    wordsPerChapter: form.wordsPerChapter || DEFAULT.wordsPerChapter,
    chaptersPerVolume: form.chaptersPerVolume || DEFAULT.chaptersPerVolume,
    contextBudget: form.contextBudget || DEFAULT.contextBudget,
    autoReview: true,
  }), [form.chapters, form.wordsPerChapter, form.chaptersPerVolume, form.contextBudget])

  const set = key => value => setForm(previous => ({ ...previous, [key]: value }))

  function loadTemplate(template) {
    setUndoReplace({ text: launchPrompt, selectedId: selectedTemplateId, name: template.name })
    setLaunchPrompt(template.text)
    setSelectedTemplateId(template.id)
    setError(null)
    setIssues([])
  }

  function undo() {
    if (!undoReplace) return
    setLaunchPrompt(undoReplace.text)
    setSelectedTemplateId(undoReplace.selectedId)
    setUndoReplace(null)
    setError(null)
    setIssues([])
  }

  function editPrompt(value) {
    setLaunchPrompt(value)
    setError(null)
    setIssues([])
  }

  async function polishLaunch() {
    const started = launchPrompt
    setError(null)
    setIssues([])
    setPolishing(true)
    try {
      const result = normalizeLaunchPrompt(await assist({ task: 'polish-launch', text: started }))
      if (!result) {
        setError('润色没有返回内容，已保留原文')
        return
      }
      if (launchPrompt !== started) {
        setError('正文在润色期间被修改，结果没有应用')
        return
      }
      if (result.length > MAX_LAUNCH_PROMPT) {
        setError(`润色结果 ${result.length} 字符，超过 ${MAX_LAUNCH_PROMPT} 字上限，已保留原文`)
        return
      }
      setPolishUndo({ text: started })
      setLaunchPrompt(result)
      notify(`已润色（${started.length} → ${result.length} 字符），可撤销`, 'ok')
    } catch (caught) {
      setError(caught.message || '润色失败，请重试')
    } finally {
      setPolishing(false)
    }
  }

  function undoPolish() {
    if (!polishUndo) return
    setLaunchPrompt(polishUndo.text)
    setPolishUndo(null)
    setError(null)
    setIssues([])
  }

  function checkPaste(event) {
    const { selectionStart, selectionEnd } = event.currentTarget
    const pasted = event.clipboardData.getData('text').replace(/\r\n?/g, '\n')
    if (launchPrompt.length - (selectionEnd - selectionStart) + pasted.length > MAX_LAUNCH_PROMPT) {
      event.preventDefault()
      setError('开书 prompt 最多 2000 字符')
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const checked = validateLaunchPrompt(launchPrompt)
    if (!checked.ok) {
      setError(checked.message)
      setIssues([])
      editor.current?.focus()
      return
    }
    setBusy(true)
    setError(null)
    setIssues([])
    let project = null
    try {
      project = await createProject({
        title: title.trim() || undefined,
        recipeId: 'novel',
        params: {
          title: title.trim(),
          launchPrompt: normalizeLaunchPrompt(launchPrompt),
          chapters: estimateParams.chapters,
          wordsPerChapter: estimateParams.wordsPerChapter,
          chaptersPerVolume: estimateParams.chaptersPerVolume,
          contextBudget: estimateParams.contextBudget,
          pov: form.pov,
          protagonistGender: form.protagonistGender,
          autoReview: true,
          reviewGate: form.reviewGate,
          language: 'zh',
        },
      })
      await startRun(project.id, { from: 'premise', autoApprove: !form.reviewGate, window: 10 })
      notify(`《${project.title || '未命名'}》已开炉。`, 'ok')
      onCreated(project.id)
    } catch (caught) {
      if (project) {
        notify(`项目已创建，开炉失败：${caught.message || String(caught)}`, 'error')
        onCreated(project.id)
      } else {
        const readinessIssues = caught?.code === 'LAUNCH_NOT_READY' ? caught?.detail?.readiness?.issues : null
        if (Array.isArray(readinessIssues) && readinessIssues.length) {
          setIssues(readinessIssues)
          setError(null)
          notify(caught.message || '开书信息还不够', 'error')
        } else {
          setIssues([])
          setError(caught.message || String(caught))
          notify(caught.message || '检查失败，请重试', 'error')
        }
        setBusy(false)
      }
    }
  }

  const perVolume = estimateParams.chaptersPerVolume
  const effectivePerVolume = Math.max(perVolume, Math.ceil(form.chapters / 40))
  const volumes = Math.max(1, Math.ceil(form.chapters / effectivePerVolume))
  const volumeHint = `当前约 ${volumes} 卷${effectivePerVolume > perVolume ? '（已按 40 卷上限自动加厚）' : ''}`

  return <div className="nf-scroll">
    <form className="nf-create" onSubmit={submit} aria-busy={busy}>
      <div className="nf-create-head nf-mb-[24px]">
        <h1>新建长篇</h1>
        <p>写清人物、处境和开篇的变化。模板只是起点，不是开书门槛。</p>
      </div>
      <fieldset className="nf-create-fields" disabled={busy}>
        <TemplateBar launchPrompt={launchPrompt} selectedId={selectedTemplateId} undo={undoReplace}
          busy={busy || polishing} onLoad={loadTemplate} onUndo={undo} onSelected={setSelectedTemplateId} />
        <Field label="开书正文" hint={`${launchPrompt.length} / ${MAX_LAUNCH_PROMPT}`}>
          <div className="nf-actions nf-flex nf-items-center nf-gap-[8px]">
            <Button size="sm" aria-label="一键润色提示词" busy={polishing}
              disabled={busy || polishing || !launchPrompt.trim()} onClick={polishLaunch}>
              {React.createElement(Icon.pen, { width: 13, height: 13 })}
              {polishing ? '正在润色…' : '润色提示词'}
            </Button>
          </div>
          <textarea ref={editor} className="nf-textarea nf-textarea-launch" aria-label="开书 prompt"
            aria-describedby={error || issues.length ? 'nf-launch-error' : undefined} value={launchPrompt}
            placeholder={PLACEHOLDER} maxLength={MAX_LAUNCH_PROMPT} autoFocus onPaste={checkPaste}
            disabled={busy || polishing} onChange={event => editPrompt(event.target.value)} />
          {polishUndo && <div className="nf-flex nf-items-center nf-gap-[8px] nf-muted" role="status">
            <span>已润色，可撤销</span>
            <Button size="sm" variant="quiet" aria-label="撤销润色" disabled={busy || polishing}
              onClick={undoPolish}>撤销润色</Button>
          </div>}
        </Field>
        {error && <div id="nf-launch-error" role="alert" className="nf-error">{error}</div>}
        {issues.length > 0 && <div id="nf-launch-error" role="alert" className="nf-launch-issues">
          <b>还差这些信息</b>
          <ul>
            {issues.map((issue, index) => <li key={`${issue.rule}-${index}`}>
              <span>{issue.message}</span>
              <em>怎么改：{issue.suggestion}</em>
            </li>)}
          </ul>
          <p>按建议改正文后再检查；原文不会被自动覆盖。</p>
        </div>}
        <details className="nf-run-settings" open={showSettings}
          onToggle={event => setShowSettings(event.currentTarget.open)}>
          <summary>运行设置<span className="nf-summary-meta">{form.chapters} 章 · {form.wordsPerChapter} 字/章 · 审稿门{form.reviewGate ? '开' : '关'}</span></summary>
          <div className="nf-form nf-flex nf-flex-col nf-gap-[20px]">
            <Field label="书名" hint="可空，开书后仍可改">
              <input className="nf-input" aria-label="书名" value={title} maxLength={80} disabled={busy}
                onChange={event => setTitle(event.target.value)} />
            </Field>
            <div className="nf-row nf-grid nf-grid-cols-2 nf-gap-[14px] [@media(max-width:560px)]:nf-grid-cols-1">
              <NumberField label="章数" hint={`6–3000 章 · ${volumeHint}`} value={form.chapters}
                onChange={set('chapters')} min={6} max={3000} presets={[24, 100, 300, 600, 1000]}
                presetLabel={preset => preset === 24 ? '24 章 · 短篇试水' : `${preset} 章`} />
              <NumberField label="每章字数" hint="800–8000 字" value={form.wordsPerChapter}
                onChange={set('wordsPerChapter')} min={800} max={8000} presets={[2000, 3000, 4500, 6000]} suffix=" 字" />
            </div>
            {form.chapters > 60 && <NumberField label="每卷章数" hint={`10–60 章 · ${volumeHint}`}
              value={form.chaptersPerVolume} onChange={set('chaptersPerVolume')}
              min={10} max={60} presets={[20, 30, 40, 50]} suffix=" 章" />}
            <NumberField label="上下文预算" hint="4000–30000 字 · 每章材料包上限，会影响 token 估算"
              value={form.contextBudget} onChange={set('contextBudget')} min={4000} max={30000}
              presets={[4000, 12000, 30000]} suffix=" 字" />
            <div className="nf-row nf-grid nf-grid-cols-2 nf-gap-[14px] [@media(max-width:560px)]:nf-grid-cols-1">
              <Field label="视角"><select className="nf-select" aria-label="视角" value={form.pov}
                disabled={busy} onChange={event => set('pov')(event.target.value)}>
                {POVS.map(pov => <option key={pov}>{pov}</option>)}
              </select></Field>
              <Field label="主角性别"><select className="nf-select" aria-label="主角性别" value={form.protagonistGender}
                disabled={busy} onChange={event => set('protagonistGender')(event.target.value)}>
                <option value="auto">自动</option><option>男</option><option>女</option>
              </select></Field>
            </div>
            <Switch checked={form.reviewGate} onChange={set('reviewGate')}
              label="审稿门：每步停下来让我看" hint="大纲与每章草稿写出来会先停住，等你说「继续」再往下炼。" />
            {showSettings && <Estimate params={estimateParams} reviewGate={form.reviewGate} />}
          </div>
        </details>
        <p className="nf-create-scale">
          按当前设置：{form.chapters} 章 × {form.wordsPerChapter} 字 ≈ {formatNumber(form.chapters * form.wordsPerChapter)} 字
          {' · '}{volumes} 卷
          {form.reviewGate ? ' · 大纲与每批草稿会停下等你确认' : ' · 不停顿，一次炼完'}
        </p>
        <div className="nf-create-actions">
          <Button variant="primary" type="submit" busy={busy} disabled={busy}
            aria-label="检查并开书">{busy ? '正在检查并开书…' : '检查并开书'}</Button>
          <Button variant="quiet" onClick={onCancel} disabled={busy}>返回书架</Button>
          <span className="nf-muted">先查正文是否够开写，再创建项目；检查不会改写你的原文。</span>
        </div>
      </fieldset>
    </form>
  </div>
}
