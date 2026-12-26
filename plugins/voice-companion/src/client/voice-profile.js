// Voice profiles: one named preset = which TTS voice fills each slot, plus
// speaking speed and an optional client-side pitch offset. Several presets can
// be saved; exactly one is active. Everything lives in one localStorage record
// so switching and restart recovery read the same source of truth.
//
// The allowed voice ids come from the same VOICE_OPTIONS catalog the picker
// renders, so a newly added host voice is accepted here without a second list.
// Storage calls are guarded and fall back to defaults outside a window.

import { VOICE_OPTIONS } from './characters.js';

/** localStorage key holding the active profile and the saved presets. */
export const VOICE_KEY = 'dsh.voice-companion.voice';

/** Playback-rate window shared with the host /characters response. */
export const SPEED_MIN = 0.75;
export const SPEED_MAX = 1.35;

/** Pitch offset window in semitones, applied with AudioBufferSourceNode.detune. */
export const PITCH_MIN = -6;
export const PITCH_MAX = 6;

/** Slots of the character -> voice mapping that can be overridden. */
export const VOICE_SLOTS = ['base', 'bright', 'soft'];

/** Built-in preset: follow each character's mapping at normal speed and pitch. */
export const DEFAULT_PRESET_ID = 'default';
export const DEFAULT_PRESET_NAME = '默认声音';

/** Preset hygiene bounds: long lists and names are clamped, never trusted. */
export const PRESET_NAME_MAX = 16;
export const PRESET_LIMIT = 24;

/**
 * Product default: no overrides, normal speed/pitch, no saved presets. The
 * active preset is the built-in default.
 */
export const DEFAULT_PROFILE = {
  activeId: DEFAULT_PRESET_ID,
  map: {},
  speed: 1,
  pitch: 0,
  presets: [],
};

const KNOWN_VOICES = VOICE_OPTIONS.map((voice) => voice.id);
const PRESET_ID_PATTERN = /^[a-zA-Z0-9_-]{1,40}$/;
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Coerce a stored speed into [0.75, 1.35], rounded to 2 decimals. Anything that
 * is not a finite number (including the string "1.2") becomes 1.
 */
export function clampSpeed(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
  const clamped = Math.min(SPEED_MAX, Math.max(SPEED_MIN, value));
  return Math.round(clamped * 100) / 100;
}

/**
 * Coerce a stored pitch offset into [-6, 6] semitones, rounded to 2 decimals.
 * Anything that is not a finite number becomes 0 (no shift).
 */
export function clampPitch(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  const clamped = Math.min(PITCH_MAX, Math.max(PITCH_MIN, value));
  return Math.round(clamped * 100) / 100;
}

/** Keep only base/bright/soft slots whose value is a known TTS voice id. */
export function normalizeVoiceMap(map) {
  const normalized = {};
  if (!isRecord(map)) return normalized;

  for (const slot of VOICE_SLOTS) {
    const value = map[slot];
    if (typeof value !== 'string') continue;
    const voiceId = value.trim();
    if (voiceId === '' || !KNOWN_VOICES.includes(voiceId)) continue;
    normalized[slot] = voiceId;
  }
  return normalized;
}

function cleanPresetName(value) {
  return typeof value === 'string'
    ? value.replace(/\s+/g, ' ').trim().slice(0, PRESET_NAME_MAX)
    : '';
}

/** Return "name" unless another saved preset already uses it; then "name 2", ... */
function uniquePresetName(presets, wanted, ignoreId) {
  const base = cleanPresetName(wanted) || '我的音色';
  const taken = new Set(
    presets.filter((preset) => preset.id !== ignoreId).map((preset) => preset.name.toLowerCase()),
  );
  if (!taken.has(base.toLowerCase())) return base;

  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const tail = ' ' + suffix;
    const candidate = base.slice(0, Math.max(1, PRESET_NAME_MAX - tail.length)) + tail;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return base.slice(0, PRESET_NAME_MAX);
}

function nextPresetId(used) {
  for (let n = 1; n < 100000; n += 1) {
    const id = 'preset-' + n;
    if (!used.has(id)) return id;
  }
  return 'preset-' + Date.now();
}

