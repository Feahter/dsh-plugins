// 「下一步」与视图记忆的纯逻辑回归：不渲染、不碰宿主。
// 判定顺序要和 use-run.js 的 resumeStage() 一致，否则顶栏按钮说东、实际跑西。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nextStep, primaryLabel, stageOrdinal } from '../client-src/next-step.js'
import { readView, writeView, VIEW_KEY_PREFIX } from '../client-src/nav-memory.js'
import { STAGES } from '../client-src/strings.js'

const projectWith = statuses => ({
  stages: Object.fromEntries(Object.entries(statuses).map(([id, status]) => [id, { status }])),
})

test('没有阶段状态时，下一步是第一个阶段（故事核心）', () => {
  const next = nextStep(null)
  assert.equal(next.kind, 'stage')
  assert.equal(next.stageId, 'premise')
  assert.equal(next.index, 1)
  assert.equal(next.label, '继续 · 故事核心')
})

test('跳过已完成的阶段，停在第一个未完成的阶段', () => {
  const next = nextStep(projectWith({ premise: 'done', bible: 'done', characters: 'done' }))
  assert.equal(next.stageId, 'spine')
  assert.equal(next.index, 4)
  assert.equal(next.label, '继续 · 情感脊柱')
})

test('partial / error / skipped 都算未完成，与续跑口径一致', () => {
  for (const status of ['partial', 'error', 'skipped', 'paused']) {
    const next = nextStep(projectWith({ premise: 'done', bible: status }))
    assert.equal(next.stageId, 'bible', status)
  }
})

test('审稿门优先：下一步是「确认并继续」，并指向门后的阶段', () => {
  const next = nextStep({
    ...projectWith({ premise: 'done' }),
    pendingReview: { stage: 'outline', at: '2026-11-30T00:00:00.000Z', nextStages: ['draft'] },
  })
  assert.equal(next.kind, 'approve')
  assert.equal(next.stageId, 'draft')
  assert.equal(next.title, '章节草稿')
  assert.equal(next.label, '确认并继续')
  assert.equal(next.gateStage, 'outline')
  assert.match(next.detail, /卷章大纲/)
  assert.match(next.detail, /章节草稿/)
})

test('审稿门缺少 / 空 nextStages 时，退回「第一个未完成阶段」，与 resumeStage 同口径', () => {
  // 空数组时旧实现会退回 gate.stage（draft），但真正启动会回到第一个未完成阶段。
  for (const pendingReview of [{ stage: 'draft' }, { stage: 'draft', nextStages: [] }]) {
    const fresh = nextStep({ stages: {}, pendingReview })
    assert.equal(fresh.kind, 'approve')
    assert.equal(fresh.stageId, 'premise')

    const midway = nextStep({
      ...projectWith({ premise: 'done', bible: 'done', characters: 'done', spine: 'done', outline: 'done' }),
      pendingReview,
    })
    assert.equal(midway.stageId, 'draft')
    assert.equal(midway.index, 6)
  }
})

test('九个阶段都完成后是 done，且没有可继续的动作', () => {
  const allDone = projectWith(Object.fromEntries(STAGES.map(stage => [stage.id, 'done'])))
  const next = nextStep(allDone)
  assert.equal(next.kind, 'done')
  assert.equal(next.stageId, null)
  assert.equal(next.label, '全部完成')
})

test('主按钮文案：运行中 > 下一步 > 全部完成', () => {
  assert.equal(primaryLabel(nextStep(null), true), '运行中…')
  assert.equal(primaryLabel(nextStep(null), false), '继续 · 故事核心')
  const done = nextStep(projectWith(Object.fromEntries(STAGES.map(stage => [stage.id, 'done']))))
  assert.equal(primaryLabel(done, false), '全部完成')
})

test('阶段序号是两位数字，未知阶段给空串', () => {
  assert.equal(stageOrdinal('premise'), '01')
  assert.equal(stageOrdinal('blurb'), '09')
  assert.equal(stageOrdinal('nope'), '')
})

test('localStorage 读写抛异常时静默降级', () => {
  const broken = {
    getItem() { throw new Error('SecurityError') },
    setItem() { throw new Error('SecurityError') },
  }
  assert.equal(readView('p1', broken), null)
  assert.equal(writeView('p1', 'draft', broken), false)
})

// ------------------------------------------------------------------ 视图记忆
function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    map,
  }
}

test('视图记忆读写：只认已知阶段', () => {
  const storage = memoryStorage()
  assert.equal(writeView('p1', 'draft', storage), true)
  assert.equal(storage.map.get(`${VIEW_KEY_PREFIX}p1`), '{"stage":"draft"}')
  assert.equal(readView('p1', storage), 'draft')
  assert.equal(writeView('p1', 'beats', storage), false, 'beats 不是阶段')
  assert.equal(readView('p1', storage), 'draft', '非法写入不能覆盖旧值')
})

test('视图记忆：损坏 JSON / 未知值 / 无存储都安静返回 null', () => {
  const broken = memoryStorage({ [`${VIEW_KEY_PREFIX}p1`]: '{oops' })
  assert.equal(readView('p1', broken), null)
  const unknown = memoryStorage({ [`${VIEW_KEY_PREFIX}p1`]: '{"stage":"chapter"}' })
  assert.equal(readView('p1', unknown), null)
  assert.equal(readView('p1', null), null)
  assert.equal(readView('', memoryStorage()), null)
})
