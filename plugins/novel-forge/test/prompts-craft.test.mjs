import test from 'node:test'
import assert from 'node:assert/strict'

import { createPrompts } from '../src/recipes/novel/prompts/zh.js'
import { splitLaunchPrompt } from '../src/recipes/novel/launch-prompt.js'
import { createFakeCtx, SAMPLE_PARAMS } from './fixtures/novel-fixtures.mjs'

const STAGES = [
  'pitch',
  'premise',
  'bible',
  'characters',
  'spine',
  'opener',
  'volumeChapters',
  'beats',
  'draft',
  'summary',
  'canonPatch',
  'review',
  'revise',
  'blurb',
]

const SYSTEM_LIMIT = 2500

test('14 个 builder 都能用假 ctx 调用，system 均不超过 2500 字符', () => {
  const prompts = createPrompts()
  const lengths = []

  for (const stage of STAGES) {
    const build = prompts[stage]
    assert.equal(typeof build, 'function', `${stage} 不是 builder`)

    const out = build(createFakeCtx())
    assert.equal(typeof out.system, 'string', `${stage} 的 system 不是字符串`)
    assert.equal(typeof out.user, 'string', `${stage} 的 user 不是字符串`)

    lengths.push([stage, out.system.length])
    assert.ok(
      out.system.length <= SYSTEM_LIMIT,
      `${stage} 的 system 有 ${out.system.length} 字符，超过 ${SYSTEM_LIMIT}`
    )
  }

  console.log('\nsystem 长度（上限 %d）：', SYSTEM_LIMIT)
  for (const [stage, length] of lengths) console.log('  %s: %d', stage.padEnd(16), length)

  assert.equal(lengths.length, STAGES.length)
})

test('2000 字开书 prompt 分段进入 pitch，完整进入 premise，JSON 契约保留', () => {
  const prompts = createPrompts()
  const tail = `\n\n## 创作偏好\n偏${'好'.repeat(500)}\n\n## 持续文风\n风${'格'.repeat(500)}`
  const launchPrompt = '种'.repeat(2000 - tail.length) + tail
  const ctx = { params: { launchPrompt, title: '书'.repeat(80), premise: '旧故事核标记', seed: '旧母题标记', genre: '武侠',
    sellingPoint: '旧卖点标记', tone: '旧文风标记', styleGuide: '旧样本标记', protagonistGender: '女', chapters: 100, wordsPerChapter: 3000 },
    pitch: { promise: '已有定位标记', sellingPoint: '位'.repeat(3000) } }
  const pitch = prompts.pitch(ctx)
  const premise = prompts.premise(ctx)
  const bodies = ['故事种子', '用户创作偏好', '文风与尺度'].map(label => pitch.user.split(`【${label}】\n`)[1].split('\n\n')[0])
  assert.match(bodies[0], /^种+…（已截断）$/)
  assert.match(bodies[1], /^偏好+…（已截断）$/)
  assert.match(bodies[2], /^风格+…（已截断）$/)
  bodies.forEach((body, i) => assert.ok(body.length <= [800, 400, 400][i]))
  assert.ok(bodies.join('').length <= 1200)
  assert.ok(pitch.user.length <= 4000)
  assert.ok(premise.user.length <= 6000)
  assert.ok(premise.user.includes(launchPrompt))
  assert.match(premise.user, /主角性别：女/)
  assert.match(premise.system, /以开书 prompt 为准/)
  for (const [name, result] of Object.entries({ pitch, premise })) {
    assert.doesNotMatch(result.user, /旧(?:故事核|母题|卖点|文风|样本)标记|武侠/)
    const legacy = prompts[name]({ params: { ...ctx.params, launchPrompt: '' } })
    const sample = result => JSON.parse(result.user.match(/```json\n([\s\S]+)\n```$/)[1])
    assert.deepEqual(sample(result), sample(legacy))
  }
})

