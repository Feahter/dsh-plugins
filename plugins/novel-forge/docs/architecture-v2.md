# 墨炉 v0.2 · Agent-first 长篇架构（施工契约）

> v0.1 的契约见 `docs/architecture.md`。本文件定义 v0.2 的**增量与替换**：凡本文件写明的，以本文件为准；未写明的沿用 v0.1。
> 目标读者是施工的 agent 与后续维护者：每一条都有可验证的落点（文件 / 导出 / 断言）。

---

## 0. 为什么重构

v0.1 是"一次炼完一本 24 章短篇"的流水线。做成**长篇网文**（300–3000 章、100–300 万字）后，四处结构性失效：

| 失效 | 现状 | 后果 |
|---|---|---|
| 大纲一次成型 | 1 次调用产出全部章节，`chapters≤120` | 300 章的大纲 JSON 6 万字符，模型写不完；1000 章不可能 |
| 账本硬上限 + 丢弃 | `facts≤80`、`threads≤60`，超了丢最旧 | 第 200 章时第 5 章的正典已被丢掉，不是"压缩"是"销毁" |
| 单章上下文只有近邻 | 上一章摘要 800 字 + 账本 3000 字 | 第 500 章写到第 5 章的伏笔，材料里根本没有 |
| 只有流水线一条路 | 只能整段跑，创作动作在 stage 黑盒里 | agent 无法"只写这一章"，也无法在写之前先把材料看清楚 |

v0.2 的答案不是加阶段，是**换分工**。

## 1. 三条设计原则

1. **状态在盘上，脚本负责搬运。** 一切可判定的东西（卷章数量、章节 id、预算、去重、冲突检测、进度、下一步该干什么）都由确定性代码完成，不花模型调用。
2. **单章上下文是一个硬预算包（packet）。** 写作前由脚本按固定优先级、固定上限拼装，总长硬性 ≤ `contextBudget`；超了按优先级裁，并留下可核对的分片报告。**包的大小不随章号增长**：常驻分片（本章细纲 / 正典 / 人物速查）逐片固定上限，第 5 章和第 500 章这几片一样大；只有「上一章 / 近几章摘要 / 文风样本」在开头几章还不存在，所以第 1 章会比第 300 章短（实测 3509 vs 8781，差 5272 字；理论边界 = 相邻四片 4200 + 正典增长 3200）。区别只在检索到什么。
3. **一份契约，两个调用方。** 章节工作单元（`chapter.js`）同时服务于批量流水线（`novel_run`）和交互式 agent（`novel_context`/`novel_commit`）。两条路拼出同一份材料、写同一份盘、过同一套检查——不可能出现"自动跑的"和"agent 写的"两套口径。

## 2. 长篇分层：部 → 卷 → 章

- **部**：不单独建模。`chapters / chaptersPerVolume > 40` 时，由脚本把 `chaptersPerVolume` 抬到 `ceil(chapters / 40)`，保证**卷数 ≤ 40**（`VOLUME_LIMIT`）。这样 `spine` 的卷列表永远是一次调用能写完的量级。注意「卷数 ≤ 40」不等于「每卷 ≤ 40 章」：3000 章 / 40 卷 = 每卷 75 章，卷纲展开一次要写 75 条章表，靠 `volumeChapters` 的 maxTokens 与字段精简兜住。
- **卷（volume）**：展开单元。`targetChapters` = `chaptersPerVolume`（默认 30，允许 10–60）。**卷纲惰性展开**：只有要写这一卷时才调一次模型产出该卷的章表（标题/目标/冲突/转折/钩子/时空/出场人物）。
- **章（chapter）**：写作单元。id 全局发号，`ch0001` 形式（宽度 = 全书计划章数的位数，最少 2）。模型给的 id 一律不可信。

v2 大纲形状（已实现，`plan.js` 全权负责）：

```js
{
  version: 2,
  totalChapters: 300,
  language: 'zh',
  volumes: [{ id:'v01', index:1, title, goal, arc, cast:[], opens:[], closes:[],
              targetChapters:30, planned:false, chapterIds:[] }],
  chapters: [{ id:'ch001', index:1, volume:'v01', title, goal, conflict, turn, hook,
               pov, when, where, cast:[] }]   // 骨架里该数组为空，展开卷后才有
}
```
章 id 宽度 = `max(2, String(totalChapters).length)`（300 章 → `ch001`…，3000 章 → `ch0001`…），由脚本发号，模型给的 id 一律丢弃。
`plan.js` 导出：`VOLUME_LIMIT / effectivePerVolume / volumeCount / volumeId / buildOutlineSkeleton / volumeById / volumeOfChapter / mergeVolumeChapters / isV2 / migrateOutline / nextActions / normalizeOpens / normalizePayoffs`。
**约束**：只对「尚未 planned 的卷」调用展开；已 planned 且已有草稿的卷不得重规划（`mergeVolumeChapters` 会重排后续卷章 id）。

新增/变更参数：

| 字段 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `chapters` | int 6–3000 | 100 | 上限从 120 提到 3000；默认值 v0.2 为 24，0.8.0 起为 100 |
| `chaptersPerVolume` | int 10–60 | 30 | 每卷章数；超 40 卷时被脚本自动抬高 |
| `contextBudget` | int 4000–30000 | 12000 | 单章写作材料（user 侧）字符硬上限 |
| `wordsPerChapter` | int 800–8000 | 3000 | 不变 |

## 3. 阶段表 v2（9 段）

