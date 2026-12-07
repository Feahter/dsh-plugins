// 真宿主替身 + Playwright 冒烟：书架 → 新建 → 工作台 → 运行中。
// 假宿主只覆盖 §5.2 客户端用到的端点；fixture 是 6 章 demo，已写 2 章。
import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'
import { chromium } from 'playwright'
import { validateLaunchPrompt } from '../src/recipes/novel/launch-prompt.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SCREENS = path.join(ROOT, 'test', 'screens')
const NOW = Date.now()
let harnessBundle
const estimateRequests = []
const assistRequests = []
const createRequests = []
const iso = value => new Date(value).toISOString()

// ------------------------------------------------------------------ fixture
const PREMISE = '一个在殡仪馆值夜班的年轻人，发现死者会在头七那晚回来。回来的父亲只问了他一句：你妈去哪了。'

const brief = {
  title: '头七',
  logline: '头七那晚，父亲回来了，只问了一句：你妈去哪了。',
  theme: '活人欠下的告别，得由活人自己还。',
  promise: '每章揭开一层殡仪馆的旧事，读者跟着守夜人一起数到天亮。',
  ending: '他烧掉值班表，第一次在白天走进殡仪馆。',
  genreTags: ['悬疑', '家庭', '民俗'],
}

const bible = `# 雾港殡仪馆

## 规矩

- 头七那晚，灵堂的灯不能灭；灯灭，人就会走错门。
- 值班表用红笔写名字，写完不能改。
- 冰柜第三格空着，谁也不能用。

## 地方

雾港在江口，冬天潮气重，墙皮一年掉一层。殡仪馆在半山，夜里能听见船笛。`

const characters = {
  cast: [
    { name: '陈默', role: '守夜人', want: '弄清母亲失踪那晚发生了什么', fear: '发现自己也是被留下来的人', secret: '他改过值班表上的一个名字', voice: '话少，句子短，习惯先看人的手', arc: '从替死人守夜，到替活人开口', relations: [{ to: '陈建国', kind: '父子' }, { to: '林姐', kind: '同事' }] },
    { name: '陈建国', role: '父亲·头七归来', want: '问清妻子去哪了', fear: '儿子不肯看他', secret: '死前最后一个电话打给了林姐', voice: '沙哑，总把话尾吞掉', arc: '从执念到放手', relations: [{ to: '陈默', kind: '父子' }] },
    { name: '林姐', role: '遗体化妆师', want: '把这座馆撑到退休', fear: '被人翻出二十年前的旧账', secret: '她替陈默母亲化过妆', voice: '轻，像在哄人', arc: '从守口如瓶到交出钥匙', relations: [{ to: '陈默', kind: '师徒' }] },
    { name: '老周', role: '馆长', want: '让殡仪馆安稳运转', fear: '上头来查账', secret: '第三格冰柜里没有尸体', voice: '慢，爱打官腔', arc: '从和稀泥到认账', relations: [{ to: '林姐', kind: '旧识' }] },
  ],
}

const spine = {
  version: 2,
  mainline: '陈默想留住的不是父亲，是那句没说完的“你妈去哪了”。',
  ending: '他烧掉值班表，第一次在白天走进殡仪馆。',
  volumes: [
    {
      id: 'v01',
      index: 1,
      title: '卷一 · 头七',
      goal: '父亲回来，揭开母亲失踪的旧口子。',
      arc: '从替死人守夜，到替活人开口。',
      cast: ['陈默', '陈建国', '林姐'],
      opens: ['父亲出现在灵堂'],
      closes: ['老周承认当年改了记录'],
      targetChapters: 6,
    },
    {
      id: 'v02',
      index: 2,
      title: '卷二 · 二七',
      goal: '船票指向江对岸，旧案翻面。',
      arc: '从追问真相，到接受没有答案。',
      cast: ['陈默', '林姐'],
      opens: ['冰柜里的船票'],
      closes: ['陈默第一次在白天点灯'],
      targetChapters: 0,
    },
  ],
}

const outline = {
  version: 2,
  totalChapters: 6,
  language: 'zh',
  volumes: [
    {
      id: 'v01',
      index: 1,
      title: '卷一 · 头七',
      goal: '父亲回来，揭开母亲失踪的旧口子。',
      arc: '从替死人守夜，到替活人开口。',
      cast: ['陈默', '陈建国', '林姐'],
      opens: ['父亲出现在灵堂'],
      closes: ['老周承认当年改了记录'],
      targetChapters: 6,
      planned: true,
      chapterIds: ['ch01', 'ch02', 'ch03', 'ch04', 'ch05', 'ch06'],
      chapters: [
        { id: 'ch01', index: 1, volume: 'v01', title: '灯不能灭', goal: '陈默守第一夜，父亲出现在灵堂', conflict: '灯油见底，规矩说不能添', turn: '父亲开口问母亲', hook: '值班表上多出一个名字', pov: '第三人称限知', when: '冬夜', where: '灵堂', cast: ['陈默', '陈建国'] },
        { id: 'ch02', index: 2, volume: 'v01', title: '红笔', goal: '陈默去查值班表', conflict: '林姐拦着不让翻旧档', turn: '旧档里母亲的名字被涂掉', hook: '第三格冰柜传来敲击声', pov: '第三人称限知', when: '次日凌晨', where: '档案室', cast: ['陈默', '林姐'] },
        { id: 'ch03', index: 3, volume: 'v01', title: '第三格', goal: '打开第三格冰柜', conflict: '老周拿规矩压人', turn: '冰柜是空的，里面只有一件湿透的女式外套', hook: '外套口袋里有一张船票', pov: '第三人称限知', when: '清晨', where: '停尸间', cast: ['陈默', '老周'] },
        { id: 'ch04', index: 4, volume: 'v01', title: '船票', goal: '按船票上的日期去江口', conflict: '渡船停航，雾太大', turn: '船老大认得母亲的照片', hook: '她说那晚船上还有一个人', pov: '第三人称限知', when: '白天', where: '江口渡船', cast: ['陈默'] },
        { id: 'ch05', index: 5, volume: 'v01', title: '对岸', goal: '找到船票上的地址', conflict: '地址是一片拆掉的旧厂', turn: '厂里留着母亲的工牌', hook: '工牌背面写着陈建国的名字', pov: '第三人称限知', when: '黄昏', where: '江北旧厂', cast: ['陈默', '林姐'] },
        { id: 'ch06', index: 6, volume: 'v01', title: '天亮', goal: '回馆里问清最后一个人', conflict: '父亲的头七要结束了', turn: '老周承认当年改了记录', hook: '陈默第一次在白天点灯', pov: '第三人称限知', when: '头七最后一夜', where: '灵堂', cast: ['陈默', '陈建国', '老周'] },
      ],
    },
    {
      id: 'v02',
      index: 2,
      title: '卷二 · 二七',
      goal: '船票指向江对岸，旧案翻面。',
      arc: '从追问真相，到接受没有答案。',
      cast: ['陈默', '林姐'],
      opens: ['冰柜里的船票'],
      closes: ['陈默第一次在白天点灯'],
      targetChapters: 0,
      planned: false,
      chapterIds: [],
      chapters: [],
    },
  ],
  chapters: [],
}