test('任意标题/未知章节/重复别名与原始正文持续进入 pitch 和 premise', () => {
  const launchPrompt = [
    '# 长夜将明',
    '邮差失踪了，她的最后一封信却每天准时送达。',
    '## 人物',
    '她叫阿岚，怕黑。',
    '## 创作偏好',
    '- 类型：悬疑',
    '## 文风：',
    '短句',
    '## 写作风格',
    '更冷',
  ].join('\n')
  const split = splitLaunchPrompt(launchPrompt)
  assert.match(split.seed, /^# 长夜将明/)
  assert.match(split.seed, /她叫阿岚/)
  assert.equal(split.preferences, '- 类型：悬疑')
  assert.equal(split.style, '短句\n\n更冷')

  const prompts = createPrompts()
  const ctx = createFakeCtx({
    params: { ...SAMPLE_PARAMS, launchPrompt, premise: '旧故事核标记', seed: '旧母题标记', genre: '旧类型标记' },
  })
  const pitch = prompts.pitch(ctx)
  const premise = prompts.premise(ctx)
  assert.match(pitch.user, /# 长夜将明/)
  assert.match(pitch.user, /她叫阿岚/)
  assert.match(pitch.user, /短句/)
  assert.match(premise.user, /# 长夜将明/)
  assert.match(premise.user, /她叫阿岚/)
  assert.ok(premise.user.includes(launchPrompt))
  assert.doesNotMatch(pitch.user, /旧(?:故事核|母题|类型)标记/)
})

test('premise：读者诊断、三种读法、故事核、核心物件都进了 system；user 契约含新字段', () => {
  const prompts = createPrompts()
  const out = prompts.premise(createFakeCtx())

  for (const keyword of ['三种读法', '读者', '故事核', '物件']) {
    assert.ok(out.system.includes(keyword), `premise system 缺「${keyword}」`)
  }

  assert.ok(out.user.includes('readers'), 'premise user 契约缺 readers 字段')
  assert.ok(out.user.includes('alternates'), 'premise user 契约缺 alternates 字段')
})

test('bible：核心设定与约束排第二，升级阶梯只用于力量体系类型', () => {
  const prompts = createPrompts()
  for (const genre of ['科幻', '悬疑', '都市', '言情', '历史', '恐怖', '通用', '奇幻', '武侠', '玄幻', '仙侠']) {
    const ctx = createFakeCtx()
    ctx.params = { ...ctx.params, genre }
    const { system, user } = prompts.bible(ctx)
    assert.match(system, /一句话世界→核心设定与约束/)
    assert.match(user, /## 一句话世界[^\n]*\n## 核心设定与约束/)
    assert.ok(system.length <= SYSTEM_LIMIT)
    if (['奇幻', '武侠', '玄幻', '仙侠'].includes(genre)) {
      assert.match(system, /3–5 级升级阶梯/)
      assert.match(user, /获得方式、规则边界、代价、3–5 级升级阶梯/)
    } else {
      assert.doesNotMatch(system, /升级阶梯/)
      assert.doesNotMatch(user, /升级阶梯/)
      assert.match(system, /这个设定能做什么、代价是什么、在什么条件下失效、三条不可违背的硬约束/)
    }
  }
})

test('draft：预期三段式、落点三选一、一个场景一设定都在；且不出现「不是…而是」', () => {
  const prompts = createPrompts()
  const out = prompts.draft(createFakeCtx())

  for (const keyword of ['预期', '落点', '一个场景']) {
    assert.ok(out.system.includes(keyword), `draft system 缺「${keyword}」`)
  }

  assert.ok(!out.system.includes('不是…而是'), 'draft system 里出现了它自己要禁的「不是…而是」')
})

test('draft 和 review 对齐落差、五维及利害的单章契约', () => {
  const prompts = createPrompts()
  const draft = prompts.draft(createFakeCtx()).system
  for (const text of ['500–800', '两句内', '五维', '谁失去什么', '转场显式标时空']) {
    assert.ok(draft.includes(text), text)
  }
  const review = prompts.review(createFakeCtx()).system
  for (const text of ['五维', '任取 500 字', '缺 ≥3 维记 warn', '谁失去什么', '70–85%', '高唤醒点 >2 只作 note']) {
    assert.ok(review.includes(text), text)
  }
})

test('review：三闸、机器读数与修复动作都在 system 里', () => {
  const prompts = createPrompts()
  const out = prompts.review(createFakeCtx())

  for (const keyword of ['认知负荷', '预期', '自我嵌入', '机器读数']) {
    assert.ok(out.system.includes(keyword), `review system 缺「${keyword}」`)
  }

  assert.ok(out.user.includes('【机器读数】'), 'review user 缺【机器读数】段')
  assert.ok(out.user.includes('无机器读数'), 'review user 在无读数时缺显式兜底')
  assert.match(out.system, /逐字.*8–120/)
  assert.match(out.user, /findings\[\]\.quote/)
  assert.match(out.user, /"quote"\s*:\s*"[^"\n]+"/)
})

test('review：逐项核对本章对读者的承诺', () => {
  const prompts = createPrompts()
  const item = {
    id: 'ch01',
    goal: '夺回账册',
    conflict: '守门人认出了她',
    hookType: '反转',
    hookText: '反杀前夜',
    hookStrength: 4,
  }
  const { system, user } = prompts.review(createFakeCtx({ item }))
  assert.match(user, /【本章对读者的承诺】/)
  for (const expected of ['章目标：夺回账册', '冲突：守门人认出了她', '章末钩子类型：反转', '章末钩子内容：反杀前夜', '章末钩子强度：4']) {
    assert.ok(user.includes(expected), expected)
  }
  assert.match(system, /逐项核对【本章对读者的承诺】.*只在章纲层兑现.*记 warn.*章卡承诺未兑现.*延后理由.*记 note/)
  const partial = prompts.review(createFakeCtx({ item: { hookText: item.hookText } })).user
  assert.match(partial, /章末钩子内容：反杀前夜/)
  assert.doesNotMatch(partial, /章目标：|冲突：|章末钩子强度：/)
  for (const empty of [{}, { hookStrength: 0 }]) {
    const emptyUser = prompts.review(createFakeCtx({ item: empty })).user
    assert.match(emptyUser, /【本章对读者的承诺】\s*（章卡未填写承诺，跳过此项核对。）/)
    assert.doesNotMatch(emptyUser, /\b(?:undefined|null)\b/)
  }
})

test('review：机器读数按 ctx.craftStats 渲染成读者可用的数字', () => {
  const prompts = createPrompts()
  const ctx = createFakeCtx()
  // 用 checkDraft 的真实 stats 形状，不手写别名键。
  ctx.craftStats = {
    cjk: 3200,
    paragraphs: 41,
    sceneCount: 6,
    sentences: 210,
    avgSentenceLen: 18.4,
    maxSentenceLen: 41,
    shortSentenceRatio: 32.5,
    dialogueRatio: 0.32,
    sensoryPer1k: 7.1,
    abstractEmotionPer1k: 2.2,
    adverbPer1k: 4.5,
    aiMarkerCount: 1,
    nameDensity: 2.3,
  }

  const out = prompts.review(ctx)
  for (const expected of [
    '全章 3200 字',
    '平均句长 18.4 字',
    '最长句 41 字',
    '对话比 32%',
    '感官密度 7.1/千字',
    '抽象情绪密度 2.2/千字',
    'AI 标记 1 处',
    '活跃人名 2.3 个/1500 字',
  ]) {
    assert.ok(out.user.includes(expected), `review user 未渲染「${expected}」`)
  }
})

test('review：中文体检逐项抽句并显示四个读数', () => {
  const ctx = createFakeCtx()
  ctx.craftStats = { dePer100: 6, beiPer100: 1.5, short8Per200: 2, nominalPer1k: 30 }
  const { system, user } = createPrompts().review(ctx)
  assert.match(system, /中文体检逐项抽句.*须引原句/)
  for (const symptom of ['抽象名词作主语', '弱动词＋抽象名词', '被动滥用', '的的不休', '长定语前置', '连接词冗余', '伪术语']) {
    assert.ok(system.includes(symptom), symptom)
  }
  for (const reading of ['「的」密度 6/百字', '「被」密度 1.5/百字', '短句（≤8 字）2 句/200 字', '名词化密度 30/千字']) {
    assert.ok(user.includes(reading), reading)
  }
})

test('review：0 是有效读数，不能被当成缺失隐藏', () => {
  const prompts = createPrompts()
  const ctx = createFakeCtx()
  ctx.craftStats = {
    cjk: 1500,
    paragraphs: 20,
    sceneCount: 4,
    sentences: 80,
    avgSentenceLen: 12,
    maxSentenceLen: 24,
    shortSentenceRatio: 40,
    dialogueRatio: 0,
    sensoryPer1k: 5,
    abstractEmotionPer1k: 0,
    adverbPer1k: 3,
    aiMarkerCount: 0,
    nameDensity: 0,
  }

  const out = prompts.review(ctx)
  assert.ok(out.user.includes('AI 标记 0 处'), 'AI 标记 0 处被隐藏')
  assert.ok(out.user.includes('抽象情绪密度 0/千字'), '抽象情绪 0 被隐藏')
  assert.ok(out.user.includes('对话比 0%'), '对话比 0 被隐藏')
})

test('revise：修改顺序为 结构 → 场景 → 句子 → 字词', () => {
  const prompts = createPrompts()
  const out = prompts.revise(createFakeCtx())

  const start = out.system.indexOf('修改顺序')
  assert.ok(start >= 0, 'revise system 缺「修改顺序」')

  const orderBlock = out.system.slice(start)
  const positions = ['结构', '场景', '句子', '字词'].map((word) => {
    const at = orderBlock.indexOf(word)
    assert.ok(at >= 0, `revise system 缺「${word}」`)
    return [word, at]
  })

  for (let i = 1; i < positions.length; i += 1) {
    assert.ok(
      positions[i - 1][1] < positions[i][1],
      `revise 顺序错误：${positions[i - 1][0]} 应排在 ${positions[i][0]} 之前`
    )
  }
})

test('新条款：段长与章末落点、beats 单场信息与 function、人物 need/wound/lie/exit 都在', () => {
  const prompts = createPrompts()
  const ctx = createFakeCtx()

  const draft = prompts.draft(ctx)
  for (const keyword of ['段落中位 20–80 字', '不许连续三段同长', '章末停在动作或画面']) {
    assert.ok(draft.system.includes(keyword), `draft system 缺「${keyword}」`)
  }

  const beats = prompts.beats(ctx)
  for (const keyword of ['每场只新增一个信息或一个人物', '同场有台词的具名角色 ≤4', 'scenes[].function']) {
    assert.ok(beats.user.includes(keyword), `beats user 契约缺「${keyword}」`)
  }
  assert.ok(beats.user.includes('"function":'), 'beats 示例缺 function 字段')

  const characters = prompts.characters(ctx)
  for (const field of ['need', 'wound', 'lie', 'exit']) {
    assert.ok(
      characters.user.includes(`cast[].${field}`),
      `characters user 契约缺 cast[].${field}`
    )
    assert.ok(
      characters.user.includes(`"${field}":`),
      `characters 示例缺 ${field} 字段`
    )
  }
})