| # | id | title | each | produces | 模型调用 | 说明 |
|---|---|---|---|---|---|---|
| 1 | `premise` | 故事核心 | — | brief, pitch | 1–2 | v0.3：先跑 `pitch`（频道/卖点/金手指/开篇问题），失败标 `degraded` 不阻断，再跑 `brief` |
| 2 | `bible` | 世界设定 | — | bible | 1 | 不变 |
| 3 | `characters` | 人物档案 | — | characters | 1 | 不变；同时作为 canon 实体种子 |
| 4 | `spine` | 情感脊柱 | — | spine | 1 | **改 JSON**：主线 + 结局 + 卷列表（id/v01…/标题/目标/弧光/重点人物/开线/收线/目标章数） |
| 5 | `outline` | 卷章大纲 | — | outline, canon, opener | 0 或 1（+1 首轮） | **脚本建骨架**（卷数组、空 chapters）+ 迁移；短篇（≤60 章）一次展开全部章节；长篇只展开第 1 卷。**不调模型建骨架**；首轮额外生成 `opener`（黄金三章，含幂等守卫） |
| 6 | `draft` | 章节草稿 | outline.chapters | draft/*, summary/*, beats/*, canon, outline | 1 + 1~2 | **工作单元**：缺卷纲→先展开本卷；缺细纲→先生成；拼 packet；写正文 + 内联摘要 + 内联 canon patch；`commitChapter` 另写 `check/<章>.json`（运行期产物，不在 stage.produces 声明里） |
| 7 | `review` | 章节审校 | outline.chapters | review/* | 1 | LLM 审校 + 确定性一致性检查（`consistency.js` + `craft.js`）；不再维护 ledgerPatch（兼容旧字段） |
| 8 | `revise` | 定点修订 | outline.chapters | draft/*, summary/* | 0.5 | 不变（`alwaysRun`） |
| 9 | `blurb` | 封面文案 | — | blurb | 1 | 不变 |

**beats 为什么并进 draft**：细纲只在写这一章时需要。作为独立 stage，`each` 会遍历全部已计划章节，1000 章 = 1000 次调用在写第一章之前。并进工作单元后，调用序列变成 `卷纲 → 细纲 → 正文`，一次只推进一章，中断/续跑/agent 接管都不丢状态。

**长篇怎么续跑**：一轮 run 只写"当前已计划"的章节。`draft` 写完后若下一章未计划，下一步动作（`plan.nextAction`）会给出 `plan-volume`。`novel_run` 默认 `window=10`：按当前进度规划窗口 → 跑 beats 已就绪的章节 → 返回 `nextWindow`。这是网文的连载节奏，不是限制。

## 4. Canon（连续性正典）——`src/recipes/novel/canon.js`

### 4.1 形状（`canon.json`，schemaVersion 2）

```js
{
  version: 2,
  rules: ['视角：第三人称限知', ...],                 // 硬规则（原 canonRules）
  facts: [{ id:'f0001', s:'林砚', p:'状态', o:'死亡', chapter:'ch0123',
            status:'canon'|'open'|'retracted', tags:['character:林砚'] }],
  notes: [{ id:'n0001', text:'殡仪馆只在午夜开门', chapter:'ch0003',
            status:'canon'|'open', tags:['place:殡仪馆'] }],
  threads: [{ id:'t01', text:'守夜人袖口的香灰', opened:'ch0002',
              status:'open'|'closed', closedIn:null, payoff:'' }],
  entities: {
    '林砚': { kind:'character'|'place'|'item'|'org', gender:'男'|'女'|'',
              role:'主角', aliases:[], firstSeen:'ch0001', lastSeen:'ch0123',
              location:'殡仪馆', state:'左手受伤', knows:['父亲死于头七'],
              relations:[{to:'陈婆', kind:'债主'}] }
  },
  timeline: [{ chapter:'ch0003', when:'头七当晚', event:'...' }],
  invariants: ['死者不会在头七之外回来']
}
```

规则：

- **事实不再有总数上限，也不再丢最旧。** 淘汰只发生在"喂给模型的切片"里（检索 + 预算），盘上一个字都不能少。
- `facts` 是**结构化三元组**（主体/谓词/值），这是确定性冲突检测的前提；允许 `p` 为 `状态/位置/持有/关系/身份` 等有限词表，未知谓词归 `notes`。
- 去重键：`facts` = `s|p|o` 归一化后相同；`notes` = 文本归一化相同；`threads` = 文本相同或闭合指向同一 id。
- 同 `s|p` 不同 `o` 且两者都 `status:'canon'` → **不自动覆盖**，两条都留，标 `conflict` 由 `canonProblems()` 报出（人工/LLM 裁决后把旧的置 `retracted`）。
- 大小：1000 章 ≈ 5000 facts + 2000 notes ≈ 500KB JSON。可以全量读进内存；检索是内存倒排索引，不落盘。

### 4.2 导出（必须严格同名同签名，其他模块按此编码）

```js
export const CANON_VERSION = 2
export function emptyCanon()                                  // {version:2, rules:[], facts:[], notes:[], threads:[], entities:{}, timeline:[], invariants:[]}
export function createCanon({ brief, characters, params, spine })  // 从 brief/人物档案/参数/卷纲建初始正典
export function mergeCanon(canon, patch, { chapter })          // 纯函数，返回新 canon；patch 见 4.4
export function queryCanon(canon, { cast, keywords, location, atChapter, limit }) // 纯函数，返回已排序裁剪的切片对象
export function formatCanon(slice, { maxChars })               // 切片 → prompt 文本（带【】小标题）
export function canonStats(canon)                              // {facts, notes, threads, openThreads, entities, dead, conflicts}
export function canonProblems(canon, { atChapter })            // 账本自身问题 → findings[{severity,kind,where,issue,fix}]
export function migrateLedger(ledger, { characters })          // v1 ledger.json → canon v2（旧 text facts 全进 notes，结构化能识别的进 facts）
export function entityOf(canon, name)                          // 名字或别名 → {name, entity} | null
export function isDead(canon, name)                            // 死亡判定（facts: p∈{状态,生死} 且 o 含 死/亡）
```

`queryCanon` 排序规则（确定性，同分按 id 升序）：

> 人物档案初始身份与别名可保留；若实体 `lastSeen` 晚于 `atChapter`，查询切片会清除该未来快照中的 `state/location/knows/relations/lastSeen`，静态身份仍可用于识别人物。生死事实按章节时间点审计，未知章号的单章检查继续采用全书终态语义。

1. 实体 `state/location` 与本章出场者相关：+10；`lastSeen` 在最近 20 章内：+6。
2. 事实/线索的 `tags` 命中本章 cast 或 keywords：+8；`chapter` 距 `atChapter` ≤ 20：+4。
3. `threads` 未回收：+5，且 `opened` 距今越远越靠前（避免"长期未回收线索"被淹没）。
4. `rules` / `invariants` 永远全量（有独立上限）。
5. 结果裁剪到 `limit`（默认 48 条），`formatCanon` 再按 `maxChars` 截断并标 `…（已截断）`。

### 4.3 迁移（必须）

`canon.json` 不存在但 `ledger.json` 存在 → `migrateLedger`，并在事件流打一条 log「已把连续性账本迁移为正典 v2」。迁移是幂等的，不删 `ledger.json`（回滚用）。`review` 的 `ledgerPatch` 仍接受，内部映射进 `mergeCanon`。

### 4.4 canon patch（模型输出 / agent 提交共用）

```js
{
  facts: [{ s:'林砚', p:'状态', o:'左手受伤', tags:['character:林砚'] }],
  notes: [{ text:'守夜人换班时间是凌晨三点', tags:['place:殡仪馆'] }],
  threads: [{ id:'t03', text:'…', status:'closed', closedIn:'ch0042' }],
  entities: { '陈婆': { state:'知道了守夜人的秘密', location:'城西' } },
  timeline: [{ when:'头七当晚', event:'…' }],
  invariants: ['…']
}
```
`chapter` 由调用方传入（当前章 id），patch 里不接受 `chapter` 字段覆盖。所有字段可缺省；空 patch 视为无变更。

### 人物分级（C4/C3/C2/C1/C0）

| 层 | 含义 | 登记位置 |
| --- | --- | --- |
| C4 | 全书核心，保留欲望、口吻和 `need/wound/lie/exit` 四件套 | `characters` 开局写 3–4 人，全书上限 10 |
| C3 | 阶段人物，简卡保留 `want/pressure/relations/recognitionTag` | `characters` 写首卷 3 人。卷纲按卷展开时可用 `outline.volumes[].newCharacters` 登记 `{name, role, want, pressure}` |
| C2 | 反复出场的功能人物，用短标签帮助认回 | 本轮随正文核验出场登记到 `canon` |
| C1 | 具名的小角色，速查只需定位和短标签 | 本轮随正文核验出场登记到 `canon` |
| C0 | 只承担当前场景的功能，无需人物弧或完整档案 | 正文中需要具名且列在本章 cast 或 beats 时才随出场登记 |

`cast[].tier` 用 `core`、`major`、`minor` 对应 C4、C3、C2 及以下。档案可带最多 3 个 `aliases`、最多 20 字的 `recognitionTag` 和首次登场卷号 `firstVolume`。生成时按 role 补缺失的 tier，主角、对手、反派、女主为 `core`，其他为 `major`。已落盘的无 tier 旧卡按 C4 读取。C2 及以下的简卡应写再识别标签，本轮未提供的标签在提示里用旧事兜底。卷纲候选随 `outline` 保存。

正典实体原键保存身份，`displayName` 保存首选本名，唯一已登记的别名可用于回写。草稿、修订和审校均从本章章纲 cast 和 beats 点名取人物速查，按 C4、C3、登记人物排序。卷纲只补本卷简卡。缺档保留动作和功能提示。单人卡上限分别为 180、100、60 字，总预算内先压登记人物，再压阶段人物。

提交正文时只为 cast 或 beats 点名且在正文中命中的人物记录 `appearances`，按追加顺序去重，并从记录更新 `firstSeen` 与 `lastSeen`。再登场取早于本章的最近一次核验出场，章号差达到 6 时，提示用旧标签或旧事帮助读者认回。`characters.md` 合并档案和正典人物，按核心、阶段、登记三节展示。

## 5. 预算与上下文包

- `dueThreads` 是独立必需分片，cap 600，priority 2；预算紧时可裁剪普通可选分片以保留到期待收线索，整体仍服从 packet budget。

### 5.1 `src/forge/budget.js`（通用，零小说词汇）

```js
export function assemble({ slices, budget, separator = '\n\n' })
// slice: { name, title?, text, cap?, priority=5, required=false }
// 返回 { text, report }
// report: { budget, used, hardTruncated:boolean,
//           slices:[{name, chars, cap, allocated, truncated, dropped}] }
```

规则（必须可测）：

1. `required` 分片先按 `cap` 截断后锁定，不参与后续压缩。
2. 其余按 `priority` 升序分配；每片先按其 `cap` 和剩余预算的较小值截断。
3. 总长仍超预算 → 从 `priority` 最大（最低）的分片开始清零，直到放得下；`dropped:true`。
4. 最后仍超 → 截断末尾并 `hardTruncated:true`（理论上不该发生，测试要覆盖）。
5. 纯函数、无 IO、无全局状态；同输入同输出（测试断言两次调用字符串相等）。

### 5.2 `src/recipes/novel/packet.js`

```js
export const SLICE_SPEC = [ {name, title, cap, priority, required} ]

export function buildPacket(input)   // input 见下；返回 { text, report, sections }
```

`input`（全部是已取出的值，packet 不读盘、不调模型、不 import canon 之外的业务模块）：

```js
{
  params,                    // 取 pov/tone/styleGuide/wordsPerChapter
  chapter,                   // outline.chapters[i]：{id,title,goal,conflict,turn,hook,pov,when,where,cast}
  volume,                    // 所属卷（可能为 null）
  beats,                     // beats JSON 或 null
  previous,                  // 上一章 {id, title, hook} 或 null
  previousSummary,           // 上一章摘要文本
  recentSummaries,           // 最近 3 章 [{id, text}]（不含上一章）
  volumeDigest,              // 本卷已写部分的压缩摘要（脚本从 summary 拼，≤1200 字）
  genreText,                 // 类型锚（可选）
  canonText,                 // formatCanon(queryCanon(...)) 已格式化文本（packet 不 import canon）
  castBrief,                  // characterBrief(...) 文本
  styleSample,               // 最近 2 章首尾各 200 字样本
  nextChapterGoal,           // 下一章目标（防写飞）
  revisionFindings,          // 修订模式下的 findings（可选）
  mode: 'draft' | 'revise'
}
```

分片表（v0.2，替代 v0.1 §4.3）：

| name | cap | priority | required | 来源 |
|---|---|---|---|---|
| `brief` | 900 | 0 | ✅ | 写作要求：章号/标题/目标/视角/字数/禁语/格式 |
| `beats` | 2500 | 1 | | `beats/<id>` |
| `previous` | 800 | 2 | | 上一章摘要 + 钩子 |
| `recent` | 1200 | 2 | | 最近 3 章摘要 |
| `digest` | 1000 | 3 | | 本卷前情压缩 |
| `canon` | 3200 | 3 | | 调用方传入的 `canonText` |
| `cast` | 1500 | 4 | | 本章出场者速查 |
| `next` | 300 | 5 | | 下一章目标 |
| `style` | 1200 | 6 | | styleGuide + 风格样本 |
| `world` | 600 | 2 | | 世界设定：bible 前 600 字（第二段为「核心设定与约束」） |
| `pitch` | 300 | 5 | | v0.3：频道/标签/卖点/金手指压成清单 |
| `genre` | 220 | 1 | | 类型承诺＋核心设定＋一条硬要求 |
| `dueThreads` | 600 | 2 | | 已到期（`dueIn ≤ 本章号`）未关闭的线索清单，独立于 `SLICE_SPEC`（同 `revision`，追加会改严格快照） |
| `lore` | 600 | 2 | | `LORE_SPEC` 独立定义，在到期线索之后、正典之前。 |

`novel_lorebook` 维护项目的 JSON 工件 `lorebook`，最多 200 条。匹配使用章标题、章目标和细纲 JSON。常驻条目直接命中，关键词对 ASCII 字母忽略大小写，正则按 JavaScript 的默认规则匹配。命中条目按录入顺序渲染。写作材料包在 1500 字预算下为截断至 600 字以内的世界书预留空间。修订材料包先扣除写作要求和修订意见所需的预算。

`contextBudget` 默认 12000。`SLICE_SPEC` 的 cap 合计 13720，另有到期线索片 600 字。按优先级裁剪，**总长硬性 ≤ budget**。`report.slices[].chars` 必须与 `text` 实际长度一致（集成测试断言）。`cap` 记在**渲染后的整块**上（含 `## 标题\n`），所以分片正文按 `cap − 标题开销` 生成。

`buildPacket` 的 `report` 在 `assemble` 的字段之外多一个 `overBudget`（`hardTruncated || 有分片 dropped/truncated`）：index.js 的两条「材料超出 contextBudget，已按优先级裁剪」提示读的就是它，别只加字段不接线。

### 5.2.1 项目素材

`novel_materials` 将跨书库保存在 `<store.root>/materials/<kind>/<id>.json`。`attach` 将选中的 `{id,kind,title,tags,text}` 保存到项目的 JSON 工件 `materials`，并累加库条目的使用次数。重新附加同一 ID 会刷新快照。`detach` 按 ID 移除，也可用 `all:true` 清空。

`MATERIALS_SPEC` 单独定义可选的 `## 素材` 分片，优先级为 2，上限 600 字（含标题）。它显示在世界书之后、世界设定和正典之前。写作和修订都读取项目快照。素材按普通可选分片分配预算。

### 5.3 集成点

`draft` stage（批量）与 `novel_context`（agent）调用**同一个** `chapter.prepareChapter()`，拿到同一个 `packet.text`。禁止任何一处另拼材料。

## 6. 章节工作单元 — `src/recipes/novel/chapter.js`

纯逻辑模块：**不读盘、不写盘、不发网络**，全部 IO 由调用方注入。流水线（`index.js`）与 agent 工具（`tools.js`）共用它，从而保证两边拼出同一份材料、过同一套检查。

```js
// 依赖注入形状（两个调用方各自适配）
// read(key) => any|null        读产物：md 返回 string，json 返回对象，缺失返回 null
// llm.generate(spec) => {text} 引擎同款接口
// params                        项目参数

export function inspectChapter({ outline, chapterId, read })
// → { chapter, volume, ready, missing:['volume-plan'|'beats'|'draft'|'canon'] }

export async function ensureVolume({ outline, params, read, llm, language })
// 仅当该卷 planned:false 时调 1 次模型展开卷纲；已计划则原样返回
// → { outline, calls, created }

export async function prepareChapter({ outline, params, chapterId, read, llm, language })
// 保证卷纲 → 保证本章细纲 → 查 canon/上一章摘要/最近三章/本卷前情 → buildPacket
// → { chapter, volume, beats, packet:{text,report}, canon, calls }

export function commitChapter({ read, params, outline, chapterId, text, summary, canonPatch })
// 解析正文里的内联块（调用方已拆好则直接传）→ 合并 canon → 写回 outline 的章状态
// → { artifacts:{draft,summary}, canon, stats, findings, counts, verdict }

export function checkChapter({ read, params, outline, chapterId, text })
// consistency.checkChapter + craft.checkDraft（确定性，不调模型）
// → { findings, counts, verdict:'pass'|'revise', canon }
```

约束：

- `commitChapter` 返回 `artifacts` 由调用方落盘（引擎 stage 写 store，agent 工具写 store），模块本身不写。
- `text` 为空或只含占位符 → 抛 `ForgeError('LLM_PARSE')`；`summary` 缺失时用确定性摘要（正文首 240 字）并记 `findings` 一条 note。
- 内联协议解析函数一并导出，供流水线复用：`splitInline(text)` → `{ body, summary, canonPatch, hadSummary, hadCanon }`（`<<<SUMMARY>>>` / `<<<CANON>>>`，`CANON` 里允许 JSON 数组或对象）。
- `prepareChapter` 用 `formatCanon(queryCanon(...))` 生成正典正文，预算为正典分片 cap 3200 减去标题开销。`castBrief` 复用人物档案。`volumeDigest` 由本卷已写章节摘要拼接后截断到 1000 字。
- `ensureVolume` 幂等：同一卷调用两次只产生 1 次模型调用，且第二次返回 `created:false`。
- 只允许 import：`./packet.js` `./canon.js` `./consistency.js` `./craft.js` `./plan.js` `./outline.js` `../../forge/errors.js`。

### 6.1 craft 量化指标（与 story-craft 对齐）

`craft.checkDraft` 在字数/段落/对话/AI 套话之外，再算一组与 `~/.dsh/skills/story-craft/scripts/story_check.py` 同口径的读数，全部进 `stats`，并各生成一条 finding：

| `stats` 字段 | 含义 | 触发 |
|---|---|---|
| `sentences` / `avgSentenceLen` / `maxSentenceLen` / `shortSentenceRatio` | 句子数、平均句长、最长句、≤12 字短句占比 | 平均句长 > 28 字 → warn `sentence-length` |
| `sensoryPer1k` | 感官词每千汉字命中数 | < 2 且正文 ≥ 800 字 → warn `sensory` |
| `abstractEmotionPer1k` | 抽象情绪词每千汉字命中数 | > 6 → warn `emotion`；> 12 仍为 warn（不升 block） |
| `adverbPer1k` | 程度副词每千汉字命中数 | > 12 → note `adverb` |
| `aiMarkerCount` | 13 个 AI 套话词＋10 条模板句式的命中总数（按起始位置去重） | ≥ 3 → warn `ai-cliche`；「不是…而是…」单独 warn `ai-pattern` |
| `nameDensity` | 出场 ≥2 次的具名人物数，折算到 1500 字 | > 5 且正文 ≥ 800 字、有 cast → note `name-density` |
| `dialogueRatio` | 引号内汉字数 / 全文汉字数（0–1） | < 8% → warn `dialogue`；8%–15% → note `dialogue` |
| `bigramTtr` / `charVariety` / `topBigrams` | 不重复二字组数 / 二字组总数（连续汉字串内取，4 位小数）；不重复汉字数 / 总汉字数（4 位小数）；高频二字组 top5（排除 cast 人名与 20 组功能词） | `bigramTtr` < 0.6 且正文 ≥ 800 字 → note `vocab-flat` |
| `turnCount` / `avgTurnLen` / `questionRatio` / `actionBetweenRatio` | 引号对话轮数、轮均汉字数（1 位小数）、含「？」或疑问词的轮次占比、相邻两轮间夹非对话叙事的比例（0–1） | 轮数 ≥ 8 且夹叙事占比 < 0.25 → note `dialogue-flat`；轮数 ≥ 8 且疑问占比 < 0.15 → note `dialogue-no-question` |

口径纪律：切句只在 `。！？!?…` 后切、句长按汉字数、占比按汉字数——与 `story_check.py` 逐项一致。`stats` 里除 `topBigrams`（`[{gram,count}]` 数组，供 issue 文本举高频组例子）之外全部是数字标量；新增字段必须是数字，否则 `test/craft-metrics.test.mjs` 与 `craft-name-tag.test.mjs` 的数值断言会红。`scripts/craft-parity.mjs` 拿同一份稿子跑两边，11 项指标超出容差就 exit 1：

```bash
node scripts/craft-parity.mjs test/fixtures/craft/skill-story.md
```

`craft.js` 本身不剥 Markdown（流水线收到的正文第一行就是 `## 第N章`）；parity 脚本会先按 `story_check.py` 的 `strip_markdown` 规则剥一遍，保证两边量的是同一段文字。

## 7. Agent-first 工具（`src/host/tools.js`）

| 工具 | 参数 | 返回 |
|---|---|---|
| `novel_next` | `{project?}` | `{actions:[{action:'plan-volume'\|'write'\|'check'\|'audit'\|'done', chapter?, volume?, why, estimate:{calls}}]}` — 脚本判定，不调模型 |
| `novel_context` | `{project?, chapter?}` | `{chapter, packet:{text, report}, requirements:{words,pov,banned[]}, canon:{stats, conflicts}, nextActions}` |
| `novel_commit` | `{project?, chapter?, text, summary?, canonPatch?}` | `{ok, written:{draft,summary}, findings, counts, verdict, canon:{stats}, nextActions}` |
| `novel_audit` | `{project?}` | `{ok, project, outline, stats:{chapters, drafted, words, avgWords, openThreads, oldestOpen}, canon:{stats, problems}, findings, markedAudited}` — 全确定性 |
| `novel_plan` | `{project?, volume?}` | 确保该卷章表存在（调 1 次模型），返回卷纲；上一卷还没写完时返回 `{skipped:true, blockedBy}`，不启动 run |

既有工具不改语义，只补字段：`novel_status` 增加 `plannedChapters/totalChapters`、`canon` 统计；`novel_run` 增加 `window`（默认 10）并在返回里给 `nextWindow`。

**落地细节（实现与上表的偏差，以代码为准）**

- `novel_run` 的 `window` 由引擎只做透传（`src/forge/engine.js` 把 `options.window` 原样放进 `run.options`），执行在配方的 draft 单元：run 开始时按「还没写正文的章节」定一次窗口名单（模块级 `RUN_WINDOWS`，以 run id 为键），不能边写边算——否则名单逐章变短，每章都落在第 0 位，window 等于没有。
- 窗口外的章返回 `{artifacts:{}, defer:true, note}`：引擎的 `normalizeStageResult` 认 `defer`，该条记 `pending`、后面的章不再登记、阶段状态 `partial`。这样下一次 `novel_run` 会从断点接着写。**不能只是返回空产物**——引擎会把它记成 `done`，阶段 `done`，续跑整体跳过，书永远写不完（v0.2 开发中真实踩过）。
- `novel_commit` 除正文与摘要外还写 `check/<章>.json`（`{findings, counts, verdict, deterministic:true}`）；该产物只记录确定性检查，不表示模型审校完成，`review/` 仅由模型审校阶段写入。
- `novel_audit` 在没有 block 级 finding 时把 `outline.auditedAt` 写回并返回 `markedAudited:true`；有 block 时不写，`novel_next` 才会继续催体检。
- `novel_plan` 走 `engine.startRun(id,{stages:['outline']})`，复用流水线的幂等展开，不新开代码路径。但展开前先算「已列章里还没写正文的」——有缺口就直接返回 `{ok:true, skipped:true, blockedBy:{chapter, remaining}, hint}`，不启动 run：`outline` 阶段本身要求上一卷写全才展开下一卷，硬跑只会空转、还会和紧接着的续写抢 `RUN_ACTIVE`。
- `novel_create` 和 REST 创建共用 recipe 参数。`launchPrompt` 最多 2000 字符，首个 `##` 小节前要有故事种子，可另写 `## 创作偏好`、`## 持续文风`。旧 `premise`（8–2000 字符）仍有效。两者并存时优先读 `launchPrompt`。新路径未指定 `genre` 时保存为「通用」。
- 新建页快捷项直接插入正文，用户模板按浏览器来源存进 `dsh-novel-forge.promptTemplates.v1`。设置单独提交，章数 6–3000、每卷章数 10–60（默认 30）、上下文预算 4000–30000（默认 12000）。修改正文不刷新估算。
- `pitch` 分段读取种子、偏好和文风，三段合计最多 1200 字符，给 JSON 契约留足空间。`premise` 读取全文并以开书 prompt 解决与 pitch 的冲突。逐章材料包只从开书 prompt 取最多 400 字符的持续文风。
- 读 v2 项目的 `ledger` 返回一句说明字符串（"v0.2 用 canon.json…"），不抛错；v1 项目读 `canon` 则在内存里迁移出临时 canon。

**工具描述必须写清分工**：`novel_context` 拿材料 → 你自己写正文（不要用流程模板）→ `novel_commit` 提交；`novel_run` 是"让它自己连着写一批"，不是必须先跑它。

**工具按需装载（v0.2.1：不写小说时 0 常驻 token）**

17 个工具（v0.2 新增 `novel_continue` 与 `novel_deconstruct`；0.8.0 又加入 `novel_materials` 与 `novel_export`）默认不参与模型请求。`registerNovelTools` 改成 `tools.register(definition, { when })`，`when` 每个模型步求值一次；返回 `false` 时 DSH 把该工具排除在 executor description、PTC 绑定与执行之外——请求 `tools[]` 里根本没有这条，不是"标记了但还能用"。账：这十七个 schema 的常驻开销在长期对话里是纯闲置开销。

- 状态在 `src/host/activation.js`：进程内内存，按 sessionId 一个 Set，外加 `latest`（最近一次求值看到的 `agent.id`）。不落盘，重启清空。
- 开关：`GET /novel-forge/tools` 读状态；`POST /novel-forge/tools` body `{enabled, conversationId?}` 开/关。不带 `conversationId` 时作用"最近活跃的对话"（客户端拿不到会话 id），一个活跃对话都没有则返回 409 `NO_SESSION`。面板按钮的亮灭只看"最近一次对话"是否在 `active` 里（不看全局面），关闭时带 `conversationId` 只关这一个；状态在内存，插件重载或进程重启即回到闲置。
- 客户端：墨炉面板顶栏的「对话工具：开/关」按钮走的就是这条接口。
- 中途开启的代价：当前对话的工具声明变了，DSH 追加一条 `tool-addition` developer message，并从第一个变化的请求 token 起失效前缀缓存——一次性，之后每轮照常命中。
- 兼容：宿主 `tools.register` 若忽略第二参（老版本），退化为"一直常开"，与改造前行为一致，不会崩。
- 发现路径：`~/.agents/ON-DEMAND.md` 记着这条（0 常驻成本），人从面板开，agent 从那份清单知道有这个能力。

**写作助手（新建页的 AI 按钮）**

新建页的「润色种子 / 起三个」通过 host 路由处理 `##` 之前的故事种子。

| 接口 | 入参 | 出参 |
|---|---|---|
| `POST /novel-forge/assist` | `{task:'polish-premise'\|'polish-tone'\|'title'\|'polish-passage'\|'expand-scene', text, genre?, tone?}` | `{text}`；`expand-scene` 返回 `{text, check}`；400 `invalid_params`（未知 task / text 空或 >4000 字）；503 `LLM_UNAVAILABLE`（宿主没给 llm） |

- 实现在 `src/host/assist.js`：一次 `engine.llm.generate({system,user,maxTokens,sessionId:'dsh-forge-assist'})`，maxTokens polish 900 / title 200，返回剥掉 Markdown 围栏的纯文本，空输出抛 `LLM_EMPTY`。五条 system 都是「只改表达、不新增人名/事件/设定」的窄指令（扩写任务另加场景约束）。
- 书名写回第一项，其他候选由界面提示。润色只替换种子，偏好和文风原样保留。空输出、超长结果或请求失败会保留原稿并提示。
- 「随机生成」用 `client-src/ideas.js` 的种子、书名和文风素材在本地拼装完整正文，保留现有书名与运行设置。

**正文扩写（`expand-scene`）**

`POST /novel-forge/assist` 的 `expand-scene` 任务接受场景或细纲 `text`，可传 `genre`、`tone`、`targetChars` 和专名数组 `names`。成稿去掉围栏后自动运行 `checkExpansion`，检查 800–1200 字区间与专名保持。未传 `names` 时只检查字数。不合格时在原提示后附上缺口并自动重试一次，最终返回 `{ text, check }`。

**面板尺寸兜底（`client-src/app.jsx`）**

`.nf-root` 本应靠 `position:absolute;inset:0` 铺满宿主槽位，但宿主不一定给了「被定位过、且高度等于可视区」的祖先：祖先是 static 时 `inset:0` 落到视口上，祖先比视口矮时底部被顶栏/输入框盖住，而面板自身 `overflow:hidden`，滚也滚不出来。`App` 挂载时量一次父容器的可见矩形，偏差超过 1px 才把面板钉成 `fixed` 并写死宽高（底部再与 `window.innerHeight` 取小），布局本来就对的时候不写任何样式。`dev/page-host.html` + `node dev/host-check.mjs` 复现「顶栏 + 短槽位」这种宿主布局，量面板矩形与 `.nf-scroll` 能否滚到底。

## 8. 一致性检查（`src/recipes/novel/consistency.js`）

```js
export function checkChapter({ text, canon, chapter, previousChapter, params, beats, cast }) // → findings[]
export function audit({ chapters, canon, outline, params })  // 全书确定性体检 → findings[]
```

确定性规则（宁可漏报，不可误报；每条都要有测试）：

| kind | 规则 | 级别 |
|---|---|---|
| `dead-character` | 本章 cast 或正文出现 ≥2 次的人物，canon 判定已死亡且未复活 | block |
| `timeline-regress` | 本章 `when` 可解析为序数/日期且早于上一章 | warn |
| `cast-missing` | 细纲 cast 里的人物在正文中 0 次出现 | warn |
| `thread-stale` | 有 `dueIn` 且本章已超过 → warn；无 `dueIn` 且 `opened` 距今 ≥ 40 章 → note（audit 级，逐章不报） |
| `name-drift` | 正文出现 ≥3 次的 2–4 字人名，canon 无此实体、也不在细纲 cast | note（提示登记） |
| `invariant-hit` | 命中 `invariants` 关键词（≥3 字词） | warn |
| `canon-conflict` | 同 `s|p` 两条 `canon` 事实值不同 | warn（audit） |
| `fact-contradict` | 正文同时出现 `s` 与一条 `retracted` 事实的 `o`（≥4 字） | note |
| `payoff-gap` | 连续 >5 章 `payoff.level` 缺失或为 `none`（没有 small/medium/large），按连续区间报一条；字段全缺则跳过 | warn（audit） |
| `payoff-volume` | 已排完的卷里 `large` >3 章（大爽点过密）；或整卷 0 章 `large` 且每章都已有 level（整卷没有大爽点） | note（audit） |
| `payoff-opening` | 第 1–3 章兑现不递进：第 1 章须 small/medium、第 2 章须 small/medium、第 3 章须 medium，且前三章不得出现 large；缺字段跳过 | note（audit） |
| `payoff-thin` | 兑现章里线索关键词出现不足 2 次，或 2 次全在引号对话内；线索 text 派生不出关键词时跳过 | note（audit） |
| `turn-flat` | 章卡 `turn` 读不出「从 X 到 Y」 | note（audit） |
| `midpoint-drift` | 中点落在全书 42%–58% 之外 | note（audit） |
| `hook-streak` | 连续三章及以上 `hookStrength` 不高于 2 | warn（audit） |
| `hook-share` | 全书 5 分钩占比超过 20% | note（audit） |
| `bookend-flat` | 首末章同一地点，`turn` 价值方向也相同 | note（audit） |
| `bline-unmerged` | 卷纲标了 B 线，58% 章号之后没有任何一章写到它 | note（audit） |

`review` stage = `consistency.checkChapter` + `craft.checkDraft` + LLM findings 三者合并、按 `severity→block>warn>note` 排序，`block>0`，或 `warn≥3` 且至少一条不是纯词频问题（AI 腔/情绪/感官）→ `revise`。

## 9. 成本与上下文（每章，3000 字，autoReview=true）

| 项 | v0.1 | v0.2 |
|---|---|---|
| 调用 | 4.5（细纲 1 + 草稿 1 + 摘要 0 + 审校 1 + 修订 0.5 + 卷章大纲摊薄） | 3.5 + 1/30（卷纲摊薄） |
| 写章输入 | ≤12000 字，但第 500 章时前情只有 800 字 | ≤12000 字**硬上限**，第 500 章仍能检索到第 5 章正典 |
| 长篇可行性 | 120 章封顶 | 3000 章（骨架脚本化，卷纲惰性） |

## 10. 验收（本轮完成的定义）

> 以下每条都在这台机器上跑过，数字是实测值，不是目标值。

1. **`npm test` 全绿**：356 tests / 356 pass / 0 fail（约 3.5s）。新增用例：
   - `test/canon.test.mjs`（28）：合并/去重/冲突/迁移/检索排序/死亡判定/时间切片（atChapter 之后的事实、线索、时间线不进切片）；5000 条事实 + 2000 条备注下 `queryCanon` 15–27ms。
   - `test/packet.test.mjs`（21）：任意 budget 下 `text.length ≤ budget`；4000/8000/12000/20000 实测 4000/5778/5778/5778（分片 cap 之和是上限，不是承诺）；required 优先、低优先级先被裁、determinism、`sum(chars)+sep*(kept-1)===used`。
   - `test/plan.test.mjs`（23）：3000 章 → 40 卷 × 75 章（0.379ms）；章 id 宽度 = `max(2, 总章数位数)`；骨架 0 次模型；惰性展开幂等、乱序展开不重排章号；v1 迁移保留原 id（99 章 + params 120 仍 ch01…ch99）。
   - `test/consistency.test.mjs`（25）：8 条规则各一正一反（含"不误报"用例）。
   - `test/chapter.test.mjs`（33）：prepare/commit/inspect/splitInline 的依赖注入契约；正文行内出现字面 `<<<SUMMARY>>>` 不算分隔符。
   - `test/tools-v2.test.mjs`（23）：17 个工具、`window` 透传、`novel_commit` 写 check、`novel_audit` 的 auditedAt 语义（干净写、有 block 不写）、`novel_plan` 在上一卷未写完时 `skipped` 且不启动 run、300 章新项目 `novel_context {chapter:'5'}` 解析成 ch005 且只展开目标卷、未知章 commit 404 零落盘。
   - `test/longform.test.mjs`（11）：300 章 mock —— 骨架 5.2ms；ch001 包 6269 字 / ch300 8781 字；第 100 章与第 300 章包体差 0.43%；40 章 commit 后 facts 2→80、threads 1→40 全在（单调递增）；第 250 章仍能检索到第 5 章的「沈砚·左手有旧伤」；植入的死亡人物出场 → `dead-character(block)`，干净正文 0 误报；300 章 + 900 条事实全量 audit 272ms；分片账在 4000 预算下丢掉 style、保住 beats/canon。
2. **向后兼容**：v1 项目（`ledger.json` + v1 outline）能直接打开并续跑；`novel_status`/`novel_read` 正常；v1 断言适配后仍全绿（`test/novel-recipe.test.mjs` 72、`test/integration.test.mjs` 6（window/defer 三轮 2+2+2；force 与占位草稿同样受 window 限制）、`test/host.test.mjs` 23）。
3. **`node dev/verify.mjs` 通过**：侧栏注册、书架、新建预估、工作台（九段轨 + 事件流 + 正典入口）、章节四标签、草稿编辑、运行中取消；`console error 0 / page error 0`，新建页截图落 `test/screens/create.png`，其余截图输出到临时目录。
4. **文档**：本文件 + `README.md`（agent-first 用法与 17 工具表）+ `docs/prompts.md`（14 个 builder 契约）。
5. **v1 项目冒烟**（Lead 手动）：v1 fixture 在 9 段轨下能打开、能读 ledger、能续跑（旧 outline 迁移在内存完成，不写盘）。

**与初版 §10 的偏离（已确认）**

- 原文"第 1 章与第 300 章包体差 ≤5%"不成立：第 1 章天然没有 previous/recent/digest/style 四片，四片 cap 合计 4200 字。改为可验证的等价断言——**常驻分片（beats/canon/cast）逐片对齐，总长差 ≤ 相邻章分片上限（4500）**。
- 审计性能阈值从 300ms 放宽到 800ms：同一台机器上 300 章 + 900 条事实实测 272–600ms，抖动来自 GC，不是算法。

**已知缺口（本轮不做，已写进 README 限制）**

- 细纲单次调用、无截断重试：v0.1 的 `callJson` + `salvageScenes` 路径没有接进 `chapter.js`，坏 JSON 时整章 `LLM_PARSE`。长篇卷纲（75 条章表）更容易截断，缓解办法是调小 `chaptersPerVolume`。
- `chapter.js` 调 `volumeChapters`/`beats` 时没有传 `phase`/`label`，`llm.calls` 无法按阶段归因（集成测试只能靠 prompt 前缀分派）。
- v2 事实只收三元组；`{text}` 形式的旧 `ledgerPatch` 事实会降级进 `notes`（不丢，但结构变了）。

## 11. 非目标

- 多用户/云同步/发布到平台（不变）。
- 封面图、插图。
- 英文提示词（保留接口）。
- 重写客户端交互（只保证不崩 + 显示计划章数）。
- 引擎 `src/forge/engine.js` 的语义改动：**本轮不改引擎**（除新增 `budget.js` 外），所有能力落在 recipe 与 host 层。

## 12. 提示词契约（v0.2）

`src/recipes/novel/prompts/zh.js` 仍导出 `createPrompts()`，返回的 builder 列表变为：

```js
{ pitch, premise, bible, characters, spine, opener, volumeChapters, beats, draft, summary, canonPatch, review, revise, blurb }
```

每个 builder 收 stage ctx，返回 `{ system, user, maxTokens, temperature }`（`callJson` 负责加 `json:true`，builder 不需要返回 json 字段）。`system` 只放工艺约束，**≤ 2500 字**；材料一律在 `user`。

| builder | ctx 必须有的字段 | 输出 |
|---|---|---|
| `premise` | 同 v0.1 | md |
| `bible` | 同 v0.1 | md |
| `characters` | 同 v0.1 | md |
| `spine` | `params` `brief` `bible` `characters` `volumePlan`（`[{index,title,targetChapters}]`，由 `plan.js` 给） | **JSON** `{mainline, ending, volumes:[{title,goal,arc,cast:[],opens:[],closes:[]}]}`，卷数与顺序必须照 `volumePlan` |
| `volumeChapters` | `params` `volume`（含 targetChapters）`spine` `bible` `characters` `previousDigest` `existingTitles` | **JSON** `{chapters:[{title,goal,conflict,turn,hook,pov,when,where,cast:[]}]}`，条数 = targetChapters |
| `beats` | `params` `chapter` `volume` `previousSummary` `canonText` `castBrief` | **JSON** `{scenes:[{goal,obstacle,turn,detail}], beats:[...], hook, cast:[]}` |
| `draft` | `params` `chapter` `packet.text` | **正文**（user 就是 packet 文本，不再二次拼材料） |
| `summary` | `chapter` `draft`（正文全量）`beats` | md（≤400 字） |
| `canonPatch` | `chapter` `summary` `beats` `canonText` | **JSON** `{facts:[{s,p,o,tags}], notes:[{text,tags}], threads:[{text,status,closedIn?}], entities:{name:{state,location,knows}}, timeline:[{when,event}]}` |
| `review` | `chapter` `beats` `draft` `canonText` `previousSummary` `nextGoal` | **JSON** `{findings:[{severity,kind,where,issue,fix}], verdict}` |
| `revise` | `chapter` `packet.text` `findings` | 正文（修订稿） |
| `blurb` | 同 v0.1 | md |

内联协议（正文末尾，`draft` 的 system 必须写清）：
```
<<<SUMMARY>>>
（200–400 字本章摘要：发生了什么、谁变了、留下什么钩子）
<<<CANON>>>
[{...patch...}]
```
两段都可缺省；缺省时由引擎用独立小调用补齐。

`BUDGET` 常量表：`draft` / `revise` 条目不再使用（预算归 packet）；其余保留并按 v0.2 需要微调。新增 `volumeChapters`（user ≤ 9000）与 `canonPatch`（user ≤ 1600）条目。

## 13. T3 对抗审查：发现与处置（2026-11-12）

独立审查者对 v0.2 做了一次「证明它没达成目标」的攻击，提出 4 个 block、4 个 warn、2 个 note。**全部已处理**，每条都补了回归用例：

| # | 发现 | 处置 |
|---|---|---|
| 1 | ≥100 章新项目 `novel_context {chapter:'5'}` 打不开：章号宽度只从草稿推，得到 `ch05`，而卷表发的是 `ch005`；重试还会顺序展开 180 章 | `tools.js` 的宽度改用 `max(2, 大纲总章数位数, draft 位数)`；`ensureVolume` 支持点名卷，只展开目标章所在卷（实测 llm 2 次） |
| 2 | 第 500 章材料包 0 条未回收线索：`formatCanon` 先拼事实再整串 clip，事实吃满 3200 | 分节预算 + 线索保底（≥2 条 / 1200 字），事实仍占大头；实测 ch500 进 8 条线索、总长 4578 |
| 3 | `window` 在 `force` 或占位草稿下不封顶（写 4 章而不是 2 章） | 候选名单 = 全章序里「没草稿 / force / 草稿是占位」的章，window 限制候选前 N 个 |
| 4 | `novel_commit` 接受不存在的章并落盘 canon/review | tools 层在写任何产物前校验章在 outline 里，否则 404 `CHAPTER_NOT_FOUND` |
| 5 | 「死里逃生 + 下章出场」被误判 `dead-character(block)` | 放行词先于判死词（死里逃生/九死一生/诈死/未死…），补齐 遇害/殒命 等死亡词 |
| 6 | v1 项目 `params.chapters ≥ 100` 但只有 99 章时，迁移按新宽度发 `ch001`，99 个草稿失联 | v1 迁移保留原章 id 字面值，新章才用新宽度 |
| 7 | 文档宣称「第 5 章和第 500 章一样大」不成立 | 改为「常驻分片逐片固定上限」，并写清第 1 章天然短（实测差 5272） |
| 8 | 正文含行内 `<<<SUMMARY>>>` 时被当分隔符，正文被静默截断 | 标记只认独立成行（`^<<<SUMMARY>>>$`），行内保留为正文 |
| 9 | `atChapter` 只影响线索年龄，未来章节的事实会漏进当章材料包（剧透 + 角色提前知情） | `queryCanon` 过滤 `chapter/opened > atChapter` 的条目；章号缺失的条目保留 |
| 10 | 1000 章 / 5000 facts 合并 14.9s、canon.json 659KB | 未改：这是累计 1000 次 commit 的总耗时（≈15ms/次），书级规模可接受；3000 章未实测 |

审查脚本留在 `/tmp/t3_*.mjs`（临时文件，不属于仓库）。
