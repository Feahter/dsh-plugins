// Orchestration: avatar panel + audio engine + host routes.
// Plain fragment (no import/export); scripts/build-client.mjs wraps everything into the
// ModuleLoader factory. Depends on `createCharacter` art in characters.js, `createAvatar`
// (avatar.js), `createAudioEngine` (audio.js), `polish` (polish.js), `createDictation`
// (dictation.js) and `createHotkey` (hotkey.js) — build-client.mjs keeps that order.
// `voice-profile.js` is the one real ESM import: it is also loaded by node tests, so
// the build script must inline it as well.

import { clampSpeed, normalizeProfile, readVoiceProfile, writeVoiceProfile } from './voice-profile.js';
import { getActiveId, listThemes, resolveTheme, saveTheme, setActiveId } from './theme-store.js';
import { createContextCorrector, describeChanges } from './context.js';

export function buildTurnTiming(timeline = {}) {
  const at = (name) => Number.isFinite(timeline[name]) && timeline[name] > 0 ? timeline[name] : 0
  const startedAt = at('startedAt')
  const firstSentenceAt = at('firstSentenceAt')
  const playAt = at('playAt')
  const elapsed = (start, end) => start && end && end >= start ? end - start : -1
  return {
    firstSentenceMs: elapsed(startedAt, firstSentenceAt),
    ttsMs: elapsed(firstSentenceAt, playAt),
    playMs: elapsed(startedAt, playAt),
    ok: timeline.ok === true,
  }
}

const API = '/api/voice-companion';
const POLL_MS = 1500;
const CHARACTER_KEY = 'dsh.voice-companion.character';
// The face store is owned by avatar.js; the bundle inlines both modules into one
// scope, so this module keeps its own alias instead of redeclaring FACE_KEY.
const FACE_STORE_KEY = 'dsh.voice-companion.face';
const MODE_KEY = 'dsh.voice-companion.mode';
const THEME_ACTIVE_KEY = 'dsh.voice-companion.theme.active';
const MIC_INTRO_KEY = 'dsh.voice-companion.mic-intro';
// Conversation-aware correction switch. On by default: it only ever rewrites a
// word to one the recent turns spell correctly.
const CONTEXT_KEY = 'dsh.voice-companion.context';
// How often the glossary is re-read from the Host while dictating.
const CONTEXT_REFRESH_MS = 30000;
const MIC_DEFAULT_NOTE = '麦克风仅在本机识别，音频不出机器 · Mic audio stays on this device.';
// Pre-synthesised so the first 0.9 s after the user stops talking is never dead air:
// the filler starts playing while the model is still thinking.
const FILLERS = ['嗯，我看一下。', '好呀。', '我在呢。'];
// apply() 时把 ctx 挂到这里；avatar.js 的版本徽标点击时从它拿 pluginNavigation。
let runtime = null;

function storedValue(key) {
  try {
    return window.localStorage.getItem(key) || '';
  } catch (_error) {
    return '';
  }
}

function storeValue(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch (_error) {
    /* private mode: the choice just does not survive a reload */
  }
}

