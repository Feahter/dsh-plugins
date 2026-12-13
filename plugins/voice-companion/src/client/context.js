// Context-aware correction for dictation.
//
// The recognizer is good at acoustics and blind to the conversation: it hears
// "何书雨" when the person on the call is 何书宇, "灵西" for 灵犀, "deep seek"
// for DeepSeek. The recent turns already spell those names correctly, so this
// module turns them into a glossary and repairs the homophone-shaped misses.
//
// Every export is pure: same input → same output, no globals, no DOM, no
// network. The pinyin table is generated (scripts/gen-pinyin.py) so the match
// works offline and never depends on a cloud call.

import { pinyinKey, syllableOf } from './pinyin.js'

/** Turns kept from the conversation; more than this stops being "recent". */
export const CTX_MAX_TURNS = 8
/** Characters kept per turn before scoring; names live in the first line. */
export const CTX_MAX_TURN_CHARS = 600
/** Longest CJK term the glossary will consider. */
export const CTX_MAX_TERM_CHARS = 5
/** A one-off word is too weak to rewrite a sentence; two mentions is evidence. */
export const CTX_MIN_TERM_SCORE = 2

// Function-word soup: n-grams built only from these are grammar, not names.
const CTX_FUNCTION_CHARS = new Set('的了和与在是把被给对就都很不我你他她它这那个们上下中里要会能从到为而或但并着过又还也才吗呢吧啊嘛很再最更没别让向往对于')

// Common bigrams that repeat in prose without being names.
const CTX_STOP_TERMS = new Set([
  '我们', '你们', '他们', '她们', '这个', '那个', '这些', '那些', '什么', '怎么', '因为', '所以',
  '如果', '但是', '然后', '现在', '已经', '可以', '应该', '需要', '这样', '那样', '一个', '一下',
  '时候', '问题', '方案', '项目', '文档', '内容', '部分', '情况', '时候', '地方', '东西', '方法',
  '工作', '时间', '今天', '明天', '昨天', '上午', '下午', '晚上', '以及', '就是', '还是', '或者',
  '不是', '没有', '还有', '只是', '非常', '比较', '一样', '一些', '所有', '主要', '其他', '其中',
  '然后', '接着', '于是', '关于', '通过', '根据', '按照', '为了', '由于', '虽然', '不过', '而且',
])

// Latin words that are normal English prose, never a product name worth a rewrite.
const CTX_STOP_LATIN = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'will', 'can', 'not', 'are', 'was',
  'but', 'you', 'your', 'our', 'its', 'his', 'her', 'they', 'them', 'there', 'here', 'what', 'when',
  'how', 'why', 'who', 'then', 'than', 'into', 'onto', 'over', 'under', 'about', 'after', 'before',
  'use', 'used', 'using', 'make', 'made', 'need', 'needs', 'want', 'like', 'just', 'also', 'more',
  'most', 'some', 'any', 'all', 'one', 'two', 'three', 'new', 'old', 'good', 'bad', 'ok', 'okay',
  'yes', 'no', 'let', 'get', 'got', 'see', 'say', 'said', 'take', 'put', 'run', 'add', 'set', 'now',
])