// v2 正典：客户端 CanonView 读的就是这份形状（docs/architecture-v2.md §4.1）。
const canon = {
  version: 2,
  facts: [
    { id: 'f0001', s: '陈建国', p: '死因登记为', o: '三年前溺水', chapter: 'ch01', status: 'canon' },
    { id: 'f0002', s: '赵岚', p: '失踪于', o: '父亲去世后一个月', chapter: 'ch01', status: 'canon' },
    { id: 'f0003', s: '冰柜第三格', p: '长期', o: '空置，馆里有不成文规矩', chapter: 'ch03', status: 'canon' },
    { id: 'f0004', s: '值班表', p: '用', o: '红笔写名字，写完不能改', chapter: 'ch02', status: 'canon' },
  ],
  notes: ['时间以头七夜为锚点：ch01 夜 23:40，ch02 次日 02:10，ch03 清晨 05:30。'],
  threads: [
    { id: 't0001', text: '母亲赵岚失踪那晚的去向', status: 'open', opened: 'ch01', payoff: '' },
    { id: 't0002', text: '值班表上多出的名字', status: 'open', opened: 'ch01', payoff: '' },
    { id: 't0003', text: '第三格冰柜里的湿外套', status: 'open', opened: 'ch03', payoff: '' },
  ],
  entities: {
    陈默: {
      kind: 'character', gender: '男', aliases: ['小陈'], role: '守夜人', firstSeen: 'ch01', lastSeen: 'ch02',
      location: '殡仪馆', state: '连着两夜没睡', knows: ['父亲回来了', '母亲名字被涂掉'],
      relations: [{ to: '陈建国', kind: '父子' }, { to: '林姐', kind: '同事' }],
    },
    林姐: {
      kind: 'character', gender: '女', aliases: [], role: '遗体化妆师', firstSeen: 'ch02', lastSeen: 'ch02',
      location: '化妆间', state: '回避陈默', knows: ['旧档的位置', '外套是谁的'],
      relations: [{ to: '陈默', kind: '师徒' }],
    },
  },
  timeline: [
    { chapter: 'ch01', when: '头七夜 23:40', event: '父亲出现在灵堂' },
    { chapter: 'ch02', when: '次日 02:10', event: '旧档里的名字被涂掉' },
    { chapter: 'ch03', when: '清晨 05:30', event: '第三格冰柜被打开' },
  ],
  invariants: ['头七夜灵堂灯不能灭', '红笔写的名字不能改', '第三格冰柜不装人'],
  rules: {},
}

const beats = {
  ch01: {
    chapterId: 'ch01',
    title: '灯不能灭',
    scenes: [
      { no: 1, where: '灵堂', when: '夜里十一点', cast: ['陈默'], goal: '熬过头七第一夜', obstacle: '灯油只剩半壶', turn: '灯芯突然爆了一下', exit: '他听见身后的椅子响', sensory: '蜡油味、潮气、远处船笛' },
      { no: 2, where: '灵堂', when: '十一点四十', cast: ['陈默', '陈建国'], goal: '确认是不是错觉', obstacle: '父亲坐在阴影里，像一直没走', turn: '父亲问他：你妈去哪了', exit: '陈默没答，灯又暗了一寸', sensory: '父亲袖口的江水味' },
      { no: 3, where: '值班室', when: '凌晨', cast: ['陈默'], goal: '把名字从值班表上划掉', obstacle: '红笔写下的名字擦不掉', turn: '表上多了一个他从没写过的名字', exit: '他决定去查旧档', sensory: '红墨水在指腹上晕开' },
    ],
  },
  ch02: {
    chapterId: 'ch02',
    title: '红笔',
    scenes: [
      { no: 1, where: '档案室', when: '凌晨两点', cast: ['陈默', '林姐'], goal: '翻出母亲失踪那晚的记录', obstacle: '林姐挡在门口', turn: '林姐说：你爸最后那个电话是打给我的', exit: '她让开半步', sensory: '铁柜的凉、旧纸的霉' },
      { no: 2, where: '档案室', when: '两点半', cast: ['陈默', '林姐'], goal: '找到原始值班表', obstacle: '母亲的名字被涂成一块黑', turn: '涂改液下面透出另一个名字', exit: '楼下传来敲击声', sensory: '涂改液的刺鼻味' },
    ],
  },
}

const drafts = {
  ch01: `灵堂的灯是下午点上的，到夜里十一点，灯油只剩半壶。

陈默坐在门口的小马扎上，背靠着门框。风从山下的江面爬上来，带着一股湿腥味，把白布吹得轻轻鼓起，又落下去。他不敢看那口棺材，也不敢看表。

殡仪馆的规矩，头七那晚灯不能灭。灯灭，人就会走错门。

他起身去添油，手刚碰到灯罩，灯芯“啪”地爆了一下。火苗矮下去，又慢慢立起来。他听见身后有椅子挪动的声音。

“默。”

那声音很哑，像被水泡过。

陈默没有回头。他盯着灯芯，喉咙里像塞了一团棉。

“你妈去哪了？”

灵堂里静得能听见蜡油滴在铁盘上的声音。他慢慢转过身。父亲坐在最后一排的阴影里，穿着下葬那天的那件灰夹克，袖口是湿的，往地上滴水。

“爸。”他说。

父亲没有应，只是又问了一遍：“你妈去哪了？”

陈默张了张嘴。他想说，妈在你走后一个月就不见了。他想说，我找了三年。他想说，你凭什么现在才问。

最后他说：“我不知道。”

父亲低下头，看着自己湿透的鞋。灯又暗了一寸。

那一夜剩下的时间，陈默一直坐在灯前，没敢合眼。天快亮的时候，他回值班室，想把值班表收起来。红笔写的名字在纸上排成一列，最后一个是他自己的。

他伸手去划，红墨水已经干透，擦不掉。再低头时，表上多了一个名字。

赵岚。

是他母亲的笔迹。`
  ,
  ch02: `档案室在地下室，铁柜子一排排站着，像停尸间的另一种排列。

陈默用值班钥匙开了门。灯管闪了两下才亮，照见地上薄薄一层灰。他按年份找过去，手指在铁皮上留下一道道印子。

“你找什么？”

林姐站在门口，没开灯，手里端着一杯热水。

“三年前的值班表。”陈默说，“我妈失踪那晚的。”

“没有。”她说得太快，“那年的档案受潮，处理掉了。”

陈默看着她。林姐把杯子换到另一只手上，热水晃了一下。

“林姐。”他说，“我爸最后一个电话，是打给谁的？”

她没有立刻回答。地下室里只有灯管细小的电流声。过了很久，她侧过身，让开半步。

“最里面那排。”她说，“别开顶灯，跳闸。”

原始值班表夹在一本发霉的登记册里。母亲的名字被涂改液盖住，涂得很厚，像一块疤。陈默用指甲刮了刮，涂改液下面透出另一个名字。

陈建国。

他盯着那三个字，听见楼上传来一声闷响。

咚。

咚。

是从停尸间传来的。第三格冰柜的位置。`,
}

const reviews = {
  ch01: {
    verdict: 'revise',
    findings: [
      { severity: 'block', kind: '时间线', where: 'ch01 · 灵堂', issue: '前文写父亲三年前溺水身亡，本章却写“下葬那天的那件灰夹克”，读者会误以为刚下葬。', fix: '补一句“三年前下葬时穿的那件”，或改成骨灰盒旁的遗物。' },
      { severity: 'warn', kind: '节奏', where: 'ch01 · 开头', issue: '前 600 字都是环境描写，父亲出场偏晚。', fix: '把“椅子响”提前到第三段，先给异样，再补环境。' },
      { severity: 'warn', kind: '对话', where: 'ch01 · 中段', issue: '对话比例偏低，陈默的回避可以再多一层。', fix: '加一句父亲追问“你妈没跟你说？”，让陈默的沉默有内容。' },
      { severity: 'note', kind: '意象', where: 'ch01 · 结尾', issue: '“红墨水”与“血”的联想可以更克制。', fix: '保留一次即可，不必再点“像血”。' },
    ],
  },
  ch02: {
    verdict: 'pass',
    findings: [
      { severity: 'note', kind: '道具', where: 'ch02 · 档案室', issue: '涂改液刮开露出名字，物理上略勉强。', fix: '可改成对着灯照出压痕，更可信。' },
    ],
  },
}

const summaries = {
  ch01: '陈默头七守夜，父亲陈建国出现，只问母亲赵岚的下落。天亮前，值班表上多出母亲的名字。',
  ch02: '陈默查旧档，林姐透露父亲死前最后一个电话打给她。原始值班表上母亲的名字被涂改，下面透出陈建国的名字。停尸间第三格传来敲击声。',
}

// ------------------------------------------------------------------ 内存宿主
let counter = 0
const timers = new Set()

const createProject = (id, params, title) => ({
  schemaVersion: 1,
  id,
  title: title || params.title || '未命名长篇',
  recipe: 'novel',
  recipeVersion: '1.0.0',
  createdAt: iso(NOW - 86400000 * 3),
  updatedAt: iso(NOW - 120000),
  params,
  artifacts: {},
  stages: {},
  stats: { calls: 0, estTokensIn: 0, estTokensOut: 0, words: 0, chapters: params.chapters, drafted: 0, revised: 0 },
  activeRunId: null,
  pendingReview: null,
  lastError: null,
  store: {},
})

