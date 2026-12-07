import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ForgeEngine } from '../src/forge/engine.js'
import { novelRecipe } from '../src/recipes/novel/index.js'
import { randomLaunchPrompt } from '../client-src/ideas.js'
import { validateLaunchPrompt, validatePremise, splitLaunchPrompt } from '../src/recipes/novel/launch-prompt.js'

const premise = '一个在殡仪馆值夜班的年轻人。'

test('100 次随机生成均含可开书的种子、偏好和持续文风', () => {
  for (let i = 0; i < 100; ++i) {
    const text = randomLaunchPrompt()
    const { preferences, style } = splitLaunchPrompt(text)
    assert.ok(validateLaunchPrompt(text).ok && text.length <= 2000)
    assert.match(text, /^## 创作偏好$/m)
    assert.match(text, /^## 持续文风$/m)
    for (const label of ['类型', '频道', '标签', '卖点']) assert.ok(preferences.includes(`- ${label}：`))
    assert.ok(style)
  }
})

test('splitLaunchPrompt normalizes line endings and accepts headings with or without a space', () => {
  assert.deepEqual(splitLaunchPrompt('  邮差失踪了  '), {
    seed: '邮差失踪了', preferences: '', style: '', raw: '邮差失踪了',
  })
  assert.deepEqual(splitLaunchPrompt(' 种子\r\n##创作偏好\r\n- 类型：科幻\r## 持续文风\r短句 '), {
    seed: '种子', preferences: '- 类型：科幻', style: '短句',
    raw: '种子\n##创作偏好\n- 类型：科幻\n## 持续文风\n短句',
  })
})

test('任意标题与未知章节进入 seed，1–6 级标题、尾冒号与别名都识别', () => {
  const raw = [
    '# 长夜将明',
    '邮差失踪了，她的最后一封信却每天准时送达。',
    '## 人物',
    '阿岚把信按邮戳排好。',
    '### 偏好：',
    '- 类型：悬疑',
    '#### 写作风格：',
    '短句',
    '##### 其他',
    '这条不是元数据，不能吞掉。',
    '###### 文风',
    '更冷',
  ].join('\n')
  const split = splitLaunchPrompt(raw)
  assert.equal(split.raw, raw)
  assert.match(split.seed, /^# 长夜将明/)
  assert.match(split.seed, /阿岚把信按邮戳排好/)
  assert.match(split.seed, /这条不是元数据，不能吞掉/)
  assert.equal(split.preferences, '- 类型：悬疑')
  assert.equal(split.style, '短句\n\n更冷')
})

test('同名章节合并保留，后续未知章节不会被首节截断', () => {
  const split = splitLaunchPrompt([
    '# 书名',
    '## 创作偏好',
    '第一条',
    '## 突发',
    '街口的灯灭了。',
    '## 创作偏好：',
    '第二条',
    '## 持续文风',
    '短句',
  ].join('\n'))
  assert.equal(split.preferences, '第一条\n\n第二条')
  assert.equal(split.style, '短句')
  assert.match(split.seed, /# 书名/)
  assert.match(split.seed, /## 突发\n街口的灯灭了。/)
})

test('脚本只挡空/纯标点/超长/仅标题偏好/占位，不挡一句话或任意结构', () => {
  for (const text of ['', '  ', '……', '# 标题', '## 创作偏好', '## 创作偏好\n- 类型：科幻',
    '- 类型：科幻', '{{主角与冲突}}', '[待填]', '字'.repeat(2001), null, 42]) {
    assert.equal(validateLaunchPrompt(text).ok, false, JSON.stringify(text))
  }
  for (const text of ['邮差失踪了。', '一个人醒来。', '# 书名\n正文只有一句。', '## 人物\n阿岚。',
    '## 其他\n灯灭了。', '## 偏好\n- 类型：实验\n\n## 人物\n邮差失踪了。\n\n## 写作风格\n冷']) {
    assert.equal(validateLaunchPrompt(text).ok, true, text)
  }
  const checked = validateLaunchPrompt('## 创作偏好\n- 类型：科幻')
  assert.match(checked.message, /故事/)
  assert.match(checked.suggestion, /邮差/)
})

test('标题行里有故事的交给脚本通过，纯章节标签才挡；标题文字不被吞掉', () => {
  const cases = [
    '# 她每天收到自己十年前寄出的信',
    '# 末日邮差',
    '# 人物：阿岚',
    '## 长夜将明\n正文只有一句。',
    '## 其他\n灯灭了。',
  ]
  for (const text of cases) {
    assert.equal(validateLaunchPrompt(text).ok, true, text)
    // 标题文字必须完整留在 seed 里交给模型，而不是被脚本吞掉。
    assert.ok(splitLaunchPrompt(text).seed.includes(text.split('\n')[0]), text)
  }
  // 空标题、纯结构标签、已知偏好/文风章节仍算脚本不足。
  for (const text of ['#', '#   ', '# 标题', '# 书名', '## 人物', '## 故事', '# 故事核：',
    '## 创作偏好\n- 类型：悬疑', '## 文风\n短句', '## 创作偏好']) {
    assert.equal(validateLaunchPrompt(text).ok, false, text)
  }
  // legacy premise 同一套标题规则，只是仍受 recipe 的最少 8 字约束（预检负责）。
  assert.equal(validatePremise('# 末日邮差').ok, true)
  assert.equal(validatePremise('# 标题').ok, false)
})

test('engine creates old and new projects, prepares updates and rejects invalid params', async t => {
  const root = await mkdtemp(join(tmpdir(), 'nf-launch-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const engine = new ForgeEngine({ root, recipes: [novelRecipe] })
  const create = params => engine.createProject({ params })
  const legacy = await create({ premise })
  assert.equal(legacy.params.genre, '悬疑')
  const created = await create({ launchPrompt: ' 邮差失踪了\r\n##创作偏好\r\n- 类型：科幻 ' })
  assert.equal(created.params.genre, '通用')
  assert.equal(created.params.launchPrompt, '邮差失踪了\n##创作偏好\n- 类型：科幻')
  const arbitrary = await create({ launchPrompt: '# 长夜\n邮差失踪了\n## 人物\n阿岚' })
  assert.equal(arbitrary.params.launchPrompt, '# 长夜\n邮差失踪了\n## 人物\n阿岚')
  const both = await create({ premise, launchPrompt: '邮差失踪了', genre: '科幻' })
  assert.equal(both.params.premise, premise)
  assert.equal(both.params.genre, '科幻')
  assert.equal((await engine.getProject(both.id)).params.launchPrompt, '邮差失踪了')
  assert.equal((await engine.updateProject(both.id, { params: { chapters: 24 } })).params.genre, '科幻')
  const patchedLegacy = await engine.updateProject(legacy.id, { params: { launchPrompt: ' 邮差失踪了 ' } })
  assert.equal(patchedLegacy.params.launchPrompt, '邮差失踪了')
  // 旧项目改开书正文时保留原类型；只有新建才补「通用」。
  assert.equal(patchedLegacy.params.genre, '悬疑')
  for (const launchPrompt of ['', '  ', '……', '# 标题', '## 创作偏好', '## 创作偏好\n- 类型：科幻', '- 类型：科幻', '{{主角与冲突}}', '字'.repeat(2001), null]) {
    const checked = validateLaunchPrompt(launchPrompt)
    assert.equal(checked.ok, false)
    await assert.rejects(create({ launchPrompt }), { code: 'BAD_PARAMS', message: checked.message })
  }
  await assert.rejects(create({}), /anyOf/)
  await assert.rejects(create({ premise: '太短' }), /至少 8/)
  await assert.rejects(create({ launchPrompt: '邮差失踪了', chanel: '男频' }), /不认识的字段 chanel/)
})
