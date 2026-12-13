// 工作台：左阶段轨 / 中产物 / 右运行抽屉，外加审稿门与章节页。
// 交互约定：全页只有一个主操作（跟随「下一步」），其余动作都就近放；任何会覆盖产物的操作先确认。
import React from 'react'
import { useProject } from '../data/use-project.js'
import { STAGES, STAGE_BY_ID, STATUS_LABEL, STAGE_ARTIFACT } from '../strings.js'
import { chapterMeta } from '../outline.js'
import { CHAPTER_WINDOW_SIZE, visibleChapters } from '../chapter-window.js'
import { nextStep, primaryLabel, stageOrdinal } from '../next-step.js'
import { readView, writeView } from '../nav-memory.js'
import {
  Badge, Button, Dot, Empty, Icon, ProgressBar, Spinner, formatNumber, formatTokens, formatWords,
} from './bits.jsx'
import { StageRail, overallProgress } from './StageRail.jsx'
import { ArtifactView } from './ArtifactView.jsx'
import { RunDrawer } from './RunDrawer.jsx'
import { ChapterView } from './ChapterView.jsx'

// 后端对单项目只允许一个活运行，第二个 startRun 必撞 409 RUN_ACTIVE。
const RUNNING_HINT = '正在运行，先取消或等它跑完'

// 成本可见性：调用次数旁边直接给出估算 token 与重试次数，省得用户去翻 run.json。
function costLine(stats) {
  const tokensIn = Number(stats?.estTokensIn) || 0
  const tokensOut = Number(stats?.estTokensOut) || 0
  const retried = Number(stats?.retried) || 0
  if (!tokensIn && !tokensOut) return ''
  const parts = [`${formatTokens(tokensIn)} 进`, `${formatTokens(tokensOut)} 出`]
  if (retried) parts.push(`重试 ${retried}`)
  return parts.join(' · ')
}

