import test from 'node:test'
import assert from 'node:assert/strict'

import {
  VOICE_CATALOG,
  VOICE_IDS,
  CHARACTER_VOICES,
  detectEmotion,
  normalizeVoiceMap,
  resolveVoiceMode,
  selectVoice,
  selectVoices,
  voiceCatalog,
} from '../host/voice.js'
import {
  DEFAULT_PRESET_ID,
  DEFAULT_PROFILE,
  PITCH_MAX,
  PITCH_MIN,
  PRESET_LIMIT,
  SPEED_MAX,
  SPEED_MIN,
  VOICE_KEY,
  activateVoicePreset,
  clampPitch,
  clampSpeed,
  createVoicePreset,
  deleteVoicePreset,
  listVoicePresets,
  normalizeProfile,
  readVoiceProfile,
  saveActiveVoice,
  suggestPresetName,
  updateVoicePreset,
  writeVoiceProfile,
} from '../src/client/voice-profile.js'

test('catalog and character mapping match the design', () => {
  assert.deepEqual(VOICE_CATALOG, [
    { id: 'stella', label: '明亮女声', tone: 'bright' },
    { id: 'tide', label: '温柔男声', tone: 'warm' },
    { id: 'gentle', label: '温柔女声', tone: 'soft' },
    { id: 'steady', label: '沉稳男声', tone: 'calm' },
    { id: 'youth', label: '活泼少年', tone: 'bright' },
    { id: 'magnetic', label: '磁性男声', tone: 'warm' },
    { id: 'news', label: '知性主播', tone: 'calm' },
    { id: 'cantonese', label: '粤语女声', tone: 'warm' },
  ])
  assert.deepEqual(VOICE_IDS, ['stella', 'tide', 'gentle', 'steady', 'youth', 'magnetic', 'news', 'cantonese'])
  assert.deepEqual(CHARACTER_VOICES, {
    whale: { base: 'tide', bright: 'stella', soft: 'tide' },
    chibi: { base: 'stella', bright: 'stella', soft: 'tide' },
    navigator: { base: 'stella', bright: 'stella', soft: 'tide' },
  })
})

test('detectEmotion: punctuation and bright words are bright', () => {
  assert.equal(detectEmotion('好耶！'), 'bright')
  assert.equal(detectEmotion('Great!'), 'bright')
  assert.equal(detectEmotion('哈哈，今天真不错'), 'bright')
  assert.equal(detectEmotion('太棒了'), 'bright')
  assert.equal(detectEmotion('好耶'), 'bright')
  assert.equal(detectEmotion('你好厉害'), 'bright')
})

test('detectEmotion: soft words are soft', () => {
  assert.equal(detectEmotion('抱歉，我迟到了'), 'soft')
  assert.equal(detectEmotion('对不起'), 'soft')
  assert.equal(detectEmotion('不好意思啊'), 'soft')
  assert.equal(detectEmotion('辛苦你了'), 'soft')
  assert.equal(detectEmotion('慢慢来'), 'soft')
  assert.equal(detectEmotion('别急'), 'soft')
  assert.equal(detectEmotion('我有点难过'), 'soft')
})

test('detectEmotion: neutral and empty text are calm', () => {
  assert.equal(detectEmotion('好的'), 'calm')
  assert.equal(detectEmotion('任务已经完成了。'), 'calm')
  assert.equal(detectEmotion(''), 'calm')
  assert.equal(detectEmotion(undefined), 'calm')
  assert.equal(detectEmotion(null), 'calm')
})

test('detectEmotion: when bright and soft both appear, the first signal wins', () => {
  assert.equal(detectEmotion('哈哈，抱歉'), 'bright') // 哈哈 at 0, 抱歉 at 3
  assert.equal(detectEmotion('抱歉，哈哈'), 'soft') // 抱歉 at 0, 哈哈 at 3
  assert.equal(detectEmotion('抱歉！'), 'soft') // 抱歉 at 0, ！ at 2
  assert.equal(detectEmotion('！抱歉'), 'bright') // ！ at 0, 抱歉 at 1
})

test('resolveVoiceMode forces valid modes and falls back to auto', () => {
  assert.equal(resolveVoiceMode('auto'), 'auto')
  assert.equal(resolveVoiceMode('bright'), 'bright')
  assert.equal(resolveVoiceMode('calm'), 'calm')
  assert.equal(resolveVoiceMode('B RIGHT'), 'auto')
  assert.equal(resolveVoiceMode('loud'), 'auto')
  assert.equal(resolveVoiceMode(undefined), 'auto')
  assert.equal(resolveVoiceMode(null), 'auto')
  assert.equal(resolveVoiceMode(1), 'auto')
})

