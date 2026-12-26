// Audio engine: microphone → energy VAD → incremental ASR → sentence playback.
// Written as a plain fragment (no import/export): scripts/build-client.mjs inlines it
// into the ModuleLoader factory together with avatar.js and index.js.

const SAMPLE_RATE = 16000;
const FRAME_MS = 20;
const FRAME = (SAMPLE_RATE * FRAME_MS) / 1000;
const BARGE_FRAMES = Math.ceil(220 / FRAME_MS);

/** RMS of a Float32 frame, 0..1. */
function rms(frame) {
  let sum = 0;
  for (let i = 0; i < frame.length; i += 1) {
    const v = frame[i];
    sum += v * v;
  }
  return Math.sqrt(sum / Math.max(1, frame.length));
}

function concatFloat(chunks) {
  let length = 0;
  for (const chunk of chunks) length += chunk.length;
  const out = new Float32Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function floatToPcm16(samples) {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

/** Canonical 44-byte-header mono 16 kHz 16-bit WAV — the only shape /transcribe accepts. */
function pcm16ToWav(pcm) {
  const buffer = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(buffer);
  const write = (offset, text) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length * 2, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, pcm.length * 2, true);
  new Int16Array(buffer, 44).set(pcm);
  return new Uint8Array(buffer);
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(text) {
  const binary = atob(text);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(label + ' timed out after ' + ms + ' ms'));
    }, ms);
    Promise.resolve(promise).then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * Energy VAD with noise-floor calibration, pre-roll and pause endpointing — same shape as
 * the shipped realtime-voice plugin, tuned for conversational turn taking (650 ms pause).
 */
function createVad(config) {
  const preRollFrames = Math.max(1, Math.round(config.preRollMs / FRAME_MS));
  const noiseWindow = [];
  const CALIBRATION_MS = 250;
  let pre = [];
  let segment = [];
  let voicedMs = 0;
  let silentMs = 0;
  let segmentMs = 0;
  let active = false;
  let elapsedMs = 0;
  let threshold = config.threshold;

  function calibrate(level) {
    noiseWindow.push(level);
    while (noiseWindow.length > 25) noiseWindow.shift();
    if (noiseWindow.length < 8) return;
    const sorted = noiseWindow.slice().sort((a, b) => a - b);
    const p90 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))];
    threshold = Math.min(0.05, Math.max(0.008, p90 * 3));
  }

  function take() {
    const samples = concatFloat(segment);
    pre = [];
    segment = [];
    voicedMs = 0;
    silentMs = 0;
    segmentMs = 0;
    active = false;
    noiseWindow.length = 0;
    threshold = config.threshold;
    return samples;
  }

  return {
    get active() {
      return active;
    },
    get threshold() {
      return threshold;
    },
    current() {
      return concatFloat(segment);
    },
    reset({ calibrated = false } = {}) {
      pre = [];
      segment = [];
      voicedMs = 0;
      silentMs = 0;
      segmentMs = 0;
      active = false;
      elapsedMs = calibrated ? CALIBRATION_MS : 0;
      noiseWindow.length = 0;
      threshold = config.threshold;
    },
    push(frame) {
      const copy = frame.slice();
      const level = rms(copy);
      if (!active && elapsedMs < CALIBRATION_MS) {
        elapsedMs += FRAME_MS;
        calibrate(level);
        pre.push(copy);
        while (pre.length > preRollFrames) pre.shift();
        return { level, calibrating: true };
      }
      const voiced = level >= threshold;
      if (!active) {
        elapsedMs += FRAME_MS;
        pre.push(copy);
        while (pre.length > preRollFrames) pre.shift();
        voicedMs = voiced ? voicedMs + FRAME_MS : 0;
        if (voicedMs >= config.minSpeechMs) {
          active = true;
          segment = pre.slice();
          pre = [];
          segmentMs = segment.length * FRAME_MS;
          silentMs = 0;
          return { level, started: true };
        }
        if (!voiced) calibrate(level);
        return { level };
      }
      segment.push(copy);
      segmentMs += FRAME_MS;
      silentMs = voiced ? 0 : silentMs + FRAME_MS;
      if (silentMs >= config.minSilenceMs) return { level, segment: take(), reason: 'pause' };
      if (segmentMs >= config.maxSegmentMs) return { level, segment: take(), reason: 'limit' };
      return { level };
    },
  };
}

