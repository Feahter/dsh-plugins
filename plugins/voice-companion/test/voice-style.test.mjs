import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'

import { VOICE_CATALOG, VOICE_IDS, normalizeVoiceMap, selectVoice } from '../host/voice.js'
import { VOICES, createSentenceSpeaker } from '../host/tts.js'
import { VOICE_STYLES, applyVoiceStyle, decodePcmWav, encodePcmWav, upstreamVoiceFor } from '../host/voice-style.js'
import { VOICE_OPTIONS } from '../src/client/characters.js'
import { normalizeProfile } from '../src/client/voice-profile.js'

const SAMPLE_RATE = 24_000
const hash = (buffer) => createHash('sha256').update(buffer).digest('hex')

function makePcmWav({ frames = 2400, frequency = 220 } = {}) {
  const samples = new Float32Array(frames)
  for (let i = 0; i < frames; i += 1) {
    samples[i] = Math.sin((2 * Math.PI * frequency * i) / SAMPLE_RATE) * 0.4
  }
  return encodePcmWav(samples, SAMPLE_RATE)
}

function makeChunkedWav({ frequency = 330 } = {}) {
  const pcm = makePcmWav({ frequency })
  const data = pcm.subarray(44)
  const junk = Buffer.alloc(28)
  const fmt = pcm.subarray(12, 36)
  const header = Buffer.alloc(12 + 8 + junk.length + fmt.length + 8)
  header.write('RIFF', 0)
  header.writeUInt32LE(header.length + data.length - 8, 4)
  header.write('WAVE', 8)
  let offset = 12
  header.write('JUNK', offset)
  header.writeUInt32LE(junk.length, offset + 4)
  offset += 8 + junk.length
  fmt.copy(header, offset)
  offset += fmt.length
  header.write('data', offset)
  header.writeUInt32LE(data.length, offset + 4)
  offset += 8
  return Buffer.concat([header, data])
}

test('voice catalog: eight selectable voices covering the new styles', () => {
  assert.equal(VOICE_CATALOG.length, 8)
  assert.equal(VOICE_IDS.length, VOICE_CATALOG.length)
  assert.equal(new Set(VOICE_IDS).size, VOICE_CATALOG.length)
  assert.deepEqual(VOICES, VOICE_IDS)
  for (const label of ['温柔女声', '沉稳男声', '活泼少年', '粤语女声']) {
    assert.ok(VOICE_CATALOG.some((voice) => voice.label === label), `missing ${label}`)
  }
  for (const id of ['stella', 'tide', 'gentle', 'steady', 'youth', 'magnetic', 'news', 'cantonese']) {
    assert.ok(VOICE_IDS.includes(id), `missing catalog id ${id}`)
  }
})

test('voice catalog: new ids survive client voice maps and selection', () => {
  assert.deepEqual(normalizeVoiceMap({ base: 'gentle', bright: 'youth', soft: 'cantonese' }, VOICES), {
    base: 'gentle',
    bright: 'youth',
    soft: 'cantonese',
  })
  assert.equal(selectVoice({ character: 'whale', text: '好的', voiceMap: { base: 'steady' }, available: VOICES }), 'steady')
})

test('client picker and saved profile accept exactly the host catalog voices', () => {
  assert.deepEqual(VOICE_OPTIONS.map((voice) => voice.id), [...VOICE_IDS])
  const saved = normalizeProfile({
    map: { base: 'gentle', bright: 'youth', soft: 'cantonese' },
    speed: 1.1,
    pitch: -1,
  })
  assert.deepEqual(saved.map, { base: 'gentle', bright: 'youth', soft: 'cantonese' })
  const restarted = normalizeProfile(JSON.parse(JSON.stringify(saved)))
  assert.deepEqual(restarted.map, { base: 'gentle', bright: 'youth', soft: 'cantonese' })
  assert.equal(restarted.speed, 1.1)
  assert.equal(restarted.pitch, -1)
})