// ------------------------------------------------------------------ 总览
function Overview({ project, brief, outline, next, onOpenStage, onOpenChapter, book }) {
  const [chapterLimit, setChapterLimit] = React.useState(CHAPTER_WINDOW_SIZE)
  const params = project?.params ?? {}
  const chapters = chapterMeta(outline)
  const currentChapterId = chapters.find(chapter => project?.stages?.draft?.items?.[chapter.id] !== 'done')?.id
  const shownChapters = visibleChapters(chapters, { limit: chapterLimit, currentId: currentChapterId })
  const total = params.chapters ?? chapters.length ?? 0
  const drafted = project?.stats?.drafted ?? 0
  const words = project?.stats?.words ?? 0
  const progress = overallProgress(project)
  const hintStage = next.kind === 'approve' ? (next.gateStage ?? next.stageId) : next.stageId

  return React.createElement(React.Fragment, null,
    React.createElement('div', { className: 'nf-main-head nf-flex nf-items-end nf-gap-[12px] nf-mb-[8px]' },
      React.createElement('div', null,
        React.createElement('h2', { className: 'nf-main-title' }, project?.title || brief?.title || '未命名'),
        React.createElement('div', { className: 'nf-main-sub' },
          React.createElement('span', { className: 'nf-badge' }, params.genre || '通用'),
          React.createElement('span', null, `${params.pov || '第三人称限知'} · ${params.wordsPerChapter || 3000} 字/章`),
          project?.pendingReview ? React.createElement('span', { className: 'nf-badge nf-badge-accent' }, '待确认') : null,
        ),
      ),
    ),

    brief?.logline ? React.createElement('blockquote', { className: 'nf-quote' },
      brief.logline, React.createElement('small', null, 'LOGLINE')) : null,

    React.createElement('div', { className: `nf-next${next.kind === 'done' ? ' is-done' : ''}` },
      React.createElement('span', { className: 'nf-next-tag' }, '下一步'),
      React.createElement('b', null,
        next.kind === 'done'
          ? '全部完成，可以导出'
          : next.kind === 'approve'
            ? '确认审稿门'
            : `${stageOrdinal(next.stageId)} ${next.title}`),
      React.createElement('span', { className: 'nf-next-detail' }, next.detail),
      // 有审稿门时跳转入口只留在横幅里，这里不再重复一个「先看」。
      hintStage && next.kind !== 'approve'
        ? React.createElement('button', {
          type: 'button', className: 'nf-next-go',
          onClick: () => onOpenStage(hintStage),
        }, `先看${STAGE_BY_ID[hintStage]?.title ?? '这一步'} →`)
        : null,
    ),

    // 书稿目录是工具，不该压过书名：压成一行，放在「下一步」之后。
    book && book.path
      ? React.createElement('div', { className: 'nf-book nf-flex nf-items-center nf-gap-[9px] nf-mt-[18px] nf-p-[7px_12px]' },
        React.createElement(Icon.book, { width: 13, height: 13 }),
        React.createElement('span', { className: 'nf-book-title' }, '书稿快照'),
        React.createElement('span', { className: 'nf-book-tag' }, book.ready ? 'Markdown · Git' : '未生成'),
        React.createElement('code', { className: 'nf-book-path nf-grow nf-truncate', title: book.path }, book.path),
        React.createElement(Button, {
          size: 'sm', variant: 'accent', busy: book.opening, disabled: !book.ready,
          title: book.ready ? '在访达 / 资源管理器中打开书稿目录' : '先跑完一次写作，或用回填脚本补建书稿',
          onClick: book.onOpen,
        }, book.ready ? '打开目录' : '还没生成'),
      )
      : null,

    React.createElement('div', { className: 'nf-stats nf-grid nf-grid-cols-4 nf-gap-px nf-mt-[26px] [@media(max-width:640px)]:nf-grid-cols-2' },
      React.createElement('div', { className: 'nf-stat' },
        React.createElement('span', null, '全书进度'),
        React.createElement('b', null, `${progress.percent}%`),
        React.createElement(ProgressBar, { value: progress.percent, total: 100 }),
      ),
      React.createElement('div', { className: 'nf-stat' },
        React.createElement('span', null, '已写章节'),
        React.createElement('b', null, `${drafted}`, React.createElement('small', null, ` / ${total} 章`)),
      ),
      React.createElement('div', { className: 'nf-stat' },
        React.createElement('span', null, '正文'),
        React.createElement('b', null, formatWords(words)),
      ),
      React.createElement('div', { className: 'nf-stat' },
        React.createElement('span', null, '模型调用'),
        React.createElement('b', null, formatNumber(project?.stats?.calls ?? 0), React.createElement('small', null, ' 次')),
        React.createElement('small', { className: 'nf-stat-sub' }, costLine(project?.stats)),
      ),
    ),

    (brief?.theme || brief?.promise || brief?.ending) ? React.createElement('section', { className: 'nf-section' },
      React.createElement('div', { className: 'nf-section-title' }, '故事核心'),
      React.createElement('dl', { className: 'nf-flat-list nf-flex nf-flex-col' },
        brief.theme ? React.createElement('div', { className: 'nf-flat-row nf-flex nf-items-baseline nf-gap-[12px] nf-p-[11px_2px]', key: 'theme' },
          React.createElement('span', { className: 'nf-flat-key' }, '主题'),
          React.createElement('span', { className: 'nf-flat-val' }, brief.theme)) : null,
        brief.promise ? React.createElement('div', { className: 'nf-flat-row nf-flex nf-items-baseline nf-gap-[12px] nf-p-[11px_2px]', key: 'promise' },
          React.createElement('span', { className: 'nf-flat-key' }, '类型承诺'),
          React.createElement('span', { className: 'nf-flat-val' }, brief.promise)) : null,
        brief.ending ? React.createElement('div', { className: 'nf-flat-row nf-flex nf-items-baseline nf-gap-[12px] nf-p-[11px_2px]', key: 'ending' },
          React.createElement('span', { className: 'nf-flat-key' }, '结局方向'),
          React.createElement('span', { className: 'nf-flat-val' }, brief.ending)) : null,
      ),
    ) : null,

    React.createElement('section', { className: 'nf-section' },
      React.createElement('div', { className: 'nf-section-title' },
        '章节',
        React.createElement('span', { className: 'nf-muted', style: { letterSpacing: 0, fontSize: 11 } },
          chapters.length ? `共 ${chapters.length} 章 · 点一章读正文` : '大纲出来后在这里列章'),
      ),
      chapters.length
        ? React.createElement('div', { className: 'nf-chapter-list' },
          shownChapters.map((chapter) => {
            const ordinal = chapters.indexOf(chapter) + 1
            const id = chapter.id || `ch${String(ordinal).padStart(2, '0')}`
            const draft = project?.stages?.draft?.items?.[id]
            return React.createElement('button', {
              type: 'button', className: 'nf-chapter-row nf-grid nf-grid-cols-[42px_minmax(0,1fr)_auto] nf-items-center nf-gap-[10px] nf-w-full nf-text-left nf-p-[11px_4px]', key: id,
              // 已经写过的章直接落到正文，不再从细纲开始点一次。
              onClick: () => onOpenChapter(id, draft === 'done' ? 'draft' : 'beats'),
            },
              React.createElement('span', { className: 'nf-chapter-id' }, id),
              React.createElement('span', { className: 'nf-chapter-title' }, chapter.title || `第 ${ordinal} 章`),
              React.createElement('span', { className: `nf-badge ${draft === 'done' ? 'nf-badge-ok' : 'nf-badge-muted'}` },
                draft === 'done' ? '已写' : (STATUS_LABEL[draft] ?? '未写')),
            )
          }),
          shownChapters.length < chapters.length ? React.createElement(Button, {
            size: 'sm', variant: 'quiet', onClick: () => setChapterLimit(value => value + CHAPTER_WINDOW_SIZE),
          }, `展开更多章节（${chapters.length - shownChapters.length}）`) : null)
        : React.createElement('p', { className: 'nf-muted' }, '还没有大纲。点右上角「继续」，先炼故事核与大纲。'),
    ),
  )
}

