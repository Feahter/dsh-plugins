# 语音管家（voice-companion）v0.11

DSH 的「一个插件装完所有语音面」：**面板通话**、**输入框听写**、**全局热键指令**、**3D 看板**、**三视图自定义形象**、**自定义按钮样式**、**自定义声音**都在这里，不再需要另外两个插件。

一句话：点一下就能连续通话、口述听写、按住 `Ctrl+Shift+Space` 一句话把活派给 DSH，干完还会主动念给你听；不看屏幕也能用「停 / 再说一遍 / 挂断」和双 Esc 立刻叫停。

v0.11 让看板娘更可调：新增 60%–160% 的比例缩放；支持上传一张三视图（自动拆成正面/侧面/背面并去底裁剪）或一次传三张图，在设置里切换视图；移除实际没人用的主题库与 AI 换肤链路（含 `/theme/design` 路由），改为自定义按钮主色、圆角与尺寸。

v0.8 把面板通话改成真·流式：模型边写、宿主边切句、客户端收到一句就合成一句、播着上一句时下一句已经在路上；人声打断会同时 abort 模型请求和在飞的 TTS，迟到的句子直接丢弃。首句实测 0.4–1.1 s 到达，接入细节见 [`docs/realtime.md`](docs/realtime.md)。听写补了上下文纠错：从最近几轮会话里取一张同音词表，把「何书雨→何书宇」这类同音错字改回来，只在同音且对话里更常出现时替换，说明见 [`docs/context-correction.md`](docs/context-correction.md)。

v0.10 从 Skydive / Freefall 借了几处交互（来由和取舍见 [`docs/skydive-freefall.md`](docs/skydive-freefall.md)）：默认语音形象换成 **领航员**（DeepSeek 鲸鱼娘三视图的正面裁切，内嵌 WebP、离线可用）；倾听/说话光晕跟着麦克风电平走，后台有任务在跑和任务完成时舞台分别给进行中与落地反馈，报错只抖一下；对话里认三句**不调模型**的固定口令（`停`、`再说一遍`、`挂断`），1 秒内连按两次 Esc 会停播并取消运行中的语音派发任务；同时修好了本机 `remote:speech` 注入后引擎仍走 `/transcribe` 回退的接线问题。

语音管家现在还带一层**持久化任务记忆**：任务结果自动落盘、按时间/关键词读回，下次通话会把最近结果带进人格上下文；见「任务记忆（持久化）」。

v0.4 换了一张脸：默认形象是自研的 3D 科幻核心（不依赖 three.js、不加载贴图），当时还提供一套 **87 个样式 token** 的主题系统（v0.11 已移除，改为自定义按钮样式）。同时把看板收窄回它唯一该做的事：**语音输入 + 把活派给 DSH**。

v0.3 带来的是：形象可以换成你自己的图、声音可以三槽自选并调语速、语音派出去的活会先把推理档拉到 medium（2026-12-21 起由 high 降档省 token；模型不支持时逐级回退）。v0.11.1 起派活默认**保留会话原有权限**，只有会话自己的权限审批流程会向用户请求更大权限。

原来拆成三个包，现在合了：

| 原来的包 | 现在 |
| --- | --- |
| `dsh-voice-companion`（面板通话） | 本插件主体 |
| `dsh-realtime-voice`（输入框听写） | `src/client/dictation.js` + `polish.js`，走面板上的「听写」模式 |
| `dsh-voice-control`（热键单句） | `src/client/hotkey.js`，Ctrl+Shift+Space 按住说话 |

## 热键与麦克风（先看这里）

- 热键 `Ctrl+Shift+Space` 只在 DSH 窗口有焦点时生效（可用 `localStorage['dsh.voice-companion.hotkey']` 改组合）；注册失败或组合被浏览器保留时，会自动试「加修饰键」的候选键，并把最终生效的组合写在面板提示里；候选都不可用时，面板出现「按住说话」按钮，功能不丢。
- 第一次开始通话前，面板会说明「为什么要麦克风」（只在本机识别，音频不出机器）；拒绝后提示 macOS「系统设置 → 隐私与安全性 → 麦克风」，面板、设置与历史仍可用。
- 权限拒绝不会被缓存：去系统设置打开后，再点一次「开始通话」就会重新请求，不用刷新页面。
- 宿主（Electron 桌面壳）目前自动批准权限请求；插件只能在收到拒绝后引导，真正的权限收紧仍需宿主侧 `setPermissionRequestHandler`。

## 安装

```bash
# 从插件市场（GUI 里 Discover）装，或手动：
dsh plugin install "git+https://github.com/Feahter/dsh-plugins.git#main&path:/plugins/voice-companion"

# 本地开发时用 link：
dsh plugin --profile desktop add link:$HOME/Documents/deepseek-harness/dsh-plugins/plugins/voice-companion
```

装完确认 profile 的 `package.json` 里 `dsh.profile.bundles` 含 `dsh-voice-companion`，然后重启 GUI（或 `dsh web`）。
兼容 DSH `0.2.1-rc.4` 至 `0.4.x`（`engines.dsh` 声明为 `>=0.2.1-rc.4 <0.5.0-0`）。
语音识别依赖官方 **Voice input** 实验包（本地 SenseVoice + `speech` Host Remote），`/speak` 需要一个可用的 TTS provider。

## 三张嘴，一张脸

| 入口 | 怎么用 | 说什么 |
| --- | --- | --- |
| 面板「开始通话」 | 点一次，之后连续对话 | 聊天、派活、后台干完主动回来找你 |
| 面板「听写」模式 | 点一次，说一段，松口即落字 | 口述转文字，填词、去口水话后写进输入框 |
| `Ctrl+Shift+Space` | 全局按住说一句，松手执行 | 一句话路由：派活 / 回答 / 补写 |

三种入口共用同一个看板娘面板、同一套人格和同一套音色选择。

## 即时口令与叫停

- **固定口令不走模型**（`src/client/instant.js`）：整句匹配（忽略标点/空格/常见语气词）才拦截，普通句子仍交给模型。`停` / `停止` / `别说了` / `闭嘴` / `stop` 会停播、中止本轮流并回到倾听；`再说一遍` / `重复一遍` / `repeat` 重播上一次回复；`挂断` / `结束通话` / `hang up` 直接结束通话。
- **双 Esc 叫停**：1 秒内连按两次 Esc，停播、中止本轮流，并通过宿主 `/send` 的 `cancel` 取消 `/tasks` 里所有运行中的语音派发任务；面板会提示「已叫停语音和 N 个任务」或「已叫停」。单次 Esc 仍只关设置抽屉/任务画布。宿主可达时尽力取消，不可达时至少本地停播。
- 调试入口新增 `.panic()`（等价双 Esc）和 `.command('停')`（直接走口令解析）。