const demo = createProject('demo', {
  premise: PREMISE,
  title: '雾港旧案',
  genre: '悬疑',
  audience: '成年',
  language: 'zh',
  chapters: 6,
  wordsPerChapter: 3000,
  pov: '第三人称限知',
  tone: '冷、克制、潮湿的温情',
  styleGuide: '不要“仿佛/似乎/缓缓”，少用形容词；对话要短；每段不超过四行。',
  autoReview: true,
  reviewGate: false,
}, '雾港旧案')

const putContent = (project, key, kind, content) => {
  project.store[key] = { kind, content, version: 1, updatedAt: iso(NOW - 300000) }
  project.artifacts[key] = {
    kind,
    version: 1,
    updatedAt: iso(NOW - 300000),
    bytes: Buffer.byteLength(typeof content === 'string' ? content : JSON.stringify(content)),
    by: { stage: key.split('/')[0], runId: 'demo-run-1', model: 'deepseek-chat' },
  }
}

putContent(demo, 'brief', 'json', brief)
putContent(demo, 'bible', 'md', bible)
putContent(demo, 'characters', 'json', characters)
putContent(demo, 'spine', 'json', spine)
putContent(demo, 'outline', 'json', outline)
putContent(demo, 'canon', 'json', canon)
for (const [id, content] of Object.entries(beats)) putContent(demo, `beats/${id}`, 'json', content)
for (const [id, content] of Object.entries(drafts)) putContent(demo, `draft/${id}`, 'md', content)
for (const [id, content] of Object.entries(reviews)) putContent(demo, `review/${id}`, 'json', content)
for (const [id, content] of Object.entries(summaries)) putContent(demo, `summary/${id}`, 'md', content)

const chapterIds = ['ch01', 'ch02', 'ch03', 'ch04', 'ch05', 'ch06']
const stageOf = (status, items) => ({ status, updatedAt: iso(NOW - 240000), ...(items ? { items } : {}) })

demo.stages = {
  premise: stageOf('done'),
  bible: stageOf('done'),
  characters: stageOf('done'),
  spine: stageOf('done'),
  outline: stageOf('done'),
  draft: stageOf('partial', Object.fromEntries(chapterIds.map(id => [id, id === 'ch01' || id === 'ch02' ? 'done' : 'pending']))),
  review: stageOf('partial', Object.fromEntries(chapterIds.map(id => [id, id === 'ch01' || id === 'ch02' ? 'done' : 'pending']))),
  revise: stageOf('idle', Object.fromEntries(chapterIds.map(id => [id, 'pending']))),
  blurb: stageOf('idle'),
}
demo.stats = { calls: 38, estTokensIn: 84500, estTokensOut: 61200, words: 5980, chapters: 6, drafted: 2, revised: 0 }
demo.pendingReview = { stage: 'draft', at: iso(NOW - 180000), nextStages: ['revise'] }

const demoRun = {
  id: 'demo-run-1',
  projectId: 'demo',
  status: 'done',
  startedAt: iso(NOW - 900000),
  endedAt: iso(NOW - 200000),
  options: { stages: ['premise', 'bible', 'characters', 'spine', 'outline', 'draft'], from: 'premise', autoApprove: true },
  current: { stage: 'draft', item: 'ch02', label: '草稿 · 第 2 章' },
  progress: { done: 2, total: 6 },
  seq: 10,
  events: [
    { seq: 1, ts: iso(NOW - 900000), type: 'run-start', data: { stages: ['premise', 'bible', 'characters', 'spine', 'outline', 'draft'], items: 6, autoApprove: true } },
    { seq: 2, ts: iso(NOW - 880000), type: 'stage-start', data: { stage: 'premise', total: 1 } },
    { seq: 3, ts: iso(NOW - 870000), type: 'llm', data: { stage: 'premise', item: null, phase: 'brief', chars: 860, model: 'deepseek-chat' } },
    { seq: 4, ts: iso(NOW - 860000), type: 'artifact', data: { key: 'brief', kind: 'json', bytes: 920 } },
    { seq: 5, ts: iso(NOW - 700000), type: 'stage-end', data: { stage: 'outline', status: 'done' } },
    { seq: 6, ts: iso(NOW - 600000), type: 'item-start', data: { stage: 'draft', item: 'ch01', index: 0, total: 6 } },
    { seq: 7, ts: iso(NOW - 560000), type: 'llm', data: { stage: 'draft', item: 'ch01', phase: 'draft', chars: 3120, model: 'deepseek-chat' } },
    { seq: 8, ts: iso(NOW - 540000), type: 'artifact', data: { key: 'draft/ch01', kind: 'md', bytes: 5210 } },
    { seq: 9, ts: iso(NOW - 320000), type: 'item-done', data: { stage: 'draft', item: 'ch02' } },
    { seq: 10, ts: iso(NOW - 300000), type: 'run-end', data: { status: 'done' } },
  ],
  error: null,
  stats: { calls: 38 },
}

const openedDirs = []
const state = {
  projects: new Map([['demo', demo]]),
  runs: new Map([['demo', [demoRun]]]),
  // 对话工具开关的内存状态：latest 模拟「最近一次跑过一步的对话」。
  tools: { active: [], latest: 'verify-session' },
}

const summaryOf = project => ({
  id: project.id,
  title: project.title,
  recipe: project.recipe,
  createdAt: project.createdAt,
  updatedAt: project.updatedAt,
  params: project.params,
  stats: project.stats,
  stages: project.stages,
  pendingReview: project.pendingReview,
  activeRunId: project.activeRunId,
})

const publicRun = (run, after = 0) => ({
  ...run,
  events: run.events.filter(event => event.seq > after),
})

function startRun(project, options) {
  project.pendingReview = null
  const from = options.from || 'premise'
  const id = `run-${++counter}`
  const run = {
    id,
    projectId: project.id,
    status: 'running',
    startedAt: iso(Date.now()),
    endedAt: null,
    options,
    current: { stage: from, item: null, label: '准备开炉' },
    progress: { done: 0, total: 3 },
    seq: 0,
    events: [],
    error: null,
    stats: {},
  }
  project.activeRunId = id
  project.updatedAt = iso(Date.now())
  if (project.stages[from]) project.stages[from].status = 'running'
  if (!state.runs.has(project.id)) state.runs.set(project.id, [])
  state.runs.get(project.id).push(run)

  const push = (type, data) => {
    run.seq += 1
    run.events.push({ seq: run.seq, ts: iso(Date.now()), type, data })
  }

  const script = [
    ['run-start', { stages: options.stages ?? [from], items: 3, autoApprove: options.autoApprove !== false }],
    ['stage-start', { stage: from, total: 3 }],
    ['item-start', { stage: from, item: 'ch03', index: 0, total: 3 }],
    ['llm', { stage: from, item: 'ch03', phase: 'draft', chars: 2680, model: 'deepseek-chat' }],
    ['artifact', { key: 'draft/ch03', kind: 'md', bytes: 5420 }],
    ['item-done', { stage: from, item: 'ch03' }],
    ['progress', { done: 1, total: 3 }],
    ['item-start', { stage: from, item: 'ch04', index: 1, total: 3 }],
    ['llm', { stage: from, item: 'ch04', phase: 'draft', chars: 2410, model: 'deepseek-chat' }],
    ['log', { message: '连续性检查通过：ch04 与 ch03 的钩子已衔接', level: 'info' }],
    ['artifact', { key: 'draft/ch04', kind: 'md', bytes: 4980 }],
    ['item-done', { stage: from, item: 'ch04' }],
    ['progress', { done: 2, total: 3 }],
    ['item-start', { stage: from, item: 'ch05', index: 2, total: 3 }],
    ['llm', { stage: from, item: 'ch05', phase: 'draft', chars: 2540, model: 'deepseek-chat' }],
    ['item-done', { stage: from, item: 'ch05' }],
    ['progress', { done: 3, total: 3 }],
    ['stage-end', { stage: from, status: 'done' }],
    ['run-end', { status: 'done' }],
  ]

  let step = 0
  const timer = setInterval(() => {
    const entry = script[step]
    step += 1
    if (!entry) return
    const [type, data] = entry
    push(type, data)
    if (type === 'item-start') {
      run.current = { stage: from, item: data.item, label: `第 ${Number(data.item.slice(2))} 章` }
      if (project.stages[from]?.items) project.stages[from].items[data.item] = 'running'
    }
    if (type === 'progress') run.progress = data
    if (type === 'stage-end') {
      if (project.stages[from]) project.stages[from].status = 'done'
      project.updatedAt = iso(Date.now())
    }
    if (type === 'run-end') {
      run.status = 'done'
      run.endedAt = iso(Date.now())
      project.activeRunId = null
      clearInterval(timer)
      timers.delete(timer)
    }
  }, 520)
  timers.add(timer)
  return run
}