/**
 * Microphone failures are not interchangeable: a denied permission needs the OS
 * settings path, a missing device needs hardware advice, and a busy device needs
 * the other app quit. Keep the copy bilingual so it works in both locales.
 */
function microphoneErrorInfo(error) {
  const name = error && typeof error.name === 'string' ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
    return {
      state: 'denied',
      code: 'permission',
      message: '麦克风权限被拒绝 · Microphone access denied — macOS：系统设置 → 隐私与安全性 → 麦克风，允许 DeepSeek Harness 后点「开始通话」重试 / allow DeepSeek Harness in System Settings → Privacy & Security → Microphone, then retry.',
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return {
      state: 'missing',
      code: 'no-device',
      message: '没有检测到麦克风 · No microphone found — 请连接麦克风，或在系统声音设置里确认输入设备后重试 / connect a microphone and check the input device, then retry.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return {
      state: 'busy',
      code: 'busy',
      message: '麦克风被其他应用占用 · Microphone is busy — 关掉正在使用麦克风的应用后重试 / quit the app using the mic, then retry.',
    };
  }
  return {
    state: 'error',
    code: 'capture',
    message: '麦克风不可用 · Microphone unavailable — ' + ((error && error.message) || 'unknown error') + ' / retry after checking the device.',
  };
}

/**
 * Engine: one microphone stream, one VAD, partial re-decoding every `cadenceMs`,
 * a sentence playback queue that can be interrupted by the next user turn.
 */
