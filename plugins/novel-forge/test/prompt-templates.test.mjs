import test from 'node:test'
import assert from 'node:assert/strict'
import { createTemplateLibrary, isBuiltin } from '../client-src/promptTemplates.js'
import { MAX_LAUNCH_PROMPT, splitLaunchPrompt, validateLaunchPrompt } from '../src/recipes/novel/launch-prompt.js'
import { checkLaunchReadiness } from '../src/host/launch-readiness.js'
import { createPrompts } from '../src/recipes/novel/prompts/zh.js'
import { buildPacket } from '../src/recipes/novel/packet.js'

function fakeStorage(initial) {
  const key = 'dsh-novel-forge.promptTemplates.v1'
  return {
    value: initial,
    getItem(name) { assert.equal(name, key); return this.value ?? null },
    setItem(name, value) { assert.equal(name, key); this.value = value },
  }
}

test('内置只读，用户模板可增删改并从同一存储读取', () => {
  const storage = fakeStorage()
  const library = createTemplateLibrary(storage)
  const builtins = library.listTemplates()
  assert.ok(builtins.length >= 3 && builtins.every(item => isBuiltin(item.id)))
  const [builtin] = builtins
  assert.throws(() => library.updateTemplate(builtin.id, '改名', '正文'), /内置模板只读/)
  assert.throws(() => library.deleteTemplate(builtin.id), /内置模板只读/)
  builtin.text = '污染外部副本'
  assert.notEqual(library.listTemplates()[0].text, builtin.text)
  const first = library.saveTemplate(' 同名 ', '正文一')
  const second = library.saveTemplate('同名', '正文二')
  assert.match(first.id, /^user:/)
  assert.notEqual(first.id, second.id)
  const reloaded = createTemplateLibrary(storage)
  assert.deepEqual(reloaded.listTemplates().slice(-2), [first, second])
  assert.deepEqual(reloaded.updateTemplate(first.id, '改名', '新正文'), { ...first, name: '改名', text: '新正文' })
  reloaded.deleteTemplate(second.id)
  assert.equal(library.listTemplates().filter(item => !isBuiltin(item.id)).length, 1)
  assert.throws(() => reloaded.deleteTemplate(second.id), /找不到该模板/)
})

test('网文模板覆盖立项、细纲、爽点钩子与长期记忆，未填故事不调用模型', async () => {
  const library = createTemplateLibrary(fakeStorage())
  const template = library.listTemplates().find(item => item.id === 'builtin:webnovel')
  assert.equal(template?.name, '网文开书')
  assert.ok(template.text.length <= MAX_LAUNCH_PROMPT)
  for (const concept of ['读者画像', '付费/免费', '追更理由', '金手指', '代价', '日更目标',
    '力量体系', '人物卡', '总纲/分卷', '章纲', '章末钩子', '设定版本', '事件时间线',
    '未回收伏笔', '战力/境界/资源', '情绪曲线', '作者确认', '不OOC', '不达标先修订']) {
    assert.ok(template.text.includes(concept), `网文模板缺少：${concept}`)
  }
  assert.throws(() => library.updateTemplate(template.id, '改名', '正文'), /内置模板只读/)
  const checked = validateLaunchPrompt(template.text)
  assert.equal(checked.ok, false)
  assert.match(checked.message, /占位/)
  let calls = 0
  const result = await checkLaunchReadiness({
    engine: { llm: { generate: async () => { calls++; throw new Error('未填故事不应调用模型') } } },
    params: { launchPrompt: template.text },
  })
  assert.equal(result.status, 'needs_changes')
  assert.equal(calls, 0)
})

test('填好网文种子后全文进入开书与立项，持续规则进入逐章材料且可另存', async () => {
  const library = createTemplateLibrary(fakeStorage())
  const template = library.listTemplates().find(item => item.id === 'builtin:webnovel')
  const story = '被逐出宗门的账房能看见功法欠下的寿命债，为救妹妹，他必须替仇家清偿一笔无法偿还的旧账；每次转移债务，自己都会失去一段记忆。'
  const launchPrompt = template.text.replace(/\{\{故事种子[^}]*\}\}/, story)
  assert.equal(validateLaunchPrompt(launchPrompt).ok, true)
  const parts = splitLaunchPrompt(launchPrompt)
  assert.ok(parts.seed.length <= 800 && parts.preferences.length <= 400 && parts.style.length <= 400)
  let call
  const result = await checkLaunchReadiness({
    engine: { llm: { generate: async options => { call = options; return { text: '{"status":"ready","issues":[]}' } } } },
    params: { launchPrompt },
  })
  assert.equal(result.status, 'ready')
  assert.ok(call.user.includes(launchPrompt))
  const prompts = createPrompts()
  const ctx = { params: { launchPrompt, chapters: 100, wordsPerChapter: 3000 } }
  assert.ok(prompts.premise(ctx).user.includes(launchPrompt))
  const pitch = prompts.pitch(ctx)
  for (const section of [parts.seed, parts.preferences, parts.style]) assert.ok(pitch.user.includes(section))
  const packet = buildPacket({ params: ctx.params })
  assert.ok(packet.sections.style.includes(parts.style))
  assert.doesNotMatch(packet.sections.style, /…（已截断）/)
  const saved = library.saveTemplate('我的网文开书', launchPrompt)
  assert.equal(library.listTemplates().find(item => item.id === saved.id).text, launchPrompt)
  assert.equal(library.listTemplates().find(item => item.id === template.id).text, template.text)
})

test('名称、正文和 50 条上限，失败保留数据', () => {
  const storage = fakeStorage()
  const library = createTemplateLibrary(storage)
  for (const name of ['', ' ', '字'.repeat(41)]) assert.throws(() => library.saveTemplate(name, '正文'), /名称/)
  for (const text of ['', ' ', '字'.repeat(2001)]) assert.throws(() => library.saveTemplate('模板', text), /正文/)
  for (let i = 0; i < 50; ++i) library.saveTemplate('字'.repeat(40), '字'.repeat(2000))
  const saved = storage.value
  assert.throws(() => library.saveTemplate('多一个', '正文'), /50/)
  assert.equal(storage.value, saved)
})

test('坏 JSON、错误形状、禁用存储和配额失败保留原数据', () => {
  const message = /模板库无法读写，当前正文仍可使用/
  for (const damaged of ['{', '{}', '{"templates":[null]}']) {
    const storage = fakeStorage(damaged)
    const library = createTemplateLibrary(storage)
    assert.throws(() => library.listTemplates(), message)
    assert.throws(() => library.saveTemplate('模板', '正文'), message)
    assert.equal(storage.value, damaged)
  }
  assert.throws(() => createTemplateLibrary({ getItem() { throw new Error('disabled') } }).listTemplates(), message)
  const storage = fakeStorage('{"templates":[]}')
  storage.setItem = () => { throw new Error('quota') }
  assert.throws(() => createTemplateLibrary(storage).saveTemplate('模板', '正文'), message)
  assert.equal(storage.value, '{"templates":[]}')
})
