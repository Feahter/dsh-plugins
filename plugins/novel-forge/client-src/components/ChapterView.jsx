// 章节页：细纲 / 草稿 / 审校 / 摘要，草稿可直接改并回写。
// 快捷键：Esc 返回工作台（未保存草稿会自动落盘），⌘/Ctrl+S 保存当前编辑。
import React from 'react'
import { countChars, useChapter } from '../data/use-chapter.js'
import { chapterMeta } from '../outline.js'
import {
  Button, Empty, Icon, Markdown, Spinner,
} from './bits.jsx'
import { ReviewView } from './ArtifactView.jsx'

const TABS = [
  { id: 'beats', label: '细纲' },
  { id: 'draft', label: '草稿' },
  { id: 'review', label: '审校' },
  { id: 'summary', label: '摘要' },
]

function BeatsView({ data }) {
  const scenes = Array.isArray(data?.scenes) ? data.scenes : []
  if (!scenes.length) return React.createElement(Empty, { title: '这一章还没有细纲' }, '继续炼到「章节草稿」，会按章生成场景卡。')
  return React.createElement('div', { className: 'nf-cast nf-grid nf-grid-cols-2 nf-gap-[12px] [@media(max-width:720px)]:nf-grid-cols-1', style: { gridTemplateColumns: '1fr' } },
    scenes.map((scene, index) => React.createElement('article', { className: 'nf-person', key: scene?.no ?? index },
      React.createElement('div', { className: 'nf-person-head nf-flex nf-items-baseline nf-gap-[8px] nf-mb-[10px]' },
        React.createElement('b', null, `场景 ${scene?.no ?? index + 1}`),
        React.createElement('span', null, [scene?.where, scene?.when].filter(Boolean).join(' · ')),
      ),
      Array.isArray(scene?.cast) && scene.cast.length
        ? React.createElement('div', { className: 'nf-keyline nf-flex nf-flex-wrap nf-gap-[6px] nf-mt-[14px]', style: { marginBottom: 10 } },
          scene.cast.map((name, castIndex) => React.createElement('span', { className: 'nf-badge nf-badge-muted', key: castIndex }, String(name))))
        : null,
      React.createElement('dl', null,
        scene?.goal ? React.createElement(React.Fragment, null, React.createElement('dt', null, '目标'), React.createElement('dd', null, scene.goal)) : null,
        scene?.obstacle ? React.createElement(React.Fragment, null, React.createElement('dt', null, '阻碍'), React.createElement('dd', null, scene.obstacle)) : null,
        scene?.turn ? React.createElement(React.Fragment, null, React.createElement('dt', null, '转折'), React.createElement('dd', null, scene.turn)) : null,
        scene?.exit ? React.createElement(React.Fragment, null, React.createElement('dt', null, '出点'), React.createElement('dd', null, scene.exit)) : null,
        scene?.sensory ? React.createElement(React.Fragment, null, React.createElement('dt', null, '感官'), React.createElement('dd', null, scene.sensory)) : null,
      ),
    )),
  )
}

