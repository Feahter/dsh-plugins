import assert from 'node:assert/strict'
import { test } from 'node:test'

import { stripInjected, recentTurns } from '../host/context.js'

const INJECTED = [
  {
    type: 'user/message',
    data: { role: 'user', content: [{ type: 'text', text: 'Current runtime context. This snapshot supersedes earlier ones.' }] },
  },
  {
    type: 'user/message',
    data: { role: 'user', content: [{ type: 'text', text: '<system-reminder>\nA skill is a reusable set of instructions.\n</system-reminder>' }] },
  },
  {
    type: 'user/message',
    data: { role: 'user', content: [{ type: 'text', text: 'Time sampled while preparing turn 1, step 1: 2026-12-08' }] },
  },
]

const HUMAN = {
  type: 'user/message',
  data: { role: 'user', content: [{ type: 'text', text: '把何书宇的会议挪到周三。' }] },
}

test('stripInjected removes reminder blocks but keeps the human sentence', () => {
  assert.equal(stripInjected('<system-reminder>x</system-reminder>'), '')
  assert.equal(stripInjected('Current runtime context. x'), '')
  assert.equal(stripInjected('把会议挪到周三。<system-reminder>x</system-reminder>'), '把会议挪到周三。')
})

test('recentTurns drops runtime-injected user messages from the context', () => {
  const turns = recentTurns([...INJECTED, HUMAN], { turns: 6 })
  assert.deepEqual(turns, [{ role: 'user', text: '把何书宇的会议挪到周三。' }])
})
