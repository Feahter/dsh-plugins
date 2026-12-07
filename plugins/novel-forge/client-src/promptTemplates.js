import { MAX_LAUNCH_PROMPT } from '../src/recipes/novel/launch-prompt.js'

const KEY = 'dsh-novel-forge.promptTemplates.v1'
const BUILTINS = [
  {
    id: 'builtin:webnovel',
    name: '网文开书',
    text: `{{故事种子：主角的处境、目标、阻碍与开篇变化}}

## 创作偏好
- 定位：明确类型、平台、读者画像与付费/免费模式；未指定时结合故事给建议，不冒充作者已定。
- 卖点：一句话说清主角人设、核心冲突、持续兑现的爽点与追更理由。
- 能力：金手指或现实能力写清规则、边界、代价和成长路径，不临时添能力解围。
- 节奏：确定小高潮间隔、情绪曲线与每卷高潮；感情线比例、叙述视角和风格按故事调整。
- 体量：规划日更目标、总章数/字数和分卷；具体篇幅以运行设置为准。
- 边界：按作者提供的平台规范与内容红线检查，未提供时不编造审核规则。

## 规划与记忆
- 顺序：立项定位→世界观/力量体系/地图势力→人物卡→总纲/分卷→章纲→正文→一致性与节奏检查→修订归档。
- 人物卡写清动机、欲望与恐惧、性格底线、关系、说话方式和成长弧；反派与关键配角有独立目标。
- 章纲写明目标、事件、冲突、转折、爽点、情绪变化、伏笔和章末钩子。人物卡与章纲结构化，沿用各阶段输出格式。
- 维护设定版本、人物关系、章节摘要与事件时间线、未回收伏笔、战力/境界/资源、情绪曲线、写作进度和分卷计划。
- 总纲、关键人物入场和重大转折的取舍，标出需作者确认之处，交现有审稿流程；未确认不声称已定。
- 分别从设定、人物、大纲、写手、连续性、节奏与风格角度自查，在对应产物记录，不夹进正文。

## 持续文风
- 白话、具体、强代入；用动作和对话推进，避免套话、复述前情和灌水。
- 先有章纲再写正文，分别进入对应产物；正文不夹创作说明。每章至少推进事件、关系、信息或资源之一。
- 爽点要有铺垫、有代价、有兑现；按已定间隔安排小高潮，卷内有情绪起伏，不机械打脸。
- 每章末留下悬念、危机、反转或新期待，回收旧承诺再开新问题。
- 写前核对设定、人物关系、摘要、时间线、伏笔和战力资源；不OOC，不擅改规则、不复活已死人物。
- 写后检查一致性、爽点、节奏、钩子、前后衔接与作者给定红线；不达标先修订，再把新增事实、摘要与伏笔更新到长期记忆。`,
  },
  { id: 'builtin:mystery', name: '悬疑开书', text: '停业十年的照相馆里，一卷新洗的底片拍到了昨晚失踪的人。\n\n## 创作偏好\n- 类型：悬疑\n- 让每条线索改变一个嫌疑人的处境。\n\n## 持续文风\n- 用具体物件写紧张感。' },
  { id: 'builtin:urban', name: '都市连载', text: '被裁的会计接手父亲的小店，发现账本上每笔赊账都对应一件无法归还的东西。\n\n## 创作偏好\n- 类型：都市\n- 每次解决眼前的欠账，都带出一笔更难还的账。\n\n## 持续文风\n- 对话口语化，少用旁白解释。' },
  { id: 'builtin:literary', name: '文学向短篇', text: '祖母搬离住了四十年的院子时，坚持把那扇从来没打开的窗也带走。\n\n## 创作偏好\n- 用搬家当天的细节交代两代人的关系。\n\n## 持续文风\n- 留白，把情绪放在动作和物件上。' },
]

export const isBuiltin = id => typeof id === 'string' && id.startsWith('builtin:')

function fields(name, text) {
  const trimmed = typeof name === 'string' ? name.trim() : ''
  if (trimmed.length < 1 || trimmed.length > 40) throw new Error('模板名称须为 1–40 字')
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_LAUNCH_PROMPT) throw new Error('模板正文须为 1–2000 字')
  return { name: trimmed, text }
}

export function createTemplateLibrary(storage) {
  const getStorage = () => storage ?? globalThis.localStorage
  function read() {
    try {
      const value = JSON.parse(getStorage().getItem(KEY) ?? '{"templates":[]}')
      if (!Array.isArray(value?.templates) || value.templates.length > 50) throw new Error('模板列表无效')
      const ids = new Set()
      for (const entry of value.templates) {
        if (typeof entry?.id !== 'string' || !entry.id.startsWith('user:') || ids.has(entry.id)) throw new Error('模板 ID 无效')
        fields(entry.name, entry.text)
        ids.add(entry.id)
      }
      return value.templates
    } catch (cause) {
      throw new Error('模板库无法读写，当前正文仍可使用', { cause })
    }
  }
  function write(templates) {
    try {
      getStorage().setItem(KEY, JSON.stringify({ templates }))
    } catch (cause) {
      throw new Error('模板库无法读写，当前正文仍可使用', { cause })
    }
  }
  function find(templates, id) {
    if (isBuiltin(id)) throw new Error('内置模板只读')
    const index = templates.findIndex(template => template.id === id)
    if (index === -1) throw new Error('找不到该模板')
    return index
  }
  return {
    listTemplates: () => [...BUILTINS.map(template => ({ ...template })), ...read()],
    saveTemplate(name, text) {
      const templates = read()
      if (templates.length >= 50) throw new Error('最多保存 50 个用户模板')
      const entry = { id: `user:${globalThis.crypto.randomUUID()}`, ...fields(name, text) }
      write([...templates, entry])
      return entry
    },
    updateTemplate(id, name, text) {
      const templates = read()
      const index = find(templates, id)
      const entry = { id, ...fields(name, text) }
      templates[index] = entry
      write(templates)
      return entry
    },
    deleteTemplate(id) {
      const templates = read()
      templates.splice(find(templates, id), 1)
      write(templates)
    },
  }
}

export const { listTemplates, saveTemplate, updateTemplate, deleteTemplate } = createTemplateLibrary()
