// 书架：项目卡片、进度、继续/打开/删除，以及空态。
import React from 'react'
import { splitLaunchPrompt } from '../../src/recipes/novel/launch-prompt.js'
import { Badge, Button, Empty, Icon, ProgressBar, formatRelative, formatWords } from './bits.jsx'

/** 项目摘要可能来自 engine 的 summary，也可能是完整 project.json，这里都兜住。 */
export function normalizeProject(raw) {
  const params = raw?.params ?? {}
  const stats = raw?.stats ?? {}
  const draft = raw?.stages?.draft
  let drafted = Number(stats.drafted)
  if (!Number.isFinite(drafted)) {
    drafted = draft?.items ? Object.values(draft.items).filter(status => status === 'done').length : 0
  }
  const chapters = Number(stats.chapters) || Number(params.chapters) || 0
  return {
    id: raw?.id ?? '',
    title: raw?.title || params.title || '未命名',
    genre: params.genre || '通用',
    premise: splitLaunchPrompt(params.launchPrompt).seed || params.premise || '',
    chapters,
    drafted,
    words: Number(stats.words) || 0,
    updatedAt: raw?.updatedAt,
    activeRunId: raw?.activeRunId ?? null,
    pendingReview: raw?.pendingReview ?? null,
    raw,
  }
}

function Card({ project, onOpen, onContinue, onDelete, confirming, onConfirm, onCancelConfirm, deleting, busy }) {
  const done = project.drafted >= project.chapters && project.chapters > 0
  const started = project.drafted > 0 || Boolean(project.activeRunId)

  return React.createElement('article', { className: 'nf-card nf-relative nf-flex nf-flex-col nf-min-h-[196px] nf-p-[18px_18px_14px]', 'data-project': project.id },
    React.createElement('div', { className: 'nf-card-top nf-flex nf-items-center nf-gap-[8px] nf-mb-[10px]' },
      React.createElement(Badge, { tone: 'accent' }, project.genre),
      project.activeRunId ? React.createElement(Badge, { tone: 'muted' }, '运行中') : null,
      project.pendingReview ? React.createElement(Badge, { tone: 'warn' }, '待确认') : null,
      React.createElement('time', { dateTime: project.updatedAt }, formatRelative(project.updatedAt)),
    ),
    React.createElement('h3', { className: 'nf-card-title' }, project.title),
    React.createElement('p', { className: 'nf-premise' }, project.premise || '（还没有故事核心）'),

    React.createElement('div', { className: 'nf-card-progress nf-mt-[14px]' },
      React.createElement('div', { className: 'nf-card-nums nf-flex nf-justify-between nf-mb-[6px]' },
        React.createElement('span', null, `已写 ${project.drafted}/${project.chapters || '—'} 章`),
        React.createElement('span', null, formatWords(project.words)),
      ),
      React.createElement(ProgressBar, { value: project.drafted, total: project.chapters || 0 }),
    ),

    confirming
      ? React.createElement('div', { className: 'nf-card-actions nf-flex nf-items-center nf-gap-[4px] nf-mt-[10px] nf-pt-[10px]' },
        React.createElement('span', { className: 'nf-muted' }, '删除后放进回收站，确定？'),
        React.createElement('span', { className: 'nf-grow' }),
        React.createElement(Button, { size: 'sm', variant: 'quiet', onClick: onCancelConfirm, disabled: deleting }, '取消'),
        React.createElement(Button, { size: 'sm', variant: 'danger', onClick: onConfirm, busy: deleting }, '删除'),
      )
      : React.createElement('div', { className: 'nf-card-actions nf-flex nf-items-center nf-gap-[4px] nf-mt-[10px] nf-pt-[10px]' },
        React.createElement(Button, {
          size: 'sm', variant: 'primary', onClick: onOpen,
          title: '打开工作台',
        }, '打开'),
        started && !done && !project.activeRunId
          ? React.createElement(Button, {
            size: 'sm', variant: 'quiet', onClick: onContinue, busy,
            title: '不打开工作台，直接从下一步接着炼',
          }, '接着炼')
          : null,
        React.createElement('span', { className: 'nf-grow' }),
        React.createElement(Button, {
          size: 'sm', variant: 'quiet', onClick: onDelete, title: '删除这本书',
          'aria-label': `删除《${project.title}》`,
        }, React.createElement(Icon.trash, { width: 14, height: 14 }), '删除'),
      ),
  )
}

export function ProjectList({ projects, loading, error, onCreate, onOpen, onContinue, onDelete, onRetry, busyId }) {
  const [confirmId, setConfirmId] = React.useState(null)
  const [deleting, setDeleting] = React.useState(false)

  const deleteNow = async project => {
    setDeleting(true)
    try {
      await onDelete(project)
      setConfirmId(null)
    } finally {
      setDeleting(false)
    }
  }

  if (loading) {
    return React.createElement('div', { className: 'nf-loading' },
      React.createElement('span', { className: 'nf-spinner' }), '正在翻开书架…')
  }

  return React.createElement('div', { className: 'nf-scroll' },
    React.createElement('div', { className: 'nf-shelf nf-max-w-[1020px] nf-mx-auto nf-my-0 nf-pt-[44px] nf-px-[32px] nf-pb-[96px] [@media(max-width:860px)]:nf-p-[28px_18px_80px]' },
      React.createElement('div', { className: 'nf-shelf-head nf-flex nf-items-end nf-gap-[18px] nf-mb-[30px]' },
        React.createElement('div', null,
          React.createElement('h1', null, '书架'),
          React.createElement('p', null, '每一本都停在你上次离开的地方。'),
        ),
        React.createElement('div', { className: 'nf-grow' }),
        React.createElement(Button, { variant: 'primary', onClick: onCreate },
          React.createElement(Icon.plus, { width: 14, height: 14 }), '新建长篇'),
      ),
      React.createElement('div', { className: 'nf-hairline' }),

      error ? React.createElement('div', { className: 'nf-error' },
        `书架没打开：${error.message || error}`,
        React.createElement('div', { style: { marginTop: 8 } },
          React.createElement(Button, { size: 'sm', onClick: onRetry }, '重试')),
      ) : null,

      projects.length === 0 && !error
        ? React.createElement(Empty, {
          title: '还没有书。',
          body: '给我一句话，就能开炉。设定、人物、大纲、细纲、正文、审校，墨炉一章一章地炼。',
        },
        React.createElement('div', { className: 'nf-sample' },
          React.createElement('b', null, '一句示例'),
          '一个在殡仪馆值夜班的年轻人，发现死者会在头七那晚回来，而其中一个死者是他失踪多年的父亲。',
        ),
        React.createElement(Button, { variant: 'primary', onClick: onCreate }, '用一句话开始'),
        )
        : React.createElement('div', { className: 'nf-grid nf-grid-cols-2 nf-gap-[16px] [@media(max-width:860px)]:nf-grid-cols-1' },
          projects.map(raw => {
            const project = normalizeProject(raw)
            return React.createElement(Card, {
              key: project.id,
              project,
              onOpen: () => onOpen(project),
              onContinue: () => onContinue(project),
              onDelete: () => setConfirmId(project.id),
              onConfirm: () => deleteNow(project),
              onCancelConfirm: () => setConfirmId(null),
              confirming: confirmId === project.id,
              deleting,
              busy: busyId === project.id,
            })
          }),
        ),
    ),
  )
}