function createAudioEngine(deps) {
  const state = {
    phase: 'idle', // idle | listening | thinking | speaking | error
    level: 0,
    partial: '',
    error: '',
    // idle | prompting | granted | denied | missing | busy | error
    mic: { state: 'idle', code: '', message: '' },
  };
  const vadConfig = {
    threshold: 0.012,
    minSpeechMs: 150,
    minSilenceMs: 650,
    preRollMs: 320,
    maxSegmentMs: 20000,
  };
  // 700 ms cadence keeps every local decode under ~250 ms up to a 12 s window (measured).
  const cadenceMs = 700;
  const partialWindowMs = 12000;

  let media = null;
  let removeTrackListeners = null;
  let audioContext = null;
  let source = null;
  let processor = null;
  let sink = null;
  let vad = null;
  let leftover = new Float32Array(0);
  let frameScratch = new Float32Array(FRAME);
  let frameFill = 0;
  let inFlight = false;
  let lastCallAt = 0;
  let lastPartial = '';
  let generation = 0;
  let running = false;
  let disposed = false;
  // Incremented by stop()/dispose(); a start() awaiting getUserMedia compares it
  // after every await so a "结束" during the permission prompt cannot turn the
  // microphone back on once the user grants it.
  let startToken = 0;

  // playback
  let playQueue = [];
  let playGeneration = 0;
  let currentSource = null;
  let prefetched = new Map();
  let bargeFrames = [];

  // streaming speech (realtime turn): sentences arrive while the model writes
  let streamQueue = [];
  let streamPending = new Map();
  let streamDone = true;
  let streamWake = null;
  let streamAbort = null;
  let streamSignal = null;
  let streamBatch = -1;
  let streamSeq = 0;
  let streamPumping = false;

  function emit() {
    deps.onState && deps.onState({ ...state });
  }

  function setPhase(phase, extra) {
    state.phase = phase;
    if (extra && typeof extra.partial === 'string') state.partial = extra.partial;
    if (extra && typeof extra.error === 'string') state.error = extra.error;
    if (extra && extra.mic && typeof extra.mic === 'object') state.mic = extra.mic;
    const hadLevel = state.level;
    if (phase !== 'speaking') state.level = 0;
    // The avatar's listening halo follows the microphone level too, so a phase
    // change that zeroes the level must reach it instead of leaving a ring frozen.
    if (hadLevel !== state.level) deps.onLevel && deps.onLevel(state.level);
    emit();
  }

  // ------------------------------------------------------------------ ASR
  async function transcribe(samples, token) {
    const wav = pcm16ToWav(floatToPcm16(samples));
    const audioBase64 = bytesToBase64(wav);
    if (deps.transcribeRemote) {
      const result = await withTimeout(deps.transcribeRemote({ audioBase64 }), 20000, 'speech transcribe');
      if (result && result.ok === true) return (result.value && result.value.text) || '';
      if (result && result.error && result.error.code === 'not-mounted') {
        // fall through to the host route
      } else if (result && result.error) {
        throw new Error(result.error.message || 'transcribe failed');
      }
    }
    if (token !== startToken) return '';
    return deps.transcribeHttp(audioBase64);
  }

  async function redecode() {
    if (!vad || !vad.active || inFlight) return;
    const now = Date.now();
    if (now - lastCallAt < cadenceMs) return;
    const samples = vad.current();
    if (samples.length < SAMPLE_RATE * 0.3) return;
    const windowSamples = samples.length > (SAMPLE_RATE * partialWindowMs) / 1000
      ? samples.subarray(samples.length - (SAMPLE_RATE * partialWindowMs) / 1000)
      : samples;
    inFlight = true;
    lastCallAt = now;
    const run = generation;
    const token = startToken;
    try {
      const text = (await transcribe(windowSamples, token)).trim();
      if (run !== generation) return;
      if (text && text !== lastPartial) {
        lastPartial = text;
        state.partial = text;
        deps.onPartial && deps.onPartial(text);
      }
    } catch (_error) {
      // a failed partial is not worth surfacing: the final decode will retry
    } finally {
      if (token === startToken) inFlight = false;
    }
  }

  async function finalize(samples) {
    const run = ++generation;
    const token = startToken;
    vad && vad.reset();
    lastPartial = '';
    state.partial = '';
    if (!samples || samples.length < (SAMPLE_RATE * 0.25)) {
      setPhase(running ? 'listening' : 'idle', { partial: '' });
      return;
    }
    setPhase('thinking', { partial: '' });
    try {
      const text = (await transcribe(samples, token)).trim();
      if (run !== generation) return;
      if (!text) {
        setPhase(running ? 'listening' : 'idle');
        return;
      }
      deps.onFinal && (await deps.onFinal(text));
    } catch (error) {
      if (run !== generation) return;
      setPhase('error', { error: (error && error.message) || String(error) });
      setTimeout(() => {
        if (run === generation && running && !disposed && state.phase === 'error') setPhase('listening');
      }, 2500);
    }
  }

  // -------------------------------------------------------------- playback
  /**
   * Playback rate is a presentation detail: clamp it so a corrupted profile can
   * never turn a sentence into a chipmunk or a 10x speedup.
   */
  function clampPlaybackRate(rate) {
    if (typeof rate !== 'number' || !Number.isFinite(rate)) return 1;
    return Math.min(2, Math.max(0.5, rate));
  }

  /** Pitch offset is in semitones; clamp it like rate so a bad profile cannot squeak. */
  function clampPitchOffset(pitch) {
    if (typeof pitch !== 'number' || !Number.isFinite(pitch)) return 0;
    return Math.min(6, Math.max(-6, pitch));
  }

  function prefetch(entries) {
    for (const entry of entries) {
      if (prefetched.has(entry.index)) continue;
      const promise = deps.speakSentence(entry.text, entry.voiceId).catch((error) => ({ error }));
      prefetched.set(entry.index, promise);
    }
  }

  async function playOne(bytes, rate, batch, pitch) {
    // A settings-panel audition may play outside a call, before start() created the
    // context; create it on demand (the click is the user gesture Chrome wants).
    if (!audioContext) {
      audioContext = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: SAMPLE_RATE });
    }
    const context = audioContext;
    if (context.state === 'suspended') await context.resume();
    if (batch !== playGeneration) return;
    const buffer = await context.decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    if (batch !== playGeneration) return;
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    const data = new Float32Array(analyser.fftSize);
    const src = context.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = clampPlaybackRate(rate);
    // detune is in cents (1 semitone = 100): an independent pitch offset on top
    // of playbackRate's speed. Guarded because older AudioBufferSourceNode stubs
    // and some embedded webviews do not expose detune.
    if (src.detune && typeof src.detune === 'object') src.detune.value = clampPitchOffset(pitch) * 100;
    src.connect(analyser);
    analyser.connect(context.destination);
    currentSource = src;
    const done = new Promise((resolve) => {
      src.onended = () => resolve();
    });
    src.start();
    deps.onPlaybackStart && deps.onPlaybackStart();
    const tick = () => {
      if (batch !== playGeneration || currentSource !== src) return;
      analyser.getFloatTimeDomainData(data);
      let peak = 0;
      for (let i = 0; i < data.length; i += 1) peak = Math.max(peak, Math.abs(data[i]));
      deps.onLevel && deps.onLevel(Math.min(1, peak * 1.6));
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    await done;
    src.disconnect();
    analyser.disconnect();
    if (batch !== playGeneration) return;
    if (currentSource === src) currentSource = null;
    deps.onLevel && deps.onLevel(0);
  }

  function interrupt() {
    playGeneration += 1;
    bargeFrames = [];
    playQueue = [];
    prefetched.clear();
    if (streamAbort) {
      try {
        streamAbort.abort();
      } catch (_error) {
        /* already aborted */
      }
      streamAbort = null;
    }
    streamQueue = [];
    streamPending.clear();
    streamDone = true;
    streamBatch = -1;
    wakeStream();
    if (currentSource) {
      try {
        currentSource.stop();
      } catch (_error) {
        /* already stopped */
      }
      currentSource = null;
    }
    deps.onLevel && deps.onLevel(0);
  }

  async function playSentences(sentences) {
    if (disposed) return;
    interrupt();
    const batch = playGeneration;
    if (!Array.isArray(sentences) || !sentences.length) {
      setPhase(running ? 'listening' : 'idle');
      return;
    }
    // Entries are either plain sentences or `{ text, voiceId, rate, pitch }`
    // objects, so the host can give every sentence its own voice, speed and pitch
    // without the engine knowing about characters or presets.
    playQueue = sentences.map((entry, index) =>
      typeof entry === 'string'
        ? { text: entry, index }
        : { text: entry.text, voiceId: entry.voiceId, rate: entry.rate, pitch: entry.pitch, index },
    );
    prefetch(playQueue.slice(0, 2));
    setPhase('speaking');
    while (playQueue.length) {
      const item = playQueue.shift();
      let payload;
      try {
        payload = await (prefetched.get(item.index) || deps.speakSentence(item.text, item.voiceId));
      } catch (error) {
        payload = { error };
      }
      if (batch !== playGeneration) return;
      prefetched.delete(item.index);
      if (!payload || payload.error || !payload.audioBase64) {
        // keep the conversation flowing: skip this sentence, surface nothing
        continue;
      }
      // Prefetch the next two while this one plays, never re-fetching a played index.
      prefetch(playQueue.slice(0, 2));
      try {
        await playOne(base64ToBytes(payload.audioBase64), item.rate, batch, item.pitch);
      } catch (_error) {
        /* decode failure: skip */
      }
      if (batch !== playGeneration) return;
    }
    finishPlayback();
  }

  function finishPlayback() {
    bargeFrames = [];
    setPhase(running ? 'listening' : 'idle');
  }

  /** Play one already-synthesised clip right away (latency filler). */
  async function playClip(payload, pitch) {
    if (!payload || !payload.audioBase64 || !audioContext || !running) return;
    interrupt();
    const batch = playGeneration;
    setPhase('speaking');
    try {
      await playOne(base64ToBytes(payload.audioBase64), undefined, batch, pitch);
    } catch (_error) {
      /* skip a broken clip */
    }
    if (batch === playGeneration) finishPlayback();
  }

  // ------------------------------------------------------- streaming speech
  // The realtime turn pushes sentences as the model writes them: playback starts
  // on the first sentence and never waits for the full reply. A barge-in clears
  // this queue, aborts the TTS fetches and (via onBargeIn) the model stream.

  function wakeStream() {
    const wake = streamWake;
    streamWake = null;
    if (typeof wake === 'function') wake();
  }

  /** @param {AbortSignal} [signal] */
  function beginStream(signal) {
    interrupt();
    streamBatch = playGeneration;
    streamQueue = [];
    streamPending.clear();
    streamDone = false;
    streamSignal = signal || null;
    streamAbort = new AbortController();
  }

  /** Start TTS for one queued sentence, at most two synthesis requests ahead. */
  function ensureSpeech(entry) {
    if (!entry || entry.kind !== 'sentence') return;
    if (typeof entry.text !== 'string' || entry.text.trim() === '') return;
    if (streamPending.has(entry.id)) return;
    const signals = [];
    if (streamSignal) signals.push(streamSignal);
    if (streamAbort) signals.push(streamAbort.signal);
    const signal = signals.length === 0 ? undefined : signals.length === 1 ? signals[0] : AbortSignal.any(signals);
    streamPending.set(
      entry.id,
      Promise.resolve(deps.speakSentence(entry.text, entry.voiceId, { signal })).catch((error) => ({ error })),
    );
  }

  /** @param {{ kind: 'clip' | 'sentence', text?: string, voiceId?: string, rate?: number, pitch?: number, payload?: any }} item */
  function pushStreamItem(item) {
    if (disposed || !item || typeof item !== 'object') return;
    if (streamBatch !== playGeneration || streamDone) return;
    const entry = Object.assign({}, item, { id: (streamSeq += 1) });
    streamQueue.push(entry);
    if (state.phase !== 'speaking') setPhase('speaking');
    wakeStream();
    void pumpStream();
  }

  /** @param {AbortSignal} [signal] the turn that owned this stream */
  function endStream(signal) {
    // A stale turn's abort handler can run after the next turn has already
    // begun; without this check it would mark the new stream done and mute it.
    if (signal && streamSignal && signal !== streamSignal) return;
    if (streamBatch !== playGeneration) return;
    streamDone = true;
    wakeStream();
    void pumpStream();
  }

  async function pumpStream() {
    if (streamPumping) return;
    streamPumping = true;
    const batch = streamBatch;
    try {
      while (batch === playGeneration) {
        if (streamQueue.length === 0) {
          if (streamDone) break;
          await new Promise((resolve) => {
            streamWake = resolve;
          });
          continue;
        }
        // Bounded fan-out: synthesise the sentence about to play and the one
        // after it, never the whole burst at once.
        ensureSpeech(streamQueue[0]);
        ensureSpeech(streamQueue[1]);
        const item = streamQueue.shift();
        const payload = item.kind === 'clip' ? item.payload : await streamPending.get(item.id);
        if (batch !== playGeneration) return;
        if (item.kind !== 'clip') streamPending.delete(item.id);
        if (!payload || payload.error || !payload.audioBase64) continue;
        try {
          await playOne(base64ToBytes(payload.audioBase64), item.rate, batch, item.pitch);
        } catch (_error) {
          /* decode failure: skip */
        }
      }
      if (batch === playGeneration) finishPlayback();
    } finally {
      streamPumping = false;
      // A new stream can begin while this pump is still awaiting an old TTS
      // response (its batch check then drops the old item). Its first pushes
      // returned early because streamPumping was true, so restart here or the
      // new turn would stall until the next sentence arrives.
      if (streamBatch === playGeneration && streamQueue.length > 0) void pumpStream();
    }
  }

  // ------------------------------------------------------------- lifecycle
  function onFrame(frame) {
    if (!vad) return;
    // barge-in: talking over the companion stops playback
    const level = rms(frame);
    if (state.phase === 'speaking') {
      if (level >= Math.max(0.02, vad.threshold * 1.6)) bargeFrames.push(frame.slice());
      else bargeFrames = [];
      deps.onLevel && deps.onLevel(Math.min(1, level * 1.6));
      if (bargeFrames.length >= BARGE_FRAMES) {
        const replay = bargeFrames;
        interrupt();
        // The caller aborts the in-flight turn here so the model never speaks
        // over the boss (the reply is dropped, not queued).
        if (typeof deps.onBargeIn === 'function') deps.onBargeIn();
        // These frames already passed the stronger barge-in threshold. A fresh
        // calibration would absorb the short utterance as background noise.
        vad.reset({ calibrated: true });
        setPhase('listening');
        for (const recent of replay) pushVad(recent);
      }
      return;
    }
    pushVad(frame);
  }

  function pushVad(frame) {
    const outcome = vad.push(frame);
    const level = Math.min(1, outcome.level * 1.8);
    if (outcome.started) setPhase('listening');
    state.level = level;
    deps.onLevel && deps.onLevel(state.level);
    if (outcome.segment) {
      void finalize(outcome.segment);
      return;
    }
    if (outcome.calibrating) return;
    void redecode();
  }

  async function start() {
    if (running || disposed) return;
    const token = ++startToken;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const info = { state: 'error', code: 'unavailable', message: '这个窗口拿不到麦克风接口 · Microphone API unavailable in this window.' };
      setPhase('error', { error: info.message, mic: info });
      return;
    }
    let stream;
    // Always attempt getUserMedia again: a denial is not cached, so the user can
    // grant access in System Settings and retry without reloading the page.
    state.mic = { state: 'prompting', code: '', message: '' };
    emit();
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (error) {
      if (token !== startToken || disposed) return;
      const info = microphoneErrorInfo(error);
      setPhase('error', { error: info.message, mic: info });
      return;
    }
    if (token !== startToken || disposed) {
      // stop() ran while the permission prompt was open: drop the freshly
      // granted stream instead of leaving a hot microphone behind.
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    media = stream;
    const audioTracks = stream.getAudioTracks();
    const onEnded = () => {
      if (token !== startToken || media !== stream) return;
      const info = {
        state: 'missing',
        code: 'disconnected',
        message: '麦克风已断开 · Microphone disconnected\n重新连接麦克风后，点「开始通话」重试 / reconnect the microphone and start a new call.',
      };
      stop(info);
      deps.onDeviceLost && deps.onDeviceLost(info);
    };
    audioTracks.forEach((track) => track.addEventListener('ended', onEnded));
    removeTrackListeners = () => audioTracks.forEach((track) => track.removeEventListener?.('ended', onEnded));
    if (audioTracks.some((track) => track.readyState === 'ended')) {
      onEnded();
      return;
    }
    if (!audioContext) {
      audioContext = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: SAMPLE_RATE });
    }
    if (audioContext.state === 'suspended') {
      try {
        await audioContext.resume();
      } catch (error) {
        if (token !== startToken || disposed) return;
        stop(microphoneErrorInfo(error));
        return;
      }
    }
    if (token !== startToken || disposed) {
      // stop() closed the context and stopped the stream while resume() was in
      // flight; the graph below must not be rebuilt.
      return;
    }
    source = audioContext.createMediaStreamSource(media);
    processor = audioContext.createScriptProcessor(1024, 1, 1);
    sink = audioContext.createGain();
    sink.gain.value = 0;
    vad = createVad(vadConfig);
    frameFill = 0;
    leftover = new Float32Array(0);
    processor.onaudioprocess = (event) => {
      if (token !== startToken) return;
      const input = event.inputBuffer.getChannelData(0);
      let offset = 0;
      if (leftover.length) {
        const need = FRAME - frameFill;
        const take = Math.min(need, input.length);
        frameScratch.set(input.subarray(0, take), frameFill);
        frameFill += take;
        offset = take;
        if (frameFill === FRAME) {
          onFrame(frameScratch);
          frameFill = 0;
        }
      }
      while (offset + FRAME <= input.length) {
        onFrame(input.subarray(offset, offset + FRAME));
        offset += FRAME;
      }
      if (offset < input.length) {
        leftover = input.slice(offset);
        frameScratch.set(leftover, 0);
        frameFill = leftover.length;
      } else {
        leftover = new Float32Array(0);
      }
    };
    source.connect(processor);
    processor.connect(sink);
    sink.connect(audioContext.destination);
    running = true;
    state.mic = { state: 'granted', code: '', message: '' };
    setPhase('listening');
  }

  function stop(mic = { state: 'idle', code: '', message: '' }) {
    running = false;
    // Invalidate any start() still waiting on getUserMedia()/resume().
    startToken += 1;
    generation += 1;
    inFlight = false;
    lastCallAt = 0;
    lastPartial = '';
    state.partial = '';
    interrupt();
    if (processor) {
      try {
        processor.disconnect();
      } catch (_error) {
        /* noop */
      }
      processor.onaudioprocess = null;
      processor = null;
    }
    if (source) {
      try {
        source.disconnect();
      } catch (_error) {
        /* noop */
      }
      source = null;
    }
    if (sink) {
      try {
        sink.disconnect();
      } catch (_error) {
        /* noop */
      }
      sink = null;
    }
    if (removeTrackListeners) {
      removeTrackListeners();
      removeTrackListeners = null;
    }
    if (media) {
      media.getTracks().forEach((track) => track.stop());
      media = null;
    }
    if (audioContext) {
      void audioContext.close().catch(() => {});
      audioContext = null;
    }
    vad = null;
    setPhase('idle', { mic, error: '' });
  }

  function dispose() {
    disposed = true;
    stop();
    prefetched.clear();
    playQueue = [];
  }

  /** Stop any speech and return the engine to listening (used by local commands). */
  function resumeListening() {
    if (!running) return;
    bargeFrames = [];
    setPhase('listening');
  }

  return {
    start,
    stop,
    dispose,
    speak: playSentences,
    beginStream,
    pushStreamItem,
    endStream,
    playClip,
    interrupt,
    resumeListening,
    setThinking: () => setPhase('thinking'),
    get phase() {
      return state.phase;
    },
    get listening() {
      return running;
    },
    get mic() {
      return { ...state.mic };
    },
  };
}