export function ChapterView({ readArtifact, writeArtifact, continueChapter, project, chapterId, initialTab = 'beats', outline, notify, onBack, registerFlush, onOpenChapter }) {
  const { tab, setTab, loaded, loading, loadError, draft, setDraft, original, editing, setEditing,
    saving, save, continuing, continueWriting, continueTitle, hasDraft, dirty } = useChapter({
    chapterId, initialTab, project, notify, registerFlush, readArtifact, writeArtifact, continueChapter,
  })

  const moveTab = delta => {
    const index = TABS.findIndex(item => item.id === tab)
    const target = TABS[(index + delta + TABS.length) % TABS.length]
    setTab(target.id)
    document.getElementById(`nf-tab-${target.id}`)?.focus?.()
  }

  const headingRef = React.useRef(null)
  // 进章后把焦点放到标题上：键盘/读屏用户不会停在已被卸载的列表行上。
  React.useEffect(() => {
    headingRef.current?.focus?.({ preventScroll: true })
  }, [chapterId])

  const chapters = React.useMemo(() => chapterMeta(outline), [outline])
  const index = chapters.findIndex(chapter => chapter?.id === chapterId)
  const meta = index >= 0 ? chapters[index] : null
  const previous = index > 0 ? chapters[index - 1] : null
  const following = index >= 0 && index < chapters.length - 1 ? chapters[index + 1] : null

  // 标签上直接给内容量：不点开也知道哪一页有东西。加载中先不显示，避免把上一章的数字带过来。
  const counts = loading ? {} : {
    beats: Array.isArray(loaded.beats?.scenes) && loaded.beats.scenes.length ? `${loaded.beats.scenes.length} 场` : '',
    draft: countChars(draft) ? `${countChars(draft)} 字${dirty ? ' · 未保存' : ''}` : '',
    review: Array.isArray(loaded.review?.findings) ? `${loaded.review.findings.length} 条` : '',
    summary: loaded.summary ? '有' : '',
  }

  // Esc 返回工作台（会先 flush 未保存草稿）；⌘/Ctrl+S 只在编辑草稿时接管。
  React.useEffect(() => {
    const onKey = event => {
      // 中文输入法组合期间的 Esc 是取消候选，不能当成返回。
      if (event.isComposing || event.keyCode === 229) return
      // 只接管面板内的按键；宿主侧栏/对话框里的 Esc 不该把章节关掉。
      if (event.target && event.target !== document.body && !event.target.closest?.('.nf-root')) return
      if (event.key === 'Escape') {
        event.preventDefault()
        onBack()
        return
      }
      if ((event.metaKey || event.ctrlKey) && String(event.key).toLowerCase() === 's') {
        // 只有真的会保存时才吃掉 ⌘S，别让它变成一次空操作。
        if (editing && dirty) {
          event.preventDefault()
          save()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBack, editing, dirty, save])

  const tabBody = () => {
    if (loading) return React.createElement('div', { className: 'nf-loading' }, React.createElement(Spinner), '取这一章…')
    // 当前标签什么内容都没有，又有真实错误：先报错误，不拿空态盖掉。
    if (loadError && !loaded[tab] && !(tab === 'draft' && draft)) {
      return React.createElement('div', { className: 'nf-error' }, loadError)
    }
    if (tab === 'beats') {
      return loaded.beats
        ? React.createElement(BeatsView, { data: loaded.beats })
        : React.createElement(Empty, { title: '还没有细纲' }, '继续炼到「章节草稿」，会按章生成场景卡。')
    }
    if (tab === 'review') {
      return loaded.review
        ? React.createElement(ReviewView, { data: loaded.review })
        : React.createElement(Empty, { title: '还没有审校结果' }, '草稿写完后，连续性审校会逐章给意见。')
    }
    if (tab === 'summary') {
      return loaded.summary
        ? React.createElement('div', { className: 'nf-prose' }, React.createElement(Markdown, { text: loaded.summary }))
        : React.createElement(Empty, { title: '还没有摘要' }, '写完草稿会同步生成摘要，供后面几章接着写。')
    }
    // 草稿
    if (!loaded.draft && !draft) {
      return React.createElement(Empty, { title: '这一章还没写' }, '继续炼到「章节草稿」，会一章一章写出来。')
    }
    return React.createElement('div', null,
      React.createElement('div', { className: 'nf-editor-bar' },
        React.createElement('span', { className: 'nf-muted', style: { fontSize: 11 } },
          `${countChars(draft)} 字${dirty ? ' · 有未保存修改' : ''}`),
        React.createElement('span', { className: 'nf-grow' }),
        editing
          ? React.createElement(React.Fragment, null,
            React.createElement(Button, { size: 'sm', variant: 'quiet', onClick: () => { setDraft(original); setEditing(false) } }, '放弃'),
            React.createElement(Button, { size: 'sm', variant: 'primary', onClick: save, busy: saving, disabled: !dirty, title: '保存本章草稿（⌘S）' }, '保存'),
          )
          : React.createElement(Button, { size: 'sm', variant: 'quiet', onClick: () => setEditing(true) }, Icon.pen, '编辑'),
      ),
      editing
        ? React.createElement('textarea', {
          className: 'nf-editor',
          value: draft,
          spellCheck: false,
          onChange: event => setDraft(event.target.value),
        })
        : React.createElement('div', { className: 'nf-prose is-reading' }, React.createElement(Markdown, { text: draft })),
    )
  }

  return React.createElement('div', { className: 'nf-chapter' },
    // 章节头分三行：导航 / 标题+主操作 / 场景信息。挤在一行会在窄屏上碎成两半。
    React.createElement('div', { className: 'nf-chapter-head' },
      React.createElement('div', { className: 'nf-chapter-crumbs' },
        React.createElement('button', {
          type: 'button', className: 'nf-btn nf-btn-quiet nf-btn-sm', onClick: onBack, title: '返回工作台（Esc）',
        }, Icon.back, '工作台'),
        React.createElement('span', { className: 'nf-chapter-code' }, chapterId),
      ),
      React.createElement('div', { className: 'nf-chapter-titlerow' },
        React.createElement('h2', {
          ref: headingRef, tabIndex: -1,
        }, meta?.title || `第 ${chapterId.replace(/^ch0?/, '')} 章`),
        React.createElement('span', { className: 'nf-grow' }),
        React.createElement(Button, {
          size: 'sm',
          variant: 'primary',
          busy: continuing,
          disabled: !hasDraft || dirty,
          title: continueTitle,
          onClick: continueWriting,
        }, Icon.plus, '续写本章'),
      ),
      (meta?.where || meta?.when || meta?.pov || (Array.isArray(meta?.cast) && meta.cast.length))
        ? React.createElement('div', { className: 'nf-chapter-sub' },
          meta?.where ? React.createElement('span', null, meta.where) : null,
          meta?.when ? React.createElement('span', null, meta.when) : null,
          meta?.pov ? React.createElement('span', null, meta.pov) : null,
          Array.isArray(meta?.cast) && meta.cast.length
            ? React.createElement('span', null, `出场：${meta.cast.join('、')}`)
            : null,
        )
        : null,
    ),

    React.createElement('div', {
      className: 'nf-tabs nf-flex nf-gap-[2px] nf-mb-[22px]', role: 'tablist', 'aria-label': '章节内容',
      onKeyDown: event => {
        if (event.key === 'ArrowRight') { event.preventDefault(); moveTab(1) }
        if (event.key === 'ArrowLeft') { event.preventDefault(); moveTab(-1) }
      },
    },
      TABS.map(item => React.createElement('button', {
        key: item.id,
        type: 'button',
        role: 'tab',
        id: `nf-tab-${item.id}`,
        'aria-selected': tab === item.id,
        'aria-controls': 'nf-chapter-panel',
        tabIndex: tab === item.id ? 0 : -1,
        className: `nf-tab${tab === item.id ? ' is-active' : ''}`,
        onClick: () => setTab(item.id),
      }, item.label, counts[item.id] ? React.createElement('small', null, counts[item.id]) : null)),
    ),

    React.createElement('div', { role: 'tabpanel', id: 'nf-chapter-panel', 'aria-labelledby': `nf-tab-${tab}` }, tabBody()),

    // 顺着读下去：读完一章直接进下一章，不用退回工作台再找。
    (previous || following)
      ? React.createElement('nav', { className: 'nf-chapter-nav', 'aria-label': '章节切换' },
        previous
          ? React.createElement('button', { type: 'button', className: 'is-prev', onClick: () => onOpenChapter?.(previous.id, tab) },
            React.createElement('small', null, '上一章'),
            React.createElement('span', null, `← ${previous.title || previous.id}`))
          : React.createElement('span', null),
        React.createElement('span', { className: 'nf-chapter-nav-hint' }, 'Esc 返回 · ⌘S 保存'),
        following
          ? React.createElement('button', { type: 'button', className: 'is-next', onClick: () => onOpenChapter?.(following.id, tab) },
            React.createElement('small', null, '下一章'),
            React.createElement('span', null, `${following.title || following.id} →`))
          : null,
      )
      : null,
  )
}
