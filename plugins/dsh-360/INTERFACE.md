# dsh-360 接口契约（v1 冻结 + v0.2/v0.4 增量）

合并 `skills-360` + `agents-360` 为一个插件：**一个包、一套宿主、一个面板、两个体检面（surface）**；
v0.4 新增第三个只读体检面 `plugins`（已安装插件），三面统一 **S~E × ±（18 档）** 等级制。
本文件是 core / host / ui / packaging 四方并行开发的唯一事实源；v0.2/v0.4 增量见 §9/§10，不破坏 v1 契约。

插件根：`/Users/fuzhuo/Documents/deepseek-harness/dsh-plugins/plugins/dsh-360`
来源（只读，供移植）：
- `~/Documents/deepseek-harness/default-workspace/skills-360/`
- `~/Documents/deepseek-harness/default-workspace/agents-360/`

## 0. 文件所有权

| 路径 | 所有者 | 说明 |
|---|---|---|
| `lib/grade.js` | Lead（已写好，勿改阈值） | 18 档等级唯一真源 |
| `lib/skills/**`、`lib/agents/**`、`lib/usage.js`、`lib/util.js`、`lib/similarity.js`、`lib/frontmatter.js`、`test/{grade,skills,agents}.test.mjs` | core | 两套评分内核 + 共享工具 + 单测 |
| `lib/host-skills.js`、`lib/host-agents.js`、`index.js`、`test/verify-host.mjs` | host | 两个 surface 的宿主实现与统一入口 |
| `client.js`、`test/verify-client.mjs` | ui | 单面板 + 双 tab |
| `package.json`、`cordis.patch.yml`、`README.md`、`RUBRIC.md`、`INTERFACE.md`、`TAXONOMY-SPEC.md`、`icon.svg`、`test/run-all.mjs`、`scripts/**` | packaging | 打包、文档、仓库登记 |
| `lib/plugins/**`、`lib/host-plugins.js`、`test/plugins.test.mjs` | plugins（v0.4） | 插件面发现/静态扫描/市场/评分/报告/分类 + 只读宿主与单测 |

只写自己范围内的文件。

## 1. 统一等级制（S~E × ±，18 档）

`lib/grade.js` 是唯一实现，**任何地方不得再写死阈值**：

```
S+ ≥96   S ≥93   S- ≥90
A+ ≥87   A ≥84.5 A- ≥82
B+ ≥79   B ≥75.5 B- ≥72
C+ ≥68   C ≥64   C- ≥60
D+ ≥55   D ≥50   D- ≥45
E+ ≥37   E ≥28   E- ≥0
```

`gradeFor(total)` → `{ code:'A+', letter:'A', tier:'+', label:'A+ 优秀', labelEn, rank:0..17, min, max }`。
`rank` 越小越好（S+=0）。`compareGrades(a,b)`、`GRADE_CODES`、`GRADE_LETTERS` 也要导出。

**数据形状**：两个 surface 的 `report.score` 必须同时给：

```js
score: {
  total: 86.4,
  grade: 'A',        // code，18 档（如 'A+' / 'B-'）
  letter: 'A',       // 粗粒度字母（S/A/B/C/D/E），用于筛选与汇总
  tier: '',          // '+' | '' | '-'
  rank: 4,           // 0..17
  confidence: 0.9,
  delta: null,
  dimensions: [...]
}
```

`Portfolio.totals.grades` 改为按字母计数 `{ S:0, A:0, B:0, C:0, D:0, E:0 }`；
`Portfolio.totals.gradeCodes` 可选，按 18 档计数。`verdict` 判定仍用数值阈值，不变。

## 2. 目录结构