test('selectVoice: auto follows emotion', () => {
  assert.equal(selectVoice({ character: 'whale', text: '好耶！' }), 'stella')
  assert.equal(selectVoice({ character: 'whale', text: '抱歉' }), 'tide')
  assert.equal(selectVoice({ character: 'whale', text: '好的' }), 'tide')
  assert.equal(selectVoice({ character: 'chibi', text: '好耶！' }), 'stella')
  assert.equal(selectVoice({ character: 'chibi', text: '抱歉' }), 'tide')
  assert.equal(selectVoice({ character: 'chibi', text: '好的' }), 'stella')
})

test('selectVoice: explicit modes override emotion', () => {
  assert.equal(selectVoice({ character: 'whale', text: '抱歉', mode: 'bright' }), 'stella')
  assert.equal(selectVoice({ character: 'whale', text: '好耶！', mode: 'calm' }), 'tide')
  assert.equal(selectVoice({ character: 'chibi', text: '抱歉', mode: 'bright' }), 'stella')
  assert.equal(selectVoice({ character: 'chibi', text: '好耶！', mode: 'calm' }), 'stella')
})

test('selectVoice: unknown or missing character falls back to whale', () => {
  assert.equal(selectVoice({ character: 'dragon', text: '好的' }), 'tide')
  assert.equal(selectVoice({ character: 'dragon', text: '好耶！' }), 'stella')
  assert.equal(selectVoice({ text: '好的' }), 'tide')
  assert.equal(selectVoice({ character: null, text: '好耶！' }), 'stella')
})

test('selectVoice: available restricts the result to enabled ids', () => {
  const cases = [
    { character: 'whale', text: '好的', mode: 'calm' },
    { character: 'whale', text: '好耶！', mode: 'bright' },
    { character: 'chibi', text: '抱歉', mode: 'auto' },
    { character: 'chibi', text: '好的', mode: 'auto' },
  ]
  for (const input of cases) {
    const onlyStella = selectVoice({ ...input, available: ['stella'] })
    assert.equal(onlyStella, 'stella', JSON.stringify(input))
    assert.notEqual(onlyStella, 'tide')

    const onlyTide = selectVoice({ ...input, available: ['tide'] })
    assert.equal(onlyTide, 'tide', JSON.stringify(input))
  }
})

test('selectVoice: empty or invalid available is ignored', () => {
  assert.equal(selectVoice({ character: 'whale', text: '好的', available: [] }), 'tide')
  assert.equal(selectVoice({ character: 'whale', text: '好的', available: 'stella' }), 'tide')
  assert.equal(selectVoice({ character: 'whale', text: '好的', available: null }), 'tide')
})

test('selectVoice: only unknown available ids still returns one of them', () => {
  assert.equal(selectVoice({ character: 'whale', text: '好的', available: ['nova'] }), 'nova')
})

test('selectVoices: empty or non-array sentences yield an empty array', () => {
  assert.deepEqual(selectVoices({ character: 'whale', sentences: [] }), [])
  assert.deepEqual(selectVoices({ character: 'whale', sentences: undefined }), [])
  assert.deepEqual(selectVoices({}), [])
  assert.deepEqual(selectVoices({ character: 'whale', sentences: '你好' }), [])
})

test('selectVoices: output length matches and the first sentence is always base', () => {
  const sentences = ['好耶！', '太棒了真的', '抱歉让你等']
  assert.deepEqual(selectVoices({ character: 'whale', sentences }), ['tide', 'stella', 'tide'])
  assert.deepEqual(selectVoices({ character: 'chibi', sentences }), ['stella', 'stella', 'tide'])

  // A bright first sentence does not get promoted: openings stay stable.
  assert.equal(selectVoices({ character: 'whale', sentences: ['太棒了！', '好的'] })[0], 'tide')
  // Forced mode still leaves the first sentence on base.
  assert.equal(selectVoices({ character: 'whale', sentences: ['抱歉', '好的'], mode: 'bright' })[0], 'tide')
})

test('selectVoices: available restricts every returned id', () => {
  const sentences = ['好耶！', '好的', '抱歉']
  const result = selectVoices({ character: 'whale', sentences, available: ['stella'] })
  assert.equal(result.length, sentences.length)
  for (const id of result) assert.equal(id, 'stella')
})

