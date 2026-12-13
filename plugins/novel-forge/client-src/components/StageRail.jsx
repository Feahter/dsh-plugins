// 阶段轨：按 STAGES 渲染的流水线（状态点 + 进度），分四段标注「定调 / 骨架 / 写作 / 收尾」，
// 并给下一步挂一个可见标记；末尾单独挂「正典」入口。
import React from 'react'
import { Dot } from './bits.jsx'
import { STAGES, STATUS_LABEL } from '../strings.js'
import { nextStep } from '../next-step.js'

const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十']

// 分组只影响阅读，不改流水线：每一段仍然是 STAGES 里的同一步。
const PHASE_OF = {
  premise: '定调',
  bible: '定调',
  characters: '定调',
  spine: '定调',
  outline: '骨架',
  draft: '写作',
  review: '写作',
  revise: '写作',
  blurb: '收尾',
}

/** 每个阶段的计数：静态段 1 步，each 段按章数算。 */
export function stageCounts(project, stage) {
  const entry = project?.stages?.[stage.id]
  const items = entry?.items ?? {}
  const done = Object.values(items).filter(status => status === 'done').length
  const total = stage.each
    ? Math.max(Object.keys(items).length, Number(project?.params?.chapters) || 0)
    : (entry ? 1 : 0)
  if (!stage.each) {
    const isDone = entry?.status === 'done'
    return { done: isDone ? 1 : 0, total: 1 }
  }
  return { done, total }
}

/** 从阶段表算整本书的完成度（0–1），总览和顶部共用。 */
export function overallProgress(project) {
  let done = 0
  let total = 0
  for (const stage of STAGES) {
    const counts = stageCounts(project, stage)
    done += counts.done
    total += counts.total
  }
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 }
}

export function StageRail({ project, selected, onSelect, onOverview, hasCanon = false, hasLedger = false, onCanon }) {
  // 段数直接跟 STAGES 走，避免文案和阶段表再次漂移。
  const countLabel = CN_NUM[STAGES.length] ?? String(STAGES.length)
  const next = nextStep(project)
  const activeRef = React.useRef(null)

  // 从书架回来直接落在靠后的阶段时，轨道要自己滚到当前位置，别让用户找。
  React.useEffect(() => {
    activeRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [selected])

  let phase = ''
  const rows = []
  STAGES.forEach((stage, index) => {
    const entry = project?.stages?.[stage.id]
    const status = entry?.status ?? 'idle'
    const counts = stageCounts(project, stage)
    const active = selected === stage.id
    const isNext = next.kind === 'stage' && next.stageId === stage.id
    // 审稿门没放行时，标的是「待确认」的那一步，而不是门后的目标，避免两个「下一步」打架。
    const awaiting = next.kind === 'approve' && next.gateStage === stage.id
    const ownPhase = PHASE_OF[stage.id] ?? ''
    if (ownPhase && ownPhase !== phase) {
      phase = ownPhase
      rows.push(React.createElement('div', {
        className: 'nf-rail-group', key: `phase-${phase}`, role: 'presentation',
      }, React.createElement('span', null, phase)))
    }
    const statusText = STATUS_LABEL[status] ?? status
    rows.push(React.createElement('button', {
      key: stage.id,
      type: 'button',
      ref: active ? activeRef : undefined,
      className: `nf-rail-item nf-grid nf-grid-cols-[14px_minmax(0,1fr)_auto] nf-items-center nf-gap-[8px] nf-w-full nf-text-left nf-p-[9px_18px_9px_16px] nf-relative${active ? ' is-active' : ''}${isNext ? ' is-next' : ''}${awaiting ? ' is-awaiting' : ''}`,
      onClick: () => onSelect(stage.id),
      'aria-current': active ? 'step' : undefined,
      title: `${stage.title} · ${statusText}${awaiting ? ' · 待放行' : isNext ? ' · 下一步' : ''}${stage.note ? `｜${stage.note}` : ''}`,
      'data-next': isNext ? 'true' : undefined,
    },
    React.createElement(Dot, { status }),
    React.createElement('span', { className: 'nf-rail-index', 'aria-hidden': true }, String(index + 1).padStart(2, '0')),
    React.createElement('span', { className: 'nf-rail-title nf-truncate' },
      React.createElement('span', null, stage.title),
      React.createElement('small', null, awaiting ? `${statusText} · 待放行` : isNext ? `${statusText} · 下一步` : statusText),
    ),
    stage.each
      ? React.createElement('span', { className: 'nf-rail-count' }, `${counts.done}/${counts.total || '—'}`)
      : status === 'done'
        ? React.createElement('span', { className: 'nf-rail-count' }, '✓')
        : null,
    ))
  })

  return React.createElement('nav', { className: 'nf-rail nf-min-h-0 nf-overflow-y-auto nf-p-[20px_0_40px]', 'aria-label': '创作阶段' },
    React.createElement('button', {
      type: 'button',
      className: `nf-rail-overview nf-flex nf-items-center nf-gap-[8px] nf-m-[0_12px_10px] nf-p-[8px] nf-w-[calc(100%-24px)] nf-text-left${selected === 'overview' ? ' is-active' : ''}`,
      onClick: onOverview,
    }, '总览'),
    React.createElement('div', { className: 'nf-rail-head nf-p-[0_18px_12px] nf-flex nf-items-baseline nf-justify-between' },
      React.createElement('b', null, '流水线'),
      React.createElement('span', null, `${countLabel}步 · 一章一章`),
    ),
    rows,
    // 正典不是 stage（STAGES 永远是 9 段），只是连续性底稿的独立入口。
    React.createElement('div', { className: 'nf-rail-sep', role: 'presentation' }),
    React.createElement('button', {
      type: 'button',
      className: `nf-rail-item nf-grid nf-grid-cols-[14px_minmax(0,1fr)_auto] nf-items-center nf-gap-[8px] nf-w-full nf-text-left nf-p-[9px_18px_9px_16px] nf-relative nf-rail-canon${selected === 'canon' ? ' is-active' : ''}`,
      onClick: onCanon,
      'aria-current': selected === 'canon' ? 'page' : undefined,
      title: hasCanon ? '正典 · 连续性' : hasLedger ? 'v1 项目没有 canon（用账本）' : '正典还没建',
    },
    React.createElement(Dot, { status: hasCanon ? 'done' : 'idle' }),
    React.createElement('span', { className: 'nf-rail-index', 'aria-hidden': true }, '—'),
    React.createElement('span', { className: 'nf-rail-title nf-truncate' },
      React.createElement('span', null, '正典 · 连续性'),
      React.createElement('small', null, hasCanon ? '事实 · 线索 · 人物' : hasLedger ? 'v1 用账本' : '尚未建立'),
    ),
    hasCanon ? React.createElement('span', { className: 'nf-rail-count' }, 'v2') : null,
    ),
  )
}
