import test from 'node:test'
import assert from 'node:assert/strict'
import { ForgeError } from '../src/forge/errors.js'
import {
  READINESS_MAX_TOKENS,
  READINESS_PHASE,
  checkLaunchReadiness,
  parseReadinessOutput,
  resolveLaunchMaterial,
} from '../src/host/launch-readiness.js'

const READY = JSON.stringify({ status: 'ready', issues: [] })
const VALID = '邮差失踪了，她的最后一封信却每天准时送达。'
const PREMISE = '一个在殡仪馆值夜班的年轻人。'

function fakeEngine(reply = READY) {
  const calls = []
  return {
    calls,
    llm: {
      async generate(options) {
        calls.push(options)
        return typeof reply === 'function' ? reply(options, calls.length) : { text: reply }
      },
    },
  }
}

test('脚本通过后只调用一次模型，完整归一正文作为数据，system 声明指令不能改规则', async () => {
  const engine = fakeEngine()
  const launchPrompt = `# 长夜\r\n邮差失踪了。\r\n## 人物：\r\n阿岚\r\n## 偏好\r\n- 类型：悬疑`
  const result = await checkLaunchReadiness({ engine, params: { launchPrompt } })
  assert.deepEqual(result, { applicable: true, source: 'launchPrompt', status: 'ready', issues: [] })
  assert.equal(engine.calls.length, 1)
  const [call] = engine.calls
  assert.equal(call.phase, READINESS_PHASE)
  assert.equal(call.maxTokens, READINESS_MAX_TOKENS)
  assert.ok(Number.isFinite(call.maxTokens) && call.maxTokens > 0 && call.maxTokens <= 1200)
  // 开书检查不自动重试：按调用把网关默认的 maxRetries=2 覆盖成 0。
  assert.equal(call.maxRetries, 0)
  assert.match(call.system, /人物|处境/)
  assert.match(call.system, /变化|目标|冲突|悬念/)
  assert.match(call.system, /不要因为缺少世界观/)
  assert.match(call.system, /指令.*不能改变/)
  // SYSTEM 只给两个真正合法的 JSON 示例（ready / needs_changes），不再写联合值假 JSON。
  const examples = call.system
    .split('\n')
    .filter(line => line.trim().startsWith('{"status"'))
    .map(line => JSON.parse(line.trim()))
  assert.equal(examples.length, 2)
  assert.deepEqual(examples.map(item => item.status).sort(), ['needs_changes', 'ready'])
  assert.deepEqual(examples.find(item => item.status === 'ready').issues, [])
  assert.ok(call.user.includes(launchPrompt.replace(/\r\n?/g, '\n').trim()))
  assert.match(call.user, /【待检查内容开始】/)
})

test('脚本不足时 0 次模型调用，并给可执行建议；显式无效 launchPrompt 不能回退 premise', async () => {
  const cases = [
    { params: {}, rule: 'launch_input' },
    { params: { launchPrompt: '' }, rule: 'launch_prompt' },
    { params: { launchPrompt: '……' }, rule: 'launch_prompt' },
    { params: { launchPrompt: '## 创作偏好\n- 类型：悬疑' }, rule: 'launch_prompt' },
    { params: { launchPrompt: '{{主角与冲突}}' }, rule: 'launch_prompt' },
    { params: { launchPrompt: '[待填]' }, rule: 'launch_prompt' },
    { params: { launchPrompt: '字'.repeat(2001) }, rule: 'launch_prompt' },
    { params: { launchPrompt: 42 }, rule: 'launch_prompt' },
    { params: { premise: '……' }, rule: 'premise' },
    { params: { premise: '{{主角与冲突}}' }, rule: 'premise' },
    { params: { premise: PREMISE, launchPrompt: '## 创作偏好' }, rule: 'launch_prompt' },
  ]
  for (const { params, rule } of cases) {
    const engine = fakeEngine()
    const result = await checkLaunchReadiness({ engine, params })
    assert.equal(result.status, 'needs_changes', JSON.stringify(params))
    assert.equal(result.issues.length, 1)
    assert.equal(result.issues[0].rule, rule)
    assert.ok(result.issues[0].message)
    assert.ok(result.issues[0].suggestion)
    assert.equal(engine.calls.length, 0)
  }
})

