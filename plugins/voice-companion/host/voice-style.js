/**
 * Voice style presets and the local audio shaping behind them.
 *
 * DeepSeek's TTS endpoint only accepts two voice ids: `stella` (female) and
 * `tide` (male). Every other entry in the voice catalog is a style built on top
 * of one of those two base voices: resample for pitch/pace, a few gentle EQ
 * shelves for timbre, and optional soft saturation for a fuller low end. The
 * transform is deterministic and needs no native audio tool, so the same WAV
 * comes out for the same text and style on every machine.
 *
 * The Cantonese entry is the one exception: when macOS `say` and the `Sinji`
 * voice are available the host synthesizes it locally (no network, real
 * Cantonese pronunciation). If that engine is unavailable, the base voice plus
 * the fallback style still produces an audibly distinct clip.
 *
 * Pure DSP only: no IO, no imports, no timers. `host/tts.js` owns synthesis and
 * file cleanup.
 */

/** @typedef {'deepseek' | 'say'} VoiceEngine */
/** @typedef {{ base: string, engine: VoiceEngine, sayVoice?: string, pitch: number, lowShelf: number, presence: number, presenceHz: number, highShelf: number, drive: number }} VoiceStyle */

/**
 * Catalog ids that are synthesized by a base voice + style pass. Identity
 * presets (`stella`, `tide`) keep the upstream WAV byte-for-byte.
 * @type {Readonly<Record<string, VoiceStyle>>}
 */
export const VOICE_STYLES = Object.freeze({
  stella: Object.freeze({
    base: 'stella', engine: 'deepseek', pitch: 1, lowShelf: 0, presence: 0, presenceHz: 1800, highShelf: 0, drive: 1,
  }),
  tide: Object.freeze({
    base: 'tide', engine: 'deepseek', pitch: 1, lowShelf: 0, presence: 0, presenceHz: 1000, highShelf: 0, drive: 1,
  }),
  gentle: Object.freeze({
    base: 'stella', engine: 'deepseek', pitch: 0.92, lowShelf: 2.5, presence: 1.5, presenceHz: 1600, highShelf: -2.5, drive: 1,
  }),
  steady: Object.freeze({
    base: 'tide', engine: 'deepseek', pitch: 0.88, lowShelf: 4, presence: 1, presenceHz: 1000, highShelf: -3, drive: 1.25,
  }),
  youth: Object.freeze({
    base: 'stella', engine: 'deepseek', pitch: 1.16, lowShelf: -1.5, presence: 2.5, presenceHz: 2800, highShelf: 3.5, drive: 1,
  }),
  magnetic: Object.freeze({
    base: 'tide', engine: 'deepseek', pitch: 0.83, lowShelf: 5, presence: 2, presenceHz: 900, highShelf: -2, drive: 1.8,
  }),
  news: Object.freeze({
    base: 'stella', engine: 'deepseek', pitch: 0.98, lowShelf: 1, presence: 2.5, presenceHz: 2300, highShelf: 1.5, drive: 1.05,
  }),
  cantonese: Object.freeze({
    base: 'stella', engine: 'say', sayVoice: 'Sinji', pitch: 0.94, lowShelf: 1.5, presence: 1, presenceHz: 1200, highShelf: -1, drive: 1,
  }),
})

export const DEFAULT_STYLE_ID = 'stella'

/**
 * @param {unknown} voiceId
 * @returns {VoiceStyle}
 */
export function styleFor(voiceId) {
  const id = typeof voiceId === 'string' ? voiceId.trim() : ''
  return VOICE_STYLES[id] ?? VOICE_STYLES[DEFAULT_STYLE_ID]
}

/**
 * @param {unknown} voiceId
 * @returns {boolean}
 */
export function usesLocalVoice(voiceId) {
  return styleFor(voiceId).engine === 'say'
}

/**
 * The voice id that may be sent to the upstream DeepSeek TTS endpoint.
 * @param {unknown} voiceId
 * @returns {string}
 */
export function upstreamVoiceFor(voiceId) {
  return styleFor(voiceId).base
}

/**
 * True when the style actually changes the samples. Identity presets return the
 * upstream WAV untouched so caching and the existing two voices stay bit-exact.
 * @param {VoiceStyle} style
 * @returns {boolean}
 */