```
dsh-360/
  index.js client.js package.json cordis.patch.yml icon.svg
  lib/
    grade.js util.js similarity.js frontmatter.js usage.js
    skills/{analyze,metrics,score,fixes,evolution,report}.js
    agents/{collect,analyze,metrics,score,fixes,evolution,report,conflicts}.js
    plugins/{collect,market,score,analyze,report,taxonomy}.js
    taxonomy.js client-cache.js
    host-skills.js host-agents.js host-plugins.js
  state.plugins.json / cache/plugins-portfolio.json / cache/market-cache.json（运行时数据）
  test/{run-all.mjs, grade.test.mjs, skills.test.mjs, agents.test.mjs, plugins.test.mjs, taxonomy.test.mjs, verify-host.mjs, verify-client.mjs}
  scripts/
```

- `lib/skills/**`、`lib/agents/**` 由 core 从两个源插件移植；**只改 import 路径与 grade 接线，不改评分口径**。
- 两个 surface 沿用各自原有的数据形状（SkillReport / AgentSubjectReport、Portfolio），字段名不变；
  唯一变化是 §1 的 grade 三字段（`grade` 变 18 档 code，新增 `letter`/`tier`/`rank`）。

## 3. 共享模块

```js
// lib/usage.js —— 一次扫盘，产出两套 surface 都能用的 digest（并集）
export async function collectUsage({ sessionsDir, windowDays = 30, now = Date.now() })
// -> { sessionsScanned, spanDays, available, skipped,
//      sessions: [{ id, cwd, preset, model, startedAt, injected: [absPath],
//                   delegatedLabels: [], skillLoads: [skillName],
//                   toolErrors, corrections, asks, turnFailed }],
//      bySkill: { [name]: { count, lastUsedAt } },
//      signalsBySkill: { [name]: {...} },  promptsBySkill: { [name]: [...] },
//      signalsByPath: { [absPath]: {...} }, byPreset: { [preset]: {...} } }
import { gradeFor, gradeCode, compareGrades, GRADE_CODES, GRADE_LETTERS } from './grade.js';
```

`lib/taxonomy.js`（skills/agents 四轴分类，v0.2）、`lib/plugins/taxonomy.js`（plugins 四轴分类，v0.4）与 `lib/client-cache.js`（快照/效果，v0.2，v0.4 起三面共用）是共享模块；`lib/util.js` / `similarity.js` / `frontmatter.js` 直接复用 skills-360 版本（agents 需要的
`parseSkillMarkdown`、`overlapTokens`、`jaccard` 已覆盖）；如需补 helpers 只允许新增导出。

## 4. Surface 宿主契约（host 实现）

```js
// lib/host-skills.js / lib/host-agents.js
export function createSkillsSurface({ ctx, config, paths }) // -> SkillsSurface
export function createAgentsSurface({ ctx, config, paths }) // -> AgentsSurface

// Surface: {
//   id: 'skills' | 'agents',
//   routePrefix: '/api/dsh-360/skills' | '/api/dsh-360/agents',
//   routes: [{ kind:'prefix', path, handler }],
//   scan({ windowDays, refresh, cwd, kind }),      // -> Portfolio
//   detail({ name } | { id }),                      // -> report + raw
//   apply(...), applyAll(...), undo(...), backups(), exportReport(...), evolve(...),
//   invalidate()
// }
```

`paths`（host 统一构造）：`{ home, dataDir, backupDir: <data>/backups/<surface>, reportDir: <data>/reports, statePath: <data>/state.json }`。

`index.js`：

- `export const inject = ['skills', 'tools', 'webServer']`；`apply(ctx, config = {})`。
- 配置：`{ windowDays=30, catalogDescriptionMaxLength=500, backupsKeep=20, evolution=true, roots=[], maxDepth=6 }`（手写校验，无 schema）。
- 注册全部路由（两个 prefix）；`GET /api/dsh-360/health` 返回 `{ surfaces: ['skills','agents'], version }`。
- 注册 4 个统一工具（§5）。
- DSH_HOME = `process.env.DSH_HOME || ~/.dsh`；数据根 `<DSH_HOME>/dsh-360/`。

## 5. 工具契约

