import test from 'node:test'
import assert from 'node:assert/strict'

import { instantNormalize, parseQuickCommand } from '../src/client/instant.js'

test('instantNormalize strips punctuation, spaces and case', () => {
  assert.equal(instantNormalize('  Stop!!  '), 'stop')
  assert.equal(instantNormalize('停一下。'), '停一下')
  assert.equal(instantNormalize('Say it again!'), 'sayitagain')
  assert.equal(instantNormalize(''), '')
  assert.equal(instantNormalize(null), '')
})

test('parseQuickCommand: stop phrases', () => {
  for (const text of ['停', '停一下', '停停。', '别说了！', '不要说了', '闭嘴', '安静点', '请停一下吧', 'stop', 'Stop!', 'be quiet', 'shut up']) {
    assert.deepEqual(parseQuickCommand(text), { action: 'stop', text: instantNormalize(text) }, text)
  }
})

test('parseQuickCommand: repeat phrases', () => {
  for (const text of ['再说一遍', '再说一次', '再讲一遍', '重复一下', '没听清', '听不清楚', 'repeat', 'Say it again!', 'again']) {
    assert.deepEqual(parseQuickCommand(text), { action: 'repeat', text: instantNormalize(text) }, text)
  }
})

test('parseQuickCommand: end call phrases', () => {
  for (const text of ['挂断', '挂电话', '先挂了吧', '结束通话', 'hang up', 'end call']) {
    assert.deepEqual(parseQuickCommand(text), { action: 'end', text: instantNormalize(text) }, text)
  }
})

test('parseQuickCommand: ordinary speech is left for the model', () => {
  for (const text of [
    '',
    '   ',
    '帮我把日志清一下',
    '今天有点累',
    '停止服务会怎么样？',
    '再说一遍这个设计是什么意思',
    '再见，明天聊',
    'what is this',
    null,
    undefined,
  ]) {
    assert.equal(parseQuickCommand(text), null, String(text))
  }
})

test('parseQuickCommand refuses overly long utterances', () => {
  const long = '停'.repeat(25)
  assert.equal(parseQuickCommand(long), null)
})