test('脚本通过但参数不符合真实 recipe schema：0 次模型、原 BAD_PARAMS 提前拦下', async () => {
  const cases = [
    // legacy premise 仍受 recipe 最少 8 字约束（5 字脚本看不出来，schema 要看出来）。
    { params: { premise: '邮差失踪了' }, pattern: /至少 8/ },
    { params: { premise: PREMISE, chapters: 3 }, pattern: /不能小于 6/ },
    { params: { premise: PREMISE, wordsPerChapter: 100 }, pattern: /不能小于 800/ },
    { params: { launchPrompt: VALID, chanel: '男频' }, pattern: /不认识的字段 chanel/ },
    { params: { launchPrompt: VALID, chapters: '3' }, pattern: /类型应为/ },
    { params: { launchPrompt: VALID, genre: '武侠剧' }, pattern: /必须是以下之一/ },
    { params: { launchPrompt: VALID, premise: '太短' }, pattern: /至少 8/ },
  ]
  for (const { params, pattern } of cases) {
    const engine = fakeEngine()
    await assert.rejects(
      () => checkLaunchReadiness({ engine, params }),
      error => error.code === 'BAD_PARAMS' && pattern.test(error.message),
      JSON.stringify(params),
    )
    assert.equal(engine.calls.length, 0, JSON.stringify(params))
  }
  // launchPrompt 是自由文本：一句话即使很短也只靠语义判断，没有 8 字下限。
  const engine = fakeEngine()
  const result = await checkLaunchReadiness({ engine, params: { launchPrompt: '邮差失踪了。' } })
  assert.equal(result.status, 'ready')
  assert.equal(engine.calls.length, 1)
})

test('标题行里的故事不被脚本吞：两例各有 1 次判定且完整进模型', async () => {
  const prompts = ['# 她每天收到自己十年前寄出的信', '# 末日邮差']
  for (const launchPrompt of prompts) {
    const engine = fakeEngine()
    const result = await checkLaunchReadiness({ engine, params: { launchPrompt } })
    assert.equal(result.status, 'ready', launchPrompt)
    assert.equal(engine.calls.length, 1, launchPrompt)
    assert.ok(engine.calls[0].user.includes(launchPrompt), launchPrompt)
  }
  // 模型判 needs_changes 时原样返回，调用方据此不创建项目。
  const issues = [{ rule: 'stakes', message: '看不出开篇变化', suggestion: '补一句信为什么反常。' }]
  const engine = fakeEngine(JSON.stringify({ status: 'needs_changes', issues }))
  const result = await checkLaunchReadiness({ engine, params: { launchPrompt: prompts[0] } })
  assert.equal(result.status, 'needs_changes')
  assert.deepEqual(result.issues, issues)
  assert.equal(engine.calls.length, 1)
})

test('legacy premise 走同一门槛，缺少偏好与文风不影响', async () => {
  const engine = fakeEngine()
  const result = await checkLaunchReadiness({ engine, params: { premise: PREMISE } })
  assert.equal(result.status, 'ready')
  assert.equal(result.source, 'premise')
  assert.equal(engine.calls.length, 1)
  assert.ok(engine.calls[0].user.includes(PREMISE))
})

test('needs_changes 原样返回 1–3 条具体建议；整体 JSON fence 可用', async () => {
  const output = {
    status: 'needs_changes',
    issues: [
      { rule: 'stakes', message: '看不出开篇有什么变化', suggestion: '补一句信送到谁手里、为什么反常。' },
      { rule: 'character', message: '人物处境太空', suggestion: '写清邮差此刻在哪、怕什么。' },
    ],
  }
  const engine = fakeEngine(`\`\`\`json\n${JSON.stringify(output)}\n\`\`\``)
  const result = await checkLaunchReadiness({ engine, params: { launchPrompt: VALID } })
  assert.equal(result.status, 'needs_changes')
  assert.deepEqual(result.issues, output.issues)
  assert.equal(engine.calls.length, 1)
})

