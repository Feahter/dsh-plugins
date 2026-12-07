export const MAX_LAUNCH_PROMPT = 2000

const PLACEHOLDER = /\{\{[^{}\n]*\}\}|\[(?:待填|待补|待补充|TODO|TBD)\]|【(?:待填|待补充)】/i
const METADATA_LINE = /^\s*[-*]?\s*(?:类型|标签|频道|平台|读者|更新|文风|禁用语|偏好|写作风格|创作偏好|持续文风)\s*[:：]/

export function normalizeLaunchPrompt(value) {
  return typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : ''
}

/** 标题归一：去掉末尾中英文冒号，兼容「文风 / 写作风格」「偏好 / 创作偏好」。 */
function sectionKind(title) {
  const name = String(title ?? '').trim().replace(/[:：]+$/, '').trim()
  if (['创作偏好', '偏好', '用户创作偏好'].includes(name)) return 'preferences'
  if (['持续文风', '文风', '写作风格'].includes(name)) return 'style'
  return null
}

/**
 * 把开书正文拆成 seed / preferences / style。
 * 1–6 级 Markdown 标题都认；已知章节维持旧形状，未知章节与标题正文并入 seed。
 * 同名章节按出现顺序合并不丢内容；raw 始终是 CRLF 归一后的全文。
 */
export function splitLaunchPrompt(text) {
  const raw = normalizeLaunchPrompt(text)
  const headings = [...raw.matchAll(/^(#{1,6})([^\n]*)$/gm)]
  const seed = []
  const buckets = { preferences: [], style: [] }
  const preamble = raw.slice(0, headings[0]?.index).trim()
  if (preamble) seed.push(preamble)

  headings.forEach((heading, index) => {
    const body = raw.slice(heading.index + heading[0].length, headings[index + 1]?.index).trim()
    const kind = sectionKind(heading[2])
    if (kind) {
      if (body) buckets[kind].push(body)
      return
    }
    // 「# 书名」「## 人物」「## 其他」都不是偏好元数据：连同标题正文一起给后续步骤。
    const block = `${heading[0].trim()}\n${body}`.trim()
    if (block) seed.push(block)
  })

  return {
    seed: seed.join('\n\n').trim(),
    preferences: buckets.preferences.join('\n\n'),
    style: buckets.style.join('\n\n'),
    raw,
  }
}

/** 去掉标题行与「类型：/文风：」这类元数据行，判断是否还剩可读故事内容。 */
// 只是章节标签的标题不是故事（「# 标题」「## 人物」「# 故事」）；其余标题文字照常算正文，
// 让「# 末日邮差」这种一句话书名交给模型判断能不能开写，不靠脚本猜题材。
const HEADING_LABEL = /^(?:标题|书名|故事|故事核|人物|角色|设定|世界观|其他|大纲|简介)\s*[:：]?$/

function storyText(value) {
  return value
    .split('\n')
    .map(line => {
      const heading = line.match(/^\s*#{1,6}\s*(.*)$/)
      if (!heading) return line
      const text = heading[1].trim()
      if (!text || sectionKind(text) || HEADING_LABEL.test(text)) return ''
      return text
    })
    .filter(line => !METADATA_LINE.test(line))
    .join('\n')
    .trim()
}

function hasStory(value) {
  return /\p{L}|\p{N}/u.test(storyText(value))
}

const MISSING_STORY = '先写一句故事，再添加创作偏好'
const MISSING_STORY_SUGGESTION = '例如：邮差失踪了，她的最后一封信却每天准时送达。'

export function validateLaunchPrompt(value) {
  if (typeof value !== 'string') {
    return { ok: false, message: '开书 prompt 必须是文本', suggestion: '把故事正文粘贴为纯文本后再试。' }
  }
  const { seed, raw } = splitLaunchPrompt(value)
  if (raw.length > MAX_LAUNCH_PROMPT) {
    return { ok: false, message: '开书 prompt 最多 2000 字符', suggestion: '删减正文或偏好说明后再试。' }
  }
  if (PLACEHOLDER.test(raw)) {
    return {
      ok: false,
      message: '开书 prompt 里还有未填的占位内容',
      suggestion: '把 {{主角与冲突}}、[待填] 换成具体的人物、处境和变化。',
    }
  }
  if (!hasStory(seed)) {
    return { ok: false, message: MISSING_STORY, suggestion: MISSING_STORY_SUGGESTION }
  }
  return { ok: true, message: '', suggestion: '' }
}

/** legacy premise 走同一套脚本门槛：只挡空/纯标点/占位/超长，不设语义字数线。 */
export function validatePremise(value) {
  if (typeof value !== 'string') {
    return { ok: false, message: '故事核必须是文本', suggestion: '用一句纯文本写清人物与开篇变化。' }
  }
  const raw = normalizeLaunchPrompt(value)
  if (raw.length > MAX_LAUNCH_PROMPT) {
    return { ok: false, message: '故事核最多 2000 字符', suggestion: '删减到一句可开写的故事核。' }
  }
  if (PLACEHOLDER.test(raw)) {
    return {
      ok: false,
      message: '故事核里还有未填的占位内容',
      suggestion: '把占位符换成具体的人物、处境和变化。',
    }
  }
  if (!hasStory(raw)) {
    return { ok: false, message: MISSING_STORY, suggestion: MISSING_STORY_SUGGESTION }
  }
  return { ok: true, message: '', suggestion: '' }
}
