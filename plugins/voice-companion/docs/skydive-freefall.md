# 从 Skydive / Freefall 借来的交互（v0.10）

参考（2026-12 公开资料）：

- OpenAI Skydive：ChatGPT for Mac 的语音 + 屏幕代理，自然语言直接让电脑办事，安全叫停是核心体验。
- [Freefall](https://github.com/walidboulanouar/freefall)：MIT 开源的 Skydive 替代品，README 里列出了几项和「语音伙伴」直接相关的设计：instant commands（固定语法，不调模型）、独立决策模型、流式执行、双 Esc 停止一切、桌面伙伴七态（倾听光圈跟音量、思考、工作、报错抖一下、完成落地）、本地 STT、先征得屏幕/语音上传同意。

我们的插件是 DSH 页面内的语音管家，不是桌面控制代理，所以只取能落地的部分：

| Freefall / Skydive 的做法 | 在 voice-companion 里的落地 | 代码 |
| --- | --- | --- |
| Instant commands，不调模型 | 对话中点名即用的固定口令：`停` / `别说了`（停播 + 中止本轮）、`再说一遍`（重播上一段回复）、`挂断`（结束通话）。只在整句精确匹配时拦截，普通句子仍交给模型 | `src/client/instant.js`、`src/client/index.js` |
| Esc twice stops everything | 1 秒内连按两次 Esc：停播、中止本轮流、并通过宿主 `/send` 取消所有运行中的语音派发任务，面板提示「已叫停」 | `src/client/index.js`（`panicStop`） |
| 倾听光圈随音量 | 音频引擎在 listening 阶段也把麦克风电平送到面板，`--vc-level` 驱动舞台声波/光晕与角色发光 | `src/client/audio.js`、`src/client/avatar.js` |
| 桌面伙伴状态 | 保留五态之外补上任务运行中指示（`data-working`）、任务完成「落地」脉冲（`data-landed`）、报错只抖一次 | `src/client/avatar.js` |
| 多模型 / 本地 STT | SenseVoice 本地听写、DeepSeek 流式对话 + 逐句 TTS、出声即打断并要求宿主 abort 上游；顺带修好 `remote.speech` 注入后未被引擎读取、一直走 `/transcribe` 回退的问题 | `src/client/audio.js`、`src/client/index.js` |
| 屏幕捕获、系统级鼠标键盘操作、完整 Live 语音 | **不做**：插件运行在 DSH Web 页面内，拿不到系统权限；DeepSeek 公开 API 也没有 speech-to-speech Realtime 端点 | 见 `docs/realtime.md` |

## 口令边界

只拦截「整句就是口令」的情况（去掉标点/空格/语气词后匹配），避免把「停止服务会怎么样」这类正常问题误判成口令。完整规则和单测在 `src/client/instant.js` 与 `test/instant.test.mjs`。

## 双 Esc 的边界

- 单次 Esc 仍留给设置抽屉/任务视图关闭；只有 1 秒内第二次 Esc 才触发叫停。
- 只取消本插件在 `/tasks` 里记录、且状态为 `running` 的语音派发任务；不会碰其它手工会话。
- 宿主不可达时仍会本地停播并提示「已叫停」，取消任务尽力而为。