| 工具 | 参数 | 说明 |
|---|---|---|
| `dsh360_scan` | `{ surface?: 'skills'\|'agents'\|'both'=both, windowDays?, refresh?, cwd?, detail?: 'summary'\|'full', kind? }` | 返回 `{ surfaces: { skills?: Payload, agents?: Payload } }`，每个 Payload 为该 surface 的 totals + subjects（summary 精简：role/kind/scope/state + summary，不含 tags/明细）+ quickWins；conflicts/overlaps 的**计数**在 totals，明细只在 detail="full" 与报告中 |
| `dsh360_report` | `{ surface=both, names?, ids?, detail?, save? }` | 中文 Markdown；两 surface 分节；save=true 落 `<data>/reports/dsh-360-<stamp>.md` |
| `dsh360_optimize` | `{ surface: 'skills'\|'agents', names?, ids?, actionIds?, safeOnly=true, dryRun=true }` | dryRun 默认 true；写盘前备份 |
| `dsh360_evolve` | `{ surface, names?, ids?, name?, id?, lesson?: {trigger,rule,evidence?}, dryRun=true }` | dryRun 返回待闭环提案（≤10/面） |

工具描述必须写清「何时用」，并说明 `surface` 语义（skills=技能目录；agents=说明书/子代理定义/预设）。

## 6. Client 契约

- 侧栏 `sidebar.panellist`：id `dsh-360`，order 41，label「360 体检」；主区 `main` key `dsh-360`。
- 单面板，顶部双 tab：`技能` / `Agents`，各自保留原面板能力（列表/筛选/详情/优化/撤销/导出/进化编辑器），
  API 前缀改为 `/api/dsh-360/skills/*` 与 `/api/dsh-360/agents/*`。
- 等级展示用 `score.grade`（18 档 code）；筛选按 `score.letter`（S/A/B/C/D/E）；颜色：S 金、A 绿、B 蓝、C 琥珀、D 橙、E 红。
- CSS 保留两套前缀（`s360-`/`a360-`）但合并在一个 `<style data-plugin="dsh-360">`；locale NS `dsh-360`。
- 加载中 / 错误 / 空 / 部分失败（一个 surface 挂了另一个仍可用）都要有状态。

## 7. 仓库登记（packaging）

- `package.json`：name `dsh-360`、version `0.2.0`、`dsh.bundle.patch`、`dsh.client`（platform web、immediately、三个 client 依赖）、`files` 覆盖 index.js/client.js/lib 等。
- `cordis.patch.yml`：`insert: [{ id: dsh-360, name: 'dsh-360', config: {...} }]`。
- `README.md`：两个 surface 的能力、18 档等级表、安装、工具/路由、写入边界、局限。
- `RUBRIC.md`：合并两套 rubric（skills 六维 / agents 六维）+ §1 等级表 + verdict 规则。
- `index.json`（仓库根）：新增 `dsh-360` 条目（title/description 中英、icon、author/homepage/repository、category `context-engineering`、keywords、labels `experimental`、`versions[0]` 的 git source commit 在提交后回填）。
- 仓库根 `README.md` 插件表新增一行。
- git：分支 `feat/dsh-360`，提交；push 前把 index.json 的 commit 填成真实提交哈希（用户已授权 push）。

## 8. 验收

```bash
cd /Users/fuzhuo/Documents/deepseek-harness/dsh-plugins/plugins/dsh-360
node test/run-all.mjs     # grade + skills core + agents core + host verify + client verify
node --check index.js && node --check client.js
```

真实环境（装进 desktop profile 后）：

```bash
# 侧栏「360 体检」；两个 tab 各自出数
# 工具：dsh360_scan / dsh360_report / dsh360_optimize / dsh360_evolve
```

## 9. v0.2 增量（分类标签 / 秒开 / 效果）

v0.2 不破坏 v1 契约，只增字段与路由参数。

### 9.1 分类（`lib/taxonomy.js` 单一来源）

每个 skill report / agent subject 增加：

