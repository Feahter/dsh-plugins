import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { createMemoryStore, parseMemoryTime } from '../host/memory.js'

function tempPath() {
  return join(mkdtempSync(join(tmpdir(), 'vc-memory-unit-')), 'memory.json')
}

function makeClock(start = 1_700_000_000_000) {
  let clock = start
  return () => (clock += 10)
}

test('parseMemoryTime accepts ISO strings and epoch milliseconds', () => {
  assert.equal(parseMemoryTime('2026-12-21T09:00:00.000Z'), '2026-12-21T09:00:00.000Z')
  assert.equal(parseMemoryTime(1_700_000_000_000), '2023-11-14T22:13:20.000Z')
  assert.equal(parseMemoryTime('1700000000000'), '2023-11-14T22:13:20.000Z')
  assert.equal(parseMemoryTime('not a date'), null)
  assert.equal(parseMemoryTime(''), null)
  assert.equal(parseMemoryTime(null), null)
  assert.equal(parseMemoryTime('2026-02-30'), null)
  assert.equal(parseMemoryTime('2026-13-01'), null)
  assert.equal(parseMemoryTime('2026-02-28'), '2026-02-28T00:00:00.000Z')
  assert.equal(parseMemoryTime('2024-02-29'), '2024-02-29T00:00:00.000Z')
  assert.equal(parseMemoryTime('2026-02-29'), null)
})

test('add writes a record and list reads it back after reopening the file', async () => {
  const path = tempPath()
  const now = makeClock()
  const store = createMemoryStore({ path, now })

  const record = await store.add({
    taskId: 'vc-task-1',
    sessionId: 's-1',
    title: '改登录页文案',
    summary: '文案改成口语版了。',
    status: 'done',
    at: '2026-12-21T09:02:00.000Z',
    dispatchedAt: '2026-12-21T09:00:00.000Z',
    task: '把登录页文案改得更口语',
    utterance: '改下登录页文案',
  })
  assert.match(record.id, /^mem-/)
  assert.equal(record.title, '改登录页文案')
  assert.equal(record.at, '2026-12-21T09:02:00.000Z')
  assert.equal(record.dispatchedAt, '2026-12-21T09:00:00.000Z')
  assert.equal(record.feedback, '')
  assert.equal(record.feedbackAt, null)

  const reopened = createMemoryStore({ path })
  const result = await reopened.list()
  assert.equal(result.total, 1)
  assert.deepEqual(result.records[0], record)
  const file = JSON.parse(readFileSync(path, 'utf8'))
  assert.equal(file.version, 1)
  assert.equal(file.records.length, 1)
  assert.equal(file.records[0].summary, '文案改成口语版了。')
})

test('list is newest first and supports keyword search across title, summary, feedback and task text', async () => {
  const path = tempPath()
  const store = createMemoryStore({ path, now: makeClock() })
  await store.add({
    title: '改登录页文案',
    summary: 'README 的 API 段落也补了',
    task: '把登录页文案改口语',
    at: '2026-12-21T09:00:00.000Z',
  })
  await store.add({
    title: '查资料',
    summary: '查到了三个方案',
    task: '调研语音记忆方案',
    at: '2026-12-21T10:00:00.000Z',
    feedback: '老板说要更口语一点',
  })
  await store.add({
    title: '整理 README',
    summary: '补充了安装步骤',
    at: '2026-12-21T11:00:00.000Z',
  })

  const all = await store.list()
  assert.deepEqual(all.records.map((record) => record.title), ['整理 README', '查资料', '改登录页文案'])

  const readme = await store.list({ q: 'readme' })
  assert.equal(readme.total, 2)
  assert.deepEqual(readme.records.map((record) => record.title), ['整理 README', '改登录页文案'])

  const both = await store.list({ q: 'README 口语' })
  assert.equal(both.total, 1)
  assert.equal(both.records[0].title, '改登录页文案')

  const feedback = await store.list({ q: '老板 口语' })
  assert.equal(feedback.total, 1)
  assert.equal(feedback.records[0].title, '查资料')

  const missing = await store.list({ q: '根本没有这个词' })
  assert.deepEqual(missing, { records: [], total: 0 })
})