// ------------------------------------------------------------------ 单阶段
function ChapterStageList({ project, outline, stage, onOpen }) {
  const [chapterLimit, setChapterLimit] = React.useState(CHAPTER_WINDOW_SIZE)
  const chapters = chapterMeta(outline)
  const items = project?.stages?.[stage.id]?.items ?? {}
  const currentChapterId = chapters.find(chapter => items[chapter.id] !== 'done')?.id
  const shownChapters = visibleChapters(chapters, { limit: chapterLimit, currentId: currentChapterId })
  if (!chapters.length) {
    return React.createElement(Empty, { title: '还没有章节' }, '大纲完成后，这一阶段会按章逐个推进。')
  }
  return React.createElement(React.Fragment, null,
    React.createElement('div', { className: 'nf-chapter-list' },
    shownChapters.map((chapter) => {
      const ordinal = chapters.indexOf(chapter) + 1
      const id = chapter.id || `ch${String(ordinal).padStart(2, '0')}`
      const status = items[id] ?? 'pending'
      // 细纲已并入 draft 工作单元，不再是独立 stage；写作阶段里没写的章先给人看细纲。
      const tab = stage.id === 'review'
        ? 'review'
        : stage.id === 'draft' && status !== 'done' ? 'beats' : 'draft'
      return React.createElement('button', {
        key: id, type: 'button', className: 'nf-chapter-row nf-grid nf-grid-cols-[42px_minmax(0,1fr)_auto] nf-items-center nf-gap-[10px] nf-w-full nf-text-left nf-p-[11px_4px]', onClick: () => onOpen(id, tab),
      },
      React.createElement('span', { className: 'nf-chapter-id' }, id),
      React.createElement('span', { className: 'nf-chapter-title' },
        chapter.title || `第 ${ordinal} 章`,
        React.createElement('small', null, [chapter.goal, chapter.hook].filter(Boolean).join(' · ')),
      ),
      React.createElement('span', { className: 'nf-chapter-tail' },
        React.createElement('span', { className: 'nf-badge nf-badge-muted' }, STATUS_LABEL[status] ?? status),
        React.createElement(Icon.chevron, { width: 12, height: 12 }),
      ),
      )
    }),
    ),
    shownChapters.length < chapters.length ? React.createElement(Button, {
      size: 'sm', variant: 'quiet', onClick: () => setChapterLimit(value => value + CHAPTER_WINDOW_SIZE),
    }, `展开更多章节（${chapters.length - shownChapters.length}）`) : null,
  )
}

/** 阶段页底部的上一步 / 下一步：让流水线可以顺着走，不用每次回轨道点。 */
function StageNav({ stageId, onSelect }) {
  const index = STAGES.findIndex(stage => stage.id === stageId)
  const previous = index > 0 ? STAGES[index - 1] : null
  const following = index >= 0 && index < STAGES.length - 1 ? STAGES[index + 1] : null
  if (!previous && !following) return null
  return React.createElement('nav', { className: 'nf-stage-nav', 'aria-label': '阶段导航' },
    previous
      ? React.createElement('button', { type: 'button', className: 'is-prev', onClick: () => onSelect(previous.id) },
        React.createElement('small', null, '上一步'),
        React.createElement('span', null, `← ${previous.title}`))
      : React.createElement('span', null),
    following
      ? React.createElement('button', { type: 'button', className: 'is-next', onClick: () => onSelect(following.id) },
        React.createElement('small', null, '下一步'),
        React.createElement('span', null, `${following.title} →`))
      : null,
  )
}