test('voiceCatalog returns a detached copy', () => {
  const first = voiceCatalog()
  assert.deepEqual(first, VOICE_CATALOG)
  first[0].label = 'mutated'
  first.push({ id: 'ghost', label: 'x', tone: 'warm' })

  assert.equal(VOICE_CATALOG[0].label, '明亮女声')
  assert.equal(VOICE_CATALOG.length, 8)
  assert.deepEqual(voiceCatalog(), [
    { id: 'stella', label: '明亮女声', tone: 'bright' },
    { id: 'tide', label: '温柔男声', tone: 'warm' },
    { id: 'gentle', label: '温柔女声', tone: 'soft' },
    { id: 'steady', label: '沉稳男声', tone: 'calm' },
    { id: 'youth', label: '活泼少年', tone: 'bright' },
    { id: 'magnetic', label: '磁性男声', tone: 'warm' },
    { id: 'news', label: '知性主播', tone: 'calm' },
    { id: 'cantonese', label: '粤语女声', tone: 'warm' },
  ])
  assert.notEqual(voiceCatalog(), voiceCatalog())
})

test('normalizeVoiceMap keeps only known slots with available ids', () => {
  assert.deepEqual(normalizeVoiceMap({ base: 'stella', bright: 'tide', soft: '' }), {
    base: 'stella',
    bright: 'tide',
  })
  assert.deepEqual(normalizeVoiceMap({ base: 'stella', soft: '  tide  ' }, ['stella', 'tide']), {
    base: 'stella',
    soft: 'tide',
  })
  assert.deepEqual(normalizeVoiceMap({ base: 'stella', bright: 'tide' }, ['tide']), { bright: 'tide' })
  assert.deepEqual(normalizeVoiceMap({ base: 'nova' }, ['stella', 'tide']), {})
  assert.deepEqual(normalizeVoiceMap({ loud: 'stella', base: 7 }, ['stella']), {})
  assert.deepEqual(normalizeVoiceMap(null), {})
  assert.deepEqual(normalizeVoiceMap(['tide']), {})
  assert.deepEqual(normalizeVoiceMap('stella'), {})
})

test('selectVoices: a custom voiceMap overrides one slot and keeps the rest', () => {
  // whale bright is stella by default; the profile moves it to tide.
  assert.deepEqual(
    selectVoices({ character: 'whale', sentences: ['好耶！', '太棒了'], voiceMap: { bright: 'tide' } }),
    ['tide', 'tide'],
  )
  // chibi soft is tide by default; the profile moves it to stella.
  assert.deepEqual(
    selectVoices({ character: 'chibi', sentences: ['好的', '抱歉'], voiceMap: { soft: 'stella' } }),
    ['stella', 'stella'],
  )
})

test('selectVoices: the first sentence follows the base slot even when customised', () => {
  const sentences = ['好耶！', '好的']
  assert.deepEqual(selectVoices({ character: 'whale', sentences }), ['tide', 'tide'])
  assert.deepEqual(selectVoices({ character: 'whale', sentences, voiceMap: { base: 'stella' } }), [
    'stella',
    'stella',
  ])
  // A custom bright slot never promotes the opening line.
  assert.deepEqual(selectVoices({ character: 'whale', sentences: ['好耶！'], voiceMap: { bright: 'tide' } }), [
    'tide',
  ])
})

test('selectVoices: missing slots and unknown voices fall back to the character mapping', () => {
  assert.deepEqual(
    selectVoices({ character: 'chibi', sentences: ['好的', '抱歉'], voiceMap: { base: 'tide' } }),
    ['tide', 'tide'],
  )
  assert.deepEqual(
    selectVoices({ character: 'whale', sentences: ['好的', '好耶！'], voiceMap: { bright: 'nova' } }),
    ['tide', 'stella'],
  )
})

test('selectVoices: available still narrows a custom mapping', () => {
  assert.deepEqual(
    selectVoices({
      character: 'whale',
      sentences: ['好的', '好耶！'],
      voiceMap: { bright: 'stella' },
      available: ['tide'],
    }),
    ['tide', 'tide'],
  )
})