function hasTransform(style) {
  return style.pitch !== 1 || style.lowShelf !== 0 || style.presence !== 0 || style.highShelf !== 0 || style.drive !== 1
}

/**
 * Parse the PCM payload of a 16-bit mono WAV. Handles extra chunks (macOS
 * `say` writes JUNK/FLLR before fmt/data) and the placeholder data size that
 * DeepSeek's streaming response uses.
 * @param {Buffer} wav
 * @returns {{ samples: Float32Array, sampleRate: number }}
 */
export function decodePcmWav(wav) {
  if (!Buffer.isBuffer(wav) || wav.length < 12) throw new Error('wav: not a buffer')
  if (wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('wav: missing RIFF/WAVE header')
  }
  /** @type {{ format: number, channels: number, sampleRate: number, bits: number } | null} */
  let fmt = null
  /** @type {Buffer | null} */
  let data = null
  let offset = 12
  while (offset + 8 <= wav.length) {
    const id = wav.toString('ascii', offset, offset + 4)
    const size = wav.readUInt32LE(offset + 4)
    const start = offset + 8
    if (id === 'fmt ' && start + 16 <= wav.length) {
      fmt = {
        format: wav.readUInt16LE(start),
        channels: wav.readUInt16LE(start + 2),
        sampleRate: wav.readUInt32LE(start + 4),
        bits: wav.readUInt16LE(start + 14),
      }
    } else if (id === 'data') {
      // 0 and 0xffffffff are both placeholder sizes used by streaming TTS
      // backends; in that case the data chunk runs to the end of the file.
      const placeholder = size === 0 || size === 0xffffffff || start + size > wav.length
      data = wav.subarray(start, placeholder ? wav.length : start + size)
      break
    }
    if (size === 0xffffffff) break
    offset = start + size + (size % 2)
  }
  if (fmt === null || data === null) throw new Error('wav: missing fmt or data chunk')
  if (fmt.format !== 1 || fmt.channels !== 1 || fmt.bits !== 16) {
    throw new Error('wav: only 16-bit mono PCM is supported')
  }
  const count = Math.floor(data.length / 2)
  const samples = new Float32Array(count)
  for (let i = 0; i < count; i += 1) samples[i] = data.readInt16LE(i * 2) / 32768
  return { samples, sampleRate: fmt.sampleRate }
}

/**
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @returns {Buffer}
 */
export function encodePcmWav(samples, sampleRate) {
  const dataBytes = samples.length * 2
  const wav = Buffer.allocUnsafe(44 + dataBytes)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(36 + dataBytes, 4)
  wav.write('WAVE', 8)
  wav.write('fmt ', 12)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(sampleRate, 24)
  wav.writeUInt32LE(sampleRate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(dataBytes, 40)
  for (let i = 0; i < samples.length; i += 1) {
    const value = Math.max(-1, Math.min(1, samples[i]))
    wav.writeInt16LE(Math.round(value * 32767), 44 + i * 2)
  }
  return wav
}

/**
 * Linear-interpolation resample. A ratio above 1 is shorter and higher pitched;
 * below 1 is longer and lower. This keeps the transform simple and artifact-free
 * for the modest shifts the presets use.
 * @param {Float32Array} input
 * @param {number} ratio
 * @returns {Float32Array}
 */
function resample(input, ratio) {
  if (ratio === 1 || input.length === 0) return input
  const length = Math.max(1, Math.floor(input.length / ratio))
  const output = new Float32Array(length)
  for (let i = 0; i < length; i += 1) {
    const position = i * ratio
    const index = Math.floor(position)
    const fraction = position - index
    const left = input[index] ?? 0
    const right = input[index + 1] ?? left
    output[i] = left + (right - left) * fraction
  }
  return output
}

/**
 * Normalize biquad coefficients by a0.
 * @param {number[]} coefficients [b0, b1, b2, a0, a1, a2]
 */
function normalized(coefficients) {
  const [b0, b1, b2, a0, a1, a2] = coefficients
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 }
}

/** @param {number} db */
function shelfA(db) {
  return 10 ** (db / 40)
}

/** @param {number} frequency @param {number} sampleRate */
function omega(frequency, sampleRate) {
  return (2 * Math.PI * Math.min(frequency, sampleRate / 2 - 1)) / sampleRate
}