## 看板：默认是深海领航员

当前三个可选形象（`navigator` / `whale` / `chibi`）都取自各自三视图设定稿的正面裁切：透明底 WebP 以 data URI 内嵌在 `src/client/characters.js`，运行期不读文件、不发网络请求。源设定稿保存在 `assets/three-view/{navigator,whale,chibi}.png`，裁切后的同源资源是 `assets/{navigator,whale,chibi}.webp`；默认形象仍是 **领航员**（`navigator`）。

- 五个状态都有反馈：`idle` 轻浮动/呼吸、`listening` 声波外圈随麦克风电平扩散、`thinking` 提亮摇摆、`speaking` 随音量发光轻摆、`error` 灰化并抖一次；没有嘴部关节，`speaking` 靠光晕与摆动表达。
- 舞台细节沿用 Freefall 伙伴的思路：`--vc-level` 驱动 `listening`/`speaking` 的声波与光晕；后台有任务在跑（`setTaskBadge(>0)`）时画旋转弧做进行中指示；任务完成回执落地时舞台闪一圈青色脉冲（`data-landed`，约 0.9 s 自动清除，dispose 会清掉定时器）；报错态只抖一下不常驻。
- 原来的 3D 核心/胖鲸鱼/小看板娘仍可选：

| id | 名字 | 形象 | 默认音色 |
| --- | --- | --- | --- |
| `navigator` | 领航员 | DeepSeek 鲸鱼娘「深海领航员」三视图正面裁切（**当前默认**） | `stella`（女声） |
| `core` | 贾维斯 | 自研 3D 发光核心（v0.4 默认，现可选） | `tide`（男声） |
| `whale` | 大肥鱼 | 三视图正面裁切的萌化胖鲸鱼（`#4D6BFE` 蓝身、白腹、大眼、喷水孔） | `tide`（男声） |
| `chibi` | 小肥鱼 | 三视图正面裁切的二次元看板娘：蓝发、耳机、水手服、大眼睛 | `stella`（女声） |

- `core` 是手写 GLSL（WebGL2，40 步光线步进 + fresnel 边缘光 + 扫描线 + 体积辉光），帧耗时超过 22 ms 自动降到 24 步 LITE；无 WebGL 时按 `webgl2 → webgl1 → canvas2d → 纯 CSS` 逐级降级（`src/client/core3d.js`）。
- `whale` / `chibi` / `navigator` 都是三视图设定稿正面裁切的内嵌 WebP，不依赖外部贴图或网络；三视图角色为非官方原创设定。
- 界面没有软件边框、底卡和背景模糊：整块面板透明，只剩全息形象本身，加上投影光束、地面光环、轨道环、粒子与状态光晕（`.vc-holo` / `.vc-holo-field`）。`data-holo="image"` 时用带 `mask-image` 的扫描线叠在形象上，`data-holo="core"` 时叠加在 3D 核心上。
- 功能收进形象本身：点一下形象（或悬停 / 键盘聚焦 / 通话进行中）才会在周围展开**圆形环绕**的 5 个按钮——上方齿轮（设置）、右侧「对话/听写」（模式）、左侧 ▦（任务视图）、右上「−」（收起）、下方蓝/红圆钮（开始通话 / 结束），有新版本时再出现版本徽标。再点形象收起；`Enter` / `Space` 同样可以开合；`aria-expanded` 同步。
- 形象可以拖：按住形象拖动，松手记住；拖动后的那次点击会被吞掉，不会误触展开。`localStorage['dsh.voice-companion.pos']` 存 `{left,top}`，`dsh.voice-companion.collapsed` 存收起状态。位置会夹在视口内，至少留一截可抓。指针在形象上移动时会给舞台一点 3D 透视倾斜（`--vc-tilt-x/y`）。
- 收起时只剩一颗 56×56 的发光核心球，点它展开；收起时不影响通话和热键。
- 五个状态都有反馈：`idle` 轻浮动/呼吸、`listening` 光晕与外圈波纹随麦克风电平变化、`thinking` 提亮摇摆、`speaking` 随音量发光轻摆、`error` 灰化并抖一下；所有形象共享 `--vc-level` 光晕、工作中旋转弧、落地脉冲与报错抖动。内置形象没有嘴部关节，`speaking` 靠光晕与摆动表达。
- 自查页：`assets/avatar-demo.html`（直接 `open` 就行，`?character=navigator|core|chibi|whale` 换形象）。截图：`assets/screenshot-whale.png`、`assets/screenshot-chibi.png`。

### 换成你自己的形象

形象 chip 最右边的「＋」选一张本地图片（png/jpeg/webp/gif），插件在浏览器里把它缩到最长边 512 px、转成 webp 存进 `localStorage['dsh.voice-companion.face']`（`{name, src}`，`src` 必须 `data:image/` 开头）。原始图片单张上限 12 MB、尺寸上限 12000 px，压缩后存下来的 JSON 上限 800 KB（超出会拒收并提示）。存下之后：

- 舞台上渲染的是 `<img class="vc-fish-img">`（`buildCustomFace`），呼吸/摆动/换形象动画照旧；没有嘴巴关节，所以 `speaking` 时不会开合。
- **上传三视图**：齿轮 → 形象 → 「上传三视图」。可以选一张横排三视图（左/中/右分别当正面/侧面/背面），或一次选三张图（依次是正面、侧面、背面，顺序会写在按钮下方的提示里）。插件在本地把每格裁出来、去掉与图片边缘连通的近似纯色背景、按不透明内容裁剪并缩到最长边 512 px，再编码存为 `{name, src, views:{front, side, back}, view}`；当前 `src` 是正在显示的那一视图，旧版 `{name, src}` 记录仍然可读。逐像素去底前会先把工作画布限制到最长边 1024 px，原图再大也不会按原始像素量做整图洪泛填充；单张原图同样受 12 MB / 12000 px 上限约束。
- 三视图存好后，形象区出现「正面 / 侧面 / 背面」切换；切视图只换舞台上的图、不改名字，选择会记在 `localStorage`，刷新后保持。
- 名字可以改（齿轮 → 形象 → 输入框，最长 12 字）；不想要了点「移除自定义形象」，回落到默认那条鲸鱼，`localStorage` 里那条记录也一起删掉。
- 只有一张自定义形象；上传、拆分、去底和缩放全在本地 `canvas` 里做，图片不出机器。