const CTX_CJK_CHAR = /[\u3400-\u4dbf\u4e00-\u9fff]/
const CTX_CJK_RUN = /[\u3400-\u4dbf\u4e00-\u9fff]+/g
const CTX_LATIN_TOKEN = /[A-Za-z][A-Za-z0-9]*(?:[.\-_][A-Za-z0-9]+)*/g
const CTX_LATIN_SPAN = /[A-Za-z][A-Za-z0-9]*(?:[ ._-]{1,2}[A-Za-z0-9]+){0,3}/g
const CTX_QUOTED = /「[^」]*」|『[^』]*』|“[^”]*”|‘[^’]*’|"[^"]*"|'[^']*'|《[^》]*》|`[^`]*`/g
const CTX_CODE_FENCE = /```[\s\S]*?```/g
const CTX_URL = /https?:\/\/\S+/g
// "负责人是何书宇" / "产品叫灵犀" — the speaker is naming something.
const CTX_NAMING = /(?:叫|叫做|名为|名字是|负责人是|负责人叫|作者是|产品是|产品叫|服务叫|项目叫|团队叫|公司叫|用的是|使用|部署在|运行在)[「“"]?([\u4e00-\u9fffA-Za-z0-9][\u4e00-\u9fffA-Za-z0-9 ._-]{1,15})/g

/** Strip fenced code, URLs and collapses whitespace; names survive, noise goes. */
export function cleanContextText(text, maxChars = CTX_MAX_TURN_CHARS) {
  let out = String(text == null ? '' : text)
    .replace(CTX_CODE_FENCE, ' ')
    .replace(CTX_URL, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (out.length > maxChars) out = out.slice(0, maxChars)
  return out
}

/**
 * Normalize conversation turns into the flat list the glossary reads.
 * Accepts strings, {role,text} turns, or a mixed array; empty entries drop out.
 * @param {Array<string|{role?: string, text?: string}>} turns
 * @param {{maxTurns?: number, maxChars?: number}} [options]
 * @returns {Array<{role: string, text: string}>}
 */
export function normalizeTurns(turns, options = {}) {
  const maxTurns = Number.isInteger(options.maxTurns) ? options.maxTurns : CTX_MAX_TURNS
  const maxChars = Number.isInteger(options.maxChars) ? options.maxChars : CTX_MAX_TURN_CHARS
  const list = Array.isArray(turns) ? turns : []
  const out = []
  for (const turn of list) {
    const text = cleanContextText(typeof turn === 'string' ? turn : turn && turn.text, maxChars)
    if (!text) continue
    const role = typeof turn === 'object' && turn && typeof turn.role === 'string' ? turn.role : 'user'
    out.push({ role, text })
  }
  return out.slice(-maxTurns)
}

/**
 * Score one CJK n-gram. Function-word soup and stop bigrams are worth nothing;
 * a term that repeats is evidence, and a term the speaker explicitly names is
 * evidence even once.
 */
function cjkWeight(gram, named, quoted) {
  if (gram.length < 2) return 0
  if (CTX_STOP_TERMS.has(gram)) return 0
  let functional = 0
  for (const char of gram) if (CTX_FUNCTION_CHARS.has(char)) functional += 1
  if (functional >= gram.length) return 0
  let weight = 1
  if (named) weight += 2
  if (quoted) weight += 3
  return weight
}

/** Only a pinyin-complete term can be matched against a homophone span. */
function termKey(term) {
  const key = pinyinKey(term)
  return key || null
}

/**
 * Build the correction glossary from recent turns.
 * @param {Array<string|{role: string, text: string}>} turns
 * @param {{dictionary?: Array<{from: string, to: string}>, maxTerms?: number}} [options]
 * @returns {{terms: Map<string, object>, byKey: Map<string, object>, latin: Map<string, object>, count: number}}
 */
export function buildGlossary(turns, options = {}) {
  const list = normalizeTurns(turns, options)
  const scores = new Map() // term -> { score, kind, named, quoted }
  const occurrences = new Map()
  const bump = (term, kind, amount) => {
    const current = scores.get(term)
    if (current) current.score += amount
    else scores.set(term, { score: amount, kind, named: false, quoted: false })
  }

  for (const turn of list) {
    const text = turn.text
    // Latin tokens (product / tool names). English prose is full of capitalized
    // sentence starters ("The", "Current"), so a lowercase word earns term
    // weight only by repeating, and one-off words need a name-shaped signal:
    // an inner capital (DeepSeek), a digit (GPT4), or a dotted id (dsh.web).
    for (const raw of text.match(CTX_LATIN_TOKEN) || []) {
      const token = raw.replace(/[.\-_]+$/, '')
      const lower = token.toLowerCase()
      if (lower.length < 3) continue
      if (CTX_STOP_LATIN.has(lower)) continue
      if (lower.length < 4 && !/[A-Z0-9]/.test(token)) continue
      const nameShaped = /[A-Z]/.test(token.slice(1)) || /[0-9]/.test(token) || /\./.test(token)
      bump(token, 'latin', nameShaped ? 2 : 1)
    }
    // Quoted spans are deliberate mentions.
    for (const quoted of text.match(CTX_QUOTED) || []) {
      const inner = quoted.slice(1, -1).trim()
      if (inner && inner.length <= 20) {
        bump(inner, 'quoted', 2)
        const entry = scores.get(inner)
        if (entry) entry.quoted = true
      }
    }
    // Explicit naming: "负责人是何书宇".
    for (const match of text.matchAll(CTX_NAMING)) {
      const named = match[1].trim().replace(/[，。！？,.!?].*$/, '')
      if (named.length < 2) continue
      for (const piece of named.split(/[\s/、]+/)) {
        if (piece.length < 2) continue
        bump(piece, 'named', 3)
        const entry = scores.get(piece)
        if (entry) entry.named = true
      }
    }
    // CJK n-grams: repeated terms win, and an n-gram inside a longer term does
    // not get extra credit on its own (the longer one carries the name).
    for (const run of text.match(CTX_CJK_RUN) || []) {
      for (let size = 2; size <= Math.min(CTX_MAX_TERM_CHARS, run.length); size += 1) {
        for (let start = 0; start + size <= run.length; start += 1) {
          const gram = run.slice(start, start + size)
          const weight = cjkWeight(gram, false, false)
          if (weight === 0) continue
          const current = scores.get(gram)
          if (current) current.score += weight
          else scores.set(gram, { score: weight, kind: 'cjk', named: false, quoted: false })
        }
      }
    }
    for (const term of scores.keys()) {
      const count = text.split(term).length - 1
      if (count > 0) occurrences.set(term, (occurrences.get(term) || 0) + count)
    }
  }

  // Dictionary terms are user-authored truth: always correction targets.
  for (const entry of options.dictionary || []) {
    if (!entry || typeof entry.to !== 'string' || !entry.to) continue
    bump(entry.to, 'dictionary', 6)
    occurrences.set(entry.to, Math.max(2, occurrences.get(entry.to) || 0))
  }

  // Keep the strongest terms, then only those with real evidence.
  const ranked = [...scores.entries()]
    .filter(([term, entry]) => {
      if (!term || term.length > 24) return false
      if (entry.kind === 'cjk' && !CTX_CJK_CHAR.test(term)) return false
      // Application still requires two occurrences; keep one-off CJK terms so
      // the caller can surface an unapplied homophone suggestion.
      // Latin: one name-shaped mention is enough; plain lowercase prose has to repeat.
      if (entry.kind === 'latin' && entry.score < 2) return false
      return entry.score > 0
    })
    .sort((a, b) => b[1].score - a[1].score || b[0].length - a[0].length)
    .slice(0, Number.isInteger(options.maxTerms) ? options.maxTerms : 80)

  // The Latin map is a spelling canonicaliser, not a dictionary: keep the
  // strongest few so a noisy transcript cannot flood it.
  const latinCap = 24

  // A three-character name ("何书宇") also produced its two-character slices
  // ("何书", "书宇") with the same score. Those slices are not independent
  // evidence; keeping them would let a homophone of half a name rewrite an
  // unrelated word. Longer terms keep their parts: "飞书" must still correct
  // "飞输" even when the context also says "飞书文档".
  const byTerm = new Map(ranked)
  const kept = ranked.filter(([term, entry]) => {
    if (term.length !== 2) return true
    for (const [other, otherEntry] of byTerm) {
      if (other.length !== 3 || other === term) continue
      if (!other.includes(term)) continue
      if (otherEntry.score >= entry.score) return false
    }
    return true
  })

  const terms = new Map()
  const byKey = new Map()
  const latin = new Map()
  for (const [term, entry] of kept) {
    const record = { term, score: entry.score, kind: entry.kind, occurrences: occurrences.get(term) || 0 }
    terms.set(term, record)
    if (entry.kind === 'latin') {
      if (latin.size >= latinCap) continue
      const normalized = term.toLowerCase().replace(/[ ._-]+/g, '')
      if (normalized.length >= 3 && !latin.has(normalized)) latin.set(normalized, record)
      continue
    }
    if (!CTX_CJK_CHAR.test(term)) continue
    const key = termKey(term)
    if (!key) continue
    if (!byKey.has(key)) byKey.set(key, [])
    byKey.get(key).push(record)
  }
  return { terms, byKey, latin, count: terms.size }
}

/** Ranges inside quotes, where the speaker asked for the literal characters. */
function protectedRanges(text) {
  const ranges = []
  for (const match of text.matchAll(CTX_QUOTED)) {
    ranges.push([match.index, match.index + match[0].length])
  }
  return ranges
}

/**
 * Rewrite one polished segment against the conversation glossary.
 *
 * Only two shapes are touched, both conservative:
 *   * a CJK span whose tone-less pinyin equals a term the conversation repeats
 *     or names (同音字 / 人名 / 产品名), and
 *   * a Latin spelling variant of a known product name (deepsekk → DeepSeek).
 * Anything the glossary does not contain, and anything in quotes, is left alone.
 *
 * @param {string} text polished ASR text.
 * @param {{byKey: Map<string, object[]>, latin: Map<string, object>, terms: Map<string, object>}|null} glossary
 * @param {{maxTermChars?: number}} [options]
 * @returns {{text: string, changes: Array<{from: string, to: string, kind: string, score: number}>}}
 */
export function correctWithContext(text, glossary, options = {}) {
  const source = String(text == null ? '' : text)
  const changes = []
  const suggestions = []
  const addSuggestion = (from, to, kind, score) => {
    if (!suggestions.some((item) => item.from === from && item.to === to)) suggestions.push({ from, to, kind, score, applied: false })
  }
  if (!source || !glossary || (glossary.byKey.size === 0 && glossary.latin.size === 0)) {
    return { text: source, changes: [], suggestions }
  }
  const guarded = protectedRanges(source)
  const maxTerm = Number.isInteger(options.maxTermChars) ? options.maxTermChars : CTX_MAX_TERM_CHARS
  /** @type {Array<{start: number, end: number, from: string, to: string, kind: string, score: number}>} */
  const edits = []
  const overlaps = (start, end) => edits.some((edit) => start < edit.end && end > edit.start)
  const isGuarded = (start, end) => guarded.some(([from, to]) => start < to && end > from)

  // Latin product names first: longest span, so "deep seek" beats "deep".
  const latinSpans = []
  for (const match of source.matchAll(CTX_LATIN_SPAN)) {
    const raw = match[0]
    if (raw.length < 3) continue
    const normalized = raw.toLowerCase().replace(/[ ._-]+/g, '')
    const entry = glossary.latin.get(normalized)
    if (!entry || raw === entry.term) continue
    // "current" → "Current" is sentence capitalization, not a product name.
    // Only a canonical form with an inner capital (DeepSeek) may fix case alone.
    if (raw.toLowerCase() === entry.term.toLowerCase() && !/[A-Z]/.test(entry.term.slice(1))) continue
    if (isGuarded(match.index, match.index + raw.length)) continue
    latinSpans.push({ start: match.index, end: match.index + raw.length, raw, entry })
  }
  latinSpans.sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start)
  for (const span of latinSpans) {
    if (overlaps(span.start, span.end)) continue
    edits.push({ start: span.start, end: span.end, from: span.raw, to: span.entry.term, kind: 'latin', score: span.entry.score })
  }

  // CJK homophones: longest term first at each position, never overlapping.
  let index = 0
  while (index < source.length) {
    let replaced = false
    if (CTX_CJK_CHAR.test(source[index]) && !isGuarded(index, index + 2) && !overlaps(index, index + 2)) {
      for (let size = Math.min(maxTerm, source.length - index); size >= 2; size -= 1) {
        const span = source.slice(index, index + size)
        if (!CTX_CJK_CHAR.test(span[0]) || !CTX_CJK_CHAR.test(span[span.length - 1])) continue
        if (isGuarded(index, index + size) || overlaps(index, index + size)) continue
        const key = pinyinKey(span)
        if (!key) continue
        const candidates = glossary.byKey.get(key)
        if (!candidates || candidates.length === 0) continue
        const current = glossary.terms.get(span)
        let best = null
        for (const candidate of candidates) {
          if (candidate.term === span) continue
          const trusted = candidate.kind === 'dictionary' || candidate.kind === 'named' || candidate.kind === 'quoted'
          const count = (candidate.occurrences || 0) + (source.split(candidate.term).length - 1)
          if (!trusted && count < 2) {
            addSuggestion(span, candidate.term, 'homophone', candidate.score)
            continue
          }
          if (candidate.score < CTX_MIN_TERM_SCORE && !trusted) continue
          // Two real words with the same sound: keep the text unless the
          // glossary term is clearly the stronger one.
          if (current && current.score >= candidate.score) continue
          if (!best || candidate.score > best.score) best = candidate
        }
          if (!best) {
            for (const candidate of candidates) {
              if (candidate.term !== span) addSuggestion(span, candidate.term, 'homophone', candidate.score)
            }
            continue
          }
          edits.push({ start: index, end: index + size, from: span, to: best.term, kind: 'homophone', score: best.score })
        index += size
        replaced = true
        break
      }
    }
    if (!replaced) index += 1
  }

  edits.sort((a, b) => a.start - b.start)
  let out = ''
  let cursor = 0
  for (const edit of edits) {
    out += source.slice(cursor, edit.start) + edit.to
    cursor = edit.end
    changes.push({ from: edit.from, to: edit.to, kind: edit.kind, score: edit.score })
  }
  out += source.slice(cursor)
  return { text: out, changes, suggestions }
}

/**
 * Stateful convenience wrapper for the dictation path: keep the last turns,
 * rebuild the glossary lazily, correct segments one by one.
 * @param {{turns?: Array, minChars?: number}} [options]
 */
export function createContextCorrector(options = {}) {
  let turns = Array.isArray(options.turns) ? options.turns : []
  let glossary = null
  let dirty = true
  return {
    setTurns(next) {
      turns = Array.isArray(next) ? next : []
      dirty = true
      glossary = null
    },
    getTurns() { return turns.slice() },
    glossary() {
      if (dirty) {
        glossary = buildGlossary(turns, options)
        dirty = false
      }
      return glossary
    },
    correct(text) {
      return correctWithContext(text, this.glossary(), options)
    },
  }
}

/** Human-readable one-line summary for the panel / log: "何书雨→何书宇". */
export function describeChanges(changes) {
  return (changes || []).map((change) => change.from + '→' + change.to).join('，')
}