test('list filters inclusively by at time and paginates', async () => {
  const path = tempPath()
  const store = createMemoryStore({ path, now: makeClock() })
  for (const [title, at] of [
    ['第一条', '2026-12-20T10:00:00.000Z'],
    ['第二条', '2026-12-21T10:00:00.000Z'],
    ['第三条', '2026-12-22T10:00:00.000Z'],
  ]) {
    await store.add({ title, summary: title + '的结果', at })
  }

  const from = await store.list({ from: '2026-12-21T10:00:00.000Z' })
  assert.deepEqual(from.records.map((record) => record.title), ['第三条', '第二条'])

  const inclusive = await store.list({
    from: '2026-12-21T10:00:00.000Z',
    to: '2026-12-22T10:00:00.000Z',
  })
  assert.deepEqual(inclusive.records.map((record) => record.title), ['第三条', '第二条'])

  const epoch = Date.parse('2026-12-22T10:00:00.000Z')
  const onlyLast = await store.list({ to: epoch, from: Date.parse('2026-12-22T10:00:00.000Z') })
  assert.deepEqual(onlyLast.records.map((record) => record.title), ['第三条'])

  const page = await store.list({ limit: 1, offset: 1 })
  assert.equal(page.total, 3)
  assert.deepEqual(page.records.map((record) => record.title), ['第二条'])
})

test('feedback can be attached by id or taskId and survives reopening', async () => {
  const path = tempPath()
  const store = createMemoryStore({ path, now: makeClock() })
  const first = await store.add({ title: '改文案', summary: '改好了', taskId: 't-1' })
  const second = await store.add({ title: '改文案', summary: '又改了一版', taskId: 't-1' })

  const byId = await store.updateFeedback({ id: first.id, feedback: '这次不够口语' })
  assert.equal(byId.feedback, '这次不够口语')
  assert.ok(byId.feedbackAt)

  const byTask = await store.updateFeedback({ taskId: 't-1', feedback: '第二版可以' })
  assert.equal(byTask.id, second.id)
  assert.equal(byTask.feedback, '第二版可以')

  const missing = await store.updateFeedback({ taskId: 'nope', feedback: '不存在' })
  assert.equal(missing, null)

  const reopened = createMemoryStore({ path })
  const result = await reopened.list({ q: '口语' })
  assert.equal(result.total, 1)
  assert.equal(result.records[0].id, first.id)
  const latest = await reopened.list()
  assert.equal(latest.records[0].feedback, '第二版可以')
})

test('the record cap drops the oldest entries', async () => {
  const path = tempPath()
  const store = createMemoryStore({ path, now: makeClock(), limit: 2 })
  await store.add({ title: '一', summary: '一的结果', at: '2026-12-21T09:00:00.000Z' })
  await store.add({ title: '二', summary: '二的结果', at: '2026-12-21T10:00:00.000Z' })
  await store.add({ title: '三', summary: '三的结果', at: '2026-12-21T11:00:00.000Z' })

  const result = await store.list()
  assert.deepEqual(result.records.map((record) => record.title), ['三', '二'])
  const file = JSON.parse(readFileSync(path, 'utf8'))
  assert.deepEqual(file.records.map((record) => record.title), ['二', '三'])
  assert.equal(await store.count(), 2)
})

test('concurrent additions are serialized and none are lost', async () => {
  const path = tempPath()
  let clock = 1_700_000_000_000
  const store = createMemoryStore({ path, now: () => (clock += 1) })
  await Promise.all(
    Array.from({ length: 12 }, (_, index) =>
      store.add({ title: '并发任务 ' + index, summary: '结果 ' + index, at: clock + index }),
    ),
  )
  const result = await store.list({ limit: 100 })
  assert.equal(result.total, 12)
  assert.equal(new Set(result.records.map((record) => record.title)).size, 12)
})

test('an unreadable file is preserved and the store recovers on the next write', async () => {
  const path = tempPath()
  writeFileSync(path, 'not json at all', 'utf8')
  const warnings = []
  const store = createMemoryStore({ path, now: makeClock(), logger: { warn: (line) => warnings.push(line) } })

  assert.deepEqual((await store.list()).records, [])
  assert.ok(warnings.length > 0)

  const record = await store.add({ title: '恢复后写一条', summary: '新文件可用' })
  assert.equal((await store.list()).records[0].id, record.id)
  const backups = readdirSync(join(path, '..')).filter((name) => name.startsWith('memory.json.corrupt-'))
  assert.equal(backups.length, 1)
  assert.equal(readFileSync(join(path, '..', backups[0]), 'utf8'), 'not json at all')
})