function normalizePresets(presets) {
  if (!Array.isArray(presets)) return [];
  const out = [];
  const usedIds = new Set();

  for (const item of presets) {
    if (out.length >= PRESET_LIMIT) break;
    if (!isRecord(item)) continue;

    let id = typeof item.id === 'string' ? item.id.trim() : '';
    if (id === DEFAULT_PRESET_ID || !PRESET_ID_PATTERN.test(id) || usedIds.has(id)) {
      id = nextPresetId(usedIds);
    }
    if (usedIds.has(id)) continue;
    usedIds.add(id);

    out.push({
      id,
      name: cleanPresetName(item.name) || '音色 ' + (out.length + 1),
      map: normalizeVoiceMap(item.map),
      speed: clampSpeed(item.speed),
      pitch: clampPitch(item.pitch),
    });
  }
  return out;
}

/**
 * Return a fresh, valid profile. Saved presets are sanitized and kept; the
 * active preset's values are the effective top-level map/speed/pitch so older
 * consumers (host requests, playback) keep reading profile.map / profile.speed
 * without knowing about presets. A legacy `{map, speed}` record migrates to an
 * active built-in default with its old overrides intact.
 */
export function normalizeProfile(profile) {
  const source = isRecord(profile) ? profile : {};
  const presets = normalizePresets(source.presets);
  const requested = typeof source.activeId === 'string' ? source.activeId.trim() : '';
  const activePreset =
    requested === '' || requested === DEFAULT_PRESET_ID
      ? null
      : presets.find((preset) => preset.id === requested);

  if (activePreset) {
    return {
      activeId: activePreset.id,
      map: { ...activePreset.map },
      speed: activePreset.speed,
      pitch: activePreset.pitch,
      presets,
    };
  }

  return {
    activeId: DEFAULT_PRESET_ID,
    map: normalizeVoiceMap(source.map),
    speed: clampSpeed(source.speed),
    pitch: clampPitch(source.pitch),
    presets,
  };
}

function storageOf() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch (_error) {
    return null;
  }
}

/** Read the profile from localStorage; corrupted or missing data yields defaults. */
export function readVoiceProfile() {
  try {
    const storage = storageOf();
    const raw = storage ? storage.getItem(VOICE_KEY) : null;
    if (!raw) return normalizeProfile(DEFAULT_PROFILE);
    return normalizeProfile(JSON.parse(raw));
  } catch (_error) {
    return normalizeProfile(DEFAULT_PROFILE);
  }
}

/**
 * Persist one profile and return the normalized copy that was written. Storage
 * failures (private mode, quota) are swallowed: the in-memory profile stays
 * usable for the current page.
 */
export function writeVoiceProfile(profile) {
  const normalized = normalizeProfile(profile);
  try {
    const storage = storageOf();
    if (storage) storage.setItem(VOICE_KEY, JSON.stringify(normalized));
  } catch (_error) {
    // Storage is best-effort; the caller keeps the returned profile in memory.
  }
  return normalized;
}

/** Built-in default plus all saved presets, with an `active` flag for the UI. */
export function listVoicePresets(profile) {
  const current = normalizeProfile(profile);
  const builtin = {
    id: DEFAULT_PRESET_ID,
    name: DEFAULT_PRESET_NAME,
    builtin: true,
    active: current.activeId === DEFAULT_PRESET_ID,
    map: {},
    speed: 1,
    pitch: 0,
  };
  const saved = current.presets.map((preset) => ({
    id: preset.id,
    name: preset.name,
    builtin: false,
    active: current.activeId === preset.id,
    map: { ...preset.map },
    speed: preset.speed,
    pitch: preset.pitch,
  }));
  return [builtin, ...saved];
}

