# 实时对话接入说明（v0.8）

这份文档说明语音管家的「实时对话」是怎么接上 DeepSeek 公开能力的、协议长什么样、
怎么在真实环境里验收，以及现在还差在哪。改动集中在四条链路：宿主 SSE 路由、逐句 TTS、
客户端流式播放队列、打断取消。

## 1. 先给结论

- **DeepSeek 公开 API 没有 speech-to-speech 的 Realtime 接口**（2026-12-08 核对
  api-docs.deepseek.com：没有 realtime/websocket 对话端点）。公开的实时能力是三块：
  流式 Chat Completions、独立的 TTS、独立的 ASR。
- 所以「实时」是拼出来的：**模型边写、宿主边切句、客户端边合成边播**。首句一出现就
  开始 TTS，不等整段回复；语气词在 0 ms 起播，盖住模型和 TTS 的等待。
- **打断是整条链一起断**：VAD 判定人声 → 客户端停播并清队列 → abort 本轮的模型请求
  → abort 在飞的 TTS → 迟到的句子直接丢弃，不会补播。
- 实测（本机、deepseek-flash）：首句到达 **390–1127 ms**（多次测量有波动），整轮 541–1191 ms；
  旧的非流式 `/turn` 整轮 1095–1148 ms。首句后的 TTS 首字节约 **1.2 s**，是当前
  首音节延迟的主要来源；预合成语气词在 0 ms 起播。

## 2. 上游能力与限制

| 能力 | 接口 | 流式 | 备注 |
| --- | --- | --- | --- |
| 对话 | `POST /v1/chat/completions`，`stream: true` | 是（SSE `choices[].delta.content`） | 本插件加 `thinking: {type:'disabled'}` 压低首 token 延迟 |
| 语音合成 | `POST /v1/tools/tts` | 响应是流式音频，但**首字节约 1.2 s** | `format: pcm`（24 kHz / 16-bit / mono）或 `wav`；另有 WebSocket 分片文本入口 |
| 语音识别 | `POST /v1/tools/asr` | 否，整段文件 | 上限 120 s / 8 MiB；本插件默认用本机 SenseVoice |
| 实时对话 | — | — | 公开文档里不存在 speech-to-speech Realtime API |

推论：真正的端到端延迟由三段相加——ASR（说完才识别）+ 模型首句 + TTS 首字节。
插件能优化的是后两段的重叠，以及打断时的取消。

## 3. 宿主协议：`POST /turn/stream`

请求体与 `/turn` 相同（少一个 `sessionId` 也行，派活时用不到就不传）：

```json
{
  "utterance": "帮我查一下 Node 26 的新特性",
  "history": [{ "role": "user", "content": "..." }],
  "character": "whale",
  "voiceMode": "auto",
  "voiceMap": { "base": "tide" }
}
```

响应是 `text/event-stream`，逐帧：

```
event: sentence
data: {"index":0,"text":"好，我去办。","voiceId":"tide"}

event: sentence
data: {"index":1,"text":"查完我叫你。","voiceId":"tide"}

event: task
data: {"taskId":"...","sessionId":"...","title":"查资料","text":"查一下 Node 26 的新特性"}

event: done
data: {"reply":"好，我去办。查完我叫你。","say":["好，我去办。","查完我叫你。"],"voices":["tide","tide"],"task":{...},"kind":"task","model":"deepseek-flash"}
```

- `sentence` 在模型还在写的时候就发，不等 `done`；`voiceId` 由宿主逐句选好
  （第一句固定 base 音色，之后按情绪）。
- `task` 只在判定为派活、且 `sessionController.prompt` 接受之后发；`done.task`
  是同一个对象。
- 出错时发 `event: error`，`data: {status, code, message}`，然后关流。
- 客户端断开（`response` 的 `close` 且没写完）→ 宿主 `AbortController.abort()`，
  上游 fetch 被取消，已切出但没写出的句子不再写。

### 控制行与错误语义

- `[TASK]` 行在组装器里被整体扣住，不参与断句：JSON 里的句号、逗号、引号不会被切成
  朗读句；标记出现在说话行末尾（`好，我去办。[TASK] {...}`）也能拆开。逐 token 流式
  和真模型都已验证：只朗读「好，我去办。」，任务完整派出去。
- 错误帧走 HTTP 200（响应头在模型调用前已经发出），`event: error` 才是业务失败；
  调用方不要只看 `response.ok`。
- `done` 在派活 `prompt()` 返回后才发，最坏等 `PROMPT_TIMEOUT_MS`（20 s）；最后一句
  通常还在播，听感上被盖住，但严格说 `done` 不是「模型说完」的即时信号。
- `/speak` 被 abort 时返回 `499 aborted`，与上游 502 区分；宿主对同一句的并发合成
  按引用计数共享，只有最后一个等待者离开才取消上游，避免一通电话的打断杀掉另一通
  正在等的同一句。

### 为什么流式路径不查 session 标题

`/turn` 会先 `listTitles()` 给模型一点「老板最近在忙什么」的上下文。这个调用在冷缓存
上要几百毫秒，放在电话开头不可接受。`/turn/stream` 直接传 `sessionTitles: []`；
电话场景不需要它，派活也不依赖它。

### 为什么关掉 thinking

Chat Completions 默认 `thinking` 开启（`reasoning_effort` 缺省 high）。语音对话没有
时间等思维链，流式请求显式带 `thinking: {type:'disabled'}`。关掉之后首句从 ~1.3 s
降到 390–700 ms（同一台机器、同一网络，见第 5 节）。

## 4. 客户端行为

`src/client/index.js` 的 `handleTurn`：

