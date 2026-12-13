import test from 'node:test'
import assert from 'node:assert/strict'
import { buildTurnTiming } from '../src/client/index.js'

test('buildTurnTiming reports finite elapsed values and ok', () => {
  const timing = buildTurnTiming({ startedAt: 100, firstSentenceAt: 140, playAt: 190, ok: true })
  assert.deepEqual(timing, { firstSentenceMs: 40, ttsMs: 50, playMs: 90, ok: true })
  for (const value of [timing.firstSentenceMs, timing.ttsMs, timing.playMs]) assert.ok(Number.isFinite(value))
})

test('buildTurnTiming uses -1 when sentence or playback is missing and marks failure', () => {
  const timing = buildTurnTiming({ startedAt: 100, firstSentenceAt: 0, playAt: 0, ok: false })
  assert.deepEqual(timing, { firstSentenceMs: -1, ttsMs: -1, playMs: -1, ok: false })
})

test('buildTurnTiming rejects impossible timestamp order without inventing latency', () => {
  assert.deepEqual(buildTurnTiming({ startedAt: 200, firstSentenceAt: 150, playAt: 100, ok: false }), {
    firstSentenceMs: -1, ttsMs: -1, playMs: -1, ok: false,
  })
})