test('selectVoice honours voiceMap on a single sentence', () => {
  assert.equal(selectVoice({ character: 'whale', text: '好耶！' }), 'stella')
  assert.equal(selectVoice({ character: 'whale', text: '好耶！', voiceMap: { bright: 'tide' } }), 'tide')
  assert.equal(selectVoice({ character: 'whale', text: '好的', voiceMap: { base: 'stella' } }), 'stella')
  assert.equal(selectVoice({ character: 'whale', text: '好耶！', voiceMap: { bright: 'nova' } }), 'stella')
})

test('voice profile: clamps speed to the shared window', () => {
  assert.equal(SPEED_MIN, 0.75)
  assert.equal(SPEED_MAX, 1.35)
  assert.equal(clampSpeed(1), 1)
  assert.equal(clampSpeed(0.1), 0.75)
  assert.equal(clampSpeed(9), 1.35)
  assert.equal(clampSpeed(1.234), 1.23)
  assert.equal(clampSpeed('1.2'), 1)
  assert.equal(clampSpeed(Number.NaN), 1)
  assert.equal(clampSpeed(undefined), 1)
})

test('voice profile: clamps pitch to the detune window', () => {
  assert.equal(PITCH_MIN, -6)
  assert.equal(PITCH_MAX, 6)
  assert.equal(clampPitch(0), 0)
  assert.equal(clampPitch(-9), -6)
  assert.equal(clampPitch(9), 6)
  assert.equal(clampPitch(1.234), 1.23)
  assert.equal(clampPitch('2'), 0)
  assert.equal(clampPitch(Number.NaN), 0)
  assert.equal(clampPitch(undefined), 0)
})

test('voice profile: drops unknown slots and voices, keeps the known ones', () => {
  const baseline = { activeId: DEFAULT_PRESET_ID, map: {}, speed: 1, pitch: 0, presets: [] }
  assert.deepEqual(DEFAULT_PROFILE, baseline)
  assert.deepEqual(normalizeProfile(undefined), baseline)
  assert.deepEqual(
    normalizeProfile({
      map: { base: 'stella', bright: 'nova', soft: '', loud: 'tide', extra: 7 },
      speed: 9,
      pitch: -99,
    }),
    { ...baseline, map: { base: 'stella' }, speed: 1.35, pitch: -6 },
  )
  assert.deepEqual(normalizeProfile({ map: { soft: '  tide  ' }, speed: 0.2 }), {
    ...baseline,
    map: { soft: 'tide' },
    speed: 0.75,
  })
  // Every voice offered by the picker/host catalog survives normalization.
  assert.deepEqual(
    normalizeProfile({ map: { base: 'gentle', bright: 'youth', soft: 'magnetic' } }).map,
    { base: 'gentle', bright: 'youth', soft: 'magnetic' },
  )
})

test('voice presets: creates and saves multiple named custom voices', () => {
  const baseProfile = normalizeProfile({ map: { base: 'tide' }, speed: 1.1 })
  const first = createVoicePreset(baseProfile, {
    name: '  温柔睡前  ',
    map: { base: 'tide', bright: 'stella', soft: 'tide' },
    speed: 0.9,
    pitch: -2,
  })
  const second = createVoicePreset(first, {
    name: '活泼播报',
    map: { base: 'stella', bright: 'stella', soft: 'tide' },
    speed: 1.25,
    pitch: 3,
  })

  assert.equal(second.presets.length, 2)
  assert.deepEqual(second.presets.map((preset) => preset.name), ['温柔睡前', '活泼播报'])
  assert.deepEqual(second.presets.map((preset) => preset.id), ['preset-1', 'preset-2'])
  assert.equal(second.activeId, 'preset-2')
  assert.deepEqual(second.map, { base: 'stella', bright: 'stella', soft: 'tide' })
  assert.equal(second.speed, 1.25)
  assert.equal(second.pitch, 3)

  const listed = listVoicePresets(second)
  assert.deepEqual(listed.map((preset) => [preset.id, preset.name, preset.active]), [
    [DEFAULT_PRESET_ID, '默认声音', false],
    ['preset-1', '温柔睡前', false],
    ['preset-2', '活泼播报', true],
  ])
})

test('voice presets: duplicate names get a suffix and omitted fields fall back', () => {
  const first = createVoicePreset(normalizeProfile(undefined), { name: '我的音色', speed: 1.1 })
  const second = createVoicePreset(first, { name: '我的音色' })
  assert.deepEqual(second.presets.map((preset) => preset.name), ['我的音色', '我的音色 2'])
  assert.equal(second.presets[1].speed, 1.1, 'omitted speed inherits the active profile')
  assert.equal(second.presets[1].pitch, 0)
  assert.equal(suggestPresetName(second), '音色 3')
})