// ------------------------------------------------------------------ HTTP
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
}

const sendJSON = (res, status, payload) => {
  const body = JSON.stringify(payload)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body) })
  res.end(body)
}

const sendError = (res, status, message, code = 'error') => sendJSON(res, status, { error: { code, message } })

const readBody = req => new Promise((resolve, reject) => {
  let raw = ''
  req.on('data', chunk => { raw += chunk })
  req.on('end', () => {
    if (!raw) return resolve({})
    try { resolve(JSON.parse(raw)) } catch (error) { reject(error) }
  })
  req.on('error', reject)
})

async function api(req, res, url) {
  const pathname = url.pathname.replace(/^\/novel-forge/, '')
  const parts = pathname.split('/').filter(Boolean)

  if (req.method === 'GET' && pathname === '/recipes') {
    return sendJSON(res, 200, { recipes: [{ id: 'novel', name: '小说流水线', version: '1.0.0' }] })
  }
  // 真宿主有版本自查；假宿主也要给，否则客户端拉 /version 吃 404，控制台永远多一条错误。
  if (req.method === 'GET' && pathname === '/version') {
    return sendJSON(res, 200, { ok: true, data: { current: '0.0.0', latest: '0.0.0', updateAvailable: false } })
  }
  if (req.method === 'GET' && pathname === '/model') {
    return sendJSON(res, 200, { available: true, provider: 'fake', model: 'deepseek-chat' })
  }

  // 对话工具开关：与 src/host/activation.js 同语义（不给 id 就认 latest / 关全部）。
  if (pathname === '/tools') {
    if (req.method === 'GET') return sendJSON(res, 200, { tools: state.tools })
    if (req.method === 'POST') {
      const body = await readBody(req)
      const conversationId = typeof body?.conversationId === 'string' ? body.conversationId.trim() : ''
      if (body?.enabled === true) {
        const target = conversationId || state.tools.latest
        if (!target) return sendError(res, 409, '还没有可接手的对话', 'NO_SESSION')
        if (!state.tools.active.includes(target)) state.tools.active.push(target)
      } else if (conversationId) {
        state.tools.active = state.tools.active.filter(item => item !== conversationId)
      } else {
        state.tools.active = []
      }
      return sendJSON(res, 200, { tools: state.tools })
    }
    return sendError(res, 405, '方法不支持', 'method_not_allowed')
  }

  // 写作助手：与 src/host/assist.js 同形状，返回固定文本便于断言。
  if (req.method === 'POST' && pathname === '/assist') {
    const body = await readBody(req)
    assistRequests.push(body)
    const replies = {
      'polish-premise': '旧书店的整理员在每本书的空白页上，看见了下一位借书人的死期；她想通知他们，却发现名单上有自己的名字。',
      'polish-tone': '冷、克制、纸页摩擦的干燥感',
      title: '纸页之下\n借书人的死期\n空白页',
      'polish-launch': '邮差失踪了，她的最后一封信却每天准时送达；收信人没有一个认识她。\n\n## 创作偏好\n- 类型：悬疑\n\n## 持续文风\n- 短句',
    }
    const text = replies[body?.task]
    if (!text) return sendError(res, 400, '任务不合法', 'invalid_params')
    return sendJSON(res, 200, { text })
  }

  if (req.method === 'POST' && pathname === '/estimate') {
    const body = await readBody(req)
    estimateRequests.push(body.params)
    const chapters = Number(body.params?.chapters) || 24
    const words = Number(body.params?.wordsPerChapter) || 3000
    const auto = body.params?.autoReview !== false
    const calls = 6 + chapters * (auto ? 6 : 3)
    return sendJSON(res, 200, {
      estimate: {
        chapters,
        calls,
        estTokensIn: Math.round(chapters * words * 2.2),
        estTokensOut: Math.round(chapters * words * 0.8),
        note: `约 ${calls} 次模型调用；${chapters} 章 × ${words} 字`,
      },
    })
  }

  if (parts[0] !== 'projects') return sendError(res, 404, '没有这个接口', 'not_found')

  if (parts.length === 1 && req.method === 'GET') {
    return sendJSON(res, 200, { projects: [...state.projects.values()].map(summaryOf) })
  }

  if (parts.length === 1 && req.method === 'POST') {
    const body = await readBody(req)
    const params = body.params ?? {}
    const checked = validateLaunchPrompt(params.launchPrompt)
    if (!checked.ok) return sendError(res, 400, checked.message, 'invalid_params')
    // 假宿主模拟真门槛：内容不足 422 带问题与改法；模型异常 502；均不创建。
    if (params.launchPrompt.includes('信息不足')) {
      return sendJSON(res, 422, {
        error: {
          code: 'LAUNCH_NOT_READY',
          message: '开书信息还不够：缺一个能推动开篇的变化。补一句信送到谁手里。',
          detail: {
            readiness: {
              status: 'needs_changes',
              issues: [
                { rule: 'stakes', message: '缺一个能推动开篇的变化', suggestion: '补一句信送到谁手里、为什么反常。' },
                { rule: 'character', message: '人物处境还太空', suggestion: '写清邮差此刻在哪、怕什么。' },
              ],
            },
          },
        },
      })
    }
    if (params.launchPrompt.includes('模型异常')) {
      return sendError(res, 502, '开书检查时模型调用失败：连接中断，请稍后重试', 'LLM_ERROR')
    }
    createRequests.push(params)
    if (params.launchPrompt.includes('慢开')) await new Promise(resolve => setTimeout(resolve, 700))
    const id = `p${state.projects.size + 1}`
    const project = createProject(id, {
      ...params,
      chapters: Number(params.chapters) || 24,
      wordsPerChapter: Number(params.wordsPerChapter) || 3000,
    }, body.title)
    project.params.title = params.title || ''
    state.projects.set(id, project)
    state.runs.set(id, [])
    return sendJSON(res, 201, { project: summaryOf(project) })
  }

  const project = state.projects.get(parts[1])
  if (!project) return sendError(res, 404, '项目不存在', 'not_found')

  if (parts.length === 2 && req.method === 'GET') {
    return sendJSON(res, 200, {
      project: summaryOf(project),
      artifacts: project.artifacts,
      runs: state.runs.get(project.id) ?? [],
      // 真宿主按项目推导书稿目录；假宿主给一个稳定的假路径，用来覆盖「打开目录」那一条。
      bookPath: `/Users/fake/novel-forge/projects/${project.id}/book`,
      bookReady: true,
    })
  }

  if (parts.length === 3 && parts[2] === 'open' && req.method === 'POST') {
    openedDirs.push(`/Users/fake/novel-forge/projects/${project.id}/book`)
    return sendJSON(res, 200, { opened: true })
  }

  if (parts.length === 2 && req.method === 'PATCH') {
    const body = await readBody(req)
    if (body.title != null) project.title = body.title
    if (body.params) project.params = { ...project.params, ...body.params }
    project.updatedAt = iso(Date.now())
    return sendJSON(res, 200, { project: summaryOf(project) })
  }

  if (parts.length === 2 && req.method === 'DELETE') {
    state.projects.delete(project.id)
    state.runs.delete(project.id)
    return sendJSON(res, 200, { ok: true })
  }

  if (parts[2] === 'artifact' && parts.length === 3) {
    if (req.method === 'GET') {
      const key = url.searchParams.get('key')
      const stored = project.store[key]
      if (!stored) return sendError(res, 404, '还没有这个产物', 'artifact_not_found')
      return sendJSON(res, 200, { artifact: { key, ...stored } })
    }
    if (req.method === 'PUT') {
      const body = await readBody(req)
      if (!body.key) return sendError(res, 400, '缺少 key', 'invalid_params')
      putContent(project, body.key, body.kind || 'md', body.content)
      project.updatedAt = iso(Date.now())
      return sendJSON(res, 200, { artifact: { key: body.key, ...project.store[body.key] } })
    }
  }

  if (parts[2] === 'run' && parts.length === 3) {
    if (req.method === 'GET') {
      const runs = state.runs.get(project.id) ?? []
      const run = runs.at(-1)
      if (!run) return sendJSON(res, 200, { run: null })
      const after = Number(url.searchParams.get('after')) || 0
      return sendJSON(res, 200, { run: publicRun(run, after) })
    }
    if (req.method === 'POST') {
      const body = await readBody(req)
      const run = startRun(project, body)
      return sendJSON(res, 202, { run: publicRun(run, 0) })
    }
  }

  if (parts[2] === 'run' && parts[3] === 'cancel' && req.method === 'POST') {
    const runs = state.runs.get(project.id) ?? []
    const run = runs.at(-1)
    if (!run) return sendError(res, 404, '没有运行中的任务', 'no_run')
    if (run.status === 'running') {
      run.status = 'cancelled'
      run.endedAt = iso(Date.now())
      run.seq += 1
      run.events.push({ seq: run.seq, ts: iso(Date.now()), type: 'run-end', data: { status: 'cancelled' } })
      project.activeRunId = null
    }
    return sendJSON(res, 200, { run: publicRun(run, 0) })
  }

  if (parts[2] === 'runs' && req.method === 'GET') {
    return sendJSON(res, 200, { runs: state.runs.get(project.id) ?? [] })
  }

  if (parts[2] === 'estimate' && req.method === 'GET') {
    const chapters = Number(project.params.chapters) || 24
    const words = Number(project.params.wordsPerChapter) || 3000
    return sendJSON(res, 200, { estimate: { chapters, calls: chapters * 4 + 8, tokens: Math.round(chapters * words * 3.2), minutes: (chapters * 4 + 8) * 2 } })
  }

  if (parts[2] === 'export' && req.method === 'POST') {
    const body = await readBody(req)
    const ext = body.format === 'epub' ? 'epub' : 'md'
    return sendJSON(res, 200, {
      export: {
        filename: `${project.title}-20261112.${ext}`,
        path: `/tmp/novel-forge/exports/${project.title}-20261112.${ext}`,
        mime: ext === 'epub' ? 'application/epub+zip' : 'text/markdown',
        bytes: 12480,
      },
    })
  }

  if (parts[2] === 'review' && parts[3] === 'continue' && req.method === 'POST') {
    const body = await readBody(req)
    const from = project.pendingReview?.nextStages?.[0] ?? 'revise'
    const run = startRun(project, { stages: [from], from, autoApprove: body.autoApprove !== false })
    return sendJSON(res, 202, { run: publicRun(run, 0) })
  }

  return sendError(res, 404, '没有这个接口', 'not_found')
}