test('style presets are deterministic, valid WAV, and audibly different from their base', () => {
  const sources = { stella: makePcmWav({ frequency: 220 }), tide: makePcmWav({ frequency: 160 }) }
  const outputs = new Map()
  for (const id of VOICE_IDS) {
    const style = VOICE_STYLES[id]
    assert.ok(style, id)
    const source = sources[style.base]
    const once = applyVoiceStyle(source, id)
    const twice = applyVoiceStyle(source, id)
    assert.ok(Buffer.isBuffer(once), id)
    assert.equal(hash(once), hash(twice), `${id} must be deterministic`)
    assert.ok(decodePcmWav(once).samples.length > 0, `${id} must decode`)
    if (id !== 'stella' && id !== 'tide') {
      assert.notEqual(hash(once), hash(source), `${id} must not reuse its base WAV`)
      outputs.set(id, once)
    }
  }
  assert.equal(new Set([...outputs.values()].map(hash)).size, outputs.size)
})

test('base voices keep the upstream bytes untouched', () => {
  const source = makePcmWav()
  assert.equal(applyVoiceStyle(source, 'stella'), source)
  assert.equal(applyVoiceStyle(source, 'tide'), source)
  assert.equal(upstreamVoiceFor('gentle'), 'stella')
  assert.equal(upstreamVoiceFor('magnetic'), 'tide')
  assert.equal(upstreamVoiceFor('cantonese'), 'stella')
})

test('decodePcmWav accepts extra chunks (macOS say layout)', () => {
  const chunked = makeChunkedWav()
  const decoded = decodePcmWav(chunked)
  assert.equal(decoded.sampleRate, SAMPLE_RATE)
  assert.equal(decoded.samples.length, 2400)
  const styled = applyVoiceStyle(chunked, 'cantonese')
  assert.ok(decodePcmWav(styled).samples.length > 0)
})

function makeSpeaker({ onSay } = {}) {
  const calls = []
  const sayCalls = []
  const speaker = createSentenceSpeaker({
    apiKey: async () => 'test-key',
    fetchImpl: async (url, init) => {
      const body = JSON.parse(init.body)
      calls.push({ url: String(url), body })
      const wav = body.voice_id === 'tide' ? makePcmWav({ frequency: 160 }) : makePcmWav({ frequency: 220 })
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'audio/wav' },
        arrayBuffer: async () => wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength),
      }
    },
    sayImpl: async (text, sayVoice, signal) => {
      sayCalls.push({ text, sayVoice, signal })
      if (onSay) return onSay({ text, sayVoice, signal })
      return makePcmWav({ frequency: 330 })
    },
  })
  return { speaker, calls, sayCalls }
}

test('speaker: every catalog voice returns distinct audio and maps to a legal upstream voice', async () => {
  const { speaker, calls, sayCalls } = makeSpeaker()
  const hashes = new Map()
  for (const id of VOICES) {
    const result = await speaker.speak('你好呀。', { voiceId: id })
    assert.equal(result.voiceId, id)
    assert.ok(result.wav.length > 44, id)
    const upstream = calls.at(-1)?.body?.voice_id
    if (id === 'cantonese') {
      assert.equal(sayCalls.length, 1)
    } else {
      assert.equal(upstream, VOICE_STYLES[id].base, id)
    }
    hashes.set(id, hash(result.wav))
  }
  assert.equal(new Set(hashes.values()).size, VOICES.length)
  assert.ok(calls.every((entry) => entry.body.voice_id === 'stella' || entry.body.voice_id === 'tide'))
})

test('speaker: local dialect voice is optional and falls back to the shaped base voice', async () => {
  const { speaker, calls } = makeSpeaker({ onSay: async () => { throw new Error('no Sinji') } })
  const result = await speaker.speak('你好呀。', { voiceId: 'cantonese' })
  assert.equal(result.voiceId, 'cantonese')
  assert.equal(calls.at(-1).body.voice_id, 'stella')
  assert.notEqual(hash(result.wav), hash(applyVoiceStyle(makePcmWav({ frequency: 220 }), 'stella')))
})

test('speaker: cache is per voice, so switching voice never replays the previous style', async () => {
  const { speaker } = makeSpeaker()
  const first = await speaker.speak('同一句话。', { voiceId: 'gentle' })
  const second = await speaker.speak('同一句话。', { voiceId: 'steady' })
  const again = await speaker.speak('同一句话。', { voiceId: 'gentle' })
  assert.equal(first.cached, false)
  assert.equal(second.cached, false)
  assert.equal(again.cached, true)
  assert.equal(again.voiceId, 'gentle')
  assert.equal(again.wav, first.wav)
  assert.notEqual(hash(first.wav), hash(second.wav))
})