test('voice presets: one-click activation switches the effective profile and keeps the list', () => {
  const first = createVoicePreset(normalizeProfile(undefined), {
    name: '温柔款',
    map: { base: 'tide', soft: 'tide' },
    speed: 1.05,
    pitch: -1.5,
  })
  const second = createVoicePreset(first, {
    name: '明亮款',
    map: { base: 'stella', bright: 'tide' },
    speed: 1.25,
    pitch: 2,
  })

  const switched = activateVoicePreset(second, 'preset-1')
  assert.equal(switched.activeId, 'preset-1')
  assert.deepEqual(switched.map, { base: 'tide', soft: 'tide' })
  assert.equal(switched.speed, 1.05)
  assert.equal(switched.pitch, -1.5)
  assert.equal(switched.presets.length, 2)

  const backToDefault = activateVoicePreset(switched, DEFAULT_PRESET_ID)
  assert.equal(backToDefault.activeId, DEFAULT_PRESET_ID)
  assert.deepEqual(backToDefault.map, {})
  assert.equal(backToDefault.speed, 1)
  assert.equal(backToDefault.pitch, 0)
  assert.equal(backToDefault.presets.length, 2, 'switching default must not drop saved presets')

  assert.equal(activateVoicePreset(switched, 'missing').activeId, 'preset-1')
})

test('voice presets: saveActiveVoice updates a preset in place, or the default working profile', () => {
  const created = createVoicePreset(normalizeProfile(undefined), {
    name: '旧名字',
    map: { base: 'tide' },
    speed: 1,
  })
  const renamed = saveActiveVoice(created, {
    name: '新名字',
    map: { base: 'stella', bright: 'tide' },
    speed: 1.2,
    pitch: 1.5,
  })
  assert.equal(renamed.activeId, 'preset-1')
  assert.equal(renamed.presets.length, 1)
  assert.equal(renamed.presets[0].name, '新名字')
  assert.deepEqual(renamed.map, { base: 'stella', bright: 'tide' })
  assert.equal(renamed.speed, 1.2)
  assert.equal(renamed.pitch, 1.5)

  const onDefault = saveActiveVoice(activatedDefault(renamed), {
    map: { base: 'tide' },
    speed: 1.3,
  })
  assert.equal(onDefault.activeId, DEFAULT_PRESET_ID)
  assert.deepEqual(onDefault.map, { base: 'tide' })
  assert.equal(onDefault.speed, 1.3)
  assert.equal(onDefault.presets.length, 1, 'saving the default profile leaves presets alone')
})

function activatedDefault(profile) {
  return activateVoicePreset(profile, DEFAULT_PRESET_ID)
}

test('voice presets: updateVoicePreset renames without changing the active preset', () => {
  let profile = createVoicePreset(normalizeProfile(undefined), { name: '第一款', speed: 1.1 })
  profile = createVoicePreset(profile, { name: '第二款', speed: 1.2 })
  profile = activateVoicePreset(profile, 'preset-1')
  const updated = updateVoicePreset(profile, 'preset-2', {
    name: '第二款改名',
    map: { base: 'stella' },
    speed: 1.3,
    pitch: -1,
  })
  assert.equal(updated.activeId, 'preset-1')
  assert.deepEqual(updated.map, {}, 'active profile stays put')
  assert.equal(updated.presets[1].name, '第二款改名')
  assert.deepEqual(updated.presets[1].map, { base: 'stella' })
  assert.equal(updated.presets[1].speed, 1.3)
  assert.equal(updated.presets[1].pitch, -1)
  assert.equal(updateVoicePreset(updated, 'missing', { name: 'x' }).presets.length, 2)
})

test('voice presets: deleting removes only that preset and falls back safely when active', () => {
  let profile = createVoicePreset(normalizeProfile(undefined), { name: 'A', speed: 1.1 })
  profile = createVoicePreset(profile, { name: 'B', speed: 1.2 })
  const afterInactive = deleteVoicePreset(profile, 'preset-1')
  assert.equal(afterInactive.activeId, 'preset-2')
  assert.equal(afterInactive.speed, 1.2)
  assert.deepEqual(afterInactive.presets.map((preset) => preset.name), ['B'])

  const afterActive = deleteVoicePreset(afterInactive, 'preset-2')
  assert.equal(afterActive.activeId, DEFAULT_PRESET_ID)
  assert.deepEqual(afterActive.map, {})
  assert.equal(afterActive.speed, 1)
  assert.equal(afterActive.presets.length, 0)
  assert.deepEqual(deleteVoicePreset(afterActive, 'nope'), afterActive)
})

