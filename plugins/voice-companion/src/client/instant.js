// ---------------------------------------------------------------------------
// instant.js — deterministic voice commands that never reach the model.
//
// Borrowed from Freefall's "instant commands, no model" idea: a short, fixed
// grammar covers the controls a caller needs immediately (stop talking, repeat
// the last reply, hang up). Matching is exact after punctuation/politeness is
// stripped, because a wrong interception is worse than sending the sentence to
// the model. Pure functions only: no DOM, no timers, easy to unit-test.
// ---------------------------------------------------------------------------

/** Lower-case, drop spaces and punctuation, keep CJK letters and digits. */
function instantNormalize(text) {
  return String(text === null || text === undefined ? '' : text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

const INSTANT_PATTERNS = [
  {
    action: 'stop',
    // 停 / 停一下 / 别说了 / 闭嘴 / stop / quiet ...
    zh: /^(?:请|你先|先|快|给我|好了|行了)?(?:停|停下|停一下|停一停|停停|停止|停止说话|暂停|别说了|别说了吧|不要说了|别讲了|不要讲了|安静|安静点|别吵|闭嘴|住口)(?:吧|啊|呀|一下|了)?$/,
    en: /^(?:please)?(?:stop|stopspeaking|stopit|quiet|bequiet|shutup)(?:please)?$/,
  },
  {
    action: 'repeat',
    // 再说一遍 / 没听清 / repeat / say again ...
    zh: /^(?:请|你|再)?(?:再说一遍|再说一次|再讲一遍|再讲一次|重复一遍|重复一下|重复|再说说|再说一下|没听清|没听清楚|听不清|听不清楚|再读一遍|重说一遍)(?:吧|好吗|谢谢)?$/,
    en: /^(?:please)?(?:repeat|again|sayagain|sayitagain|comeagain|pardon)(?:please)?$/,
  },
  {
    action: 'end',
    // 挂断 / 结束通话 / hang up ...
    zh: /^(?:请|那|先)?(?:挂断|挂电话|挂了吧|挂吧|挂掉电话|挂掉|结束通话|退出通话|关闭通话)(?:吧|了)?$/,
    en: /^(?:please)?(?:hangup|endcall|hangupthephone|disconnect)(?:please)?$/,
  },
];

/**
 * Parse one recognized utterance into a local command, or null when it should
 * go to the model as ordinary conversation.
 * @param {unknown} text
 * @returns {{ action: 'stop' | 'repeat' | 'end', text: string } | null}
 */
export function parseQuickCommand(text) {
  const normalized = instantNormalize(text);
  if (normalized === '' || normalized.length > 24) return null;
  for (const pattern of INSTANT_PATTERNS) {
    if (pattern.zh.test(normalized) || pattern.en.test(normalized)) {
      return { action: pattern.action, text: normalized };
    }
  }
  return null;
}

export { instantNormalize };