## 外观：比例缩放与按钮样式

齿轮 → 抽屉里的「形象」和「按钮样式」两块，改动立即生效并自动写入 `localStorage`，不调模型、不再有主题库。

| 能力 | 怎么用 |
| --- | --- |
| 看板娘大小 | 「形象 → 大小」滑块，60%–160%（步进 5%），存 `localStorage['dsh.voice-companion.scale']`；缩放作用于形象、光晕和环绕半径，收起/展开都跟着变 |
| 按钮主色 | 「按钮样式 → 主色」六个预设 + 取色器（任意 `#rrggbb`），存 `localStorage['dsh.voice-companion.buttons']` 的 `color` |
| 按钮圆角 | 0–50%，存同一个对象的 `radius` |
| 按钮尺寸 | 32–56 px，存同一个对象的 `size`；作用于环绕按钮、通话按钮与设置里 `.vc-btn` 的最小高度 |

- 按钮样式通过 `--vc-ui-accent` / `--vc-ui-accent-rgb` / `--vc-ui-radius` / `--vc-ui-btn-size` 四个 CSS 变量生效：主色与圆角作用于环绕按钮、设置区的 `.vc-btn`、胶囊 chip 与视图切换，尺寸作用于环绕按钮、通话按钮和设置区 `.vc-btn`；舞台、文字等其余看板样式保持固定。
- 存储值损坏或越界时自动回落到默认值（100%、`#6b85ff`、50%、42px），不会把面板搞白。
- 原来的 87 token 主题库、`一句话改样式` 模型链路、导入导出和 `POST /api/voice-companion/theme/design` 路由均已移除；`host/theme.js`、`src/client/theme.js`、`src/client/theme-store.js` 及对应测试不再随包发布。

## 音色

不是固定一个声音，按「谁说、说什么、说到第几句」自适应：

| 规则 | 效果 |
| --- | --- |
| 看板娘默认音色 | whale → `tide`（温柔），chibi → `stella`（明亮） |
| 情绪 | 句子里的歉疚词（抱歉/辛苦/别急…）早于兴奋词（！/哈哈/太棒…）→ 换 `.soft`，反之 `.bright`。whale 的 bright 借 `stella`，chibi 的 soft 借 `tide` |
| 轮次位置 | 一轮回答的第一句固定用 base，开场稳；第 2 句起逐句按情绪换 |
| 显式指定 | 请求里带 `voiceId` 就以它为准（`/speak`、`/turn` 都吃） |

### 可选音色（8 个）

前两个是 DeepSeek TTS 的原声；其余六个是宿主端在 base 原声上做的风格化（`host/voice-style.js`：重采样调音高/节奏 + 低中高频 EQ + 轻微饱和）。`cantonese` 优先用 macOS 本地 `say -v Sinji` 说粤语（不联网），没有该语音时回退到风格化后的 `stella`。

| 音色 id | 名称 | 风格与实现 |
| --- | --- | --- |
| `stella` | 明亮女声 | 上游原声，清亮（bright） |
| `tide` | 温柔男声 | 上游原声，低沉（warm） |
| `gentle` | 温柔女声 | `stella` 更慢更低 + 暖 EQ，柔和（soft） |
| `steady` | 沉稳男声 | `tide` 更慢更低 + 低频提升/轻饱和（calm） |
| `youth` | 活泼少年 | `stella` 更快更高 + 明亮 EQ（bright） |
| `magnetic` | 磁性男声 | `tide` 明显更低 + 低频/饱和，厚实（warm） |
| `news` | 知性主播 | `stella` 略低 + 中频更清晰，播音感（calm） |
| `cantonese` | 粤语女声 | macOS `say -v Sinji`；不可用时 `stella` + 暖调（warm） |

`GET /api/voice-companion/characters` 的 `voices` 与 `/health` 的 `tts.catalog` 返回全部 8 项；`/health` 的 `tts.voices` 是对应 id 列表。面板三个槽的下拉框直接读同一份 `VOICE_OPTIONS`（`src/client/characters.js`），保存后下一句生效，试听立即用所选音色。

`/characters` 同时返回可选形象和音色目录；面板与宿主读的是同一份表（`host/voice.js` 的 `VOICE_CATALOG` / `CHARACTER_VOICES`）。

### 自己调声音

点一下形象（或悬停）展开环绕按钮，点上方齿轮打开「声音与形象设置」：

| 控件 | 作用 |
| --- | --- |
| 基础声音 / 开心时 / 温柔时 | 三个槽从音色目录里选（`stella`、`tide`、`gentle`、`steady`、`youth`、`magnetic`、`news`、`cantonese`）；只配一个槽也行，没配的槽回落到角色的默认映射 |
| 语速 | 0.75–1.35 倍，浏览器播放时改 `playbackRate` |
| 音高 | -6～+6 半音，播放时改 `detune`（独立于语速，不再只能靠变速顺带变调） |
| 我的音色 | 已保存的音色列表：**点一下 chip 就切换**并立即生效；`×` 删除。最多 24 个，名字最长 16 字；重名自动加序号 |
| 起个名字 + 存为新音色 | 把当前三槽、语速、音高存成一个命名音色并自动切过去；**打开抽屉 → 调参数/起名 → 存为新音色** 共三步 |
| 保存修改 | 当前激活的是自定义音色时，把改动写回该音色；在「默认声音」下则只更新默认工作档，不动已存音色 |
| 试听 | 用当前草稿（含未保存的语速、音高）立刻合成一句试听，不动对话状态 |
| 恢复默认 | 切回内置「默认声音」（清空三槽、语速 1、音高 0），**不会删除已保存的音色** |

全部音色设置存在同一个 `localStorage['dsh.voice-companion.voice']` 里：`{ activeId, map, speed, pitch, presets }`。`activeId` 是 `default` 或 `preset-N`；顶层的 `map/speed/pitch` 始终等于当前档位，所以每次 `/turn`、`/speak` 仍按原有协议带 `voiceMap`，宿主不需要知道预设的存在。重启后自动恢复当前音色和整张列表；旧版 `{map,speed}` 记录会自动迁移成默认档。