function StagePane({ project, outline, selected, onOpenChapter, artifact, loading, error, onRetry, onSelect, onRunStage, running, starting, gate }) {
  const stage = STAGE_BY_ID[selected]
  const status = project?.stages?.[selected]?.status ?? 'idle'
  // 有审稿门时不允许就地单阶段启动：startRun 会无条件清掉 pendingReview（见 engine.js），
  // 那样会把别的阶段等着的门一起吞掉，所以先让用户处理门。
  const canLocal = Boolean(stage) && status !== 'done' && selected !== 'revise'
  const localDisabled = running || starting || Boolean(gate)
  const localTitle = gate
    ? '先处理顶部的审稿门'
    : running
      ? RUNNING_HINT
      : starting ? '正在启动…' : `只炼「${stage?.title ?? selected}」这一步`

  const head = React.createElement('div', { className: 'nf-main-head nf-flex nf-items-end nf-gap-[12px] nf-mb-[8px]' },
    React.createElement('div', null,
      React.createElement('h2', { className: 'nf-main-title' },
        stage ? `${STAGES.findIndex(item => item.id === selected) + 1}. ${stage.title}` : selected),
      React.createElement('div', { className: 'nf-main-sub' },
        React.createElement(Dot, { status }),
        React.createElement('span', null, STATUS_LABEL[status] ?? status),
        stage?.note ? React.createElement('span', null, stage.note) : null,
      ),
    ),
    // 有产物时才给页头快捷启动；空态用正文里那一个按钮，避免同屏两个同义主操作。
    canLocal && artifact
      ? React.createElement(Button, {
        size: 'sm', variant: 'accent', onClick: () => onRunStage(selected),
        disabled: localDisabled, title: localTitle,
      }, Icon.play, status === 'idle' ? '炼这一步' : '接着炼这一步')
      : selected === 'revise' && status !== 'done'
        ? React.createElement('span', { className: 'nf-muted', style: { fontSize: 11, maxWidth: 220, lineHeight: 1.6 } },
          '修订会覆盖草稿：用顶栏「重跑本步」并确认。')
        : null,
  )

  let body
  if (stage?.each) {
    body = React.createElement(ChapterStageList, { project, outline, stage, onOpen: onOpenChapter })
  } else if (loading) {
    body = React.createElement('div', { className: 'nf-loading' }, React.createElement(Spinner), '取产物中…')
  } else if (error) {
    body = React.createElement('div', { className: 'nf-error' },
      error,
      React.createElement('div', { style: { marginTop: 10 } },
        React.createElement(Button, { size: 'sm', variant: 'quiet', onClick: onRetry }, '重试')))
  } else if (!artifact) {
    body = React.createElement(Empty, { title: '这一阶段还没产出' },
      stage?.note ? `「${stage.title}」会干这件事：${stage.note}` : '点下面的按钮，让炉子把它炼出来。',
      canLocal
        ? React.createElement(React.Fragment, null,
          React.createElement('div', { style: { marginTop: 18 } },
            React.createElement(Button, {
              variant: 'accent', onClick: () => onRunStage(selected), disabled: localDisabled, title: localTitle,
            }, Icon.play, `炼「${stage?.title ?? selected}」`)),
          gate
            ? React.createElement('p', { className: 'nf-muted', style: { marginTop: 10 } },
              '顶上还有一道审稿门，先确认再单独炼这一步。')
            : null)
        : React.createElement('p', { className: 'nf-muted', style: { marginTop: 14 } },
          selected === 'revise'
            ? '修订会覆盖已有草稿：用顶栏「重跑本步」并在确认后执行。'
            : '这一步暂时没有可单独启动的动作。'))
  } else {
    body = React.createElement(ArtifactView, { artifact, onOpenChapter })
  }

  return React.createElement(React.Fragment, null, head, body,
    React.createElement(StageNav, { stageId: selected, onSelect }))
}

// ------------------------------------------------------------------ 正典（不是 stage，独立入口）
// 产物 key 沿用 STAGE_ARTIFACT.canon。
function CanonPane({ available, legacy, artifact, loading, error, onRetry }) {
  const head = React.createElement('div', { className: 'nf-main-head nf-flex nf-items-end nf-gap-[12px] nf-mb-[8px]' },
    React.createElement('div', null,
      React.createElement('h2', { className: 'nf-main-title' }, '正典 · 连续性'),
      React.createElement('div', { className: 'nf-main-sub' },
        React.createElement('span', null, '事实、未回收线索与人物状态，跨章一致性的底稿'),
      ),
    ),
  )

  let body
  if (legacy && !available) {
    body = React.createElement(Empty, { title: 'v1 项目没有 canon（用账本）' },
      '这本书仍是 v1 账本形状。跑一次「继续」会按 v2 正典重建；旧账本不会被删除。')
  } else if (loading) {
    body = React.createElement('div', { className: 'nf-loading' }, React.createElement(Spinner), '取正典中…')
  } else if (error) {
    body = React.createElement('div', { className: 'nf-error' },
      error,
      React.createElement('div', { style: { marginTop: 10 } },
        React.createElement(Button, { size: 'sm', variant: 'quiet', onClick: onRetry }, '重试')))
  } else if (!artifact) {
    body = React.createElement(Empty, { title: '正典还没建' },
      '大纲落纸后，正典会随写作自动累积；也可以点「继续」让它补种。')
  } else {
    body = React.createElement(ArtifactView, { artifact })
  }

  return React.createElement(React.Fragment, null, head, body)
}