/** First free display name for a new preset ("音色 1", "音色 2", ...). */
export function suggestPresetName(profile) {
  const current = normalizeProfile(profile);
  const taken = new Set(current.presets.map((preset) => preset.name.toLowerCase()));
  for (let n = current.presets.length + 1; n < 10000; n += 1) {
    const candidate = '音色 ' + n;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return '我的音色';
}

/**
 * Save the current draft onto the active profile: a custom preset is updated
 * in place (its name included), while the built-in default stores the draft as
 * the default working profile without touching saved presets.
 */
export function saveActiveVoice(profile, draft = {}) {
  const current = normalizeProfile(profile);
  const source = isRecord(draft) ? draft : {};
  const map = source.map !== undefined ? normalizeVoiceMap(source.map) : { ...current.map };
  const speed = source.speed !== undefined ? clampSpeed(source.speed) : current.speed;
  const pitch = source.pitch !== undefined ? clampPitch(source.pitch) : current.pitch;

  if (current.activeId !== DEFAULT_PRESET_ID) {
    const rename = typeof source.name === 'string' && source.name.trim() !== '' ? source.name : undefined;
    return updateVoicePreset(current, current.activeId, { name: rename, map, speed, pitch });
  }

  return normalizeProfile({
    activeId: DEFAULT_PRESET_ID,
    presets: current.presets,
    map,
    speed,
    pitch,
  });
}

/**
 * Append a new saved preset and activate it. The draft falls back to the active
 * values for omitted fields. At PRESET_LIMIT the profile is returned unchanged.
 */
export function createVoicePreset(profile, draft = {}) {
  const current = normalizeProfile(profile);
  if (current.presets.length >= PRESET_LIMIT) return current;

  const source = isRecord(draft) ? draft : {};
  const usedIds = new Set(current.presets.map((preset) => preset.id));
  const id = nextPresetId(usedIds);
  const preset = {
    id,
    name: uniquePresetName(
      current.presets,
      cleanPresetName(source.name) || suggestPresetName(current),
      '',
    ),
    map: source.map !== undefined ? normalizeVoiceMap(source.map) : { ...current.map },
    speed: source.speed !== undefined ? clampSpeed(source.speed) : current.speed,
    pitch: source.pitch !== undefined ? clampPitch(source.pitch) : current.pitch,
  };
  const presets = [...current.presets, preset];
  return normalizeProfile({
    activeId: id,
    presets,
    map: preset.map,
    speed: preset.speed,
    pitch: preset.pitch,
  });
}

/** Update a saved preset (name and/or sound) without changing which one is active. */
export function updateVoicePreset(profile, id, draft = {}) {
  const current = normalizeProfile(profile);
  const index = current.presets.findIndex((preset) => preset.id === id);
  if (index === -1) return current;

  const source = isRecord(draft) ? draft : {};
  const existing = current.presets[index];
  const others = current.presets.filter((_preset, at) => at !== index);
  const name =
    source.name !== undefined
      ? uniquePresetName(others, cleanPresetName(source.name) || existing.name, id)
      : existing.name;
  const updated = {
    id,
    name,
    map: source.map !== undefined ? normalizeVoiceMap(source.map) : { ...existing.map },
    speed: source.speed !== undefined ? clampSpeed(source.speed) : existing.speed,
    pitch: source.pitch !== undefined ? clampPitch(source.pitch) : existing.pitch,
  };
  const presets = current.presets.map((preset, at) => (at === index ? updated : preset));

  return normalizeProfile({
    activeId: current.activeId,
    presets,
    map: current.map,
    speed: current.speed,
    pitch: current.pitch,
  });
}

/**
 * Switch to a saved preset (or the built-in default) in one step: the effective
 * map/speed/pitch at the top level become that preset's, so callers can write
 * the returned profile and start using it immediately.
 */
export function activateVoicePreset(profile, id) {
  const current = normalizeProfile(profile);
  if (id === DEFAULT_PRESET_ID) {
    return normalizeProfile({
      activeId: DEFAULT_PRESET_ID,
      presets: current.presets,
      map: {},
      speed: 1,
      pitch: 0,
    });
  }
  const preset = current.presets.find((entry) => entry.id === id);
  if (!preset) return current;

  return normalizeProfile({
    activeId: id,
    presets: current.presets,
    map: preset.map,
    speed: preset.speed,
    pitch: preset.pitch,
  });
}

/**
 * Delete a saved preset. Deleting the active one falls back to the built-in
 * default; deleting another leaves the active profile untouched.
 */
export function deleteVoicePreset(profile, id) {
  const current = normalizeProfile(profile);
  if (!current.presets.some((preset) => preset.id === id)) return current;
  const presets = current.presets.filter((preset) => preset.id !== id);

  if (current.activeId === id) {
    return normalizeProfile({
      activeId: DEFAULT_PRESET_ID,
      presets,
      map: {},
      speed: 1,
      pitch: 0,
    });
  }
  return normalizeProfile({
    activeId: current.activeId,
    presets,
    map: current.map,
    speed: current.speed,
    pitch: current.pitch,
  });
}