test('invalid records are rejected', async () => {
  const path = tempPath()
  const store = createMemoryStore({ path, now: makeClock() })
  await assert.rejects(() => store.add({ title: '', summary: '有摘要' }), /title/)
  await assert.rejects(() => store.add({ title: '有标题', summary: '' }), /summary/)
  await assert.rejects(() => store.updateFeedback({ feedback: '不错' }), /id 或 taskId/)
  await assert.rejects(() => store.updateFeedback({ id: 'x', feedback: '' }), /feedback/)
  await assert.rejects(
    () => store.add({ title: '有标题', summary: '有摘要', at: 'garbage' }),
    /at 必须是 ISO 时间或毫秒时间戳/,
  )
  await assert.rejects(
    () => store.add({ title: '有标题', summary: '有摘要', at: '2026-02-30' }),
    /at 必须是 ISO 时间或毫秒时间戳/,
  )
  await assert.rejects(
    () => store.add({ title: '有标题', summary: '有摘要', dispatchedAt: 'garbage' }),
    /dispatchedAt 必须是 ISO 时间或毫秒时间戳/,
  )
})

test('two store instances sharing one path serialize writes in-process', async () => {
  const path = tempPath()
  const a = createMemoryStore({ path, now: makeClock() })
  const b = createMemoryStore({ path, now: makeClock(1_700_000_001_000) })
  const results = await Promise.allSettled([
    a.add({ title: 'from-A', summary: 'A 的结果' }),
    b.add({ title: 'from-B', summary: 'B 的结果' }),
  ])
  assert.deepEqual(results.map((result) => result.status), ['fulfilled', 'fulfilled'])
  const titles = (await createMemoryStore({ path }).list()).records.map((record) => record.title).sort()
  assert.deepEqual(titles, ['from-A', 'from-B'])
})

test('feedback on a corrupt file is a clear error and preserves the bad file', async () => {
  const path = tempPath()
  const now = makeClock()
  writeFileSync(path, '{bad json', 'utf8')
  const store = createMemoryStore({ path, now, logger: { warn() {} } })
  await assert.rejects(
    () => store.updateFeedback({ id: 'mem-x', feedback: '不错' }),
    (error) => error.status === 500 && error.code === 'memory-corrupt' && /损坏/.test(error.message),
  )
  const backups = readdirSync(join(path, '..')).filter((name) => name.startsWith('memory.json.corrupt-'))
  assert.equal(backups.length, 1)
  assert.equal(readFileSync(join(path, '..', backups[0]), 'utf8'), '{bad json')
})

test('a failed corrupt-file backup aborts the write instead of overwriting it', async () => {
  const path = tempPath()
  const now = () => 123_456
  const backup = path + '.corrupt-' + now()
  mkdirSync(backup)
  writeFileSync(path, '{bad json', 'utf8')
  const store = createMemoryStore({ path, now, logger: { warn() {} } })
  await assert.rejects(
    () => store.add({ title: '新记录', summary: '不该覆盖坏文件' }),
    (error) => error.status === 500 && error.code === 'memory-corrupt' && /备份失败/.test(error.message),
  )
  assert.equal(readFileSync(path, 'utf8'), '{bad json')
})

test('a new record older than every kept record is rejected instead of silently dropped', async () => {
  const path = tempPath()
  const store = createMemoryStore({ path, limit: 2, now: makeClock() })
  await store.add({ title: '二', summary: '二的结果', at: '2026-12-21T10:00:00.000Z' })
  await store.add({ title: '三', summary: '三的结果', at: '2026-12-21T11:00:00.000Z' })
  await assert.rejects(
    () => store.add({ title: '早', summary: '很早的结果', at: '2026-12-21T09:00:00.000Z' }),
    (error) => error.status === 409 && error.code === 'memory-evicted' && /未保存/.test(error.message),
  )
  const result = await store.list()
  assert.deepEqual(result.records.map((record) => record.title), ['三', '二'])
})