```js
classification: {
  role:  { id, label, confidence, evidence },   // 10 个职责 id，见 TAXONOMY-SPEC.md
  layer: { id, label, confidence, evidence },   // skills only：meta | task
  kind:  { id, label },                         // skills: layered|scripted|routing|prose；agents: instruction|agent|preset
  scope: { id, label },                         // bundled|global|project|skill|profile|custom
  state: [{ id, label }],                       // active|idle|unobserved|pending|overlap|critical|stale-ref|conflict
  summary: string,                              // ≤60 字人话
  tags: string[]                                // axis:value，稳定 id
}
```

portfolio 增加 `taxonomy: { version, axes[] }`、`totals.byRole/byLayer/byKind/byScope`、`trend: { generatedAt, previousGeneratedAt, avgDelta, itemsChanged }`。
`tags` 与 `classification` 同源；client 不得自行推断标签。

### 9.2 列表视图 `GET /scan?view=list` / 快照 `GET /scan?quick=1`

返回最近一次扫描的**列表快照**（`stale: true`、`cachedAt`），不含 body/findings/suggestions/metrics/dimensions（冲突/重叠最多各 60 条）；详情仍走 `/skill` 或 `/subject`。
没有快照时返回 404 `not-found`。这是面板首屏路径：先画快照，再请求 `?view=list` 的新鲜列表并替换。
`view=list` 与快照同形（allow-list，不含 body/findings/suggestions/metrics），但 `stale` 不置位；详情仍走 `/skill` 或 `/subject`。
不带这两个参数的 `/scan` 保持 v1 的全量 portfolio，供工具与兼容调用方使用。

### 9.3 apply / apply-all / optimize(dryRun=false)

响应增加：

```js
effect: {
  surface, at, items,
  scoreBefore, scoreAfter, delta,
  tokensBefore, tokensAfter, tokensSaved,   // 可为负：抽取引用后常驻 token 略增时如实显示
  gradeUps, verdictChanges,
  targets: [{ key, before, after, delta, gradeBefore, gradeAfter }]
}
```

效应同时落到 `<data>/cache/<surface>-last-apply.json`；下一次 `/scan` 在 portfolio 上带 `lastApply`，撤销后清空。
快照写在 `<data>/cache/<surface>-portfolio.json`，只含列表字段（allow-list，见 `lib/client-cache.js`）。

### 9.4 Client

- 挂载只请求当前 tab 的 surface；另一面在首次切换时请求。
- 每个 surface 先 `?quick=1` 画快照（带「更新于 X / 正在刷新」），随后全量替换；404 时直接全量。
- 分类筛选按轴分组（职责/类型/范围/等级），标签文案取自 `taxonomy`，不得写死。
- 效果卡展示 `effect` 或 `lastApply`：分数 before→after、delta、token 变化（负值显示为「增加」）、可撤销。

### 9.5 性能

`lib/usage.js` 的 `collectUsage` 进程内单飞 + 30s TTL（两 surface 共用一次解析）；冲突检测预计算，见 README「性能」。

## 10. v0.4 增量（`plugins` 只读体检面）

v0.4 不破坏 v1/v0.2 契约：新增第三个 surface `plugins`，增加配置键、路由前缀、工具 enum 值与数据文件。**plugins 全程只读**：不写 profile、不写插件目录、不安装/卸载/停用，不执行插件代码，没有 apply/apply-undo 类路由与工具入口。

### 10.1 文件与模块