function storedTheme() {
  try {
    const parsed = JSON.parse(storedValue(THEME_ACTIVE_KEY) || 'null');
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (_error) { return null; }
}

// 刷新后若只存了 'custom' 而图被清掉（换设备、清缓存），回落到内置形象。
function storedFace() {
  try {
    const value = JSON.parse(storedValue(FACE_STORE_KEY));
    return value && typeof value.src === 'string' && /^data:image\//.test(value.src) ? value : null;
  } catch (_error) {
    return null;
  }
}

/**
 * One-time consent hint, shown before the first getUserMedia call. The flag is
 * written immediately so a denied prompt does not replay the explainer.
 */
function micIntroOnce() {
  if (storedValue(MIC_INTRO_KEY) === '1') return false;
  storeValue(MIC_INTRO_KEY, '1');
  return true;
}

/** Turn the engine's structured mic state into the panel's recovery copy. */
function micPermissionNotice(mic) {
  const code = mic && mic.code;
  if (code === 'permission') {
    return '麦克风权限被拒绝 · Microphone access denied\nmacOS：系统设置 → 隐私与安全性 → 麦克风，允许 DeepSeek Harness 后点「开始通话」重试 / System Settings → Privacy & Security → Microphone, then retry.';
  }
  if (code === 'no-device') {
    return '没有检测到麦克风 · No microphone found\n请连接麦克风或在系统声音设置里确认输入设备后，点「开始通话」重试 / connect a microphone and retry.';
  }
  if (code === 'busy') {
    return '麦克风被其他应用占用 · Microphone is busy\n关掉正在使用麦克风的应用后，点「开始通话」重试 / quit the app using the mic, then retry.';
  }
  if (code === 'unavailable') {
    return '这个窗口拿不到麦克风接口 · Microphone API unavailable in this window.';
  }
  return (mic && mic.message) || '麦克风不可用 · Microphone unavailable';
}

/**
 * A denied permission is never cached: every click starts a fresh getUserMedia
 * call, so granting access in System Settings works without a page reload.
 */
function voiceError(kind, message) {
  const error = new Error(message);
  error.kind = kind;
  return error;
}

// 路由把失败压成 { ok:false, code }，这里翻成人话：429 太频繁、503 没 key、
// 502 模型没给出可用 patch，其余（含断网）统一按网络问题提示。
function themeDesignMessage(error) {
  const kind = (error && error.kind) || '';
  if (kind === 'rate-limited') return '太频繁了，稍后再试';
  if (kind === 'service-missing') return '没有配置 API key';
  if (kind === 'upstream' || kind === 'model-empty-patch') return '模型这次没给出可用样式';
  if (kind === 'invalid') return '这句话没听懂，换个说法';
  if (kind === 'timeout') return '等太久了，稍后再试';
  return '网络不通';
}

async function requestJson(path, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || 15000);
  try {
    const response = await fetch(API + path, {
      method: (options && options.method) || 'GET',
      credentials: 'same-origin',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: options && options.body ? JSON.stringify(options.body) : undefined,
      signal: options && options.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal,
    });
    const text = await response.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch (_error) {
      throw voiceError('format', 'host returned non-JSON: ' + text.slice(0, 120));
    }
    if (!response.ok || !body || body.ok !== true) {
      const message = body && (body.message || (body.error && body.error.message));
      throw voiceError(body && body.code ? body.code : 'http', message || 'request failed (' + response.status + ')');
    }
    return body;
  } catch (error) {
    if (error && error.name === 'AbortError') throw voiceError('timeout', '请求超时');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function apply(ctx) {
  runtime = {
    ctx,
    avatar: null,
    engine: null,
    dictation: null,
    hotkey: null,
    disposers: [],
    history: [],
    cursor: 0,
    poller: null,
    polling: false,
    droppedNoticeCursor: null,
    fillers: [],
    fillerIndex: 0,
    active: false,
    call: null,
    turn: null,
    sessionId: undefined,
    // Recent conversation turns (from /context) + what this dictation session
    // already inserted, which is the freshest possible context.
    contextEnabled: storedValue(CONTEXT_KEY) !== '0',
    contextTurns: [],
    dictatedTurns: [],
    contextFetchedAt: 0,
    contextCorrector: null,
    lastCorrection: null,
    receiptTask: null,
    lastReply: null,
    transcribeRemote: null,
    taskView: null,
    character: resolveCharacter(storedValue(CHARACTER_KEY) || 'navigator', storedFace()).id,
    voiceProfile: readVoiceProfile(),
    mode: storedValue(MODE_KEY) === 'dictation' ? 'dictation' : 'call',
    logger: (ctx && ctx.logger) || null,
  };

  const log = (step, detail) => {
    try {
      console.info('[voice-companion]', detail === undefined ? step : step + ' ' + JSON.stringify(detail));
    } catch (_error) {
      /* console may be gone after HMR */
    }
    if (runtime.logger && runtime.logger.info) {
      try {
        runtime.logger.info('voice-companion: ' + step);
      } catch (_error) {
        /* noop */
      }
    }
  };

  async function speak(text, voiceId, options) {
    const body = { text, character: runtime.character, voiceMap: runtime.voiceProfile.map };
    if (voiceId) body.voiceId = voiceId;
    const init = { method: 'POST', body };
    if (options && options.signal) init.signal = options.signal;
    const payload = await requestJson('/speak', init, 30000);
    return payload;
  }

  async function warmFillers() {
    if (runtime.fillers.length) return;
    const payloads = await Promise.all(
      FILLERS.map((text) =>
        requestJson(
          '/speak',
          { method: 'POST', body: { text, character: runtime.character, voiceMap: runtime.voiceProfile.map } },
          30000,
        ).catch(
          () => null,
        ),
      ),
    );
    runtime.fillers = payloads.filter((payload) => payload && payload.audioBase64);
    log('fillers:warm', { count: runtime.fillers.length, character: runtime.character });
  }

  /**
   * Pull the last few conversation turns for the dictation corrector.
   * Failures are logged, never surfaced: without context the pipeline still
   * polishes and inserts, it just cannot repair names it has not seen.
   * @param {{force?: boolean}} [options]
   */
  async function refreshContext(options = {}) {
    if (!runtime.contextEnabled) return;
    const now = Date.now();
    if (!options.force && runtime.contextFetchedAt && now - runtime.contextFetchedAt < CONTEXT_REFRESH_MS) return;
    runtime.contextFetchedAt = now;
    let turns = [];
    let sessionId;
    try {
      const body = await requestJson('/context?turns=6&chars=300', null, 6000);
      turns = Array.isArray(body.turns) ? body.turns : [];
      sessionId = body.sessionId;
    } catch (error) {
      log('context:unavailable', { kind: error && error.kind });
      return;
    }
    runtime.contextTurns = turns;
    applyContextTurns();
    log('context:refresh', { sessionId, turns: turns.length });
  }

  /** Hand the corrector the conversation turns plus what we already dictated. */
  function applyContextTurns() {
    if (!runtime.contextCorrector) return;
    if (!runtime.contextEnabled) {
      runtime.contextCorrector.setTurns([]);
      return;
    }
    runtime.contextCorrector.setTurns(runtime.contextTurns.concat(runtime.dictatedTurns));
  }

  /** Turn context correction on/off at runtime; survives reloads. */
  function setContextCorrection(next) {
    runtime.contextEnabled = next !== false;
    storeValue(CONTEXT_KEY, runtime.contextEnabled ? '1' : '0');
    applyContextTurns();
    if (runtime.avatar && typeof runtime.avatar.setContextCorrection === 'function') {
      runtime.avatar.setContextCorrection(runtime.contextEnabled);
    }
    log('context:toggle', { enabled: runtime.contextEnabled });
    if (runtime.contextEnabled && runtime.active) void refreshContext({ force: true });
    return runtime.contextEnabled;
  }

  /**
   * Dictation mode: the same microphone feed, but each recognised sentence lands in
   * the composer instead of the conversation. Polish and the conversation-aware
   * correction happen inside dictation.insert, in that order.
   * @param {string} text
   */
  function dictate(text) {
    const inserted = runtime.dictation ? runtime.dictation.insert(text) : false;
    // dictation.insert already publishes the failure ("输入框不可用，文字已保留")
    // through onError and keeps the text in `pending`; the hooks below only run
    // once the composer accepted the words.
    if (inserted) {
      // What we just typed is the freshest context there is: a name corrected
      // once should stay corrected for the rest of the call.
      const spoken = runtime.dictation && runtime.dictation.lastText;
      if (spoken) {
        runtime.dictatedTurns.push({ role: 'user', text: spoken });
        if (runtime.dictatedTurns.length > 4) runtime.dictatedTurns.shift();
        applyContextTurns();
      }
      void refreshContext();
    }
    return inserted;
  }

  /**
   * Realtime turn: POST /turn/stream and speak sentence by sentence as the host
   * emits them. Barge-in aborts this turn's AbortController, so the model call
   * and any in-flight TTS are cancelled instead of being spoken after the boss.
   * @param {string} utterance
   */
  async function handleTurn(utterance) {
    const call = runtime.call;
    if (!call) return;
    if (runtime.turn) runtime.turn.abort();
    const turn = new AbortController();
    runtime.turn = turn;
    const signal = AbortSignal.any([call.signal, turn.signal]);
    const history = runtime.history.slice(-6);
    runtime.avatar && runtime.avatar.setPartial('');
    runtime.avatar && runtime.avatar.setSubtitle(utterance, { role: 'user' });
    runtime.engine.setThinking();
    runtime.engine.beginStream(signal);
    // A pre-synthesised filler covers the model's first-token latency; it is the
    // first item in the same playback queue, so the first real sentence follows it.
    if (runtime.fillers.length) {
      const filler = runtime.fillers[runtime.fillerIndex % runtime.fillers.length];
      runtime.fillerIndex += 1;
      runtime.engine.pushStreamItem({ kind: 'clip', payload: filler });
    }
    runtime.history.push({ role: 'user', content: utterance });
    if (runtime.history.length > 24) runtime.history.splice(0, runtime.history.length - 24);

    let replyText = '';
    const replyItems = [];
    let turnFailed = false;
    const timing = { startedAt: Date.now(), firstSentenceAt: 0, playAt: 0 };
    runtime.turnTiming = timing;
    let task = null;
    let sawDone = false;
    let stalled = false;
    let idleTimer = null;
    // A stalled stream (host died after headers, proxy black hole) must not leave
    // the call stuck in speaking forever.
    const armIdle = () => {
      if (idleTimer !== null) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        stalled = true;
        turn.abort();
      }, 60_000);
    };

    const handleFrame = (frame) => {
      const lines = String(frame).split('\n');
      let event = 'message';
      const data = [];
      for (const line of lines) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
      }
      if (data.length === 0) return;
      let payload;
      try {
        payload = JSON.parse(data.join('\n'));
      } catch (_error) {
        return;
      }
      if (event === 'sentence') {
        if (typeof payload.text !== 'string' || payload.text.trim() === '') return;
        replyText += payload.text;
        replyItems.push({ text: payload.text, voiceId: payload.voiceId });
        runtime.avatar && runtime.avatar.setSubtitle(replyText, { role: 'assistant' });
        timing.firstSentenceAt ||= Date.now();
        runtime.engine.pushStreamItem({
          kind: 'sentence',
          text: payload.text,
          voiceId: payload.voiceId,
          rate: runtime.voiceProfile.speed,
        });
        return;
      }
      if (event === 'task') {
        task = payload;
        runtime.receiptTask = payload;
        if (runtime.avatar && typeof runtime.avatar.setReceipt === 'function') runtime.avatar.setReceipt(payload);
        refreshTaskBadge();
        return;
      }
      if (event === 'done') {
        sawDone = true;
        if (typeof payload.reply === 'string' && payload.reply !== '') replyText = payload.reply;
        if (payload.task) {
          task = payload.task;
          runtime.receiptTask = payload.task;
          if (runtime.avatar && typeof runtime.avatar.setReceipt === 'function') runtime.avatar.setReceipt(payload.task);
          refreshTaskBadge();
        } else if (runtime.receiptTask) {
          // A plain answer clears the old dispatch receipt, as /turn did.
          runtime.receiptTask = null;
          if (runtime.avatar && typeof runtime.avatar.setReceipt === 'function') runtime.avatar.setReceipt(null);
          refreshTaskBadge();
        }
        return;
      }
      if (event === 'error') {
        throw voiceError(payload.code || 'upstream', payload.message || 'turn stream failed');
      }
    };

    try {
      armIdle();
      const response = await fetch(API + '/turn/stream', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { accept: 'text/event-stream', 'content-type': 'application/json' },
        body: JSON.stringify({
          utterance,
          character: runtime.character,
          history,
          voiceMap: runtime.voiceProfile.map,
        }),
        signal,
      });
      if (!response.ok || !response.body) {
        let detail = '';
        try {
          detail = (await response.text()).slice(0, 120);
        } catch (_error) {
          detail = '';
        }
        throw voiceError('http', 'turn stream failed (' + response.status + ')' + (detail === '' ? '' : ': ' + detail));
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      // Abort must be checked before a frame is applied: a chunk can already be
      // in hand when the caller aborts, and late sentences/receipts must not land.
      const aborted = () => turn.signal.aborted || call.signal.aborted;
      const stopReading = () => {
        try {
          void reader.cancel();
        } catch (_error) {
          /* the socket is gone */
        }
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (aborted()) {
          stopReading();
          return;
        }
        armIdle();
        // Normalise on the accumulated buffer so a CRLF split across two chunks
        // still becomes one newline.
        buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, '\n');
        let cut = buffer.indexOf('\n\n');
        while (cut !== -1) {
          if (aborted()) {
            stopReading();
            return;
          }
          handleFrame(buffer.slice(0, cut));
          buffer = buffer.slice(cut + 2);
          cut = buffer.indexOf('\n\n');
        }
      }
      buffer = (buffer + decoder.decode()).replace(/\r\n/g, '\n');
      if (buffer.trim() !== '') {
        if (aborted()) return;
        handleFrame(buffer);
      }
      // An early EOF without done is a broken turn, not a finished reply.
      if (!sawDone) throw voiceError('incomplete', 'turn stream ended without done');
      runtime.engine.endStream(signal);
      if (replyText !== '') {
        runtime.lastReply = { text: replyText, items: replyItems.length ? replyItems : null };
        runtime.history.push({ role: 'assistant', content: replyText });
      }
      if (runtime.history.length > 24) runtime.history.splice(0, runtime.history.length - 24);
    } catch (error) {
      turnFailed = true;
      runtime.engine.endStream(signal);
      if (!stalled && (turn.signal.aborted || call.signal.aborted || runtime.call !== call)) return;
      log('turn:error', stalled ? 'turn stalled' : error && error.message);
      runtime.avatar && runtime.avatar.setState('error');
      await runtime.engine.speak(['抱歉，我这边出了点问题。']);
    } finally {
      log('turn:timing', { ...buildTurnTiming({ ...timing, ok: sawDone && !turnFailed }) });
      if (idleTimer !== null) clearTimeout(idleTimer);
      if (runtime.turn === turn) runtime.turn = null;
    }
  }

  async function pollEvents() {
    if (!runtime.active || runtime.polling) return;
    // A poll can outlive the 1.5 s interval (host busy, event speech). Without
    // this guard the next tick starts from the same cursor and the same event is
    // announced twice, interrupting the first readback.
    runtime.polling = true;
    try {
      const body = await requestJson('/events?since=' + runtime.cursor, null, 10000);
      if (!runtime.active) return;
      runtime.cursor = typeof body.cursor === 'number' ? body.cursor : runtime.cursor;
      if (body?.dropped > 0 && runtime.droppedNoticeCursor !== runtime.cursor) {
        runtime.droppedNoticeCursor = runtime.cursor
        const notice = '部分任务通知已错过'
        log('events:dropped', { dropped: body.dropped })
        runtime.avatar && runtime.avatar.setSubtitle(notice, { role: 'assistant' })
      }
      for (const event of body.events || []) {
        if (!runtime.active) return;
        log('event', { id: event.id, type: event.type });
        // /events has no taskId, so the receipt matches on the dispatch session.
        if (runtime.receiptTask && event.sessionId && event.sessionId === runtime.receiptTask.sessionId) {
          const next = event.type === 'task-done' ? 'done' : event.type === 'task-failed' ? 'failed' : null;
          if (next) {
            if (runtime.avatar && typeof runtime.avatar.setReceiptState === 'function') {
              runtime.avatar.setReceiptState(next);
            }
            runtime.receiptTask = null;
            refreshTaskBadge();
          }
        }
        runtime.avatar && runtime.avatar.setSubtitle(event.text, { role: 'assistant' });
        runtime.engine.interrupt();
        runtime.lastReply = { text: event.text, items: [{ text: event.text, voiceId: event.voiceId }] };
        await runtime.engine.speak([{ text: event.text, voiceId: event.voiceId }]);
      }
    } catch (error) {
      log('events:error', error && error.message);
    } finally {
      runtime.polling = false;
    }
  }

  function startPolling() {
    if (runtime.poller) return;
    runtime.poller = setInterval(() => {
      void pollEvents();
    }, POLL_MS);
  }

  function stopPolling() {
    if (!runtime.poller) return;
    clearInterval(runtime.poller);
    runtime.poller = null;
  }

  async function startCall() {
    if (runtime.active) return;
    runtime.active = true;
    runtime.lastReply = null;
    const call = new AbortController();
    runtime.call = call;
    const intro = micIntroOnce();
    if (runtime.avatar && typeof runtime.avatar.setMicNote === 'function') {
      runtime.avatar.setMicNote(MIC_DEFAULT_NOTE);
    }
    if (intro && runtime.avatar && typeof runtime.avatar.setNotice === 'function') {
      runtime.avatar.setNotice('首次使用会请求麦克风权限：只在本机识别，音频不出机器。\nFirst use asks for microphone access; recognition stays on this device.', 'info');
    }
    runtime.avatar && runtime.avatar.setSubtitle('喂，我在。', { role: 'assistant' });
    await runtime.engine.start();
    if (runtime.call !== call) return;
    if (!runtime.engine.listening) {
      runtime.active = false;
      runtime.call = null;
      const mic = typeof runtime.engine.mic === 'object' && runtime.engine.mic ? runtime.engine.mic : null;
      if (runtime.avatar && typeof runtime.avatar.setNotice === 'function') {
        runtime.avatar.setNotice(micPermissionNotice(mic), 'error');
      }
      runtime.lastMic = mic;
      return;
    }
    if (runtime.avatar && typeof runtime.avatar.setNotice === 'function') runtime.avatar.setNotice('');
    runtime.lastMic = runtime.engine.mic;
    startPolling();
    void warmFillers();
    // Dictation reads the conversation once per start; call mode does not need it.
    if (runtime.mode === 'dictation') void refreshContext({ force: true });
    try {
      await runtime.engine.speak(['喂，我在。']);
    } catch (_error) {
      /* silence is fine */
    }
  }

  function endCall(deviceLost) {
    runtime.active = false;
    runtime.turn?.abort();
    runtime.turn = null;
    runtime.call?.abort();
    runtime.call = null;
    stopPolling();
    if (!deviceLost) runtime.engine.stop();
    runtime.avatar && runtime.avatar.setPartial('');
    runtime.avatar && runtime.avatar.setState('idle');
    runtime.avatar && runtime.avatar.setSubtitle(deviceLost ? '麦克风已断开。' : '通话结束。');
    if (runtime.avatar && typeof runtime.avatar.setNotice === 'function') {
      runtime.avatar.setNotice(deviceLost ? micPermissionNotice(deviceLost) : '', deviceLost ? 'error' : undefined);
    }
  }

  /**
   * Freefall-style instant commands: a tiny fixed grammar handled locally, with
   * no model call. Returns true when the utterance was consumed.
   * @param {string} text
   */
  function handleQuickCommand(text) {
    const command = parseQuickCommand(text);
    if (!command) return false;
    log('quick-command', { action: command.action });
    if (command.action === 'stop') {
      runtime.engine && runtime.engine.interrupt();
      if (runtime.turn) {
        runtime.turn.abort();
        runtime.turn = null;
      }
      runtime.engine && runtime.engine.resumeListening && runtime.engine.resumeListening();
      runtime.avatar && runtime.avatar.setSubtitle('好，停了。', { role: 'assistant' });
      return true;
    }
    if (command.action === 'repeat') {
      if (!runtime.lastReply) {
        runtime.avatar && runtime.avatar.setSubtitle('你还没让我说什么呢。', { role: 'assistant' });
        if (runtime.engine) {
          void runtime.engine.speak([{ text: '你还没让我说什么呢。', rate: runtime.voiceProfile.speed }]);
        }
        return true;
      }
      runtime.avatar && runtime.avatar.setSubtitle(runtime.lastReply.text, { role: 'assistant' });
      if (runtime.engine) {
        const items = Array.isArray(runtime.lastReply.items) && runtime.lastReply.items.length
          ? runtime.lastReply.items.map((item) => ({
            text: item.text,
            voiceId: item.voiceId,
            rate: runtime.voiceProfile.speed,
          }))
          : [{ text: runtime.lastReply.text, rate: runtime.voiceProfile.speed }];
        void runtime.engine.speak(items);
      }
      return true;
    }
    if (command.action === 'end') {
      endCall();
      return true;
    }
    return false;
  }

  /**
   * Double-Esc panic stop (Freefall's signature safety): stop speech and the
   * in-flight turn, then cancel every running voice-dispatched task on the Host.
   * Best-effort when the Host is unreachable; local silence still wins.
   */
  async function panicStop() {
    runtime.engine && runtime.engine.interrupt();
    if (runtime.turn) {
      runtime.turn.abort();
      runtime.turn = null;
    }
    if (runtime.active && runtime.engine && runtime.engine.resumeListening) runtime.engine.resumeListening();
    let cancelled = 0;
    try {
      const body = await requestJson('/tasks', null, 4000);
      const tasks = Array.isArray(body && body.tasks) ? body.tasks : [];
      const running = tasks.filter((task) =>
        task && task.status === 'running' && typeof task.sessionId === 'string' && task.sessionId !== '');
      for (const task of running) {
        try {
          await requestJson('/send', {
            method: 'POST',
            body: { action: 'cancel', sessionId: task.sessionId },
          }, 4000);
          cancelled += 1;
        } catch (_error) {
          /* keep stopping the remaining tasks */
        }
      }
      if (cancelled > 0) refreshTaskBadge();
    } catch (_error) {
      /* Host unavailable: speech is still stopped locally */
    }
    const notice = cancelled > 0 ? `已叫停语音和 ${cancelled} 个任务。` : '已叫停。';
    runtime.avatar && runtime.avatar.setSubtitle(notice, { role: 'assistant' });
    log('panic-stop', { cancelled, active: runtime.active });
    return cancelled;
  }

  /**
   * Switch the cast. The picker calls this; the choice survives a reload and the
   * pre-warmed fillers are dropped so they never come out in the previous voice.
   * @param {string} id
   */
  function setCharacter(id) {
    const next = resolveCharacter(id, storedFace()).id;
    if (next === runtime.character) return runtime.character;
    runtime.character = next;
    storeValue(CHARACTER_KEY, next);
    runtime.fillers = [];
    runtime.fillerIndex = 0;
    if (runtime.avatar) {
      runtime.avatar.setCharacter(next);
      const labels = resolveCharacter(next, storedFace()).labels || {};
      runtime.avatar.setSubtitle(labels.idle || '');
    }
    log('character', { id: next });
    return next;
  }

  /**
   * Persist one voice profile and drop the pre-warmed fillers so the next line
   * already uses the new voice. The settings panel calls this; it touches no
   * call state, only the profile.
   * @param {{ map?: Record<string, string>, speed?: number }} profile
   */
  function setVoiceProfile(profile) {
    runtime.voiceProfile = writeVoiceProfile(normalizeProfile(profile));
    runtime.fillers = [];
    runtime.fillerIndex = 0;
    log('voice', { map: runtime.voiceProfile.map, speed: runtime.voiceProfile.speed });
    return runtime.voiceProfile;
  }

  /**
   * Audition one voice without starting or stopping a call: a fixed line at the
   * current speed, no history and no polling.
   * @param {unknown} voiceId
   */
  function previewVoice(voiceId) {
    if (!runtime.engine) return;
    const id = typeof voiceId === 'string' && voiceId.trim() !== '' ? voiceId.trim() : undefined;
    void runtime.engine.speak([
      {
        text: '你好呀，现在的声音就是这样。',
        voiceId: id,
        rate: clampSpeed(runtime.voiceProfile.speed),
      },
    ]);
  }

  /**
   * call = talk to 大肥鱼 (replies are spoken); dictation = the same microphone feed
   * lands in the composer instead.
   * @param {'call'|'dictation'} next
   */
  function setMode(next) {
    runtime.mode = next === 'dictation' ? 'dictation' : 'call';
    storeValue(MODE_KEY, runtime.mode);
    // Switching into dictation mid-session still gets a glossary for what was
    // just said, instead of waiting for the next refresh tick.
    if (runtime.mode === 'dictation' && runtime.contextEnabled) void refreshContext({ force: true });
    if (runtime.avatar) runtime.avatar.setMode(runtime.mode);
    log('mode', { mode: runtime.mode });
    return runtime.mode;
  }

  async function designTheme(request) {
    if (!runtime.avatar || typeof runtime.avatar.themeDesign !== 'function') return;
    // 单飞：一次只放一个请求出去，避免连点「生成」烧两份 token。
    if (runtime.themeDesigning) return;
    runtime.themeDesigning = true;
    try {
      const body = await requestJson('/theme/design', {
        method: 'POST',
        // base 一定要带：模型只回增量，没有基准的话「边框再亮一点」会退回默认色。
        body: {
          utterance: request && request.utterance,
          base: (request && request.base) || resolveTheme(getActiveId()),
        },
      }, 20000);
      runtime.avatar.themeDesign({ ok: true, theme: body.theme, message: body.message });
      log('theme:design', { changed: Array.isArray(body.changed) ? body.changed.length : 0 });
    } catch (error) {
      runtime.avatar.themeDesign({ ok: false, message: themeDesignMessage(error) });
      log('theme:design:error', { kind: error && error.kind });
    } finally {
      runtime.themeDesigning = false;
    }
  }

  // 任务视图：懒加载一个全屏画布，首次点入口时创建；轮询由它自己管。
  function ensureTaskView() {
    if (runtime.taskView) return runtime.taskView;
    runtime.taskView = createTaskView({
      doc: document,
      mount: document.body,
      requestJson: (path, options, timeoutMs) => requestJson(path, options, timeoutMs || 8000),
      onClose: () => refreshTaskBadge(),
    });
    return runtime.taskView;
  }

  function openTaskView() {
    const view = ensureTaskView();
    view.open();
    return view;
  }

  // 入口上的小圆点：只关心还有几个在跑，失败就静默（不影响主流程）。
  let badgeInFlight = false;
  function refreshTaskBadge() {
    if (badgeInFlight) return;
    badgeInFlight = true;
    requestJson('/tasks', null, 8000)
      .then((body) => {
        const tasks = Array.isArray(body && body.tasks) ? body.tasks : [];
        const running = tasks.filter((task) => task.status === 'running').length;
        if (runtime.avatar && typeof runtime.avatar.setTaskBadge === 'function') {
          runtime.avatar.setTaskBadge(running);
        }
        if (runtime.taskView) void runtime.taskView.refresh();
      })
      .catch(() => {})
      .finally(() => {
        badgeInFlight = false;
      });
  }

  function mount() {
    if (typeof document === 'undefined' || !document.body) return;
    const host = document.createElement('div');
    host.id = 'dsh-voice-companion-root';
    document.body.appendChild(host);
    runtime.host = host;

    runtime.avatar = createAvatar({
      mount: host,
      character: runtime.character,
      mode: runtime.mode,
      contextCorrection: runtime.contextEnabled,
      onAction: (name, value) => {
        if (name === 'start') void startCall();
        if (name === 'end') endCall();
        if (name === 'hold-start' && runtime.hotkey) runtime.hotkey.press();
        if (name === 'hold-end' && runtime.hotkey) runtime.hotkey.release();
        if (name === 'character') setCharacter(value);
        if (name === 'mode') setMode(value);
        if (name === 'context-correction') setContextCorrection(value);
        if (name === 'face') log('face', value);
        if (name === 'voice') setVoiceProfile(value && typeof value === 'object' && value.profile ? value.profile : value);
        if (name === 'preview') previewVoice(value && typeof value === 'object' ? value.voiceId : value);
        if (name === 'theme') {
          if (value && value.theme) runtime.theme = value.theme;
          log('theme', { id: value && value.id });
        }
        if (name === 'theme-design') void designTheme(value);
        if (name === 'tasks') openTaskView();
      },
    });

    refreshTaskBadge();

    // 版本自查：只在宿主报告有新版本时挂徽标，失败或已最新时什么都不渲染。
    requestJson('/version', null, 8000)
      .then((body) => {
        const data = body && body.data;
        if (!data || data.updateAvailable !== true || typeof data.latest !== 'string') return;
        const version = 'v' + data.latest;
        if (runtime.avatar && typeof runtime.avatar.setVersionBadge === 'function') {
          runtime.avatar.setVersionBadge({
            version: data.latest,
            href: typeof data.homepage === 'string' ? data.homepage : undefined,
            label: '新版本 / Update',
            tip: '新版本 ' + version + ' 已发布，点击前往插件页更新 / Update ' + version + ' is available — click to update on the plugin page',
          });
        }
      })
      .catch(() => {});

    // 0.3 只把快照写进 theme.active；主题库还是空的时候把它收编成一条自定义主题，
    // 升级后用户原来的配色不会因为「库里没有」被重置成默认。
    const legacyTheme = storedTheme();
    if (legacyTheme && legacyTheme.name && legacyTheme.tokens && listThemes().length <= 1) {
      const adopted = saveTheme({ name: legacyTheme.name, tokens: legacyTheme.tokens, css: legacyTheme.css });
      if (adopted.ok) setActiveId(adopted.id);
    }
    const savedTheme = resolveTheme(getActiveId());
    // avatar.setTheme 返回 { theme, css, dropped }，runtime.theme 要的是里面那套 token。
    const painted = runtime.avatar && typeof runtime.avatar.setTheme === 'function'
      ? runtime.avatar.setTheme(savedTheme)
      : applyTheme(document, savedTheme);
    runtime.theme = painted && painted.theme ? painted.theme : savedTheme;

    runtime.engine = createAudioEngine({
      onState: (state) => {
        runtime.avatar && runtime.avatar.setState(state.phase);
        if (state.phase === 'error' && state.error) {
          runtime.avatar && runtime.avatar.setSubtitle(state.error);
        }
      },
      onDeviceLost: endCall,
      onPartial: (text) => runtime.avatar && runtime.avatar.setPartial(text),
      onLevel: (level) => runtime.avatar && runtime.avatar.setLevel(level),
      onPlaybackStart: () => {
        if (runtime.turnTiming) runtime.turnTiming.playAt ||= Date.now();
      },
      onFinal: (text) => {
        if (runtime.mode === 'dictation') return dictate(text);
        if (handleQuickCommand(text)) return;
        return handleTurn(text);
      },
      speakSentence: (text, voiceId, options) => speak(text, voiceId, options),
      onBargeIn: () => {
        if (runtime.turn) {
          runtime.turn.abort();
          runtime.turn = null;
        }
      },
      // Read the Remote lazily: the speech bundle injects after the engine is
      // created, and a missing Remote falls through to the Host fallback.
      transcribeRemote: (request) => {
        const remote = runtime.transcribeRemote;
        return typeof remote === 'function' ? remote(request) : Promise.resolve(null);
      },
      transcribeHttp: async (audioBase64) => {
        const body = await requestJson('/transcribe', { method: 'POST', body: { audioBase64 } }, 60000);
        return body.text;
      },
    });

    // Dictation: insert polished speech into the DSH composer. The slot registration
    // is best-effort — without React the companion still talks, it just cannot type.
    runtime.contextCorrector = createContextCorrector({});
    applyContextTurns();
    runtime.dictation = createDictation({
      onStatus: (status) => log('dictation:status', status),
      onSubtitle: (text) => runtime.avatar && runtime.avatar.setPartial(text),
      onInserted: (text) => {
        log('dictation:inserted', { chars: text.length });
        runtime.avatar && runtime.avatar.setPartial('');
        runtime.avatar && runtime.avatar.setSubtitle(text, { role: 'user' });
      },
      onCorrected: (changes, text) => {
        const summary = describeChanges(changes);
        log('dictation:corrected', { changes: changes.length, text: summary });
        runtime.avatar && runtime.avatar.setNotice('已按对话上下文校正：' + summary, 'ok');
        runtime.lastCorrection = { changes, text };
      },
      onError: (message) => runtime.avatar && runtime.avatar.setSubtitle(message),
      getOptions: () => ({}),
      corrector: runtime.contextCorrector,
    });
    try {
      runtime.dictation.install(ctx, typeof require === 'function' ? require : undefined);
    } catch (error) {
      log('dictation:install-failed', error && error.message);
    }

    // Push-to-talk routing (Ctrl+Shift+Space): speak once, the host decides whether
    // that is a new task, a resume, or a confirmation of the previous one.
    runtime.hotkey = createHotkey({
      requestJson,
      currentSessionId: () => runtime.sessionId,
      onPhase: (phase) => log('hotkey:phase', phase),
      onSubtitle: (text) => runtime.avatar && runtime.avatar.setSubtitle(text),
      onBinding: (binding) => {
        // Binding failures are visible twice: a panel banner with the in-app
        // alternative, and a state log for support screenshots.
        log('hotkey:binding', {
          mode: binding && binding.mode,
          spec: binding && binding.spec,
          tried: binding && binding.tried && binding.tried.length,
        });
        if (!runtime.avatar || typeof runtime.avatar.setNotice !== 'function') return;
        if (binding && binding.mode === 'hotkey') {
          if (typeof runtime.avatar.setHoldFallback === 'function') runtime.avatar.setHoldFallback(false);
          return;
        }
        if (typeof runtime.avatar.setHoldFallback === 'function') runtime.avatar.setHoldFallback(true);
        runtime.avatar.setNotice((binding && binding.notice) || '热键不可用 · Hotkey unavailable', binding && binding.mode === 'button' ? 'error' : 'warn');
      },
    });
    try {
      runtime.hotkey.install();
    } catch (error) {
      log('hotkey:install-failed', error && error.message);
    }

    // Double-Esc panic stop: two Escape presses within one second stop speech
    // and cancel running voice tasks, matching Skydive/Freefall's emergency
    // brake. Registered after the hotkey binding so it never consumes the
    // binding slot's first-listener expectations, and guarded because some
    // embedded views restrict keyboard listeners.
    let lastEscAt = 0;
    const handlePanicKey = (event) => {
      if (!event || event.repeat) return;
      const key = event.key;
      if (key !== 'Escape' && key !== 'Esc') return;
      const current = Date.now();
      if (lastEscAt !== 0 && current - lastEscAt <= 1000) {
        lastEscAt = 0;
        void panicStop();
        return;
      }
      lastEscAt = current;
    };
    const panicTarget = (typeof window !== 'undefined' && window && typeof window.addEventListener === 'function')
      ? window
      : (typeof document !== 'undefined' && document && typeof document.addEventListener === 'function' ? document : null);
    if (panicTarget) {
      try {
        panicTarget.addEventListener('keydown', handlePanicKey);
        runtime.disposers.push(() => {
          try {
            panicTarget.removeEventListener('keydown', handlePanicKey);
          } catch (_error) {
            /* already gone */
          }
        });
      } catch (_error) {
        /* keyboard unavailable in this view: panel controls still work */
      }
    }

    // Prefer the shipped local speech Remote (no audio leaves the machine); the host
    // /transcribe route stays as the fallback when the bundle is disabled.
    runtime.disposers.push(
      ctx.inject(['remote.speech'], (scope) => {
        try {
          const service = scope.remote.speech;
          if (service && typeof service.transcribe === 'function') {
            runtime.transcribeRemote = (request) => service.transcribe(request);
            void service.prepare && service.prepare();
          }
        } catch (_error) {
          /* fallback stays null */
        }
        return () => {};
      }),
    );

    window.__dshVoiceCompanion = {
      start: startCall,
      stop: () => endCall(),
      status: () => ({
        active: runtime.active,
        phase: runtime.engine && runtime.engine.phase,
        cursor: runtime.cursor,
        mic: runtime.engine && runtime.engine.mic,
      }),
      permission: () => (runtime.engine && runtime.engine.mic) || null,
      hotkey: () => (runtime.hotkey ? { binding: runtime.hotkey.binding(), status: runtime.hotkey.status() } : null),
      say: (text) => runtime.engine.speak([text]),
      command: (text) => handleQuickCommand(text),
      character: (id) => (id === undefined ? runtime.character : setCharacter(id)),
      mode: (next) => (next === undefined ? runtime.mode : setMode(next)),
      contextCorrection: (next) => (next === undefined ? runtime.contextEnabled : setContextCorrection(next)),
      panic: () => panicStop(),
      voice: () => runtime.voiceProfile,
      setVoice: (profile) => setVoiceProfile(profile),
      session: (id) => {
        if (id !== undefined) runtime.sessionId = id;
        return runtime.sessionId;
      },
      tasks: () => requestJson('/tasks', null, 8000),
      openTasks: () => openTaskView(),
      taskView: () => runtime.taskView,
    };
    return host;
  }

  // Test seam: lets the client harness drive the single-flight guard directly
  // instead of waiting for the 1.5 s interval.
  if (voiceCompanion && voiceCompanion.__test) voiceCompanion.__test.pollEvents = pollEvents;

  // Each apply() gets its own root; `runtime` is a module singleton, so a later
  // apply would overwrite runtime.host and leave an earlier root mounted.
  const ownHost = mount();

  return () => {
    endCall();
    for (const dispose of runtime.disposers) {
      try {
        dispose();
      } catch (_error) {
        /* noop */
      }
    }
    runtime.disposers.length = 0;
    runtime.hotkey && runtime.hotkey.dispose();
    runtime.dictation && runtime.dictation.dispose();
    runtime.engine && runtime.engine.dispose();
    runtime.taskView && runtime.taskView.dispose();
    runtime.avatar && runtime.avatar.dispose();
    if (ownHost && ownHost.remove) ownHost.remove();
    delete window.__dshVoiceCompanion;
  };
}

// No `inject` here on purpose: `webServer` is a Host service, and the renderer's
// web boot fails when a client entry waits on a service that never exists
// ("pending (waiting for service: webServer)"). This half talks to the Host
// through same-origin /api routes and pulls `remote.speech` opportunistically.
const voiceCompanion = {
  apply(ctx) {
    const disposer = apply(ctx);
    if (ctx && ctx.effect) ctx.effect(() => disposer);
    return disposer;
  },
  __test: { requestJson, apply },
};