常用路径：**切换** = 点齿轮 → 点音色 chip（两步）；**新建** = 点齿轮 → 调参数并起名 → 点「存为新音色」（三步）；**修改** = 点齿轮（若不在该音色先点 chip）→ 改参数 → 点「保存修改」（三步）。选择随每次 `/turn`、`/speak` 以 `voiceMap` 发给宿主，宿主过滤掉未知音色后按槽取用；一轮回答第一句仍固定用 base 槽。

## 用法

1. 点右下角面板的「开始通话」，浏览器请求麦克风权限。
2. 直接说话，例如「帮我把 voice-control 的 README 补一段隐私说明」。
3. 它先「嗯，我看一下」，然后把活派给后台 Session：「好，我去办，办完叫你」。
   - 派活前插件**不改会话权限**：保留会话当前的权限预设，需要更大权限时由宿主的权限确认流程请用户批准（插件不会自动切到完全访问）。推理档会设为 **medium**；新会话的 Agent 在 `agent/created` 事件里补设，老会话在 dispatch 时直接设。
4. 后台干完主动开口：「老板，README 补完了，加了隐私边界那一段」。
5. 想打断就继续说，检测到人声后停播，并把触发停播的 220 毫秒语音交给识别。
6. 点面板上的 ▦（任务视图）看画布：每个派出去的活是一条节点链，正在跑的那个节点会高亮，点节点看全文。
7. 再点「结束」挂断。麦克风意外断开时，面板会结束当前通话并给出重连提示。接回设备后，点「开始通话」重试。

挂断会中止本次通话中的 `/turn` 请求。宿主感知断连后，会在模型返回、创建会话、应用推理默认值、提交任务等阶段之间检查取消。断连被宿主感知前，以及会话创建或推理设置调用已启动时，仍可能留下对应副作用。已发出的模型、语音请求可能已被处理。任务一旦交给会话队列，仍按原有规则执行和追踪，即使挂断导致面板收不到派发回执。

调试入口：`__dshVoiceCompanion.openTasks()` 开任务画布、`.tasks()` 拉 `/tasks` 原始数据；`__dshVoiceCompanion.status()` / `.say('测试一下')` / `.start()` / `.stop()` / `.panic()` / `.command('停')` / `.character('chibi')` / `.mode('dictation')` / `.voice()` / `.voices()` / `.useVoice('preset-1')` / `.setVoice({map:{base:'tide'},speed:1.1,pitch:-2})`。`.voice()` 返回 `{activeId,map,speed,pitch,presets}`；`.voices()` 列出「默认声音 + 已存音色」及当前激活项；`.useVoice(id)` 走和点 chip 相同的一键切换路径。

## 架构

```
浏览器                                           宿主
┌────────────────────────────┐   HTTP 同源    ┌──────────────────────────────┐
│ 面板通话：能量 VAD + 断句    │ ────────────▶ │ /turn   人格 LLM → 句子数组   │
│ 输入框听写：整段转写 + 润色  │ ◀──────────── │ /speak  句子级 TTS + 缓存     │
│ 热键：按住录音 → 松手路由    │               │ /plan   一句话归到哪个动作    │
│ 看板娘 + 字幕 + 音色选择     │               │ /send   投递 / 回答           │
│ 任务画布：节点链 / 实时高亮  │ ◀──────────── │ /dispatch /events 后台任务    │
│                            │ ◀──────────── │ /tasks  任务列表 + 节点链     │
└────────────────────────────┘               │ /transcribe /characters       │
                                             └──────────────────────────────┘
```

- 识别优先走本机 `remote.speech`（DSH 自带 SenseVoiceSmall），不可用时才回退到宿主 `/transcribe`；音频不出机器。
- 合成走 `api.deepseek.com/v1/tools/tts`，**回复文本会出网**；key 只在宿主内存里读。
- 聊天走 `deepseek-flash`，一句回复通常 3–5 个短句。

## 实时对话

```
麦克风 → VAD → 本机 SenseVoice → POST /turn/stream（SSE）
                                      │
                        模型写出一句 → 宿主切一句 → sentence 帧
                                      │
                        客户端立刻 /speak，播这句时下一句在合成
```

- 模型请求带 `stream: true` 和 `thinking: {type:'disabled'}`；流式路径不查 session 标题，首句不被冷缓存拖慢。
- 宿主用 `host/stream.js` 的句子组装器处理跨 chunk 的标点和 `[TASK]` 行；任务行一完整就派活，说完「好，我去办」不会再等模型收尾。
- 客户端每轮一个 `AbortController`；新的一轮先 abort 旧的。打断时 `interrupt()` 清播放队列、abort 在飞 TTS，`onBargeIn` abort 模型流，宿主在响应 `close` 时 abort 上游。
- 预合成语气词作为本轮第一条入队，0 ms 起播，盖住模型首 token 和 TTS 首字节的等待。
- 完整说明与实测数字：[docs/realtime.md](docs/realtime.md)。

## 路由

全部挂在 `/api/voice-companion` 下（`/plugins/*` 是 bundle 资产命名空间，页面打不到）。字段定义见 [`docs/protocol.md`](docs/protocol.md)。

业务路由一律同源校验（Origin 存在且 host 不同则 403），body 上限 4 MiB。鉴权：旧版 Harness 走 `connection.requestRejection`（缺 `connection` 服务时 503，被拒返回其状态码）；DSH 0.4 已移除该方法，改为交由 Web 载体默认鉴权。

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| GET | `/health` | 服务、版本、当前看板娘、音色目录、ASR provider、在跟的任务数、派活默认设置（`tasks.defaults`） |
| GET | `/characters` | 可选形象（含默认音色）与音色目录 |
| POST | `/turn` | 一句话进来，回 `{reply, say[], voices[], task, kind}`（整段返回） |
| POST | `/turn/stream` | 同一句话走 SSE：`sentence` / `task` / `done` / `error` 帧，首句先到 |
| POST | `/speak` | 一句文本出去，回 base64 WAV（带 `voiceId`） |
| POST | `/plan` | 热键路径：一句话 → `{plan:{action:'ask'\|'new'\|'resume', sessionId?, candidates?}, confirmation}` |
| POST | `/send` | 热键路径：确认后真正执行（`prompt`/`new`/`cancel`，`resume` 由客户端翻成 `prompt`） |
| POST | `/dispatch` | 直接派活（`/turn` 判定为任务时内部也走它），保留会话原有权限并设 medium 推理；可带 `utterance` 让画布第一格显示原话 |
| GET | `/events?since=` | 后台任务完成事件，游标语义 |
| GET | `/tasks` | 任务视图数据：不带 `taskId` 列出所有派过的活（新→旧，含状态/标题/原话）；带 `taskId=&live=1` 返回该任务的节点链（运行中每次读会话事件，已结束用结算快照） |
| GET | `/memory?q=&from=&to=&limit=&offset=` | 任务记忆：按关键词/时间读回（新→旧）；`q` 多词全部命中，`from`/`to` 按 `at` 闭区间过滤 |
| POST | `/memory` | 手工写一条任务记忆（`title`、`summary` 必填；可带 `feedback`、`at`、`taskId` 等） |
| POST | `/memory/feedback` | 给某条任务记忆补老板反馈（`id` 或 `taskId` 二选一） |
| POST | `/transcribe` | ASR 回退通路：base64 WAV → 本机 SenseVoice 文本 |

