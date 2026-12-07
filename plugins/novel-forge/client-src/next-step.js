// 「下一步」：把「现在最该做什么」收敛成一个动作，顶栏主按钮与总览提示共用同一口径。
// 判定顺序与 use-run.js 的 resumeStage() 保持一致：审稿门优先，否则第一个未完成的阶段。
import { STAGES } from './strings.js'

const stageById = id => STAGES.find(stage => stage.id === id) ?? null

const indexOf = id => {
  const index = STAGES.findIndex(stage => stage.id === id)
  return index < 0 ? 0 : index + 1
}

/** 与 use-run.js 的 resumeStage 同口径：第一个不是 done 的阶段，全部完成则回 premise。 */
export function resumeTarget(project) {
  return STAGES.find(item => (project?.stages?.[item.id]?.status ?? 'idle') !== 'done') ?? STAGES[0]
}

/**
 * @param {object|null} project 项目快照（可能还没加载完）
 * @returns {{
 *   kind: 'approve'|'stage'|'done',
 *   stageId: string|null, index: number, title: string,
 *   label: string, detail: string, gateStage: string|null
 * }}
 */
export function nextStep(project) {
  const gate = project?.pendingReview
  if (gate) {
    // 服务端给了下一段就听它的；nextStages 缺失/为空时退回与 resumeStage 一致的目标，
    // 不能退回 gate.stage（那会和真正启动的阶段对不上）。
    const targetId = Array.isArray(gate.nextStages) ? gate.nextStages[0] : null
    const target = stageById(targetId) ?? resumeTarget(project)
    return {
      kind: 'approve',
      stageId: target?.id ?? null,
      index: target ? indexOf(target.id) : 0,
      title: target?.title ?? '',
      label: '确认并继续',
      detail: target
        ? `审稿门停在「${STAGES.find(item => item.id === gate.stage)?.title ?? gate.stage}」，确认后接着炼「${target.title}」。`
        : '审稿门停在这一批产物上，确认后继续。',
      gateStage: gate.stage ?? null,
    }
  }

  const stage = STAGES.find(item => (project?.stages?.[item.id]?.status ?? 'idle') !== 'done') ?? null
  if (!stage) {
    return {
      kind: 'done',
      stageId: null,
      index: 0,
      title: '',
      label: '全部完成',
      detail: '九步都炼完了。可以导出 Markdown / EPUB，或点「重跑本步」回炉再打磨。',
      gateStage: null,
    }
  }

  return {
    kind: 'stage',
    stageId: stage.id,
    index: indexOf(stage.id),
    title: stage.title,
    label: `继续 · ${stage.title}`,
    detail: stage.note || '',
    gateStage: null,
  }
}

/** 顶栏主按钮的可见文案：运行中优先，其次跟随下一步。 */
export function primaryLabel(next, running) {
  if (running) return '运行中…'
  if (!next) return '继续'
  return next.kind === 'done' ? '全部完成' : next.label
}

/** 阶段在阶段轨里的序号标签：01 故事核心。 */
export function stageOrdinal(id) {
  const index = STAGES.findIndex(stage => stage.id === id)
  return index < 0 ? '' : String(index + 1).padStart(2, '0')
}