| 路径 | 职责 |
|---|---|
| `lib/plugins/collect.js` | profile 解析（`package.json` + `cordis.patch.yml` + bundle patch）、`parsePatch`、排除核心 bundle、有界静态源码扫描、工具名提取、`assignTools`、`toolTokenCost` |
| `lib/plugins/market.js` | 读取 `plugin-market` 索引、投影条目、24h 缓存（`.cache/market-cache.json`）、失败回退 stale、semver 比较、`findAlternatives` 相似度/采用度、`marketInfoFor` 更新与取代判定 |
| `lib/plugins/score.js` | 纯函数六维评分、N/A 与总分归一、置信度、findings/suggestions、verdict |
| `lib/plugins/analyze.js` | 组装每个插件的 report 与 portfolio（totals/overlaps/quickWins/issues/trend）；`summarizePortfolio` |
| `lib/plugins/report.js` | 中文 Markdown 报告（8 节） |
| `lib/plugins/taxonomy.js` | 插件四轴分类与 `taxonomyCatalog` 取值 |
| `lib/host-plugins.js` | 插件面宿主：profile 解析、60s 缓存、快照/state 持久化、只读路由、导出、报告筛选 |
| `test/plugins.test.mjs` | 插件面单测（发现/静态扫描/评分/市场/分类/路由/只读契约） |

### 10.2 配置（`index.js` 的 `normalizeConfig`）

在 v1 原有键（`windowDays=30`、`catalogDescriptionMaxLength=500`、`backupsKeep=20`、`evolution=true`、`roots=[]`、`maxDepth=6`、`warmup=true`）之上新增：

| 键 | 类型/范围 | 默认 | 说明 |
|---|---|---|---|
| `profileDir` | string \| null | `null` | 指定 profile 目录；空则解析顺序：`DSH_PROFILE_DIR` 环境变量 → `DSH_PROFILE`（`<home>/profiles/<name>`）→ `<home>/profiles/desktop` |
| `scanSource` | boolean | `true` | 是否对插件包做静态源码扫描（false 时只用 manifest/patch） |
| `marketIndexes` | string[] | `[]` | 覆盖从 profile patch 解析出的 `plugin-market.indexes`；空数组表示用 profile 配置 |
| `marketTtlMs` | 正整数 ≤ 30 天 | `86400000`（24h） | 市场索引缓存 TTL |
| `marketTimeoutMs` | 正整数 ≤ 60000 | `8000` | 单个索引拉取超时 ms |
| `windowDays` | 1–3650 | `30` | 会话使用证据窗口（三面共用） |

宿主另从 `process.env.DSH_INSTALL_DIR` 推导 app `node_modules`（补全官方/内置插件依赖解析），不配置时不影响 profile 内安装的插件。

### 10.3 路由契约

```
前缀 /api/dsh-360/plugins   （只读，无 apply / apply-all / undo / backups / evolve）
GET  /scan?quick=1           读上次列表快照（stale: true, cachedAt）；没有快照 404 not-found
GET  /scan?refresh=1         跳过 60s 进程内缓存强制重扫
GET  /scan?windowDays=N      会话窗口 1–3650（默认 config.windowDays）；非法 → 400 invalid-argument
GET  /scan?view=list         返回 toSnapshot(portfolio) 精简列表（无 findings/suggestions/完整 metrics）
GET  /scan                   以上参数都不带 → 完整 portfolio（与 dsh360_scan detail="full" 同形）
GET  /plugin?name=<pkg>      单个插件完整 report；缺 name → 400；未安装/未知 → 404
POST /export                 生成 Markdown 写入 <DSH_HOME>/dsh-360/reports/plugins-360-<stamp>.md
                             返回 { ok: true, data: { path, markdown } }
```

- `<stamp>` 为本地时间 `YYYYMMDD-HHmmss`，由原始秒级时间戳/系统时间生成（与 skills/agents 的 `dsh-360-<stamp>.md` 区分）。
- 未知子路由 → 404 `not-found`（如 `GET /backups`、`POST /apply` 均 404）；PUT/PATCH/DELETE → 405，`allow: GET, HEAD, POST`。
- 请求体：`POST /export` 允许空 body 或 JSON 对象（上限 256KB）；非对象/JSON 解析失败 → 400；超限 → 413。`body.portfolio` 可传已有 portfolio 跳过重扫（不传则用当前缓存/新扫结果）。
- **鉴权顺序**与其他面一致：缺 `connection` 服务 → 503 `unavailable`；`connection.requestRejection({headers})` 返回状态（通常 401）→ 该状态 `unauthorized`；之后才做路由匹配与参数校验。
- 错误码：`invalid-argument`（400/405/413）、`not-found`（404，含无 profile、未知插件、无快照）、`unavailable`（503）、`unauthorized`（401）、`aborted`（499）、`internal`（500）。
- 响应统一 HTTP JSON envelope：成功 `{ ok: true, data }`，失败 `{ ok: false, error: { message, code } }`；`GET /scan` 的 `data` 即完整 portfolio 或 snapshot。