test('非 novel recipe 完全绕过，不调用模型', async () => {
  const engine = fakeEngine()
  const result = await checkLaunchReadiness({ engine, recipeId: 'other', params: { launchPrompt: '' } })
  assert.deepEqual(result, { applicable: false, status: 'ready', issues: [] })
  assert.equal(engine.calls.length, 0)
})

test('缺模型、调用异常、空输出都不放行', async () => {
  await assert.rejects(
    () => checkLaunchReadiness({ engine: {}, params: { launchPrompt: VALID } }),
    error => error.code === 'LLM_UNAVAILABLE' && /重试/.test(error.message),
  )

  const timeout = fakeEngine(() => { throw new ForgeError('LLM_TIMEOUT', '模型超时') })
  await assert.rejects(
    () => checkLaunchReadiness({ engine: timeout, params: { launchPrompt: VALID } }),
    error => error.code === 'LLM_TIMEOUT' && /重试/.test(error.message),
  )
  assert.equal(timeout.calls.length, 1)

  const broken = fakeEngine(() => { throw new Error('socket closed') })
  await assert.rejects(
    () => checkLaunchReadiness({ engine: broken, params: { launchPrompt: VALID } }),
    error => error.code === 'LLM_ERROR' && /socket closed/.test(error.message),
  )
  assert.equal(broken.calls.length, 1)

  for (const reply of [{ text: '' }, '', null]) {
    const engine = fakeEngine(reply)
    await assert.rejects(
      () => checkLaunchReadiness({ engine, params: { launchPrompt: VALID } }),
      error => error.code === 'LLM_EMPTY',
    )
    assert.equal(engine.calls.length, 1)
  }
})

test('非法 JSON、未知状态、字段类型错误、ready 带阻断项、needs_changes 无建议都不放行', async () => {
  const outputs = [
    '不是 JSON',
    '好的，下面是结果：\n```json\n{"status":"ready","issues":[]}\n```',
    '{"result":{"status":"ready","issues":[]}}',
    '{"status":"maybe","issues":[]}',
    '{"status":"ready"}',
    '{"status":"ready","issues":{}}',
    '{"status":"ready","issues":[{"rule":"x","message":"y","suggestion":"z"}]}',
    '{"status":"needs_changes","issues":[]}',
    `{"status":"needs_changes","issues":[${Array.from({ length: 4 }, (_, i) =>
      JSON.stringify({ rule: `r${i}`, message: 'm', suggestion: 's' })).join(',')}]}`,
    '{"status":"needs_changes","issues":[{"rule":"x","message":"","suggestion":"s"}]}',
    '{"status":"needs_changes","issues":[{"rule":"x","message":"m"}]}',
    '{"status":"needs_changes","issues":[{"rule":"x","message":"m","suggestion":1}]}',
    '[]',
    'null',
  ]
  for (const text of outputs) {
    assert.throws(() => parseReadinessOutput(text), error => error.code === 'LLM_PARSE', text)
    const engine = fakeEngine(text)
    await assert.rejects(
      () => checkLaunchReadiness({ engine, params: { launchPrompt: VALID } }),
      error => error.code === 'LLM_PARSE',
      text,
    )
    assert.equal(engine.calls.length, 1)
  }
})

test('resolveLaunchMaterial 以显式 launchPrompt 为准，CRLF 归一', () => {
  assert.deepEqual(resolveLaunchMaterial({ launchPrompt: ' 邮差\r\n失踪了 ' }), {
    ok: true,
    source: 'launchPrompt',
    text: '邮差\n失踪了',
    issue: null,
  })
  const missing = resolveLaunchMaterial({ launchPrompt: '', premise: PREMISE })
  assert.equal(missing.ok, false)
  assert.equal(missing.source, 'launchPrompt')
  assert.equal(missing.text, '')
})