async function serveStatic(res, pathname) {
  const relative = pathname === '/' ? '/dev/page.html' : pathname
  const target = path.resolve(ROOT, `.${relative}`)
  if (!target.startsWith(ROOT)) return sendError(res, 403, '越界', 'forbidden')
  try {
    const data = relative === '/dev/harness.bundle.js' ? harnessBundle : await fs.readFile(target)
    res.writeHead(200, { 'content-type': MIME[path.extname(target)] ?? 'application/octet-stream' })
    res.end(data)
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('not found')
  }
}

/** 本机 Playwright 版本与缓存浏览器可能对不上，优先用缓存里最新的 headless shell。 */
async function findChromium() {
  try {
    await fs.access(chromium.executablePath())
    return undefined
  } catch {
    const cache = path.join(os.homedir(), 'Library/Caches', 'ms-playwright')
    const dirs = await fs.readdir(cache).catch(() => [])
    for (const dir of dirs.filter(name => name.startsWith('chromium_headless_shell-')).sort().reverse()) {
      const candidate = path.join(cache, dir, 'chrome-headless-shell-mac-x64', 'chrome-headless-shell')
      try {
        await fs.access(candidate)
        return candidate
      } catch {}
    }
    return undefined
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1')
  try {
    if (url.pathname.startsWith('/novel-forge')) return await api(req, res, url)
    if (url.pathname === '/favicon.ico') { res.writeHead(204); return res.end() }
    return await serveStatic(res, url.pathname)
  } catch (error) {
    console.error('[fake-host]', error)
    return sendError(res, 500, error.message, 'internal')
  }
})

// ------------------------------------------------------------------ Playwright
const failures = []
const consoleErrors = []
const expectedHttpErrors = []
let expectingHttpFailure = false
const pageErrors = []
// 控制台只说「Failed to load resource」，不带 URL；单独记响应才能定位是哪个资源 404。
const failedResponses = []