健康检查：`GET /api/dsh-360/health` 返回 `{ ok: true, data: { version: '0.4.0', surfaces: ['skills','agents','plugins'] } }`。

### 10.4 tools enum 与默认值

- `dsh360_scan` / `dsh360_report` 的 `surface` enum：`['skills','agents','plugins','both','all']`。
  - 默认值仍为 `'both'`；`'both'` **仍只 = skills + agents**（向后兼容）；`'all'` = skills + agents + plugins；`'plugins'` 单独跑插件面。
  - 非法值 → 400 `invalid-argument`。
  - `dsh360_scan` 对 plugins 面忽略 `cwd`/`kind`（插件面只按 profile 扫描）；`windowDays`、`refresh`、`detail` 生效。
  - `dsh360_report` 的 `names` 在 plugins 面按**包名**筛选，返回子集报告（未知包名 → 404 `not-found`）；`save=true` 仍写合并报告 `dsh-360-<stamp>.md`。
- `dsh360_optimize` / `dsh360_evolve` 的 `surface` **只接受** `'skills' | 'agents'`（必填），传 `plugins` → 400 `invalid-argument`（插件面只读）。
- 插件面工具结果：`dsh360_scan` summary 走 `summarizePortfolio`（surface、totals、market、top 12），detail="full" 返回完整 portfolio。

### 10.5 Portfolio / report 数据形状（plugins）

```js
{
  surface: 'plugins',
  generatedAt, rubricVersion: '1.0', windowDays, sessionsScanned, usageAvailable,
  runtimeToolsAvailable, runtimeToolsCount, runtimeToolsSource, unassignedTools: [name],
  profileDir, roots: [profileDir], warnings: [...],
  taxonomy: { version: 1, axes: [{ id, label, values: [{ id, label, description }] }] }, // role/kind/scope/state
  market: { available, fetchedAt, sources: [{ url, ok, cached, stale?, fetchedAt, count, error? }] },
  totals: {
    plugins, enabled, disabled, avgScore,
    grades: { S, A, B, C, D, E }, gradeCodes: { 'A+': n },
    residentTokens, tokenBreakdown: { tools, guidance, preset, skills },
    heavy, idle, byRole, byKind, byScope, marketAvailable
  },
  previous: { generatedAt, avgScore } | null,
  deltaAvg, trend: { generatedAt, previousGeneratedAt, avgDelta, itemsChanged },
  subjects: [PluginReport],
  overlaps: [{ a, b, score, sharedTerms }],   // 仅 ≥0.4，最多 40 条
  quickWins: [{ id, name, actionId, title, gain }], // 最多 8 条
  issues: { secrets: [...], superseded: [...], updates: [...], errors: [...] }
}
```

`PluginReport` 关键字段：

