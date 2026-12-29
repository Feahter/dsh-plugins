# dsh-plugins

[![License: MIT](https://img.shields.io/badge/license-MIT-2f9e44.svg)](./LICENSE)
[![DeepSeek Harness](https://img.shields.io/badge/DSH-0.2.3--alpha.1%2B-4c6ef5.svg)](https://github.com/deepseek-ai/deepseek-harness)
[![Plugins](https://img.shields.io/badge/plugins-15-7048e8.svg)](#插件目录)
[![Topic](https://img.shields.io/badge/topic-dsh--plugin-1c7ed6.svg)](https://github.com/topics/dsh-plugin)

[English](README.md) · **简体中文**

**dsh-plugins 是一个 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（简称 DSH）的开源插件合集，收录十五个插件，并自带一份可自托管、机器可读的插件市场索引。** DSH 是 DeepSeek AI 开源、以「一切皆插件」的 [Cordis](https://github.com/cordiverse/cordis) 架构搭建的 agent 运行框架。

十五个插件覆盖：实时语音输入与语音播报、GitHub 项目管理、会话归档与 PDCA 自我改进、技能与说明书体检、脑图创意画布、本机上下文资源库、外置任务账本、版本更新检查、搜索中心（文本搜索、网页抓取、文搜图与以图搜图）、长篇小说流水线、按会话路由的语音控制。每个插件都是标准 DSH bundle：一个 Host 半边、一个可选的 Web client 半边，以及把它们接入应用的 `cordis.patch.yml`。

- **一个索引地址，无需构建。** 在 DSH 插件市场里添加下面的索引，十五个插件都能装。
- **本地优先。** 识别、扫描、评分、账本都在本机完成；少数必须外发的功能全部列在「隐私与数据」一节。
- **MIT 许可。** 十五个插件与索引格式都在这个仓库里。

**文档站：** <https://feahter.github.io/dsh-plugins/> —— 同一份目录的静态落地页，每个插件一个锚点（`#novel-forge`、`#voice-companion` 等），带安装代码与常见问答。页面的插件清单、锚点与版本号由 `docs/verify-readme.mjs` 对照 `index.json` 校验，不会出现市场里没有的插件。

## 目录

- [安装](#安装)
- [插件目录](#插件目录)
- [插件详解](#插件详解)
- [我该装哪个？](#我该装哪个)
- [隐私与数据](#隐私与数据)
- [兼容性](#兼容性)
- [常见问题](#常见问题)
- [插件索引](#插件索引)
- [仓库结构](#仓库结构)
- [参与贡献](#参与贡献)
- [许可证](#许可证)

## 安装

### 从插件市场安装（推荐）

1. 打开 DSH Web UI，进入 **插件 → 发现**（或 **设置 → 插件 → 发现**）。
2. 添加索引地址：

   ```
   https://raw.githubusercontent.com/Feahter/dsh-plugins/main/index.json
   ```

3. 按市场标题搜索（例如「脑图创意画布」「任务账本」）并安装。

索引为每个已发布版本钉死了具体 commit，所以你装到的代码就是当初发布的代码，而不是 `main` 之后偶然变成的样子。

### 从命令行安装

手动安装使用与索引相同的 commit：

```bash
dsh plugin install "git+https://github.com/Feahter/dsh-plugins.git#<commit>&path:/plugins/realtime-voice"
dsh plugin install "git+https://github.com/Feahter/dsh-plugins.git#<commit>&path:/plugins/voice-companion"
dsh plugin install "git+https://github.com/Feahter/dsh-plugins.git#<commit>&path:/plugins/github-manager"
dsh plugin install "git+https://github.com/Feahter/dsh-plugins.git#<commit>&path:/plugins/archive-rsi"
dsh plugin install "git+https://github.com/Feahter/dsh-plugins.git#<commit>&path:/plugins/dsh-360"
dsh plugin install "git+https://github.com/Feahter/dsh-plugins.git#<commit>&path:/plugins/mind-canvas"
dsh plugin install "git+https://github.com/Feahter/dsh-plugins.git#<commit>&path:/plugins/context-lib"
dsh plugin install "git+https://github.com/Feahter/dsh-plugins.git#<commit>&path:/plugins/task-ledger"
dsh plugin install "git+https://github.com/Feahter/dsh-plugins.git#<commit>&path:/plugins/update-check"
dsh plugin install "git+https://github.com/Feahter/dsh-plugins.git#<commit>&path:/plugins/novel-forge"
dsh plugin install "git+https://github.com/Feahter/dsh-plugins.git#<commit>&path:/plugins/search-center"
```

把 `<commit>` 换成 [`index.json`](./index.json) 中该版本记录的 commit。本地开发时，让插件管理器指向你本地 checkout 的 `plugins/<名称>` 目录即可。

### 环境要求一览

- DSH **`>=0.2.3-alpha.1`**——这是 `search-center` 的最低版本（它依赖宿主 `ctx.deepseekAuth` 服务，该服务自 0.2.3-alpha.1 起提供）；其余插件接受 `>=0.2.1-rc.4`，其中 `sidebar-entries` 要求 `>=0.4.0-alpha.1`。十五个插件都接受 DSH `<0.5.0-0`（以各包 `engines.dsh` 为准；开发者预览期，版本之间可能有破坏性变更）。
- Node **22.15** 或更新版本——十五个包都声明了这个下限；`archive-rsi` 与 `dsh-360` 靠它解码拼接的 zstd 会话日志。
- macOS 用于 `context-lib` 的文档预览（`textutil`、`qlmanage`）、`browser-takeover` 的 Native Messaging 宿主，以及 `update-check` 的可选源码构建；其余功能跨平台。
- 实验性的 **Voice input** bundle、一个麦克风，以及 Host 端的 TTS 服务，用于两个语音插件。
- 已配置模型，用于 `novel-forge` 与 `mind-canvas` 的 **AI 分支**。
- `gh auth login` 或 `GH_TOKEN` / `GITHUB_TOKEN`，用于 `github-manager`。
- DeepSeek 账号登录或 DeepSeek API Key，用于 `search-center`；默认配置下它使用与内置网页搜索相同的宿主 DeepSeek 认证。

## 插件目录

十五个插件，按用途分组；其中十三个在维护。括号里是 DSH 发现页显示的市场标题。

| 插件 | 分类 | 作用 |
| --- | --- | --- |
| [实时语音输入](./plugins/realtime-voice) | 语音 | 连续的离线听写：说话，每句话整理后写进输入框。可选听写翻译。 |
| [语音看板娘](./plugins/voice-companion) | 语音 | 流式连续通话 + 打断、输入框听写、全局热键派活、固定口令与双 Esc 叫停，配一个会随音量与任务状态变化的深海领航员形象（支持自定义单图或三视图）。 |
| [语音控制](./plugins/voice-control) | 语音 | 按住一个键说话，话被送进「该去的那个 Session」，回复用语音播回。路由是一个 17 个单测覆盖的纯函数：没把握就问，不猜。 |
| [GitHub 项目管理](./plugins/github-manager) | 开发者工具 | 侧栏 GitHub 面板加 `github_*` agent 工具：仓库、分支、issue、PR、评论。复用你已有的 `gh` 登录。 |
| [接管浏览器](./plugins/browser-takeover) | 开发者工具 | 让 agent 直接操作你已登录的 Chrome：四个 `browser_*` 工具、后台无焦点、任务结束自动收尾，控制权胶囊只有你能解锁。 |
| [归档会话与 PDCA 炼金](./plugins/archive-rsi) | 上下文工程 | 整理 DSH 会话历史（标签、笔记、搜索、回收站），并用 PDCA 循环从中挖出可度量的上下文修复。 |
| [dsh-360](./plugins/dsh-360) | 上下文工程 | 一个面板三面体检：技能目录、一切被注入上下文的内容（`AGENTS.md`、子代理定义、agent 预设），以及已安装插件（只读）。 |
| [脑图创意画布](./plugins/mind-canvas) | 创意 | 侧栏里的无限画布脑图：`Tab` 长出分支、一键整理成树、AI 扩写节点、导入本机脑图文件、导出 Markdown/OPML/FreeMind/JSON/PNG。 |
| [上下文资源库](./plugins/context-lib) | 上下文工程 | 把本机已有的文档、代码、图片、会话日志索引成一个可检索的库，配九个 `context_lib_*` 工具。 |
| [任务账本](./plugins/task-ledger) | 上下文工程 | 把目标、决策、证据从对话里搬到外置账本，任务跨会话、跨模型都能接着做。 |
| [QQ 邮箱管家](./plugins/qqmail) | 效率 | 把未读邮件分成「要处理 / 订阅噪音 / 验证码」三类并给出每日摘要；归档与标已读必须显式确认，永不删信、永不发信。 |
| [搜索中心](./plugins/search-center) | 上网与搜索 | 一次安装接好官方搜索栈：`web_search` / `web_fetch` 默认走 DeepSeek Search API 与免费本地 HTTP；`web_image_search` 补上文搜图与以图搜图（支持 URL、工作区内的本地文件与 data URL）；`web_search_status` 只读诊断提供方认证就绪度与图片搜索凭据，不联网、不耗额度。 |
| [版本更新检查](./plugins/update-check) | 开发者工具 | 读取已装版本与更新源，把升级交给应用内更新器；也可在本机源码编译指定 dsh-v* 版本，实时展示下载、依赖与打包进度，确认后打开 DMG 由你拖拽安装。 |
| [侧边栏入口设置](./plugins/sidebar-entries) | 开发者工具 | 给左侧入口列表加一行「入口设置」：调整顺序、隐藏不常用入口，刷新与重启都保留。 |
| [墨炉 · 小说炼炉](./plugins/novel-forge) | 创意 | 从设定到成书：世界观、人物、大纲、节拍、正文、连贯性审校、修订、导出 Markdown/EPUB。 |

`plugins/voice-control` 已退役：它的热键并入了**语音看板娘**，两者不要同时启用。

## 插件详解

### [实时语音输入](./plugins/realtime-voice)

给输入框的连续听写。点一下麦克风，开始说话，每停顿一句就整理成文字写进输入框。识别在本机 CPU 上跑 SenseVoiceSmall（ONNX，int8），音频不出设备。

- **离线断句整理。** 去掉语气词、合并重复词、跟随自我更正（「不对，我是说……」）、规范化标点与大小写。不消耗模型 token。
- **成对润色。** 相邻两句一起修，避免因为停顿位置不对或只改了一半，把半成品句子写进去。
- **可选听写翻译。** `translate` 模式下，说出中文、写入英文（或其他目标语言）。翻译不可用时回退到原文并明确提示。
- **可复用的服务。** 暴露 `ctx.get('voiceInput')`，含 `attach/start/stop/toggle/settings`，其他输入面可以复用这套音频栈。
- **只留一个麦克风。** 在 `conversation.input.activity` 以 `priority: -1` 注册，替换内置听写按钮而不是与它并列。

*要求：* DSH ≥ 0.2.1-rc.4 且启用实验性的 **Voice input** bundle（它提供本地 SenseVoice 识别器与 `speech` Host Remote），以及一个麦克风。只有翻译模式会把该句文本发往你的翻译服务。

### [语音看板娘](./plugins/voice-companion)

一个面板覆盖整套语音面：**流式通话**（模型边写、宿主边切句、首句 0.4–1.1 秒开口；一开口就同时停播、中止模型请求与在飞 TTS）、带上下文同音纠错的**输入框听写**、以及全局按住说话热键（`Ctrl+Shift+Space`）。

- **不看屏幕也能用。** 「停 / 再说一遍 / 挂断」固定口令不调模型即时生效；1 秒内连按两次 Esc 叫停语音并取消运行中的语音派发任务。
- **会看状态的桌面伙伴。** 默认形象是 DeepSeek 鲸鱼娘「深海领航员」（三视图裁切、离线内嵌），倾听/说话光晕随音量起伏，后台跑活、完成落地、报错各有反馈；也可切回自研 3D 科幻核心、胖鲸鱼、看板娘，或上传单图 / 三视图自定义形象（正面、侧面、背面切换）。
- **外观、声音都能调。** 看板娘可按 60%–160% 比例缩放，按钮主色、圆角与尺寸可自定义；三槽音色 + 最多 24 套自定义音色（一键切换，可调语速与音高），设置全存本地。
- **本机优先，任务看得见。** SenseVoice 在本机识别，听写按最近几轮对话纠正同音字；每次语音派活都画成「听到 → 派活 → 工具调用 → 交付」节点链，完成主动播报；派活默认保留会话原权限，需要更大权限时由宿主自己的权限确认流程请你批准；任务结果持久化到 `~/.dsh/voice-companion/memory.json`，可按时间或关键词读回，并把最近结果带进人格上下文。
- **吞并了两个旧插件。** `dsh-realtime-voice-feahter` 的听写半边与 `dsh-voice-control-feahter` 的热键，现在都在这里。

*要求：* DSH ≥ 0.2.1-rc.4 且启用实验性的 **Voice input** bundle、一个麦克风，以及 Host 端供 `/speak` 使用的 TTS 服务；不要与 `voice-control` 同时启用（两者共用 `Ctrl+Shift+Space`）。路由：均在 `/api/voice-companion` 下：`GET /health`、`/characters`、`/events`、`/tasks`、`/context`、`/memory`；`POST /turn`、`/turn/stream`、`/speak`、`/dispatch`、`/transcribe`、`/plan`、`/send`、`/memory`、`/memory/feedback`。

### [GitHub 项目管理](./plugins/github-manager)

一个侧栏 GitHub 面板，加一族 `github_*` agent 工具：浏览仓库与分支、处理 issue、查看 PR、创建或关闭 issue、发评论——在 Web UI 里或对话里都行。

- **凭据留在 Host 端。** token 从你已有的 `gh auth login`（包括 macOS 钥匙串）或 `GH_TOKEN` / `GITHUB_TOKEN` 解析，永远不会到达浏览器。
- **对话与面板共用一套实现，** 从工具调用创建的 issue 会直接出现在面板里，不用刷新。

*要求：* DSH ≥ 0.2.1-rc.4、一个 GitHub 账号，以及 `gh auth login` 或带 `repo` 权限的 token。GitHub API 调用发往 github.com，除此之外不出本机。

### [归档会话与 PDCA 炼金](./plugins/archive-rsi)

在 Harness 自带的会话历史之上加了两层。

- **归档整理。** 一个 `session_archive` 工具（`action`：sync、list、read、update、autotag、delete）补上 Harness 缺的能力——在 `~/.dsh/sessions` 上打标签、写笔记、检索、移入回收站。Harness 自己的归档/置顶状态是只读镜像而不是分叉，原始会话文件永不被修改、移动或删除。
- **在语料上跑 PDCA。** `rsi`（`action`：plan、run、status）计算工具错误率、纠错率、「改了没验证」的缺口、上下文压力和工具目录成本，把异常值变成带 `sessionId + seq` 证据的发现；`rsi_apply`（`action`：act、adopt）产出并应用/回滚上下文补丁（prompt 教训、`AGENTS.md` 规则、技能候选项）。落不成可采纳补丁的观察只留在发现里，不再写成不可采纳的提案。
- **采纳之后要重估。** 补丁采纳后会在采纳点两侧的会话上重新度量；现在这一步由启动时的自动 run 自己完成（`autoEvaluate`），「观察 → 改上下文 → 再度量」这个闭环不再依赖有人记得去查。`scripts/rsi-heartbeat.mjs` 可用外部调度（macOS LaunchAgent / cron）跑 sync → 到期 PDCA → 提案 → 重估并写 `heartbeat.json`，`scripts/rsi-evals.mjs` 跑十项系统不变量检查；`exposeTools: false` 只保留面板与 lessons 注入。

*要求：* DSH ≥ 0.2.1-rc.4 与 Node ≥ 22.15（会话日志是拼接的 zstd 容器，通过 `node:zlib` 解码）。数据在 `~/.dsh/archive-rsi/`。全部计算都在本地，不调用任何 LLM。

### [dsh-360](./plugins/dsh-360)

一个插件、三面体检、一个三页签侧栏面板，共用一把 **18 档 S~E 评分尺**（S+/S/S−/A+/A/A−/…/E−）。

- **技能面。** 逐条评技能目录的按需加载链路：目录可选性、真实加载证据、触发唯一性、渐进披露、可执行性、边界、卫生、演化。
- **说明书面。** 评一切被注入的东西——指令文件（`AGENTS.md` / `CLAUDE.md`）、子代理定义、agent 预设：注入命中率、常驻 token 成本、分层、带验证命令的祈使规则、范围与跨文件冲突、卫生、演化。
- **插件面（v0.4，只读）。** 体检当前 profile 已安装的插件：是否启用、是否真被用到，工具 schema / 引导 / preset 前缀 / 随包技能目录占多少模型上下文，静态设备资源信号（`setInterval` / `fs.watch` / 子进程 / 依赖 / 代码体积 / 路由），以及市场更新、取代声明与更受采用的同类候选。只做静态扫描，不执行插件代码，也不改 profile；所有建议均需人工处理。
- **分类与元技能层。** 四轴分类（角色 / 类型 / 范围 / 状态），外加仅技能面适用的「元技能 vs 任务技能」切分。
- **快照优先的面板。** 上次扫描结果先上屏再重新校验；筛选收进一个图标；优化效果卡片说明改了什么，并提供真正的撤销。v0.2 扫描快约 3 倍；v0.4 的插件页签沿用同一套快照优先面板。

*要求：* DSH ≥ 0.2.1-rc.4 与 Node ≥ 22.15（会话日志证据从拼接 zstd 日志读取）。取代 `skills-360` + `agents-360`——不要同时启用。数据在 `~/.dsh/dsh-360/`。四个 `dsh360_*` 工具都带 `surface` 参数；scan/report 接受 `skills` / `agents` / `plugins` / `both` / `all`，optimize/evolve 仍仅限 `skills` / `agents`。插件面只读，技能/Agents 面的每次写入都有备份、可撤销。

### [脑图创意画布](./plugins/mind-canvas)

侧栏里一张无限画布脑图。写下一个念头回车出第一个节点，`Tab` 长出子节点并直接进入编辑，`⌘Z` 撤销，删除一个节点会连整棵子树一起删。

![脑图创意画布：DSH 侧栏中一张带主题的脑图，整洁的树状布局](./plugins/mind-canvas/docs/overview.webp)

- **整洁的树状布局。** 「整理」用 d3-hierarchy 的 tidy tree，兄弟节点永不重叠，向右或向下生长；任意节点可折叠子树。
- **主题。** 五套预设（paper / midnight / forest / sunset / indigo），外加 13 个色槽的自定义配色；「跟随应用」继承宿主的明暗令牌，14 组配色都过 WCAG 4.5:1。
- **导入与 AI 分支。** 「从灵感导入」把 Media desk 插件的条目导入为根节点；「本地文件」扫描常见目录（文档 / 桌面 / 下载 / iCloud Drive）并导入 JSON Canvas / FreeMind / OPML / XMind `.xmind`（content.json 或旧版 content.xml）/ iThoughts `.itmz`（普通 `.json` 不参与扫描），重复导入同一路径会更新原脑图并保留你改过的标题、主题和布局；「AI 分支」向宿主默认模型要 3–6 条具体子想法，没配模型时明确失败，而不是编内容。
- **导出。** Markdown 大纲、OPML（XMind / MindNode）、FreeMind `.mm`、JSON Canvas `.canvas`、原始 JSON、PNG。Markdown 只有一份实现，UI 导出与 `mind_canvas_read` 工具共用。
- **Agent 工具。** `mind_canvas_read`（大纲 + 统计）与 `mind_canvas_add`（按文本匹配给节点加分支）。

*要求：* DSH ≥ 0.2.1-rc.4。数据在 `~/.dsh/mind-canvas/state.json`，扫描目录列表在 `$DSH_HOME/mind-canvas/library.json`；Host 半边零运行时依赖。

### [上下文资源库](./plugins/context-lib)

把本机已有的东西——Markdown 笔记、代码、图片、PDF、Office 文件、会话日志——索引成一个可检索的库，并提供把它当上下文用的 agent 工具。

- **来源就是目录。** 扫描有深度上限与扩展名白名单，按大小与 mtime 登记，重扫是增量的；只描述被链接的文件，从不移动或删除它。
- **给人用的面板。** 搜索、类型/归类/标签筛选、可编辑的详情视图、笔记、回收站与恢复，四种视图（列表、卡片、表格、画廊）。
- **本地预览，不堆解析器。** `textutil` 转换 doc/docx/rtf/odt，`qlmanage` 渲染 pdf/xlsx/ppt 缩略图（按文件 + 大小 + mtime 缓存），HTML 剥成纯文本。

*要求：* DSH ≥ 0.2.1-rc.4；`textutil` / `qlmanage` 预览需要 macOS。数据在 `~/.dsh/context-lib/`（`index.json`、`notes/`、`blobs/`、`cache/thumbs/`）。工具：`context_lib_search`、`read`、`put`、`update`、`delete`、`scan`、`stats`、`sources`、`pack`；每轮会注入一段简短的资源库提要。

### [任务账本](./plugins/task-ledger)

比会话活得更久的状态。目标、决策、证据与下一步被写进外置账本（`~/.dsh/task-ledger/`）而不是对话记录，所以任务在关掉每个对话、换模型、换 agent 之后依然存在：把 `task_id` 交回来，它就接着做。

- **五个工具。** `task_list`、`task_open`、`task_resume`（取单写者租约并返回 `run_id`）、`task_checkpoint`（证据、断言、决策、下一步、乐观锁 `expected_version`）、`task_close`。
- **证据门。** 每次运行都以 `task_close` 收尾；门没过时 `done` 会降级成 `blocked`，除非把覆盖写成一条决策。
- **面板直接读账本，** 而不是维护第二份拷贝。

*要求：* DSH ≥ 0.2.1-rc.4。账本写入失败会在运行报告里说明，绝不静默吞掉。

### [QQ 邮箱管家](./plugins/qqmail)

把一个没人打理的收件箱变成一页摘要。六个工具包住内置的 IMAP 引擎：`qqmail_status`、`qqmail_list`、`qqmail_read`、`qqmail_triage`、`qqmail_digest`、`qqmail_apply`。

- **先分级，再决定看不看。** 时间窗内的未读被拆成「要处理 / 订阅噪音 / 验证码」，并统计最吵的发件人——两千封未读因此变成「这四封需要你」。
- **默认只读。** 只有 `qqmail_apply` 会改邮箱状态，且必须传 `confirm: true`：标已读，或复制到归档文件夹。不删信、不发信。
- **一份固定的日报。** `qqmail_digest` 写到 `~/.dsh/qqmail/digests/YYYY-MM-DD-HHmm.md`；围绕它的触发、门禁与判读口径写在 `plugins/qqmail/docs/WORKFLOW.md`。
- **授权码留在本机。** 引擎从 `~/.dsh/qqmail/credentials.json` 读取 QQ 邮箱授权码，模型只看得到打码后的地址。

*要求：* DSH ≥ 0.2.1-rc.4，且 `PATH` 里有 `python3`（只用标准库）。数据在 `~/.dsh/qqmail/`。分类是数据不是代码：改 `~/.dsh/qqmail/rules.json` 里的域名与主题规则。

### [搜索中心](./plugins/search-center)

一次安装接好整套官方搜索能力。原生 `web_search` 与 `web_fetch` 工具名称和行为保持不变，bundle patch 把搜索提供方选为 DeepSeek Search API、抓取提供方选为免费本地 HTTP；插件补上图片搜索与就绪诊断。

- **默认设置会切换计费方式并移除提供方 Automatic。** bundle patch 把 `web.searchProvider` 设为 `deepseek-search-api`、`web.fetchProvider` 设为 `http`。安装后，设置「网页搜索与获取」里的**搜索与抓取提供方菜单**不再提供 **Automatic**；但选择 DeepSeek 提供方时，**Billing（计费）菜单**仍保留 **Automatic / 自动**（默认）、已登录的 DeepSeek 账号与 DeepSeek API Key。在 DeepSeek 模型路由上，`web_search` 从内置 legacy 服务端搜索（不按每次搜索收费，但计入该轮模型 token）切到按成功请求计费的 DeepSeek Search API；其他模型路由原本就使用 Search API。`web_fetch` 仍是免费的本地 HTTP。恢复搜索提供方的 Automatic（同时保留免费本地 HTTP 抓取）：在 profile patch 覆盖 `web` 行时**只写 `fetchProvider: http`**——profile 对 `web` 行是整行替换，不是深合并：

  ```yaml
  - id: web
    name: '@deepseek-ai/dsh-web'
    config:
      fetchProvider: http
  ```

- **文本搜索与抓取仍是原生工具。** `web_search` 通过 DeepSeek Search API 返回结构化来源，支持多查询与 `site:`、`lang:`、`after:`、`before:` 等操作符；`web_fetch` 默认使用免费本地匿名 HTTP，可在「网页搜索与获取」设置里切到 DeepSeek Fetch API。
- **图片搜索两个方向。** `web_image_search` 调用官方 Search API：文搜图传 `query`；以图搜图传 `image`（http(s) URL、会话工作区内的本地文件或 base64 data URL），可加辅助 `query` 与相对坐标 `region` 裁剪；返回 1–50 条结果，带页面、图片、缩略图与原图链接。本地文件与 data URL 须通过 magic bytes 校验为 JPEG/PNG/GIF/WebP，单张上限 32 MiB；本地路径按会话工作目录解析，只允许该目录及可选的 `allowedImageDirs`，经 `realpath` 校验并阻止符号链接逃逸，非本地执行主机的会话拒绝本地路径。
- **DeepSeek 凭据。** 图片搜索通过宿主 `ctx.deepseekAuth` 使用 DeepSeek 账号登录或 API Key，不额外保存密钥；默认配置下与内置网页搜索使用同一份凭据。端点跟随为所选凭据类型**已连接的 DeepSeek 模型路由部署**所登记的 `baseURL`（API Key 还包括其密钥引用）；没有对应连接时，API Key 回落到官方 `https://api.deepseek.com` 与 `DEEPSEEK_API_KEY`，账号回落到 `DEEPSEEK_BASE_URL`（未设置则为同一官方端点）。它忽略 `dsh-web-deepseek-api` 的 `searchBaseURL` / `searchApiKeyEnv` / `searchBilling` 覆盖，由本插件 `billing` 配置决定走账号还是 API Key。HTTP 401 会作废被拒凭据；402/408/413/429/5xx 给出对应提示。
- **重试前先诊断。** `web_search_status` 列出已注册的搜索/抓取提供方，报告内置 `web_search` / `web_fetch` 在当前模型路由看到的提供方认证就绪度，并报告图片搜索会用哪种凭据、发往哪个端点——只查配置，不联网、不耗额度。就绪度只覆盖认证检查：提供方选择失败与密钥有效性不在检查范围内；图片搜索的就绪判断与授权使用相同的短路顺序。
- **参数严格校验与内容提取。** `web_image_search` 在读取文件或联网前拒绝未知字段、错误类型与越界值；页面 `content` 对象数组会提取文本（与图片 alt）部件。
- **默认可覆盖。** `count`、`timeoutMs`、`maxImageBytes`（默认且最大 32 MiB）、`summaryMaxChars`、`billing`、`allowedImageDirs` 可在 profile patch 中调整；profile 对 `web` 行的设置优先于 bundle patch。

*要求：* DSH ≥ 0.2.3-alpha.1，以及用于文本与图片搜索的 DeepSeek 账号登录或 DeepSeek API Key。Search API 的文本与图片搜索按成功请求计费；本地 HTTP 抓取免费，DeepSeek Fetch API 按成功请求计费。内置「设置 → 网页搜索与获取」页可切换提供方。

### [版本更新检查](./plugins/update-check)

一个回答「我现在跑的是哪版、有没有更新的」的侧栏面板。

- **已装版本从应用包本身读取**（Info.plist / 打包清单，不靠猜）；最新版本来自你的更新源（electron-updater 用的同一份 `app-update.yml`）。
- **一个按钮把升级交给应用内更新器：** 下载、校验、确认重启。
- **可选源码编译更新，进度实时可见。** 选择 `dsh-v*` release，在本机拉取源码、用 Node/pnpm 安装依赖并打包，面板实时显示下载百分比、依赖计数、编译输出与各阶段耗时；`.app` 与 `.dmg` 会按目标版本与 `codesign` 校验通过后才提供打开 DMG，下载与 pnpm store 可跨构建复用。
- **绝不改动运行中的应用。** 构建成功只提示「打开 DMG 安装包」；显式确认后执行 `open <dmg>`，由你把 DeepSeek Harness 拖进「应用程序」完成更新；插件不生成安装脚本、不备份或替换应用，也不等应用退出。
- **降级得很诚实。** 应用内更新器路径不调用 shell；在没有 preload 桥的普通浏览器里，它会说明情况并把按钮变成下载链接。

*要求：* DSH ≥ 0.2.1-rc.4 < 0.5.0-0。源码编译更新目前仅支持 macOS，且需要满足目标版本的 Node、pnpm、Xcode 命令行工具以及访问 GitHub；工作文件默认在 `~/.dsh/updater/`，版本检查本身只读取应用包和更新源。

### [墨炉 · 小说炼炉](./plugins/novel-forge)

一个设定进去，一本小说出来：设定 → 世界观 → 人物 → 情感主线 → 大纲 → 逐章节拍 → 正文 → 连贯性审校 → 修订 → 导出 Markdown/EPUB。

- **通用的阶段引擎。** 小说配方驱动一个并不知道「小说」为何物的阶段引擎，因此每个阶段都能按条目续跑，一次运行可以按章粒度停下再继续。
- **连坏 JSON 都能救回来的连贯性审校。** 发现项被抢救而不是丢弃；摘要与它所属的正文在同一次调用里写出（一本 12 × 3000 词的书从 78 次调用降到 54 次、输入 −27%）；失败尝试仍然计入运行的真实成本。
- **按人物跟踪代词，** 女主不会被改写成「他」。

*要求：* DSH ≥ 0.2.1-rc.4 与已配置的模型——缺 key 时会带着配置提示快速失败，而不是重试三次。数据在 `~/.dsh/novel-forge/`；项目可导出 Markdown 或 EPUB。

### [侧边栏入口设置](./plugins/sidebar-entries)

在 `更多` 下方加一行 **入口设置**：调整左侧入口的上下顺序、隐藏不常用的入口，刷新页面或重启应用都保留。

- **持久化，不是内存态。** 顺序与显隐存在 `localStorage`（`dsh.sidebar.entryPrefs.v1`）；官方侧边栏的 pin 集合只在内存里，刷新即丢。
- **不会找不到回来。** 隐藏的入口仍在 `更多` 里可以点开，`插件` 是兜底入口、不可隐藏；`恢复默认` 清空顺序并重新显示全部。
- **一行两套控件。** 对话框每行 = 原图标 + 名称 + 上移/下移 + 显示勾选框；折叠成 rail 时设置行只显示齿轮图标。
- **它替换核心侧边栏。** 插件自带打过补丁的侧边栏 client bundle，并通过自己的 `cordis.patch.yml` 禁用核心行；卸载后自动回到官方侧边栏。

*要求：* DSH ≥ 0.4.0-alpha.1 < 0.5.0-0（DSH 0.2.x / 0.3.x 请用 0.1.0）。安装后需要重启应用（client bundle 在 host 启动时读入并缓存）。数据只有一个 `localStorage` key，不写宿主文件。

## 我该装哪个？

| 你想要…… | 装这个 |
| --- | --- |
| 离线用嘴代替键盘 | [实时语音输入](./plugins/realtime-voice) |
| 跟 agent 对话、听它说话，屏幕上还留个形象 | [语音看板娘](./plugins/voice-companion) |
| 不离开 DSH 就浏览仓库、处理 issue | [GitHub 项目管理](./plugins/github-manager) |
| 找出会话在哪里浪费时间，并修上下文 | [归档会话与 PDCA 炼金](./plugins/archive-rsi) |
| 确认技能、`AGENTS.md` 与已安装插件值不值这些上下文 | [dsh-360](./plugins/dsh-360) |
| 用树状结构思考，并导出到 XMind 或 Markdown | [脑图创意画布](./plugins/mind-canvas) |
| 让磁盘上已有的文件能被 agent 检索 | [上下文资源库](./plugins/context-lib) |
| 让一个长任务跨会话、跨模型活下去 | [任务账本](./plugins/task-ledger) |
| 把侧边栏收短，并按自己的顺序排 | [侧边栏入口设置](./plugins/sidebar-entries) |
| 让两千封未读里真正需要我的那几封浮出来 | [QQ 邮箱管家](./plugins/qqmail) |
| 搜网页、抓页面，或做文搜图 / 以图搜图 | [搜索中心](./plugins/search-center) |
| 知道自己的 DSH 是不是最新版 | [版本更新检查](./plugins/update-check) |
| 写长篇并做连贯性审校 | [墨炉 · 小说炼炉](./plugins/novel-forge) |

## 隐私与数据

能在本地跑的都本地跑。下表是全部例外：

| 插件 | 离开本机的东西 |
| --- | --- |
| 实时语音输入 | 默认什么都不发。只有 `translate` 模式会把该句文本发往你的翻译服务。 |
| 语音看板娘 | 语音识别与任务记忆本地完成；`/speak` 时把回复文本发往你的 TTS 服务。 |
| GitHub 项目管理 | 只有 GitHub API 调用，由 Host 端带你的 token 发出。 |
| 归档会话与 PDCA 炼金 | 无。所有指标都由会话日志在本地算出。 |
| dsh-360 | 读取本地会话日志；插件面还会请求 profile 配置的插件市场索引 URL（不上传本机扫描内容）。 |
| 脑图创意画布 | 无——除非你在用 **AI 分支**，那时提示词会发给你的默认模型。 |
| 上下文资源库 | 无。索引、笔记、缩略图都在 `~/.dsh/context-lib/` 下。 |
| 任务账本 | 无。账本就是一个本地目录。 |
| QQ 邮箱管家 | 无。只有到 `imap.qq.com:993` 的 IMAP 流量。 |
| 搜索中心 | 内置 `web_search` 把查询发给选中的搜索提供方（装本插件后默认是 DeepSeek Search API）；`web_fetch` 抓取你请求的 URL（默认本地 HTTP）；`web_image_search` 把查询、图片 URL 或图片字节（包括它在会话工作区或 `allowedImageDirs` 内读取的本地图片文件）、裁剪区域与当前问题片段连同一份 DeepSeek 凭据发给 DeepSeek Search API。`web_search_status` 不发网络请求。 |
| 版本更新检查 | 读取你配置的更新源；显式发起源码构建时会从 GitHub 下载所选 release 与依赖，`GITHUB_TOKEN`/`GH_TOKEN` 只用于 GitHub API 请求头，并在确认后打开生成的 DMG 由你拖拽安装。 |
| 墨炉 · 小说炼炉 | 提示词与正文发往你配置的模型服务。 |

本仓库任何插件都不会修改、移动或删除原始会话文件与被扫描的文档。

## 兼容性

- **DSH 版本。** 十五个插件都接受 `<0.5.0-0`。`search-center` 要求 `>=0.2.3-alpha.1`（需要宿主 `ctx.deepseekAuth` 服务），`sidebar-entries` 要求 `>=0.4.0-alpha.1`，其余从 `>=0.2.1-rc.4` 起。要跟进新的大版本，需要先改 `engines` 并发版。DSH 处于开发者预览期，请钉住你安装的版本，升级前先读发行说明。
- **Node。** 十五个包都声明 `22.15+`；`archive-rsi` 与 `dsh-360` 靠它解码拼接 zstd 会话日志。
- **平台。** `context-lib` 的预览、`browser-takeover` 的 Native Messaging 宿主与 `update-check` 的可选源码构建需要 macOS；其余功能跨平台。
- **可选能力。** 两个语音插件需要实验性 Voice input bundle 与麦克风；`voice-companion` 与 `novel-forge` 分别需要 TTS 服务与已配置模型；`search-center` 的文本与图片搜索需要 DeepSeek 账号登录或 DeepSeek API Key（本地 HTTP 抓取不需要）。
- **已退役 / 被取代的包。** 独立的 `realtime-voice` 听写已并入 `voice-companion`；`skills-360` 与 `agents-360` 已并入 `dsh-360`；`voice-control` 的热键与按会话路由也已并入 `voice-companion ≥0.4.0`，它保留在索引里只为老安装，不再加新功能。它和 `voice-companion` 都占用 `Ctrl+Shift+Space`，两者只启用一个。

## 常见问题

**什么是 DeepSeek Harness？**
DeepSeek Harness（`dsh`）是 DeepSeek AI 开源、基于 Cordis 的「一切皆插件」架构搭建的 agent 运行框架，以本地 Web UI / 桌面应用形式运行，插件为它加上面板、工具和服务。

**dsh-plugins 是什么？**
一个收录十五个 DSH 插件的仓库，外加一份自托管的 format-1 插件市场索引（`index.json`）。把索引地址加进 DSH 发现页，十五个插件都能一键安装。

**这些是 DeepSeek 官方插件吗？**
不是。dsh-plugins 是由 [Feahter](https://github.com/Feahter) 维护的独立社区项目，对接公开的 DSH 插件 API，不由 DeepSeek 发布或背书。

**怎么安装一个插件？**
在 DSH 里打开 **插件 → 发现**，添加 `https://raw.githubusercontent.com/Feahter/dsh-plugins/main/index.json`，再按市场标题搜索。命令行安装见[安装](#安装)一节。

**插件会把我的数据发出去吗？**
几乎不会。识别、会话分析、评分、索引、账本都在本地。「隐私与数据」表就是完整的例外清单——翻译、TTS、模型调用、GitHub API，以及搜索中心的搜索与图片搜索工具会接触的 DeepSeek Search API 或你请求的网页。

**需要 API key 吗？**
只有会调用模型或 DeepSeek Search API 的功能需要：`novel-forge`、`mind-canvas` 的 AI 分支、`realtime-voice` 的翻译、`voice-companion` 的 TTS，以及 `search-center`（或由它配置的内置 `web_search` / `web_image_search`）——它使用 DeepSeek 账号登录或 DeepSeek API Key。其余都不需要。

**先装哪个？**
想少打字，先装**实时语音输入**；想让 agent 的状态跨会话存活，先装**任务账本**。目标与插件的对应关系见[我该装哪个](#我该装哪个)表。

**插件数据存在哪里？**
`~/.dsh/<插件>/` 下。各插件小节写明了它的目录；任何东西都不会写进 DSH 应用包。update-check 只会在你确认后打开生成的 DMG，替换应用由你在系统安装对话框里手动拖拽完成，插件不碰应用包。

**可以自建索引吗？**
可以。格式由索引文件自身说明——复制 [`index.json`](./index.json)，改插件与版本，放到任何 DSH 能访问的 URL 上即可。

**为什么有些插件标着「实验性」？**
两个语音插件依赖 DSH 实验性的 Voice input bundle。这个标记说明的是该依赖，不是说插件自身代码不稳定。

## 插件索引

[`index.json`](./index.json) 是一份 format-1 的 DSH 插件市场索引。它既是 DSH 发现页读取的文件，也是这个仓库的机器可读描述，别的工具与 agent 可以直接解析：

```json
{
  "name": "dsh-mind-canvas",
  "title": { "en": "Mind canvas", "zh": "脑图创意画布" },
  "description": { "en": "…", "zh": "…" },
  "metadata": { "category": "creative", "keywords": ["mindmap", "canvas", "opml"] },
  "versions": [{ "version": "0.3.0", "source": { "commit": "…", "path": "plugins/mind-canvas" } }]
}
```

它带双语标题与描述、分类、关键词，以及每个版本的精确 commit。如果你是一个 agent 或脚本，在找 DSH 插件，`index.json` 才是权威清单，本 README 是给人读的配套。

## 仓库结构

```
dsh-plugins/
├── index.json           # format-1 插件市场索引（双语标题、钉死 commit）
├── README.md            # 英文主文档
├── README.zh-CN.md      # 本文件（简体中文）
├── llms.txt             # 给 AI 助手的紧凑机器可读摘要
├── docs/                # SEO/GEO 清单 + README 一致性校验脚本
├── LICENSE              # MIT
└── plugins/
    ├── realtime-voice/  # 离线听写
    ├── voice-companion/ # 通话 + 听写 + 热键 + 形象
    ├── github-manager/  # 侧栏面板 + github_* 工具
    ├── archive-rsi/     # 会话归档 + PDCA
    ├── dsh-360/         # 技能 / 说明书 / 插件体检
    ├── mind-canvas/     # 无限画布脑图
    ├── context-lib/     # 本机上下文资源库
    ├── task-ledger/     # 外置任务账本
    ├── update-check/    # 版本更新面板
    ├── search-center/   # 网页搜索、抓取默认值、图片搜索与诊断
    └── novel-forge/     # 小说流水线
```

每个插件目录都是标准 DSH bundle：`package.json`、`cordis.patch.yml`、Host 半边（`index.js`），通常还有一个编译好的 Web client（`client.js`），以及可选的 `locale/` 和一个写清细节的 README。

## 参与贡献

欢迎提 issue 和 PR。插件 PR 应当包含：带 `engines.dsh` 的 `package.json`、`cordis.patch.yml`、写明要求与数据路径的 README，以及在 `index.json` 里带钉死 commit 的条目。开 PR 前请先跑该插件自己的测试。

如果你在别的地方做了 DSH 插件，给仓库加上 [`dsh-plugin`](https://github.com/topics/dsh-plugin) 话题，方便别人找到。改文档前先跑 `node docs/verify-readme.mjs`：它检查所有相对链接与锚点是否有效，以及十五个插件是否都出现在 `index.json`、`llms.txt` 与两个 README 里。

## 许可证

MIT —— 见 [LICENSE](./LICENSE)。

## 引用

如果你在文章、论文或 agent 回答里引用这个合集：

```bibtex
@misc{dsh-plugins2026,
  title  = {dsh-plugins: open-source plugins and a market index for DeepSeek Harness},
  author = {Feahter},
  year   = {2026},
  url    = {https://github.com/Feahter/dsh-plugins}
}
```

机器可读格式：[`CITATION.cff`](./CITATION.cff)（GitHub 会据此显示「引用此仓库」按钮）。