/** @param {number} sampleRate @param {number} gainDb */
function lowShelfCoefficients(sampleRate, gainDb) {
  const A = shelfA(gainDb)
  const w0 = omega(180, sampleRate)
  const alpha = (Math.sin(w0) / 2) * Math.sqrt((A + 1 / A) * (1 / 0.8 - 1) + 2)
  const cos = Math.cos(w0)
  const sqrtA = Math.sqrt(A)
  return normalized([
    A * (A + 1 - (A - 1) * cos + 2 * sqrtA * alpha),
    2 * A * (A - 1 - (A + 1) * cos),
    A * (A + 1 - (A - 1) * cos - 2 * sqrtA * alpha),
    A + 1 + (A - 1) * cos + 2 * sqrtA * alpha,
    -2 * (A - 1 + (A + 1) * cos),
    A + 1 + (A - 1) * cos - 2 * sqrtA * alpha,
  ])
}

/** @param {number} sampleRate @param {number} gainDb */
function highShelfCoefficients(sampleRate, gainDb) {
  const A = shelfA(gainDb)
  const w0 = omega(4200, sampleRate)
  const alpha = (Math.sin(w0) / 2) * Math.sqrt((A + 1 / A) * (1 / 0.8 - 1) + 2)
  const cos = Math.cos(w0)
  const sqrtA = Math.sqrt(A)
  return normalized([
    A * (A + 1 + (A - 1) * cos + 2 * sqrtA * alpha),
    -2 * A * (A - 1 + (A + 1) * cos),
    A * (A + 1 + (A - 1) * cos - 2 * sqrtA * alpha),
    A + 1 - (A - 1) * cos + 2 * sqrtA * alpha,
    2 * (A - 1 - (A + 1) * cos),
    A + 1 - (A - 1) * cos - 2 * sqrtA * alpha,
  ])
}

/** @param {number} sampleRate @param {number} frequency @param {number} gainDb */
function presenceCoefficients(sampleRate, frequency, gainDb) {
  const A = shelfA(gainDb)
  const w0 = omega(frequency, sampleRate)
  const alpha = Math.sin(w0) / (2 * 0.9)
  const cos = Math.cos(w0)
  return normalized([1 + alpha * A, -2 * cos, 1 - alpha * A, 1 + alpha / A, -2 * cos, 1 - alpha / A])
}

/**
 * Transposed direct-form II biquad.
 * @param {Float32Array} input
 * @param {{ b0: number, b1: number, b2: number, a1: number, a2: number }} c
 */
function biquad(input, c) {
  const output = new Float32Array(input.length)
  let z1 = 0
  let z2 = 0
  for (let i = 0; i < input.length; i += 1) {
    const x = input[i]
    const y = c.b0 * x + z1
    z1 = c.b1 * x - c.a1 * y + z2
    z2 = c.b2 * x - c.a2 * y
    output[i] = y
  }
  return output
}

/**
 * Apply one catalog style to an already-synthesized WAV.
 * @param {Buffer} wav
 * @param {unknown} voiceId
 * @returns {Buffer}
 */
export function applyVoiceStyle(wav, voiceId) {
  const style = styleFor(voiceId)
  if (!hasTransform(style)) return wav
  const decoded = decodePcmWav(wav)
  let samples = resample(decoded.samples, style.pitch)
  if (style.lowShelf !== 0) samples = biquad(samples, lowShelfCoefficients(decoded.sampleRate, style.lowShelf))
  if (style.presence !== 0) {
    samples = biquad(samples, presenceCoefficients(decoded.sampleRate, style.presenceHz, style.presence))
  }
  if (style.highShelf !== 0) samples = biquad(samples, highShelfCoefficients(decoded.sampleRate, style.highShelf))
  if (style.drive !== 1) {
    const norm = Math.tanh(style.drive)
    const shaped = new Float32Array(samples.length)
    let peak = 0
    for (let i = 0; i < samples.length; i += 1) {
      const value = Math.tanh(samples[i] * style.drive) / norm
      shaped[i] = value
      peak = Math.max(peak, Math.abs(value))
    }
    const scale = peak > 0.98 ? 0.98 / peak : 1
    if (scale !== 1) {
      for (let i = 0; i < shaped.length; i += 1) shaped[i] *= scale
    }
    samples = shaped
  }
  return encodePcmWav(samples, decoded.sampleRate)
}