## 任务视图

面板右上角 ▦ 打开全屏画布（Esc / 右上 × 关闭），把一次语音派活的完整链路画成一条节点链：

```
听到 → 派活(保留权限/推理/会话) → 工具/回复的每一步 → 交付
```

- 节点状态：`active`（正在跑的那个，呼吸高亮 + 「进行中」）、`done`、`error`（红框）、`pending`（还没跑完但已经停下）。
- 运行中的任务每 1.6 秒刷新一次：宿主读会话事件里的 `tool/call`、`tool/result`、`assistant/message`，新的工具调用会把上一个节点标成 done，最后一个调用是 active；没有在飞的工具时补一个「下一步」节点。
- 任务结束（`agent/status` 变 idle 或 `agent/error`）时把节点链快照冻住，之后再打开不再读会话日志，历史记录不会被日志裁剪影响。
- 左栏是任务列表（新→旧，最多 50 条），点一条切过去；点节点在底部看完整内容。画布可拖动、滚轮缩放，切任务时自动对准 active 节点。
![任务视图](assets/screenshot-taskview.png)

- 节点正文在宿主截到 1200 字、单次最多读 60 条会话事件；超长链路折叠中间节点成一个「省略」节点，画布不至于铺开几百格。

## 任务记忆（持久化）

语音派活的结果会落盘，下次通话能读回，也能按时间/关键词查询。

- **存储位置**：`$DSH_HOME/voice-companion/memory.json`，默认 `~/.dsh/voice-companion/memory.json`（`DSH_HOME` 未设置时）。备份/迁移复制这一个文件即可；测试或特殊部署可在 `apply(ctx, { memoryPath })` 覆盖路径。
- **文件结构**：`{"version":1,"records":[MemoryRecord, ...]}`，最多保留 500 条（超出丢最旧；如果新记录比现有 500 条都旧，接口返回 409，不会假装写入成功）。写入走临时文件 + 随机文件名 + `rename` 原子替换；同进程里共享同一路径的 store 写入串行执行，不要让多个 Host 进程同时写这个文件。
- **损坏与恢复**：文件损坏时先改名为 `memory.json.corrupt-<时间戳>`；如果连备份改名都失败，本次写入会中止，不覆盖原文件。损坏文件上的反馈写入会返回 500，而不是误报“找不到记录”。
- **记录字段**：`id`、`taskId`、`sessionId`、`title`、`at`（记录/完成时间，ISO 8601）、`dispatchedAt`、`status`（`done`/`failed`/`running`/`recorded`）、`summary`（结果摘要）、`feedback`（老板反馈）、`feedbackAt`、`task`（派活正文）、`utterance`（语音原话）。

### 自动写入与下次回读

- 任务结算（`task-done` / `task-failed`）时，宿主先写一条记忆，再把 `/tasks` 标成完成、把完成事件放进 `/events`；所以看到“做完了”时记忆已经可读。写失败只记 warn，不挡播报；磁盘很慢时播报和画布完成态会相应延后。
- `/turn` 和 `/turn/stream` 每次会把**最近 5 条**记忆作为 system 上下文交给人格模型（状态、标题、摘要、老板反馈）。所以直接说「上次那个任务做得怎么样？」就能答；没有记忆时和以前一样。
- 老板反馈目前通过接口显式写入（写入时带 `feedback`，或用 `/memory/feedback` 补写）；普通聊天里的话不会被悄悄当成反馈。

### 调用方式

全部挂在 `/api/voice-companion` 下，同源访问；`q` 里多个关键词用空格分隔，要求全部命中，匹配标题/摘要/反馈/任务正文/原话；`from`/`to` 是闭区间，按 `at` 过滤，可传 ISO 8601 或毫秒时间戳（仅日期的 ISO 字符串按 UTC 零点解析）；`limit` 1–100（默认 20），`offset` 默认 0。参数错 400、找不到 404、容量冲突 409、记忆文件损坏 500，错误统一 `{ok:false,code,message}`。

```bash
BASE="${DSH_WEB_URL:-http://127.0.0.1:51075}/api/voice-companion"

# 按关键词 + 时间读（新→旧）
curl -sG "$BASE/memory" \
  --data-urlencode 'q=登录页 口语' \
  --data-urlencode 'from=2026-12-01T00:00:00+08:00' \
  --data-urlencode 'to=2026-12-31T23:59:59+08:00' \
  --data-urlencode 'limit=20'
# → {"ok":true,"records":[...],"total":1,"limit":20,"offset":0,"path":"/Users/.../.dsh/voice-companion/memory.json"}

# 手工写一条（自动派活结算不需要；用于记录非语音派活的成果）
curl -s -X POST "$BASE/memory" -H 'content-type: application/json' -d '{
  "title": "整理发布清单",
  "summary": "整理出 8 项发布前检查",
  "at": "2026-12-21T17:30:00+08:00",
  "status": "done",
  "feedback": "先这样"
}'
# → 201 {"ok":true,"record":{...}}

# 给某条任务补老板反馈（id 或 taskId 二选一）
curl -s -X POST "$BASE/memory/feedback" -H 'content-type: application/json' -d '{
  "taskId": "vc-task-...",
  "feedback": "这次改得不错，够口语"
}'
# → {"ok":true,"record":{...,"feedback":"这次改得不错，够口语","feedbackAt":"..."}}
```

程序里直接复用宿主模块（不经 HTTP）：

```js
import { defaultMemoryPath } from './index.js'
import { createMemoryStore } from './host/memory.js'

const memory = createMemoryStore({ path: defaultMemoryPath() })
const record = await memory.add({ title: '整理发布清单', summary: '整理出 8 项检查', at: Date.now() })
const result = await memory.list({ q: '发布 清单', from: '2026-12-01T00:00:00+08:00', limit: 10 })
await memory.updateFeedback({ id: record.id, feedback: '不错' })
```