const check = (name, ok, detail = '') => {
  if (ok) {
    console.log(`  ✓ ${name}`)
  } else {
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`)
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

async function main() {
  await fs.mkdir(SCREENS, { recursive: true })

  // 浏览器不能直接 import 'react'，先把 harness 打成一个 bundle。
  const bundle = await esbuild.build({
    entryPoints: [path.join(ROOT, 'dev', 'harness.mjs')],
    write: false,
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['chrome110'],
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'silent',
  })
  harnessBundle = bundle.outputFiles[0].text
  const otherScreens = await fs.mkdtemp(path.join(os.tmpdir(), 'nf-verify-'))

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  const base = `http://127.0.0.1:${port}`
  console.log(`假宿主：${base}/dev/page.html`)

  const browser = await chromium.launch({ executablePath: await findChromium() })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })

  page.on('console', message => {
    if (message.type() !== 'error') return
    // 开书门槛的 422/502 分支是主动制造的服务端失败；浏览器会为每个非 2xx 资源
    // 记一条固定 console error。只豁免这两个预期状态，其它错误仍算失败。
    if (expectingHttpFailure && /Failed to load resource: the server responded with a status of (422|502)/.test(message.text())) {
      expectedHttpErrors.push(message.text())
      return
    }
    consoleErrors.push(message.text())
  })
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('response', response => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`)
  })

  try {
    await page.goto(`${base}/dev/page.html`, { waitUntil: 'load' })
    await page.waitForFunction('window.__ready === true', null, { timeout: 10000 })
    await page.waitForSelector('text=雾港旧案', { timeout: 10000 })

    const slots = await page.evaluate(() => window.__slots)
    check('侧栏注册 novel-forge / order 55 / 墨炉',
      slots.some(item => item.id === 'novel-forge' && item.order === 55 && item.label === '墨炉'),
      JSON.stringify(slots))
    check('主面板注册 key=novel-forge', slots.some(item => item.key === 'novel-forge'))

    // 1) 书架
    await page.screenshot({ path: path.join(otherScreens, 'list.png') })
    const shelfText = await page.locator('.nf-shelf').innerText()
    check('书架显示示例项目与进度', shelfText.includes('雾港旧案') && shelfText.includes('已写 2/6 章'), shelfText.slice(0, 120))
    check('书架有新建入口与空态说明位', shelfText.includes('新建长篇'))
    console.log(`  · 其余截图 ${otherScreens}`)

    // 2) 新建：默认只有正文、模板工具条、折叠设置和一个主操作。
    await page.getByRole('button', { name: '新建长篇' }).click()
    await page.waitForSelector('text=新建长篇')

    const editor = page.getByRole('textbox', { name: '开书 prompt' })
    await editor.waitFor()
    const templateSelect = page.getByRole('combobox', { name: '选择模板' })
    await templateSelect.waitFor()
    const start = page.getByRole('button', { name: '检查并开书' })
    const runSettings = page.locator('.nf-run-settings')
    check('开书正文编辑器上限 2000', await editor.getAttribute('maxlength') === '2000')
    check('默认只有正文/模板/一个主操作', await page.getByRole('button', { name: '随机生成' }).count() === 0 &&
      await page.getByRole('button', { name: '润色种子' }).count() === 0 &&
      await page.getByRole('button', { name: '起三个' }).count() === 0 &&
      await page.getByRole('button', { name: '模板库' }).count() === 0 &&
      await page.getByRole('group', { name: '类型', exact: true }).count() === 0)

    // 一键润色：空正文禁用；整份正文交给假宿主；结果可撤销回原文。
    const polishBtn = page.getByRole('button', { name: '一键润色提示词' })
    const polishSource = '邮差失踪了，她的最后一封信却每天准时送达。\n\n## 创作偏好\n- 类型：悬疑'
    const polishReply = '邮差失踪了，她的最后一封信却每天准时送达；收信人没有一个认识她。\n\n## 创作偏好\n- 类型：悬疑\n\n## 持续文风\n- 短句'
    check('空正文时一键润色禁用', await polishBtn.isDisabled())
    await editor.fill(polishSource)
    check('有正文时一键润色可用', await polishBtn.isEnabled())
    check('一键润色是可见按钮（有边框）', await polishBtn.evaluate(el => getComputedStyle(el).borderTopColor !== 'rgba(0, 0, 0, 0)'))
    const assistBefore = assistRequests.length
    await polishBtn.click()
    await page.waitForFunction(
      expected => document.querySelector('textarea[aria-label="开书 prompt"]')?.value === expected,
      polishReply,
      { timeout: 5000 },
    )
    check('润色结果就地替换正文', await editor.inputValue() === polishReply)
    check('润色后出现撤销入口', await page.getByRole('button', { name: '撤销润色' }).isVisible())
    const polishRequest = assistRequests.at(-1)
    check('润色请求带整份原文', assistRequests.length === assistBefore + 1 &&
      polishRequest?.task === 'polish-launch' && polishRequest?.text === polishSource,
      JSON.stringify(polishRequest).slice(0, 160))
    await page.getByRole('button', { name: '撤销润色' }).click()
    check('撤销润色恢复原文且状态行消失', await editor.inputValue() === polishSource &&
      await page.getByRole('button', { name: '撤销润色' }).count() === 0)
    await editor.fill('')
    check('运行设置与估算默认折叠', await runSettings.evaluate(el => !el.open) &&
      await page.locator('.nf-estimate').count() === 0)
    const initialEstimates = estimateRequests.length
    await page.waitForTimeout(420)
    check('默认视图不后台请求估算', estimateRequests.length === initialEstimates)
    const controlHeights = await page.evaluate(() => [...document.querySelectorAll(
      '.nf-create .nf-btn, .nf-create .nf-select, .nf-create .nf-textarea-launch')]
      .filter(el => el.offsetParent !== null)
      .map(el => Math.round(el.getBoundingClientRect().height)))
    check('开书控件点击区至少 44px', controlHeights.length > 0 && controlHeights.every(height => height >= 44),
      JSON.stringify(controlHeights))

    for (const width of [375, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      const overflow = await page.evaluate(() => {
        const scroll = document.querySelector('.nf-scroll')
        return document.documentElement.scrollWidth > window.innerWidth + 1 ||
          (scroll && scroll.scrollWidth > scroll.clientWidth + 1)
      })
      check(`${width} 宽无横向滚动`, !overflow)
    }
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.locator('.nf-run-settings summary').click()
    check('运行设置展开后可放书名/数值/视角/审稿门', await runSettings.evaluate(el => el.open) &&
      await page.getByRole('textbox', { name: '书名' }).isVisible() &&
      await page.getByRole('spinbutton', { name: '章数', exact: true }).isVisible() &&
      await page.getByRole('combobox', { name: '视角' }).isVisible() &&
      await page.getByRole('switch').isVisible())
    const chapterInput = page.getByRole('spinbutton', { name: '章数', exact: true })
    check('章数上限为 3000', (await chapterInput.getAttribute('max')) === '3000')
    check('章数提示写明 3000', (await page.locator('.nf-create').innerText()).includes('6–3000 章'))
    const summaryMeta = await page.locator('.nf-run-settings summary .nf-summary-meta').innerText()
    check('运行设置摘要显示当前参数', summaryMeta.includes('100 章') && summaryMeta.includes('3000 字/章') && summaryMeta.includes('审稿门开'), summaryMeta)
    const scaleText = await page.locator('.nf-create-scale').innerText()
    check('新建页给规模预览', scaleText.includes('100 章') && scaleText.includes('300,000 字'), scaleText)
    await page.locator('.nf-estimate').getByText(/约 .* 次模型调用/).first().waitFor()
    const estimatesAfterOpen = estimateRequests.length
    await chapterInput.fill('24')
    await page.locator('.nf-estimate').getByText(/约 .* 次模型调用/).first().waitFor()
    check('改章数触发预估', estimateRequests.length === estimatesAfterOpen + 1 && estimateRequests.at(-1).chapters === 24)
    await page.locator('.nf-run-settings summary').click()
    await page.locator('.nf-estimate').waitFor({ state: 'detached' })
    check('收起运行设置后估算区消失', await page.locator('.nf-estimate').count() === 0)

    for (const text of ['', '## 创作偏好']) {
      await editor.fill(text)
      await start.click()
      check('拒绝空白或只有标题', await page.getByRole('alert').textContent() === '先写一句故事，再添加创作偏好' &&
        createRequests.length === 0 && await editor.evaluate(el => el === document.activeElement), JSON.stringify(text))
    }

    const savedPrompt = '邮差失踪了\n\n## 创作偏好\n- 类型：悬疑'
    await editor.fill(savedPrompt)
    await page.getByRole('button', { name: '保存模板' }).click()
    const nameInput = page.getByRole('textbox', { name: '模板名称' })
    await nameInput.fill('邮差模板')
    await page.getByRole('button', { name: '保存为模板' }).click()
    await page.locator('#nf-template-select option').filter({ hasText: '邮差模板' }).waitFor({ state: 'attached' })
    check('保存当前正文为用户模板并选中', (await templateSelect.inputValue()).startsWith('user:'))

    const updatedPrompt = `${savedPrompt}\n\n## 持续文风\n- 短句`
    await editor.fill(updatedPrompt)
    await page.getByRole('button', { name: '保存模板' }).click()
    await nameInput.fill('邮差模板二')
    await page.getByRole('button', { name: '更新模板' }).click()
    await page.locator('#nf-template-select option').filter({ hasText: '邮差模板二' }).waitFor({ state: 'attached' })
    check('选中用户模板可同时更新名称与当前正文', (await templateSelect.inputValue()).startsWith('user:'))

    await page.reload({ waitUntil: 'load' })
    await page.getByRole('button', { name: '新建长篇' }).click()
    await editor.waitFor()
    await templateSelect.selectOption({ label: '邮差模板二' })
    check('刷新后加载用户模板最新正文', await editor.inputValue() === updatedPrompt)
    const selectedUserId = await templateSelect.inputValue()
    await templateSelect.selectOption({ label: '悬疑开书' })
    check('换模板直接加载且不弹确认', (await editor.inputValue()).includes('照相馆'))
    check('换模板后可就地撤销', await page.getByRole('button', { name: '撤销替换' }).isVisible())
    await page.getByRole('button', { name: '撤销替换' }).click()
    check('撤销恢复原正文与选中状态', await editor.inputValue() === updatedPrompt &&
      await templateSelect.inputValue() === selectedUserId)

    await templateSelect.selectOption({ label: '悬疑开书' })
    await editor.fill('内置模板改稿，但保存时只能另存。')
    await page.getByRole('button', { name: '保存模板' }).click()
    await nameInput.fill('内置副本')
    await page.getByRole('button', { name: '另存副本' }).click()
    await page.locator('#nf-template-select option').filter({ hasText: '内置副本' }).waitFor({ state: 'attached' })
    await templateSelect.selectOption({ label: '悬疑开书' })
    check('内置模板可编辑后另存且内置不变', (await editor.inputValue()).includes('照相馆') &&
      !(await editor.inputValue()).includes('内置模板改稿'))

    await templateSelect.selectOption({ label: '邮差模板二' })
    await page.evaluate(() => {
      window.__nfRestoreGetItem = Storage.prototype.getItem
      Storage.prototype.getItem = function () { throw new Error('storage disabled') }
    })
    await page.getByRole('button', { name: '保存模板' }).click()
    await page.getByRole('button', { name: '更新模板' }).click()
    check('存储异常仍可编辑正文并给出提示', (await page.getByRole('alert').innerText()).includes('模板库无法读写') &&
      await editor.isEditable())
    await page.evaluate(() => { Storage.prototype.getItem = window.__nfRestoreGetItem })
    await page.getByRole('button', { name: '取消' }).click()

    // 服务端不足 / 异常分支：显示原因与改法，且绝不创建项目。
    await page.reload({ waitUntil: 'load' })
    await page.getByRole('button', { name: '新建长篇' }).click()
    await editor.waitFor()
    const failedPrompt = '邮差失踪了，她的最后一封信却每天准时送达。\n\n## 创作偏好\n- 类型：悬疑\n<!-- 信息不足 -->'
    await editor.fill(failedPrompt)
    const beforeUnready = createRequests.length
    expectingHttpFailure = true
    await start.click()
    await page.locator('.nf-launch-issues').waitFor()
    const issueText = await page.locator('.nf-launch-issues').innerText()
    check('信息不足时就地显示问题与怎么改且不创建', issueText.includes('缺一个能推动开篇的变化') &&
      issueText.includes('怎么改') && issueText.includes('补一句信送到谁手里') &&
      createRequests.length === beforeUnready, issueText.slice(0, 180))
    await editor.fill('邮差失踪了，她的最后一封信每天准时送达，但信封上没有寄件人。')
    check('改稿后清除旧建议', await page.locator('.nf-launch-issues').count() === 0)
    await editor.fill('模型异常测试：邮差失踪了，她的最后一封信每天准时送达。')
    await start.click()
    await page.getByRole('alert').waitFor()
    check('模型异常不创建且提示重试', (await page.getByRole('alert').innerText()).includes('模型调用失败') &&
      createRequests.length === beforeUnready)
    await editor.fill('邮差失踪了，她的最后一封信每天准时送达，但信封上没有寄件人。')
    check('失败后编辑清除错误', await page.getByRole('alert').count() === 0)
    expectingHttpFailure = false
    check('两个预期失败响应已各自到达浏览器', expectedHttpErrors.length === 2, JSON.stringify(expectedHttpErrors))

    const createHeading = page.getByRole('heading', { name: '新建长篇' })
    await createHeading.evaluate(el => el.scrollIntoView({ block: 'start' }))
    await page.screenshot({ path: path.join(SCREENS, 'create.png') })
    console.log('  · 截图 test/screens/create.png')

    const finalPrompt = '慢开的邮差失踪了，她的最后一封信每天准时送达，但信封上没有寄件人。'
    await editor.fill(finalPrompt)
    await start.click()
    await page.waitForFunction(() => document.querySelector('textarea[aria-label="开书 prompt"]')?.disabled === true,
      null, { timeout: 3000 })
    check('开书忙碌时冻结正文/模板/重复提交', await editor.evaluate(el => el.disabled) &&
      await templateSelect.evaluate(el => el.disabled) &&
      await page.getByRole('button', { name: '保存模板' }).evaluate(el => el.disabled) &&
      await start.evaluate(el => el.disabled))
    await page.waitForSelector('.nf-workbench', { timeout: 15000 })
    check('检查通过后才创建，且无旧创作字段', createRequests.length === beforeUnready + 1 &&
      createRequests.at(-1).launchPrompt === finalPrompt &&
      !('genre' in createRequests.at(-1)) && !('premise' in createRequests.at(-1)), JSON.stringify(createRequests.at(-1)))
    await page.waitForSelector('text=总览', { timeout: 10000 })
    check('新建后进入工作台', await page.locator('.nf-workbench').count() === 1)

    // 对话工具开关：状态只认「最近一次对话」，点开/点关都要给明确反馈。
    const toolBtn = page.locator('.nf-top-actions').getByRole('button').first()
    check('对话工具开关初始为关', (await toolBtn.innerText()).includes('关'), await toolBtn.innerText())
    await toolBtn.click()
    await page.waitForSelector('text=已为最近一次对话开启', { timeout: 5000 })
    check('开启后按钮变开并提示生效范围', (await toolBtn.innerText()).includes('开'), await toolBtn.innerText())
    await toolBtn.click()
    await page.waitForSelector('text=已关闭最近一次对话', { timeout: 5000 })
    check('再点一次只关这个对话', (await toolBtn.innerText()).includes('关'), await toolBtn.innerText())

    // 新项目是 v2 形状，但还没长出 canon：入口在，点开是「还没建」而不是报错。
    await page.locator('.nf-rail-canon').click()
    await page.waitForSelector('.nf-empty', { timeout: 10000 })
    const newCanonText = await page.locator('.nf-empty').innerText()
    check('新项目正典入口降级为「还没建」', newCanonText.includes('正典还没建'), newCanonText.slice(0, 120))
    await page.locator('.nf-rail-overview').click()
    await page.waitForSelector('.nf-workbench')

    // 回到书架，打开有内容的 demo
    await page.locator('.nf-main-top').getByRole('button', { name: '书架' }).click()
    await page.waitForSelector('text=雾港旧案')
    const card = page.locator('.nf-card', { hasText: '雾港旧案' }).first()
    await card.getByRole('button', { name: '打开', exact: true }).click()
    await page.waitForSelector('.nf-workbench', { timeout: 10000 })
    await page.waitForSelector('text=草稿已就绪，继续？', { timeout: 10000 })

    await page.screenshot({ path: path.join(otherScreens, 'workbench.png') })
    const benchText = await page.locator('.nf-workbench').innerText()
    check('工作台显示审稿门 banner', benchText.includes('草稿已就绪，继续？'))
    check('工作台显示阶段轨与总览', benchText.includes('流水线') && benchText.includes('全书进度'))
    const bookCard = page.locator('.nf-book')
    check('工作台显示书稿目录卡片', await bookCard.isVisible())
    check('书稿目录卡片带打开按钮', await bookCard.getByRole('button', { name: '打开目录' }).isVisible())
    await bookCard.getByRole('button', { name: '打开目录' }).click()
    // 上一条 toast 可能还没消失：等文案换成打开目录的提示再断言。
    await page.waitForFunction(
      () => (document.querySelector('.nf-toast')?.innerText ?? '').includes('文件管理器'),
      null,
      { timeout: 5000 },
    ).catch(() => {})
    const toastText = await page.locator('.nf-toast').innerText()
    check('打开目录有可见反馈', toastText.includes('文件管理器'), toastText.replace(/\n/g, ' '))
    check('打开目录请求到达宿主', openedDirs.length === 1 && openedDirs[0].endsWith('/book'), openedDirs.join(','))
    check('工作台显示运行事件流', benchText.includes('事件流'))
    check('工作台显示已写字数', benchText.includes('5980 字') || benchText.includes('5,980 字'), benchText.slice(0, 200))

    // 3.2) 交互改进：一个主操作、下一步提示、审稿门可召回
    const nextStrip = page.locator('.nf-next')
    check('总览有下一步提示条', await nextStrip.isVisible())
    const nextText = await nextStrip.innerText()
    check('下一步指向审稿门与门后阶段', nextText.includes('下一步') && nextText.includes('确认审稿门') &&
      nextText.includes('章节草稿') && nextText.includes('修订'), nextText)
    const primaryButton = page.locator('.nf-main-top').getByRole('button', { name: /继续下一步/ })
    check('主操作跟随下一步', (await primaryButton.innerText()).includes('确认并继续'), await primaryButton.innerText())
    check('没有运行时抽屉不摆取消按钮', await page.getByRole('button', { name: '取消运行' }).count() === 0)
    await page.getByRole('button', { name: '收起提示' }).click()
    check('点收起提示先藏起审稿门', await page.locator('.nf-banner', { hasText: '已就绪' }).count() === 0)
    const recall = page.locator('.nf-main-top').getByRole('button', { name: '待确认' })
    check('稍后后顶栏留可召回入口', await recall.isVisible())
    await recall.click()
    await page.waitForSelector('text=草稿已就绪，继续？', { timeout: 5000 })
    check('召回后审稿门恢复', await page.locator('.nf-banner', { hasText: '草稿已就绪' }).count() === 1)

    // 3.4) 阶段轨必须跟 STAGES 对齐（9 段，beats 不是 stage），并挂正典入口
    const stageItems = page.locator('.nf-rail-item:not(.nf-rail-canon)')
    const stageCount = await stageItems.count()
    check('阶段轨是 9 段', stageCount === 9, `实际 ${stageCount} 段`)
    const railText = await page.locator('.nf-rail').innerText()
    check('阶段轨文案与 STAGES 同步', railText.includes('九步 · 一章一章') && !railText.includes('beats') && !railText.includes('细纲'), railText.slice(0, 200))
    check('阶段轨按四段分组', ['定调', '骨架', '写作', '收尾'].every(label => railText.includes(label)), railText.slice(0, 260))
    check('阶段轨标出待放行的审稿门', railText.includes('待放行') &&
      (await page.locator('.nf-rail-item.is-awaiting').innerText()).includes('章节草稿'))

    // 点正典入口 → 主区域用 canon 产物渲染 CanonView
    await page.locator('.nf-rail-canon').click()
    await page.waitForSelector('.nf-canon', { timeout: 10000 })
    const canonStats = await page.locator('.nf-canon-stat').evaluateAll(nodes => nodes.map(node => [
      node.querySelector('span')?.textContent ?? '',
      node.querySelector('b')?.textContent ?? '',
    ]))
    check('正典统计数字正确', JSON.stringify(canonStats) === JSON.stringify([['事实', '4'], ['备注', '1'], ['未回收线索', '3'], ['人物', '2']]), JSON.stringify(canonStats))
    const canonText = await page.locator('.nf-canon').innerText()
    check('正典渲染未回收线索与人物', canonText.includes('未回收线索') && canonText.includes('母亲赵岚失踪那晚的去向') && canonText.includes('陈默'), canonText.slice(0, 200))
    await page.screenshot({ path: path.join(otherScreens, 'canon.png') })

    // 再点阶段能切回
    await page.locator('.nf-rail-item', { hasText: '章节草稿' }).click()
    await page.waitForSelector('.nf-canon', { state: 'detached', timeout: 10000 })
    check('从正典切回阶段', await page.locator('.nf-canon').count() === 0)

    // 3.42) 有审稿门时，重跑不能绕过门静默清掉 pendingReview
    const rerunButton = page.locator('.nf-main-top').getByRole('button', { name: '重跑本步' })
    check('有审稿门时重跑被禁用', await rerunButton.isDisabled() &&
      (await rerunButton.getAttribute('title')).includes('先处理'), await rerunButton.getAttribute('title'))
    check('禁用时不弹重跑确认', await page.getByRole('dialog', { name: '确认重跑' }).count() === 0)

    // 3.45) 阶段页底部可以顺着流水线走
    const stageNav = page.locator('.nf-stage-nav')
    check('阶段页有上一步/下一步', await stageNav.isVisible() &&
      (await stageNav.innerText()).includes('上一步') && (await stageNav.innerText()).includes('连续性审校'),
      await stageNav.innerText())
    await stageNav.getByRole('button', { name: /连续性审校/ }).click()
    await page.waitForFunction(() => document.querySelector('.nf-main-title')?.textContent?.includes('连续性审校'), null, { timeout: 5000 })
    check('阶段页下一步切到连续性审校', (await page.locator('.nf-main-title').innerText()).includes('7. 连续性审校'))
    await page.locator('.nf-stage-nav').getByRole('button', { name: /章节草稿/ }).click()
    await page.waitForSelector('.nf-main .nf-chapter-row', { timeout: 10000 })

    // 3.5) 章节页：细纲/草稿/审校/摘要
    await page.locator('.nf-main .nf-chapter-row').first().click()
    await page.waitForSelector('.nf-tabs', { timeout: 10000 })
    // 四个标签的产物并行取，等 loading 退场再读文案，否则会把「取这一章…」当正文。
    await page.waitForSelector('.nf-chapter .nf-loading', { state: 'detached', timeout: 10000 })
    const chapterText = await page.locator('.nf-main').innerText()
    check('章节页有四个标签', ['细纲', '草稿', '审校', '摘要'].every(item => chapterText.includes(item)), chapterText.slice(0, 120))
    check('标签上标出内容量', /\d+ 场/.test(chapterText) && /\d+ 字/.test(chapterText), chapterText.slice(0, 200))
    await page.getByRole('tab', { name: /草稿/ }).click()
    await page.waitForSelector('.nf-editor-bar', { timeout: 5000 })
    check('草稿可进入编辑', await page.getByRole('button', { name: '编辑' }).isVisible())
    await page.screenshot({ path: path.join(otherScreens, 'chapter.png') })

    // ⌘S 只接管「编辑中且有未保存修改」的那一次
    await page.getByRole('button', { name: '编辑' }).click()
    const draftEditor = page.locator('.nf-editor')
    await draftEditor.fill((await draftEditor.inputValue()) + '\n\n（快捷键保存验证）')
    await page.keyboard.press('Meta+s')
    await page.waitForSelector('text=草稿已保存', { timeout: 5000 })
    check('⌘S 保存草稿', !(await page.locator('.nf-editor-bar').innerText()).includes('有未保存修改'))

    const chapterNav = page.locator('.nf-chapter-nav')
    check('章节页有上下章导航', await chapterNav.isVisible() &&
      (await chapterNav.innerText()).includes('下一章') && (await chapterNav.innerText()).includes('红笔'),
      await chapterNav.innerText())
    await chapterNav.getByRole('button', { name: /红笔/ }).click()
    await page.waitForFunction(() => document.querySelector('.nf-chapter h2')?.textContent?.includes('红笔'), null, { timeout: 5000 })
    check('下一章切换成功', (await page.locator('.nf-chapter h2').innerText()).includes('红笔'))
    await page.keyboard.press('Escape')
    await page.waitForSelector('.nf-main-top', { timeout: 5000 })
    check('Esc 返回工作台', await page.locator('.nf-chapter').count() === 0)

    // 3.6) 视图记忆：离开再进来回到上次的阶段
    await page.locator('.nf-main-top').getByRole('button', { name: '书架' }).click()
    await page.waitForSelector('text=雾港旧案')
    await page.locator('.nf-card', { hasText: '雾港旧案' }).first().getByRole('button', { name: '打开', exact: true }).click()
    await page.waitForSelector('.nf-workbench', { timeout: 10000 })
    const restored = await page.locator('.nf-main-top').innerText()
    const activeRail = await page.locator('.nf-rail-item.is-active').innerText()
    check('再进项目回到上次阶段', restored.includes('章节草稿') && activeRail.includes('章节草稿'), `${restored} / ${activeRail}`)
    await page.screenshot({ path: path.join(otherScreens, 'stage.png') })

    // 4) 继续炼 → 运行中
    await page.locator('.nf-main-top').getByRole('button', { name: /继续下一步/ }).click()
    await page.locator('.nf-drawer').getByText('运行中', { exact: true }).first().waitFor({ timeout: 10000 })
    await page.waitForTimeout(2400)
    await page.screenshot({ path: path.join(otherScreens, 'running.png') })
    const runningText = await page.locator('.nf-drawer').innerText()
    check('运行中显示事件与取消按钮', runningText.includes('取消运行') && runningText.includes('事件流'))
    check('运行中有进度数字', /\d+\s*\/\s*\d+/.test(runningText), runningText.slice(0, 160))
    check('取消按钮可点', await page.getByRole('button', { name: '取消运行' }).isEnabled())

    // 返回对话
    await page.getByRole('button', { name: '返回对话' }).click()
    const selected = await page.evaluate(() => window.__selectedPanel)
    check('返回对话调用 selectPanel(null)', selected === null, String(selected))
  } catch (error) {
    failures.push(`流程异常：${error.message}`)
    console.error(error)
  } finally {
    await browser.close()
    await new Promise(resolve => server.close(resolve))
    for (const timer of timers) clearInterval(timer)
  }

  console.log(`\n预期开书失败响应（不计 console error）：${expectedHttpErrors.length} 条`)
  console.log(`console error：${consoleErrors.length} 条`)
  for (const message of consoleErrors) console.log(`  ! ${message}`)
  console.log(`失败响应：${failedResponses.length} 条`)
  for (const line of failedResponses) console.log(`  ! ${line}`)
  console.log(`page error：${pageErrors.length} 条`)
  for (const message of pageErrors) console.log(`  ! ${message}`)

  if (consoleErrors.length || pageErrors.length) failures.push('存在 console/page error')

  if (failures.length) {
    console.error(`\n失败 ${failures.length} 项：`)
    for (const failure of failures) console.error(`  - ${failure}`)
    process.exitCode = 1
  } else {
    console.log('\n全部通过')
  }
}

main()