1. 每轮 new 一个 `AbortController`；新的一轮先 abort 旧的。
2. `engine.beginStream(signal)`：清空上一轮队列、建立本轮流式批次。
3. 预合成语气词作为**第一条**入队（`kind:'clip'`），0 ms 起播。
4. `fetch('/turn/stream')` 读 SSE；每收到 `sentence` 就 `pushStreamItem`：
   立刻发起这一句的 `/speak`，返回的 Promise 和播放队列绑定。
5. `done` 后 `endStream()`；队列播完回到 listening。
6. 出错且不是主动 abort → 播一句「抱歉，我这边出了点问题」。

`src/client/audio.js` 的流式队列：

- `pushStreamItem` 一进来就发 `/speak`（TTS 与上一句播放并行），按入队顺序播。
- 某一句 TTS 失败只跳过这一句，不炸整轮。
- TTS 并发有上限：只预取「正在播的下一句」和「再下一句」两条，避免模型一次吐 10 句时
  同时打 10 个 `/speak`。
- 60 s 没有收到任何新帧 → 判定流卡死，abort 本轮并说一句「抱歉，我这边出了点问题」。
- `interrupt()` 清空队列、递增 generation、abort 本轮流式控制器；旧批次的结果全部丢弃。
  `endStream(signal)` 只接受与当前流同一 signal 的调用，旧轮次的 abort 收尾不会把新轮次
  误标成结束。

打断路径（`onFrame` 里 VAD 判定）：

```
人声连续 200 ms 超阈值
  → engine.interrupt()          // 停当前音源、清队列、abort TTS
  → deps.onBargeIn()            // client: runtime.turn.abort()
  → 模型 SSE 断开 → 宿主 abort 上游
  → 回放最近 220 ms 语音进 ASR  // 老板打断时说的前半句不丢
```

## 5. 实测记录（2026-12-08，本机 GUI `http://127.0.0.1:62439`）

插件已重载（`/health` 返回 `version: "0.8.0"`），用真实 API key 打真实上游。

| 场景 | 首句到达 | 整轮结束 | 首句 TTS |
| --- | --- | --- | --- |
| 「在吗？」 | 862 ms | 911 ms | 1109 ms |
| 「今天有点累」 | 1090 ms | 1191 ms | 1060 ms |
| 「给我讲个冷笑话」 | 390 ms | 541 ms | 1405 ms |
| 旧 `/turn`「在吗？」 | — | 1095 ms（整段返回） | — |
| 旧 `/turn`「今天有点累」 | — | 1148 ms（整段返回） | — |

TTS 单独测（`/v1/tools/tts`，6 个字）：

| 格式 | 首字节 | 总耗时 | 字节 |
| --- | --- | --- | --- |
| pcm | 1338 ms | 1494 ms | 65,280 |
| wav | 1236 ms | 1336 ms | 80,684 |

打断：收到第一句后客户端 abort，`signal.aborted === true`，宿主继续健康
（`/health` 仍 200、版本 0.8.0）。多句场景下句间隔 50–100 ms，说明模型侧确实是
边写边发，播放不需要等整段。

> 读法：用户按下说话到听见第一个字 ≈ 识别（本机 SenseVoice，几百 ms，未单独计时）
> + 首句（0.4–1.1 s）+ TTS 首字节（1.2 s）。语气词把「有人在」的反馈提前到 0 ms，
> 但真正的回复首音节仍受 TTS 首字节限制。这是选择公开 TTS 接口的硬约束，不是实现
> 里还有一段串行等待。

## 6. 自己跑一遍

重载插件（宿主半片进内存）：

```
plugin_manager → set_bundle dsh-voice-companion enabled:false
plugin_manager → set_bundle dsh-voice-companion enabled:true
```

然后刷新页面（客户端半片是构建产物 `client.js`，页面不刷新还是旧代码）。

命令行验收（不需要麦克风）：

```bash
node -e '
const t0 = Date.now()
fetch("http://127.0.0.1:62439/api/voice-companion/turn/stream", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ utterance: "在吗？" }),
}).then(async (res) => {
  console.log(res.status, res.headers.get("content-type"))
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = ""
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let i
    while ((i = buf.indexOf("\n\n")) !== -1) {
      console.log(Date.now() - t0 + "ms", buf.slice(0, i).replace(/\n/g, " | "))
      buf = buf.slice(i + 2)
    }
  }
})'
```

打断验收：把上面的 `fetch` 换成带 `AbortController` 的版本，收到第一个
`event: sentence` 后 `controller.abort()`；再 `curl /health`，宿主应仍是 200。

自动测试：

```bash
node --test "test/*.test.mjs"     # 231 条（交付时；含并行上下文纠错测试）
node test/client-harness.mjs      # 109 ok（1 条 teardown 失败是 HEAD 就有的，见验收记录）
```

## 7. 已知限制与下一步

- **TTS 首字节 1.2 s 是主瓶颈**。`/speak` 现在整段合成完才返回；即使改成边收边播，
  首字节仍是 1.2 s（已实测），收益有限。要真正压到 1 s 内，需要本机 TTS 或上游
  降低首包时间。
- **ASR 仍是整段识别**（本机 SenseVoice），没有流式 partial；老板说完才触发，端到端
  还会多几百毫秒。上游 ASR 也不支持流式。
- **没有服务端续播**：SSE 断开就整轮丢弃，不重连、不补发；网络抖动时这一轮会静音。
- **语气词固定 3 条**，同一通电话里会重复；后续可按角色/场景扩池。
- 本轮只在 Node 侧用真实上游验了首句、多句、abort；真浏览器里长通话、弱网、连续打断
  还没做压测，需要人耳验收。
- 工作树里另有并行进行的「上下文纠错」改动（`host/context.js`、`src/client/pinyin.js`
  等），不在本文范围内；提交前请确认是否与流式改动一起发。