// ------------------------------------------------------------------ 导出菜单
function ExportMenu({ onExport, busy }) {
  const [open, setOpen] = React.useState(false)
  const wrapRef = React.useRef(null)

  React.useEffect(() => {
    if (!open) return undefined
    const onDown = event => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false)
    }
    const onKey = event => {
      if (event.key !== 'Escape') return
      setOpen(false)
      // 别让同一次 Esc 继续冒泡到章节页的 window 监听，否则关菜单会顺手退出章节。
      event.stopPropagation()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const pick = format => {
    setOpen(false)
    onExport(format)
  }

  return React.createElement('div', { className: 'nf-menu-wrap nf-relative', ref: wrapRef },
    React.createElement(Button, {
      variant: 'quiet', onClick: () => setOpen(value => !value), busy,
      'aria-expanded': open, 'aria-haspopup': 'menu', 'aria-label': '导出',
    }, Icon.download, '导出'),
    open ? React.createElement('div', { className: 'nf-menu', role: 'menu' },
      React.createElement('button', { type: 'button', role: 'menuitem', onClick: () => pick('markdown') },
        'Markdown', React.createElement('small', null, '.md · 便于继续编辑')),
      React.createElement('button', { type: 'button', role: 'menuitem', onClick: () => pick('epub') },
        'EPUB', React.createElement('small', null, '.epub · 阅读器直读')),
    ) : null,
  )
}

// ------------------------------------------------------------------ 主组件
export function Workbench({ projectId, onBack, notify }) {
  const [selected, setSelected] = React.useState(() => {
    const saved = readView(projectId)
    return saved ?? 'overview'
  })
  const artifactKey = selected === 'overview' ? null : STAGE_ARTIFACT[selected] ?? null
  const {
    project, artifacts, brief, outline, loading, error: loadError, retry,
    readArtifact, writeArtifact, continueChapter, openBook, exportProject,
    bookPath, bookReady, opening, artifact, artifactLoading, artifactError, refreshArtifact, runData,
  } = useProject(projectId, artifactKey)
  const { run, events, starting, cancelling, settling, error: runError, start, cancel, resume, approveReview } = runData
  const running = run?.status === 'running'
  const next = nextStep(project)

  // 下次从书架进来，直接回到上次停留的阶段。
  React.useEffect(() => { writeView(projectId, selected) }, [projectId, selected])

  const [exporting, setExporting] = React.useState(false)
  const [gateBusy, setGateBusy] = React.useState(false)
  const [gateHidden, setGateHidden] = React.useState(false)
  const gateAt = project?.pendingReview?.at ?? null
  // 点过「稍后」只对当次审稿门有效；来了新的审稿门要再提醒一次。
  React.useEffect(() => { setGateHidden(false) }, [gateAt])

  const [chapter, setChapter] = React.useState(null) // {id, tab}
  const [rerunOpen, setRerunOpen] = React.useState(false)
  const mainRef = React.useRef(null)
  const rerunRef = React.useRef(null)
  const flushChapterRef = React.useRef(null)

  // 重跑确认浮层：点外面或 Esc 收起；换阶段 / 进章节都自动收起。
  React.useEffect(() => {
    if (!rerunOpen) return undefined
    const onDown = event => {
      if (rerunRef.current && !rerunRef.current.contains(event.target)) setRerunOpen(false)
    }
    const onKey = event => {
      if (event.key === 'Escape') setRerunOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [rerunOpen])
  React.useEffect(() => { setRerunOpen(false) }, [selected, chapter])

  // 确认浮层打开时把焦点放到「取消」：读屏会读出这是一个需确认的危险操作。
  React.useEffect(() => {
    if (!rerunOpen) return
    rerunRef.current?.querySelector('.nf-confirm button')?.focus?.()
  }, [rerunOpen])

  // 换阶段 / 换章后回到页面顶部，别让上一页的滚动位置带过来。
  React.useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0
  }, [selected, chapter?.id])

  const onOpenBook = async () => {
    if (!bookReady) return
    try {
      await openBook()
      notify('已在文件管理器中打开书稿目录', 'ok')
    } catch (error) {
      notify(error?.message || '打开目录失败', 'error')
    }
  }

  // 章节页把 flush 注册到这里；任何会卸载它的导航都先落草稿。
  const registerFlush = React.useCallback(fn => {
    flushChapterRef.current = fn
    return () => { if (flushChapterRef.current === fn) flushChapterRef.current = null }
  }, [])

  const flushChapter = React.useCallback(async () => {
    const fn = flushChapterRef.current
    if (!fn) return true
    try {
      if (await fn()) notify('离开前已自动保存草稿', 'ok')
      return true
    } catch (error) {
      // 写盘失败就别把用户带离章节，否则未保存的文本只剩一条 6 秒 toast。
      notify('草稿自动保存失败，已留在本章：' + error.message, 'error')
      return false
    }
  }, [notify])

  const leaveChapter = async fn => {
    if (!(await flushChapter())) return
    fn()
  }

  const openChapter = (id, tab = 'beats') =>
    leaveChapter(() => setChapter({ id, tab }))

  const openStage = async stage => {
    await leaveChapter(() => { setChapter(null); setSelected(stage) })
  }

  const begin = async (action, message) => {
    if (!(await flushChapter())) return
    try {
      await action()
      setChapter(null)
      notify(message, 'ok')
    } catch (error) {
      notify(error.message, 'error')
    }
  }

  const onContinue = () => begin(() => resume(project), '已开炉，继续炼')

  // 只炼当前这一步：不 force（不动已有产物），窗口仍按 10 章兜底，避免一次铺满全书。
  const onRunStage = stageId => {
    // 就地启动同样会清掉 pendingReview；先把门处理掉，别静默吞掉别的阶段等着的确认。
    if (project?.pendingReview) {
      notify('先处理顶部的审稿门，再单独炼这一步', 'error')
      return
    }
    const stage = STAGE_BY_ID[stageId]
    begin(
      () => start({ from: stageId, to: stageId, autoApprove: !project?.params?.reviewGate, window: 10 }),
      `已开炼「${stage?.title ?? stageId}」`,
    )
  }

  const onRerun = () => {
    setRerunOpen(false)
    // 正典不是 stage，没有可重跑的阶段；有审稿门时也不许绕过确认直接重跑。
    if (selected === 'overview' || selected === 'canon') return
    if (project?.pendingReview) {
      notify('先处理顶部的审稿门，再重跑这一步', 'error')
      return
    }
    // 重跑 = 重做「已经有的产物」，不是从第一章重新铺开。
    // 以前固定带 window:10 + force，窗口永远落在 ch001–ch010：
    // 20 章的书每次只重写前 10 章，第 11 章还会被 defer 打回 pending（2026-11-24 事故）。
    const prefix = selected === 'revise' ? 'draft' : selected
    const ids = Object.keys(project?.artifacts ?? {})
      .filter((key) => key.startsWith(`${prefix}/`))
      .map((key) => key.slice(prefix.length + 1))
      .filter((id) => id && !id.includes('/'))
    const options = { from: selected, to: selected, force: true, autoApprove: !project?.params?.reviewGate }
    if (ids.length) {
      options.items = ids
      options.window = Math.min(200, Math.max(10, ids.length))
    }
    begin(() => start(options), `重跑「${STAGE_BY_ID[selected]?.title ?? selected}」`)
  }

  const onContinueReview = async () => {
    setGateBusy(true)
    try {
      if (!(await flushChapter())) return
      await approveReview({ autoApprove: !project?.params?.reviewGate })
      setGateHidden(true)
      setChapter(null)
      notify('审稿门已放行，继续炼', 'ok')
    } catch (error) {
      notify(error.message, 'error')
    } finally {
      setGateBusy(false)
    }
  }

  // 顶栏只有一个主操作：有审稿门就放行，否则从下一步继续。
  const onPrimary = () => (next.kind === 'approve' ? onContinueReview() : onContinue())

  const onCancel = async () => {
    try {
      await cancel()
      notify('已请求取消，等当前这一步收尾', 'ok')
    } catch (error) {
      notify(error.message, 'error')
    }
  }

  const onExport = async format => {
    setExporting(true)
    try {
      const payload = await exportProject(format)
      const file = payload ?? {}
      notify(file.filename ? `已导出 ${file.filename}（保存在 ${file.path}）` : '已导出', 'ok')
    } catch (error) {
      notify(error.message, 'error')
    } finally {
      setExporting(false)
    }
  }

  if (loading) {
    return React.createElement('div', { className: 'nf-loading', style: { padding: '120px 0' } },
      React.createElement(Spinner), '开卷中…')
  }

  if (loadError) {
    return React.createElement('div', { style: { maxWidth: 640, margin: '80px auto' } },
      React.createElement('div', { className: 'nf-error' }, loadError),
      React.createElement('div', { style: { marginTop: 14, display: 'flex', gap: 10 } },
        React.createElement(Button, { variant: 'quiet', onClick: onBack }, '返回书架'),
        React.createElement(Button, {
          variant: 'primary', onClick: retry,
        }, '重试'),
      ),
    )
  }

  if (!project) return null

  const gate = project.pendingReview
  const params = project.params ?? {}
  const stageTitle = selected === 'overview'
    ? '总览'
    : selected === 'canon'
      ? '正典 · 连续性'
      : STAGE_BY_ID[selected]?.title ?? selected
  const hasCanon = Boolean(artifacts.canon)
  const hasLedger = Boolean(artifacts.ledger)
  const rerunDisabled = running || starting || selected === 'overview' || selected === 'canon' || !!chapter || Boolean(project?.pendingReview)

  const body = chapter
    ? React.createElement(ChapterView, {
      projectId,
      readArtifact,
      writeArtifact,
      continueChapter,
      project,
      chapterId: chapter.id,
      initialTab: chapter.tab,
      outline,
      notify,
      registerFlush,
      onOpenChapter: openChapter,
      onBack: () => leaveChapter(() => setChapter(null)),
    })
    : selected === 'overview'
      ? React.createElement(Overview, {
        project, brief, outline, next,
        onOpenStage: openStage,
        onOpenChapter: openChapter,
        book: { path: bookPath, ready: bookReady, opening, onOpen: onOpenBook },
      })
      : selected === 'canon'
        ? React.createElement(CanonPane, {
          available: hasCanon, legacy: hasLedger, artifact, loading: artifactLoading, error: artifactError,
          onRetry: refreshArtifact,
        })
        : React.createElement(StagePane, {
          project, outline, selected, artifact, loading: artifactLoading, error: artifactError,
          onOpenChapter: openChapter,
          onRetry: refreshArtifact,
          onSelect: openStage,
          onRunStage,
          running,
          starting,
          gate: Boolean(gate),
        })

  return React.createElement('div', { className: 'nf-workbench nf-flex-auto nf-min-h-0 nf-grid nf-grid-cols-[252px_minmax(0,1fr)_318px] [@media(max-width:1080px)]:nf-grid-cols-[216px_minmax(0,1fr)]' },
    React.createElement(StageRail, {
      project,
      selected,
      hasCanon,
      hasLedger,
      onCanon: async () => {
        await leaveChapter(() => { setChapter(null); setSelected('canon') })
      },
      onSelect: openStage,
      onOverview: async () => {
        await leaveChapter(() => { setChapter(null); setSelected('overview') })
      },
    }),

    React.createElement('main', { className: 'nf-main nf-min-h-0 nf-overflow-y-auto nf-overscroll-contain', ref: mainRef },
      React.createElement('div', { className: 'nf-main-inner nf-max-w-[780px] nf-mx-auto nf-my-0 nf-p-[34px_38px_100px] [@media(max-width:720px)]:nf-p-[24px_20px_80px]' },
        React.createElement('div', { className: 'nf-main-top nf-flex nf-items-center nf-flex-wrap nf-gap-[8px] nf-mb-[20px] nf-min-h-[30px]' },
          React.createElement('button', {
            type: 'button',
            className: 'nf-btn nf-btn-quiet nf-btn-sm',
            onClick: async () => { await leaveChapter(onBack) },
          }, Icon.back, '书架'),
          React.createElement('span', { className: 'nf-muted', style: { fontSize: 11 } }, '/'),
          React.createElement('span', { style: { fontSize: 12, color: 'var(--nf-ink-2)' } }, chapter ? `第 ${chapter.id.replace(/^ch0?/, '')} 章` : stageTitle),
          React.createElement('span', { className: 'nf-grow' }),
          // 章节页收起常驻错误条时，用顶栏小按钮兜住「运行中断了」这件事。
          chapter && (run?.status === 'error' || runError)
            ? React.createElement(Button, {
              size: 'sm', variant: 'danger', onClick: onContinue, busy: starting, title: runError || '上一步没有跑完',
            }, '运行中断 · 重试')
            : null,
          // 审稿门点过「稍后」后，留一个可召回的入口，而不是整条提示永久消失。
          gate && gateHidden && !chapter && !running
            ? React.createElement(Button, {
              size: 'sm', variant: 'quiet', onClick: () => setGateHidden(false),
              title: '审稿门还停着：点开重新确认',
            }, '待确认')
            : null,
          // 窄窗口没有右侧抽屉，用紧凑条兜住进度与取消入口。
          (run?.status === 'running' || settling) ? React.createElement('div', { className: 'nf-runbar' },
            React.createElement(Dot, { status: settling ? 'idle' : 'running' }),
            React.createElement('span', { className: 'nf-runbar-label' },
              settling ? '收尾中…' : (run?.current?.label || '运行中…')),
            React.createElement('span', { className: 'nf-muted', style: { fontSize: 10.5 } },
              `${run?.progress?.done ?? 0} / ${run?.progress?.total || '—'}`),
            React.createElement(Button, {
              size: 'sm', variant: 'danger', onClick: onCancel,
              disabled: !(run?.status === 'running'), busy: cancelling,
            }, '取消'),
          ) : null,
          React.createElement(Button, {
            // 章节页有自己的主操作（续写本章），全局继续退成次级，避免两个深色主按钮打架。
            size: 'sm', variant: chapter ? 'quiet' : 'primary', onClick: onPrimary,
            busy: starting || gateBusy,
            disabled: running || next.kind === 'done',
            'aria-label': next.kind === 'done'
              ? '全部完成'
              : `继续下一步：${next.kind === 'approve' ? '确认审稿门' : next.title}`,
            title: running ? RUNNING_HINT : next.detail,
          }, Icon.play, primaryLabel(next, running)),
          React.createElement('div', { className: 'nf-menu-wrap nf-relative', ref: rerunRef },
            React.createElement(Button, {
              size: 'sm', variant: 'quiet', onClick: () => setRerunOpen(value => !value),
              disabled: rerunDisabled, 'aria-expanded': rerunOpen, 'aria-haspopup': 'dialog',
              title: rerunDisabled
                ? (chapter ? '先返回工作台再重跑' : project?.pendingReview ? '先处理顶部的审稿门' : running ? RUNNING_HINT : '先在左侧选一个阶段')
                : '重跑这一步；会覆盖这一步已有的产物',
            }, Icon.refresh, '重跑本步'),
            rerunOpen ? React.createElement('div', { className: 'nf-menu nf-confirm', role: 'dialog', 'aria-label': '确认重跑' },
              React.createElement('b', null, `重跑「${STAGE_BY_ID[selected]?.title ?? selected}」？`),
              React.createElement('p', null, '这一步已有的产物会被重新生成覆盖；章节正文与摘要不会丢，但当前版本会被替换。'),
              React.createElement('div', { className: 'nf-confirm-actions' },
                React.createElement(Button, { size: 'sm', variant: 'quiet', onClick: () => setRerunOpen(false) }, '取消'),
                React.createElement(Button, { size: 'sm', variant: 'danger', onClick: onRerun }, '确认重跑')))
              : null,
          ),
          React.createElement(ExportMenu, { onExport, busy: exporting }),
        ),

        // 运行失败时，错误条放在主区（窄屏抽屉被隐藏也能看见），并给一键重试。
        (run?.status === 'error' || runError) && !chapter
          ? React.createElement('div', { className: 'nf-banner nf-banner-error nf-flex nf-items-center nf-gap-[12px] nf-p-[10px_22px]', role: 'alert' },
            React.createElement('div', null,
              React.createElement('b', null, run?.status === 'error' ? '运行中断' : '运行出错'),
              React.createElement('p', null, runError || run?.error?.message || '上一步没有跑完，可以重试。'),
            ),
            React.createElement('div', { style: { display: 'flex', gap: 8, flexShrink: 0, alignItems: 'center' } },
              next.kind === 'done'
                ? React.createElement('span', { className: 'nf-muted', style: { fontSize: 11 } }, '没有可重试的步骤，可直接导出。')
                : React.createElement(Button, { size: 'sm', variant: 'accent', onClick: onContinue, busy: starting }, '从下一步重试')),
          )
          : null,

        gate && !gateHidden && !chapter && run?.status !== 'running'
          ? React.createElement('div', { className: 'nf-banner nf-flex-none nf-flex nf-items-center nf-gap-[12px] nf-p-[10px_22px]' },
            React.createElement('div', null,
              React.createElement('b', null, `${STAGE_BY_ID[gate.stage]?.title ?? '这一步'}已就绪，继续？`),
              React.createElement('p', null,
                gate.stage === 'outline'
                  ? '大纲与账本已经落纸。点右上角「确认并继续」推进；也可以先看这一步改两笔。'
                  : gate.stage === 'draft'
                    ? '这一批草稿与审校已经完成。点右上角「确认并继续」继续修订；也可以先看这一步。'
                    : '这一步已经跑完。点右上角「确认并继续」推进；也可以先看这一步。'),
            ),
            React.createElement('div', { style: { display: 'flex', gap: 8, flexShrink: 0 } },
              React.createElement(Button, {
                size: 'sm', variant: 'quiet',
                onClick: () => { setGateHidden(true); setChapter(null); setSelected(gate.stage ?? 'overview') },
              }, `先看${STAGE_BY_ID[gate.stage]?.title ?? '这一步'}`),
              React.createElement(Button, { size: 'sm', variant: 'quiet', onClick: () => setGateHidden(true) }, '收起提示'),
            ),
          )
          : null,

        body,
      ),
    ),

    React.createElement(RunDrawer, {
      run, events, error: runError, cancelling,
      onCancel,
    }),
  )
}