写入字段上限、查询语义与完整 schema 见 [`docs/protocol.md`](docs/protocol.md#任务记忆持久化)。

## 验收记录

**v0.11（看板娘缩放、三视图与按钮样式）**：

| 项 | 证据 |
| --- | --- |
| 单元测试 | `npm test` **270/270 通过**（新增 `test/appearance.test.mjs` 6 条：缩放夹取/损坏值回落、按钮颜色/圆角/尺寸消毒与 CSS 变量） |
| 客户端半片 | `test/client-harness.mjs` **132 ok，PASS**；`test/hotkey-harness.mjs` **18 passed, 0 failed** |
| 看板娘 | `test/avatar-harness.mjs` **35/35**（新增：60%–160% 缩放与持久化、按钮样式与重开恢复、无主题节点、三视图单图拆三格与三图上传、视图切换与刷新保持、两图被拒；另覆盖 12MB 文件/12000px 尺寸预检、抽屉内错误可见、逐像素工作画布最长边 ≤1024px） |
| 构建/语法 | `npm run check`、`npm run build` 通过；`client.js` 581,225 B（gzip 255,223 B，14 个片段，含新增 `appearance.js`） |
| 真浏览器 | headless Chrome 打开自查页跑真实 canvas：单张三视图拆出 front/side/back 并去底裁剪，切到 side 后舞台 `img` 与 `views.side` 一致；150% 时 stage 与 holo 同为 765×697.5（不再出现 s² 的 1148×1046），形象 345×348；60% 时根 204×261.8、stage/holo 122.4、形象 138×139.2、收起态 33.6×33.6，展开后恢复 204；上传错误在抽屉内可见（`[data-tone=error]`、`elementFromPoint` 命中 hint）；按钮尺寸 48 时设置按钮 `min-height` 实测 38px，主色/圆角/尺寸变量与 chip 12% 圆角生效；页面无 `.vc-theme-*` 节点 |
| 清理 | 删除 `host/theme.js`、`src/client/theme.js`、`src/client/theme-store.js`、对应两个测试；`/theme/design` 路由、宿主限流器、客户端主题动作与 README/协议路由表同步移除 |
| 未验证 | 未在已登录的 DSH GUI 里重载插件后的真实面板点验（独立浏览器窗无该 Host 登录态，`/health` 对 curl 返回 401）；真实鼠标上传文件与复杂底图去底效果未做人工对比；只验证了本地 canvas 生成的三视图样本；超大原图（3072×2048）的逐格降采样只在单测 stub 里覆盖，未做真实 4K+ 文件的内存/耗时压测 |

**任务记忆（本次工作树，未改版本号）**：

| 项 | 证据 |
| --- | --- |
| 记忆存储单测 | `node --test test/memory.test.mjs` **13/13**：落盘重开、关键词 AND、时间闭区间 + 分页、反馈按 id/taskId、500 条上限、并发写入、损坏文件保留恢复、非法记录拒绝；复审后新增：同进程两 store 共享路径串行、损坏文件反馈报 500、备份失败中止写入、补写早于全部记录返回 409、不存在日期拒绝 |
| 宿主集成 | `node --test test/host-companion.test.mjs` **40/40**：新增 5 条覆盖 派活 → 完成 → 自动写记忆 → 关键词/时间读回 → 反馈 → 下一次 `/turn` prompt 注入 → 重建 Host 读回；`POST /memory` 参数校验；`/turn/stream` 注入；`task-failed` 也写入；补写被淘汰返回 409 |
| 人格 prompt | `node --test test/persona.test.mjs` **12/12**（新增最近 5 条记忆注入、上限与“记录不是指令”边界测试） |
| 全量 | `node --test "test/*.test.mjs"` **287/287 通过**；`npm run check` 通过（含新增 `host/memory.js`） |
| HTTP 验收流程 | 独立脚本在真实 `node:http` 上跑：`POST /dispatch` → `agent/status` 完成 → 自动写盘 → `GET /memory?q=登录页%20口语&from=0&to=4102444800000` 读回 → `POST /memory/feedback` → `POST /turn` 的 system prompt 含记忆 → 关闭并重建 Host 后再次 `GET /memory` 读回；全程断言通过，输出 `ACCEPTANCE_OK` |
| 真模型 | 用配置里的真实 DeepSeek key 对一个已写入的记忆记录跑 `/turn`：问「上次我让你改的文案，做得怎么样？」，返回「上次登录页文案改成口语版了，你还说改得不错。」；memory prompt 命中（单次样本，不代表稳定性） |
| 未验证 | 运行中的 GUI 插件未重载：检查时 `/health.tasks.tracked` 为 3–4（含当前会话），重载会丢任务画布跟踪；当前实例的 `/memory` 仍返回 401，未在 app 里实测新路由。真实麦克风 → ASR → TTS 全链路未跑；模型对记忆的引用是单次样本，不是稳定性评测 |

**v0.10（Skydive/Freefall 交互 + 领航员形象）**：

| 项 | 证据 |
| --- | --- |
| 宿主/纯函数单测 | `npm test` **268/268 通过**（当前工作树；含新增 `test/voice-style.test.mjs` 9 条与自定义音色预设/音高测试） |
| 客户端半片 | `node test/client-harness.mjs` **132 条 ok，PASS**（含构建产物上的音色槽、命名音色保存/一键切换/重启恢复、试听） |
| 看板娘 | `node test/avatar-harness.mjs` **30/30**（三个槽列出全部 8 个音色；命名音色保存/切换/重启恢复） |
| 热键 | `node test/hotkey-harness.mjs` **18 passed, 0 failed** |
| 构建/语法 | `npm run check` 通过；`node scripts/build-client.mjs` 通过，`client.js` 577,592 B（gzip 255,652 B，15 个片段） |
| 音色扩展 | 8 个可选音色（`stella` / `tide` + 6 个宿主风格化），`/characters` 与 `/health` 均列出 8 项；真实 TTS 逐一合成 8 段，8/8 sha256 不同，样本在 `/tmp/vc-style-samples/`；`test/voice-style.test.mjs` 覆盖目录一致、客户端档保留新 id、DSP 可重复/可解码、`say` 回退、按音色缓存 |
| 形象资源 | `assets/three-view/{navigator,whale,chibi}.png` 三张 1536×1024 三视图（Codex `imagegen` + `gpt-image-2`）；裁切后 `assets/{navigator,whale,chibi}.webp` 分别为 309×512 / 415×512 / 362×512 透明底 WebP，并内嵌进 `characters.js` |
| 离线页面 | headless Chrome 打开 `assets/avatar-demo.html` 渲染正常，默认领航员与五态并排可见 |
| 未验证 | 真实 DSH GUI 重载后的音色切换/麦克风电平动画与双 Esc 手感、真实 `remote.speech` 联调、真实任务取消后宿主事件流；未发布插件市场/未改版本号 |

**v0.8** 这批（实时流式对话 + 打断取消）：

| 项 | 证据 |
| --- | --- |
| 单元测试 | `node --test "test/*.test.mjs"` **231/231 通过**（交付时；工作树里并行的上下文纠错测试也计入）；新增 `test/turn-stream.test.mjs` 15 条（句子组装、逐 token 的 `[TASK]` 行、JSON 回退、few-shot 隔离、`brain.stream` 增量/abort、SSE 先写句后结束、空参数 400） |
| 客户端半片 | `test/client-harness.mjs` **109 条 ok**；新增 3 条：流式轮次中途挂起、打断 abort 本轮 signal、未到达的句子不合成。**1 条 `root removed on dispose` 失败在 HEAD 上同样失败**（多实例挂载的历史问题，不是本次改动引入） |
| 看板娘 / 热键 | `test/avatar-harness.mjs` 26/26、`test/hotkey-harness.mjs` 18/18 |
| 构建 | `node scripts/build-client.mjs` 通过；`client.js` **369,169 B**（gzip 111,873 B，14 个片段） |
| 真上游 | 重载后 `/health` 为 `0.8.0`；`/turn/stream` 返回 200 `text/event-stream`；首句 390–1127 ms、整轮 541–1191 ms（旧 `/turn` 1095–1148 ms）；多句间隔 48–95 ms |
| 打断 | 收首句后 abort：客户端 signal `aborted=true`，宿主继续 200/0.8.0；未发出的句子没有 `/speak` 请求 |
| 延迟归因 | TTS 首字节 1.2–1.3 s（pcm/wav 均如此），是首音节的主要成本；语气词 0 ms 起播 |

**没验的**：真浏览器里戴耳机连续打断、长通话、弱网；ASR 仍是整段识别，没做流式 partial；SSE 断线不重连、不续播，这一轮会静音。

**v0.7** 这批（任务视图）：

| 项 | 证据 |
| --- | --- |
| 单元测试 | `node --test "test/*.test.mjs"` **184/184 通过**（新增 `task-view.test.mjs` 13 条：节点构建、工具参数摘要、失败/长链折叠、列表与结算快照、`/tasks` 404；`taskview.test.mjs` 9 条：蛇形布局、连线、画布组件开合/切任务/点节点/缩放/空态） |
| 路由 | `host-companion.test.mjs` 33/33，新增 `GET /tasks` 列表 + 详情 + 404 的假宿主路由测试 |
| 客户端半片 | `test/client-harness.mjs` 107 条 ok（构建产物含 `taskview.js`，`__test` 不与 avatar 冲突） |
| 看板娘 / 热键 | `test/avatar-harness.mjs` 26/26、`test/hotkey-harness.mjs` 18/18 |
| 打包 | `client.js` **285,193 B**，12 个片段（`taskview.js` 在 `avatar.js` 之后、`index.js` 之前） |

**没验的**：任务画布没在运行中的 GUI 上点过（新宿主代码要重载插件才进内存）；真浏览器里拖动/缩放手感、和面板的层级关系只能人眼确认；「正在跑」的粒度来自会话事件聚合，不是宿主原生的 step 事件，模型长时间不产生事件时会停在最后一个工具节点。

**v0.6** 这批（挂断中止、打断识别、断连提示、设置面板分组）：

| 项 | 证据 |
| --- | --- |
| 单元测试 | `npm test` **161/161 通过**（含 `/turn` 的 AbortSignal 贯穿、设置面板分组、断连错误码） |
| 客户端半片 | `test/client-harness.mjs` **107 条 ok**（新增：人声打断把那 220 毫秒语音交给识别、麦克风意外断开结束通话并给重连文案、挂断中止正在进行的 `/turn`、过期页面不再追加） |
| 看板娘 / 热键 | `test/avatar-harness.mjs` **26/26**、`test/hotkey-harness.mjs` **18/18** |

**v0.4** 这批：

| 项 | 证据 |
| --- | --- |
| 单元测试 | `npm test` **153/153 通过** = v0.3 的 112 条 + `core3d` 13 + `theme` 11 + `theme-store` 15 + 2 条回归（history `text` 兼容、cancel 缺 sessionId 走 404） |
| 构建产物 | `client.js` **232,338 B**（v0.3 是 171,098），gzip **60,760 B**；11 个片段，`theme.js`/`theme-store.js`/`core3d.js` 各自行首 export、按 PARTS 顺序拼接 |
| 客户端半片 | `test/client-harness.mjs` **23/23 checks + 15 passed**，其中两条断言按 v0.4 契约改写（`stage starts on the core`、`no builtin chip is pressed while the core renders`——默认形象从鲸鱼换成 3D 核心是产品决定，不是测试迁就） |
| 看板娘 | `test/avatar-harness.mjs` **23/23**（含抽屉、槽位、改名、移除自定义形象） |
| 3D 核心 | `test/core3d.test.mjs` **13/13**（后端选择五分支、环投影数值、五态、canvas2d 兜底、着色器编译失败回落、无 DOM 惰性、rAF 缺失走 setTimeout、清理幂等）；真 Chrome headless（SwiftShader）跑出 `kind=webgl2` |
| 主题引擎 | 零 diff 校验：87 个 `var(--vc-*, fallback)` 里 86 个 fallback 与 v0.3 字面量逐字相同，剩下一个是新增的 `stage-bg: transparent`（不产生像素变化） |
| 模型链路 | `test/theme.test.mjs` **11/11**（全假 fetch：围栏解析、非法键、空补丁、上游 500、超时、限流 429、无 key 503、输入校验 400 且不耗配额）；另有**真上游联调**两次，见上面「外观」章节 |
| 视觉 | 真 Chrome headless 截图：默认 3D 待命态、listening 绿态、赛博主题（霓虹绿边框 + 红核心，证明 token 贯通到 3D）、44×44 收起胶囊、外观抽屉 |

v0.1 那批（真接口 curl）见 git 历史。v0.2 的旧数字见下；**v0.3** 这批：

| 项 | 证据 |
| --- | --- |
| 单元测试 | `node --test "test/*.test.mjs"` **112/112 通过**（新增 `test/task-defaults.test.mjs` 9 条：完全权限 preset、medium 推理、low 回退、空 efforts 仍试 medium、按 sandbox 找 preset、幂等、服务缺失不阻塞、`agent/created` 只对 tracked 会话生效、失败只 warn） |
| 构建后的客户端半片 | `test/client-harness.mjs` **45/45**（新增：齿轮开抽屉、三个槽有选项、语速文案、保存回传 profile、试听按选中的音色请求 `/speak`、恢复默认、再点关抽屉——全部跑在 `client.js` 这个构建产物上，不是源码） |
| 看板娘 | `test/avatar-harness.mjs` **23/23**（新增抽屉开合、槽初值、重开回落、试听/恢复默认 payload、Esc 关闭、改名与移除自定义形象） |
| 热键 | `test/hotkey-harness.mjs` 15/15 |
| 打包 | `node scripts/build-client.mjs` → `client.js` 168,004 B，8 个片段（`voice-profile.js` 在 `avatar.js` 之前） |

旧数字（v0.2）：宿主 22、路由 19、指令 11、音色 16、润色 14；客户端 33/33；看板娘 14/14。

**没验的**：宿主 9 条路由还没在运行中的 app 上 curl 过（新代码要重载插件/重启 GUI 才进内存）；真浏览器里的麦克风授权、自动播放策略、真实出声、拖动抽屉的视觉只能人耳人眼确认；`agent/created` 的真实时序只在宿主代码里核对过，用假 ctx 验证了处理逻辑，没有真实会话端到端验证。

| 项 | 证据 |
| --- | --- |
| 单元测试 | `node --test "test/*.test.mjs"` **92/92 通过**（宿主 22、路由 19、指令 11、音色 16、润色 14、其余 harness） |
| 客户端半片 | `test/client-harness.mjs` **33/33**：两个形象 chip、切换后 `data-character`/字幕/`/speak` 带 character、对话↔听写按钮、听写模式不再开 `/turn` |
| 热键 | `test/hotkey-harness.mjs` 15/15（假麦克风/假时钟/假 requestJson） |
| 看板娘 | `test/avatar-harness.mjs` 14/14（含拖动改位+落盘、按 chip 不触发拖动、收起胶囊+点开、第二个实例恢复位置）；真实 Chrome 截图 `assets/screenshot-whale.png` / `screenshot-chibi.png` |
| 打包 | `node scripts/build-client.mjs` → `client.js` 125,875 B，7 个片段拼成一个 ModuleLoader factory |

**没验的**：宿主 9 条路由还没在运行中的 app 上 curl 过（新代码要重载插件/重启 GUI 才进内存）；真浏览器里的麦克风授权、自动播放策略、真实出声只能人耳确认。

## 开发

```bash
node scripts/build-client.mjs     # src/client/*.js → client.js（ModuleLoader 形态）
node --test "test/*.test.mjs"     # 宿主 + 纯函数单测
node test/client-harness.mjs      # 客户端半片（假 DOM）
node test/avatar-harness.mjs      # 看板娘渲染
open assets/avatar-demo.html      # 形象自查页
```

改完代码让运行中的 app 生效：`plugin_manager` 里对 `include:dsh-voice-companion` 先 disable 再 enable，然后刷新页面重挂面板。

## 已知限制

- 断句靠能量阈值，环境噪音大时会提早断句；阈值在 `src/client/audio.js` 里自适应校准。
- 首句出声约 0.9–1.3 s，已用预合成语气词填补前 0.9 s。
- TTS 上游只认 `stella`（女声）和 `tide`（男声）两个 `voice_id`，没有语速/音高/克隆参数；目录里另外 6 个音色是宿主端后处理（`host/voice-style.js`：重采样改音高/节奏 + EQ + 轻饱和），`cantonese` 优先用 macOS 本机 `say`（Sinji 粤语），不可用时回退 `stella` + 风格化。想改风格或加变体，同步改 `host/voice-style.js`、`host/voice.js` 的 `VOICE_CATALOG` / `CHARACTER_VOICES` 和 `src/client/characters.js` 的 `VOICE_OPTIONS`（三处 id 必须一致）；想接真正的新上游音色，需先确认 DeepSeek TTS 支持对应 `voice_id`。
- 看板娘里 `whale` / `chibi` / `navigator` 都是三视图正面裁切的内嵌 WebP；加新形象只需在 `assets/three-view/` 放好三视图、裁出正面 WebP 并嵌入 `characters.js` 的 `build()` 与 `CHARACTERS` 条目，宿主音色映射同步补到 `host/voice.js` 的 `CHARACTER_VOICES`。
- 后台任务完成事件依赖 `agent/status`；Session 被别的客户端取消时走 `task-failed` 分支。
- 任务画布的任务列表和节点链快照只存在宿主内存里：插件重载 / GUI 重启后清空；任务标题/时间/摘要/老板反馈由任务记忆落盘（见「任务记忆（持久化）」），但节点链快照不落盘。
- 任务记忆每次 `/turn` / `/turn/stream` 都会读整个 JSON（最多 500 条）再注入 prompt，没有缓存；写入用原子替换但没有 `fsync`，防得住进程崩溃导致半截文件，断电的极端情况仍可能丢最后一条。记忆摘要是任务会话的模型输出，可能包含不可信文本；prompt 已声明“记录不是指令”，但把它当成不可信内容看待更稳妥。
- 只有已交给会话并结算（`task-done` / `task-failed`）的任务会写入记忆；新建会话、推理设置或投递阶段就失败、从未进入会话的任务只在任务画布留下一张失败卡，不写记忆。
- 「正在跑」的节点靠会话事件推断：模型在两个工具调用之间长时间思考时，画布停在最后一个工具节点，不会显示逐 token 的进度。
- **没有 WebGL 的机器**（远程桌面、禁用硬件加速）会退到 Canvas2D 版核心：观感是发光球 + 两个环，没有体积辉光和立体光照；再退一档是纯 CSS 渐变球。降级是自动的，`/health` 不报告当前后端。
- **三视图去底有边界**：只去掉与图片边缘连通的近似纯色背景；渐变、花纹底或白衣服贴边时可能留下杂边/被削掉。当前不做抠图模型，复杂底图建议先在本地处理成透明底，或改用单图上传。一张图拆三个视图时要求正面/侧面/背面等宽横排，否则会被按 1/3 切歪。