```js
{
  id, name, kind: 'plugin', title, scope/source, version, enabled, official, license, author,
  keywords, description, path/dir, mtime, coverage: 'full' | 'partial', error,
  rows: [{ id, name, disabled }], presetIds: [],
  metrics: { enabled, toolCount, toolNames, toolTokens, toolTokensEstimated, guidanceTokens,
             presetTokens, promptTokens, skillCount, skillTokens, contextTokens,
             hostIntervals, clientIntervals, timeouts, watchers, childProcesses, networkCalls,
             servers, routes, dependencies, heavyDeps, codeBytes, clientBytes, totalBytes,
             backupFiles, evalCalls, secrets, promptHints, presetPromptChars, presetRows, rows,
             hasClient, hasHostCode, onlyClientCode, hasTests, hasReadme, truncated,
             exposureDays, source, installKind },
  usage: { observable, sufficient, kinds, calls, toolCalls, presetSessions, skillCalls, errors,
           lastUsedAt, sessionsScanned, spanDays, windowDays, available },
  market: { matched, available, expected, entry, latestVersion, latestTimestamp,
            updateAvailable, ahead, supersededBy, supersededMinVersion, category, source,
            downloads, stars, description, alternatives: [{ name, title, description, category,
            latestVersion, similarity, sharedKeywords, downloads, stars, outranksByAdoption,
            bestSimilarity, source }] },
  overlaps: [{ id, name, score, sharedTerms }],
  score: { total, grade, letter, tier, rank, confidence, delta,
           dimensions: [{ id, label, score, max, applicable, detail?, items: [{
             id, label, score, max, applicable, detail, evidence?
           }] }] },
  verdict: { code: 'remove'|'replace'|'update'|'trim'|'watch'|'keep', label, reason },
  findings: [{ id: 'plugin.<item>', dimension, severity, title, detail, evidence, suggestion, actionIds: [] }],
  suggestions: [{ id: 'suggest.<item>', kind: 'manual', title, detail, deduction, findingId }],
  summary: string,
  classification: { role: { id, label, confidence, evidence }, kind: { id, label },
                    scope: { id, label }, state: [{ id, label }], summary, tags: [axis:value] }
}
```

无 apply/undo/backups/evolve 字段与路由；`lastApply` 永不出现。

### 10.6 快照与持久化

- 列表快照：`<DSH_HOME>/dsh-360/cache/plugins-portfolio.json`，由 `lib/client-cache.js` 的 `toSnapshot` 裁剪（allow-list：subjects 只留列表/摘要字段，metrics 只留白名单，market 去掉 entry/候选详情，overlaps 最多 60，quickWins 最多 20）；仅默认 `windowDays === config.windowDays` 的扫描写快照。
- `GET /scan?quick=1` / `view=list` 读同一结构；`stale: true` + `cachedAt` 只在读旧快照路径添加。
- `state.plugins.json`：`{ generatedAt, avgScore, rubricVersion, totals }`，用于下次扫描的 `deltaAvg/trend`；不存任何可执行配置。
- 市场缓存：`<DSH_HOME>/dsh-360/cache/market-cache.json`，`{ version: 1, sources: { [url]: { fetchedAt, title, plugins: [...] } } }`；TTL 内直接用缓存，过期后拉取失败回退 stale 并在 `market.sources` 标记 `stale: true`。
- 报告导出：`<DSH_HOME>/dsh-360/reports/plugins-360-<stamp>.md`（`POST /export` 与 `dsh360_report` 中 plugins 小节不同文件：合并报告仍为 `dsh-360-<stamp>.md`）。

### 10.7 只读保证与测试覆盖

- 发现/扫描只读 `profileDir` 与插件目录（`readFile`/`stat`/`readdir`/`realpath`），静态扫描有上限；不执行插件代码、不加载插件模块。
- 唯一写入：`state.plugins.json`、`cache/plugins-portfolio.json`、`cache/market-cache.json`、`reports/plugins-360-*.md`（均为 dsh-360 自己的数据目录）。
- 路由白名单仅 `GET /scan`、`GET /plugin`、`POST /export`；其它路径/方法返回 404/405。
- `test/plugins.test.mjs` 覆盖：`parsePatch`、核心 bundle 排除、静态扫描上限/跳过目录/工具名提取、`assignTools`、评分各维度与 N/A/归一/置信度/verdict、市场缓存与离线回退、`findAlternatives` 相似度与采用度阈值、四轴分类、路由只读契约（无 apply/undo 等）。
- `node --test test/plugins.test.mjs` 可单独运行；`node test/run-all.mjs` 统一跑全部面。