test('voice presets: normalization sanitizes ids, names, maps and keeps the list capped', () => {
  const normalized = normalizeProfile({
    activeId: 'bad id',
    presets: [
      { id: 'default', name: '  A   B  ', map: { base: 'tide', x: 'stella' }, speed: 9, pitch: -9 },
      { id: 'preset-1', name: '', map: { bright: 'nova' }, speed: '1.2' },
      { id: 'preset-1', name: '重复 id', map: { soft: 'tide' } },
      null,
      'nope',
    ],
  })
  assert.equal(normalized.activeId, DEFAULT_PRESET_ID)
  assert.equal(normalized.presets.length, 3)
  assert.deepEqual(new Set(normalized.presets.map((preset) => preset.id)).size, 3)
  assert.equal(normalized.presets[0].name, 'A B')
  assert.equal(normalized.presets[0].speed, 1.35)
  assert.equal(normalized.presets[0].pitch, -6)
  assert.deepEqual(normalized.presets[0].map, { base: 'tide' })
  assert.ok(/^preset-\d+$/.test(normalized.presets[1].id))
  assert.equal(normalized.presets[1].speed, 1)
  assert.deepEqual(normalized.presets[1].map, {})

  let full = normalizeProfile(undefined)
  for (let index = 0; index < PRESET_LIMIT; index += 1) {
    full = createVoicePreset(full, { name: '音色 ' + (index + 1) })
  }
  assert.equal(full.presets.length, PRESET_LIMIT)
  const capped = createVoicePreset(full, { name: '超额' })
  assert.equal(capped.presets.length, PRESET_LIMIT)
  assert.equal(capped.presets.some((preset) => preset.name === '超额'), false)
})

test('voice profile: round-trips through localStorage and survives bad data', () => {
  const cells = new Map()
  global.window = {
    localStorage: {
      getItem: (key) => (cells.has(key) ? cells.get(key) : null),
      setItem: (key, value) => cells.set(key, String(value)),
    },
  }
  const baseline = { activeId: DEFAULT_PRESET_ID, map: {}, speed: 1, pitch: 0, presets: [] }
  try {
    assert.deepEqual(readVoiceProfile(), baseline)

    const written = writeVoiceProfile({ map: { base: 'stella', bright: 'nova' }, speed: 9 })
    assert.deepEqual(written, { ...baseline, map: { base: 'stella' }, speed: 1.35 })
    assert.deepEqual(JSON.parse(cells.get(VOICE_KEY)), written)
    assert.deepEqual(readVoiceProfile(), written)

    // Two presets survive a "restart": a new read resolves the same active
    // profile and the whole list from the one stored record.
    let saved = createVoicePreset(written, { name: '款一', map: { base: 'tide' }, speed: 0.95, pitch: -2 })
    saved = createVoicePreset(saved, { name: '款二', map: { base: 'stella' }, speed: 1.2, pitch: 4 })
    saved = activateVoicePreset(saved, 'preset-1')
    const stored = writeVoiceProfile(saved)
    const afterRestart = readVoiceProfile()
    assert.deepEqual(afterRestart, stored)
    assert.equal(afterRestart.activeId, 'preset-1')
    assert.equal(afterRestart.presets.length, 2)
    assert.deepEqual(afterRestart.map, { base: 'tide' })
    assert.equal(afterRestart.speed, 0.95)
    assert.equal(afterRestart.pitch, -2)

    // A legacy record (no activeId/presets) still restores its old overrides.
    cells.set(VOICE_KEY, JSON.stringify({ map: { base: 'stella' }, speed: 1.1 }))
    assert.deepEqual(readVoiceProfile(), {
      activeId: DEFAULT_PRESET_ID,
      map: { base: 'stella' },
      speed: 1.1,
      pitch: 0,
      presets: [],
    })

    cells.set(VOICE_KEY, 'not json')
    assert.deepEqual(readVoiceProfile(), baseline)

    delete global.window
    assert.deepEqual(readVoiceProfile(), baseline)
  } finally {
    delete global.window
  }
})
