// 宿主工具回归测试：novel_write 字节数、章节 id 宽度与缺失报错。

import test from 'node:test'
import assert from 'node:assert/strict'
import { createTools } from '../src/host/tools.js'

function makeProject(artifacts = {}) {
  return { id: 'p_test', title: '长夜将明', artifacts, params: { chapters: 120 }, stats: {} }
}

function makeEngine(project, { writeArtifact } = {}) {
  const contents = { 'draft/ch005': '第五章正文' }
  return {
    resolveProject: async () => project,
    getArtifact: async (_id, key) => (key in contents ? { key, kind: 'md', content: contents[key] } : null),
    writeArtifact: writeArtifact ?? (async (_id, key, value) => ({
      key,
      kind: value.kind,
      content: value.content,
      meta: { version: 4, bytes: 42 },
    })),
  }
}

test('novel_read：章 id 宽度跟随项目里实际的 draft/chNNN', async () => {
  const project = makeProject({ outline: { kind: 'json' }, 'draft/ch005': { kind: 'md', version: 1 } })
  const read = createTools(makeEngine(project)).find(item => item.name === 'novel_read')
  const value = await read.execute({ chapter: '5' })
  assert.equal(value.chapter, 'ch005')
  assert.equal(value.draft, '第五章正文')
})

test('novel_read：映射后没有该章产物时报 CHAPTER_NOT_FOUND，不静默返回 null', async () => {
  const project = makeProject({ outline: { kind: 'json' }, 'draft/ch005': { kind: 'md', version: 1 } })
  const read = createTools(makeEngine(project)).find(item => item.name === 'novel_read')
  await assert.rejects(
    () => read.execute({ chapter: '1' }),
    error => {
      assert.equal(error.code, 'CHAPTER_NOT_FOUND')
      assert.equal(error.status, 404)
      assert.equal(error.detail.chapter, 'ch001')
      assert.match(error.message, /ch005/)
      return true
    },
  )
})

test('novel_read：没有 draft key 时退回两位补零', async () => {
  const project = makeProject({ outline: { kind: 'json' } })
  const read = createTools(makeEngine(project)).find(item => item.name === 'novel_read')
  await assert.rejects(
    () => read.execute({ chapter: '3' }),
    error => {
      assert.equal(error.code, 'CHAPTER_NOT_FOUND')
      assert.equal(error.detail.chapter, 'ch03')
      assert.equal(error.detail.width, 2)
      return true
    },
  )
})

test('novel_read：只有 beats/chNNN 时也按实际宽度解析（细纲先于草稿落盘）', async () => {
  const project = makeProject({ outline: { kind: 'json' }, 'beats/ch005': { kind: 'json', version: 1 } })
  const engine = makeEngine(project)
  const beats = { scenes: [{ no: 1, goal: '确认三号柜里的声音' }] }
  engine.getArtifact = async (_id, key) => (
    key === 'beats/ch005' ? { key, kind: 'json', content: beats } : null
  )
  const read = createTools(engine).find(item => item.name === 'novel_read')
  const value = await read.execute({ chapter: '5' })
  assert.equal(value.chapter, 'ch005')
  assert.deepEqual(value.beats, beats)
  assert.equal(value.draft, null)
})

test('novel_write：bytes 取自 meta.bytes', async () => {
  const write = createTools(makeEngine(makeProject())).find(item => item.name === 'novel_write')
  const saved = await write.execute({ key: 'draft/ch01', content: '新正文' })
  assert.equal(saved.ok, true)
  assert.equal(saved.bytes, 42)
  assert.equal(saved.version, 4)
})

test('novel_write：meta 缺 bytes 时为 null', async () => {
  const engine = makeEngine(makeProject(), {
    writeArtifact: async (_id, key, value) => ({ key, kind: value.kind, content: value.content, meta: { version: 1 } }),
  })
  const write = createTools(engine).find(item => item.name === 'novel_write')
  const saved = await write.execute({ key: 'draft/ch01', content: '新正文' })
  assert.equal(saved.bytes, null)
})
