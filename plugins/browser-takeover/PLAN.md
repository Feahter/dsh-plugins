# Browser Takeover — 落地方案（M0）

> 状态：M1a/M1b 已实现，M2 打包完成，尚未发布。细节见 [HANDOFF.md](HANDOFF.md)。上级需求：把 ChromeHelm（github.com/Bohanfree/chrome-helm，MIT，2026-12-07 首发）改造为 DSH 原生插件，落在本仓库 `plugins/browser-takeover`。
> 本文档自身不参与插件计数（`scripts/check-manifest.mjs`、`docs/verify-readme.mjs` 只统计含 `package.json` 的目录），因此可以在代码前先提交。

---

## 1. 一句话

**把 agent 接到你正在用的那个 Chrome 上，干完活自动收尾；需要你的时候，一个胶囊把控制权交还给你。**

现有 DSH 能力的缺口很明确：`web_fetch` 只取静态文本，`webpage` 是无头渲染（截图/PDF/取文），都不能**带着你的登录态去点、去填、去提交**。这个插件补的就是这一段。

### 与现有能力的边界

| 能力 | 已有工具 | 本插件 |
| --- | --- | --- |
| 抓静态页面 | `web_fetch` | 不做 |
| 无头渲染/截图 | `webpage` | 只在「需要登录态的画面」时才做 |
| 登录后交互 | 无 | **本插件** |
| 人工接管 | 无 | **本插件（胶囊）** |

### 与上游的关系

上游已经把最难的部分写完了：视口扫描、`@ref` 引用、Shadow DOM 穿透、帧路由、验证码过滤、租约清理。我们**只替换接入层**，不改页内引擎。MIT 许可，保留署名。

---

## 2. 名字与市场文案（可直接粘）

### 2.1 命名

- 插件目录：`plugins/browser-takeover`
- 包名：`dsh-browser-takeover`
- 英文标题：**Browser Takeover**
- 中文标题：**接管浏览器**

**为什么是这个名字**

1. **命中产品自己的词汇**：胶囊上写的就是「接管 / 交还 Agent」，名字、UI、文档一套词，用户不用建立第二套心智。
2. **带搜索意图**：英文含 `browser`，中文含「浏览器」——这是这个品类最直接的检索词；描述里再带 Chrome / 自动化 / 登录态，覆盖长尾。
3. **避开了重名**：「Browser Pilot」被 Firefox 扩展与 browserpilot.com 占用，「WebPilot」有 Chrome 商店扩展和论文同名，蹭这两个词只会给别人导流。
4. **诚实**：它确实会接管你的浏览器，把这件事写进名字，比叫「Browser Helper」然后让用户装完才发现更负责。

**备选（如果嫌 takeover 太硬）**：`browser-helm`（与上游 ChromeHelm 呼应，品牌向，但没有搜索意图）、`browser-control`（最直白，重名多）。**推荐维持 Browser Takeover。**

> 说明：以上是搜索意图与重名判断，没有拿关键词工具跑真实搜索量，属经验判断。

### 2.2 `package.json` 的 `market` 块

```jsonc
"market": {
  "title": { "en": "Browser Takeover", "zh": "接管浏览器" },
  "description": {
    "en": "Give the agent your real Chrome: existing logins, cookies, extensions and proxy settings — no re-authentication and no remote debugging port. It works in a separate unfocused background window: reads the viewport, clicks, fills and submits, keeps your main tab bar untouched, and closes the tabs it opened when the task ends. Actions are real DOM operations with almost no screenshots, so long multi-step runs stay cheap in context. When a login wall or CAPTCHA appears it stops and locks control to you: a capsule appears in the page corner — click Take over, finish, then hand it back, and only a real click can unlock. Native input and screenshots attach Chrome's debugger briefly and detach immediately. Limits: no CAPTCHA solving, no login bypass, no incognito tabs, Chrome 120+ and a one-time unpacked extension load.",
    "zh": "把 AI 接到你正在用的那个 Chrome 上：登录态、Cookie、扩展、代理全部现成，不用重新登录，也不开远程调试端口。默认在后台无焦点窗口里干活——读视口里的页面、点按钮、填表单、提交，主窗口标签栏不受打扰，任务结束自动关掉它开的标签。每一步都是页面内的真实 DOM 操作，几乎不截图，长流程更省上下文，适合无人值守跑批。遇到登录墙或验证码会停下，把控制权锁给你：页面右下角出现胶囊，你点「接管」处理完，再点「交还 Agent」继续，这个锁只有你能解开。需要原生级输入或截图时临时挂调试器，用完立即卸载。边界：不识别验证码、不绕过登录、不接管隐身窗口；需要 Chrome 120+ 并手动加载一次扩展。"
  },
  "category": "developer-tools",
  "keywords": ["browser", "chrome", "automation", "web-agent", "dom", "登录态"],
  "labels": ["beta"]
}
```

`description` 字段（package.json 顶层，给 npm/GitHub 用）：

> `Drive your own logged-in Chrome from DSH: background tabs, real DOM actions, automatic cleanup, and a human takeover capsule the agent cannot unlock by itself.`

`keywords`（≥3，仓库检查要求）：`dsh-plugin, dsh-bundle, browser, chrome, automation, web-agent, dom`

### 2.3 三条卖点（README 首屏 / 市场卡片副文案）

- **真机登录态，零迁移**：用你日常那个 Chrome，不复制 Cookie、不换 Profile、不开调试端口。
- **后台跑，自己收尾**：无焦点窗口 + 租约，任务结束自动关掉它开的标签，不弄乱你的标签栏。
- **你随时接管，AI 解不开**：登录/验证码卡住时锁给你，只有你真人点击才能交还。

---

## 3. 能力边界

### 3.1 V1 工具面：**只开 3 个**

| 工具 | 参数 | 行为 |
| --- | --- | --- |
| `browser_status` | `{}` | 只读自诊：扩展是否加载、bridge 是否在线、ownership、workspace 列表、可操作标签数、最近一次错误。**永不抛栈** |
| `browser_run` | `{ script, timeoutMs?=60000, workspace? }` | 在预置 helper 的 `AsyncFunction` 里跑一段 JS；返回 `{ ok, result, logs, truncated, elapsedMs }` |
| `browser_handoff` | `{}` | 把控制权锁给用户（对应 `ownership.set user`）。**只能锁、不能解** |

**为什么不是 20 个工具**：DSH 的 `run_code` 已经证明「一次调用跑一段程序」比逐步工具调用省 token 和往返；把 helper 摊成工具会复刻 MCP 的 token 税。省 token 的依据是上游 benchmark，本插件尚未进行对照测量。脚本里可用约 35 个 helper（`enterWorkspace / openTab / viewportSnapshot / click / fill / scroll / waitFor / screenshot / listTabs / closeTab / unloadTabs` 等），去掉 Zen 别名与 folder 系列（Chrome 没有嵌套分组，留着只会误导）。

### 3.2 明确不做

| 不做 | 原因 |
| --- | --- |
| 验证码识别/绕过 | 合规红线，上游也是拒绝的 |
| 登录自动化（填账号密码） | 交给用户自己；胶囊只在登录墙前停下 |
| 隐身窗口 | 上游硬性拒绝，保留 |
| Network/Console/性能面板 | 这是 DevTools 的活，不在本插件定位里 |
| 文件上传/下载 | 上游没有，V1 不做；需要时再评估 |
| 多浏览器/多账号并发 | 一台机器一把 bridge 锁，写操作全局串行 |
| 云端/无头服务器 | Native Messaging 必须由桌面 Chrome 拉起 |

---

## 4. 架构

### 4.1 两个阶段

**v0（先跑通，1–2 人日）**：沿用上游 Native Messaging。

```
DSH 插件 (index.js, Host 进程内)
  └─ fetch http://127.0.0.1:19333/rpc  (Bearer, 读 ~/.chrome-agent-bridge/bridge.json)
        └─ ChromeHelm Native Host ──NM──▶ MV3 扩展 ──▶ 页面
```

**v1（DSH 原生，3–5 人日）**：去掉 Native Messaging，插件自己托管 WebSocket。

```
DSH 插件 (ctx.webServer 或裸 http)
  └─ ws://127.0.0.1:<动态端口>  (token 由插件签发)
        └─ MV3 扩展 background.js (connectNative → WebSocket，约 50 行)
```

v1 的收益：不需要安装器、不写注册表/HKCU、不留第二个 Node 进程，插件卸载即干净；Chrome 关闭时 WS 断开，状态天然可知。风险：MV3 service worker 休眠，需 `chrome.alarms` 保活（上游已有 30s alarm），扩展 CSP 对 `connect-src` 默认不限制 localhost，需实测。

### 4.2 数据与目录

```
~/.dsh/browser-takeover/
  config.json    # 策略：allowlist / 只读模式 / 默认超时
  audit.jsonl    # 每次 browser_run：时间、目标站点、动作摘要、耗时；不记 token、不记表单值、不记页面正文
  state.json     # workspace ↔ tab 映射（插件侧）
```

### 4.3 依赖与安装

- Chrome 120+、Node ≥ 22.15（与仓库其他插件一致）
- 扩展必须**手动**加载一次（`chrome://extensions` → 开发者模式 → 加载已解压）；`browser_status` 要能精确说出缺哪一步
- 建议**换一把自己的扩展公钥**（现在沿用上游 key 会让 ID 仍是 `hicnee…`，等于共用身份）；换 key 后同步改 native host manifest 的 `allowed_origins`

---

## 5. 上游取舍（文件级）

| 处理 | 文件 | 说明 |
| --- | --- | --- |
| **保留** | `extension/content-core.js` | 视口扫描 / `@ref` / Shadow DOM / 验证码过滤，最值钱 |
| **保留** | `extension/content.js` | 胶囊 + 页内消息分发 |
| **保留** | `extension/page.mjs` | 帧路由、trusted 输入、截图 |
| **保留** | `extension/controller.mjs`、`workspaces.mjs` | 租约、接管、workspace |
| **保留（改常量）** | `extension/shared.mjs` | `VERSION`/`HOST_NAME`/`EXTENSION_ID` |
| **重写** | 传输层 | v0：插件内 120 行 RPC 客户端；v1：WS 服务端 |
| **重写** | 工具层 | 3 个工具 + helper 注入 |
| **丢弃** | `install_*.mjs` | 只留 native host 注册逻辑；去掉「写 5 个 agent 目录 + 复制扩展」 |
| **丢弃** | `skill/` | DSH 不用 skill 分发 |
| **丢弃** | `host/main.mjs` 的锁/生命周期 | v1 没有独立 host |
| **继承测试** | `test/controller.test.mjs`、`protocol.test.mjs`、`client-install.test.mjs` | 作为回归基线迁进 `plugins/browser-takeover/test/` |

**署名**：插件目录放 `THIRD-PARTY-NOTICES.md`，写明上游仓库、commit、MIT 全文；README 注明「页内引擎来自 ChromeHelm (MIT)」。

---

## 6. 安全模型

上游只有回环 + token，DSH 侧要补三件事：

1. **凭据**：v0 读 `bridge.json` 前校验 `0600` 与 owner；v1 由插件签发短时 token，写进 `chrome.storage.local`，不落盘明文。
2. **策略**：`config.json` 支持 `allowlist`（默认 `["*"]` 但首次调用时在 `browser_status` 里明示「当前为全站可写」）与 `readOnly` 开关；`browser_run` 在脚本执行前按 allowlist 拦 `openTab/navigate`。
3. **审计**：`audit.jsonl` 每次 run 一行，含站点、动作统计、耗时；绝不记 token、表单值、页面正文。

**无法解决、必须写进文档的**：脚本模式做不到逐动作确认，所以「提交/发布/删除」这类不可逆操作只能靠 allowlist、只读模式和交接锁兜底；页面正文是不可信输入，agent 同时具备读与写，存在提示注入面。

---

## 7. 里程碑

| 阶段 | 内容 | 工作量 | 验收 |
| --- | --- | --- | --- |
| **M0（本次）** | 命名 + 市场文案 + 本计划落盘 | 0.5d | 本文件 + `verify-readme` exit 0 |
| **M1 骨架** | `package.json`（含 market/engines/files）、`cordis.patch.yml`、`index.js`（只注册 `browser_status`）、`icon.svg`、`.verify-host.mjs` | 0.5d | 能装进市场；未装扩展时 status 返回结构化错误 |
| **M2 v0 适配** | RPC 客户端、helper 注入与沙箱、`browser_run`、超时/中断、输出截断 | 1.5d | 端到端 5 条全过 |
| **M3 加固** | 审计日志、allowlist、错误映射、Chrome 未启动自诊 | 1d | 异常路径测试 |
| **M4（可选）** | WS 自托管，去 Native Messaging | 3–5d | 无安装器也能连上 |
| **M5 上架** | 双语 README 表、`llms.txt`、index、`publish-index --check` | 0.5d | `drift=0` |

---

## 8. 验收标准

**仓库门**

```bash
node plugins/browser-takeover/.verify-host.mjs        # 插件自测：PASS
node scripts/check-manifest.mjs                       # 0 FAIL
node docs/verify-readme.mjs                           # 全部通过
node ~/.dsh/skills/plugin-release/scripts/publish-index.mjs --root . --check   # drift=0
```

**端到端（手工，记录原始输出）**

1. 未装扩展：`browser_status` 返回 `{ installed:false, hint:"chrome://extensions → 加载已解压" }`，不抛异常。
2. 装了扩展但 Chrome 未运行：返回 `chromeRunning:false` 与重试建议。
3. 正常：开临时 workspace → `openTab(example.com, active:false)` → `viewportSnapshot()` 含 `Example Domain` → 关闭；结束后标签数回到基线。
4. 接管：`browser_handoff()` 后写操作返回 `pausedByUser`，`browser_status` 显示 `ownership:"user"`；用户点「交还 Agent」后恢复。
5. 超时：`browser_run` 传入死循环脚本，60s 中止且不残留 debugger attach。

**安全验收**：日志里搜不到 token；`audit.jsonl` 无表单值与正文。

---

## 9. 风险与回退

| 风险 | 影响 | 处置 |
| --- | --- | --- |
| 扩展 sideload 门槛高 | 装了插件用不了，差评 | status 自诊 + 三步引导；长期考虑 Chrome Web Store（$5 + 审核） |
| 上游仅 1 天龄 | 可能大改或弃坑 | vendor 锁 commit，不追上游；只 cherry-pick 安全修复 |
| 提示注入 | agent 在登录态站点写入/外发 | allowlist + 只读模式 + 审计；文档明示 |
| MV3 休眠（v1） | WS 断连 | alarm 保活 + 断线重连；失败回退 v0 |
| 单 bridge 锁 | 两个 DSH 会话同时用会冲突 | 文档写清；workspace 租约已能共存，写操作仍串行 |

**回退**：M2 失败 → 保留 M1 的 `browser_status` 并明确返回「不可用」，不发布半成品；M4 失败 → 停在 v0。

---

## 10. 已定（2026-12-07）

| # | 决策 | 结果 |
| --- | --- | --- |
| 1 | 名字 | **Browser Takeover / 接管浏览器**，包名 `dsh-browser-takeover`，目录 `plugins/browser-takeover` |
| 2 | 扩展身份 | **生成自己的 RSA 公钥**（不再沿用上游）。扩展 ID：`faphpoegpfdnamcolmggameiblbofdfm`；私钥只在本机 `~/.dsh/browser-takeover-keys/extension-key.pem`（0600，**不进仓库**） |
| 3 | 分发 | 两条腿：V1 先手动加载；同步准备 Chrome Web Store（清单见 §11） |
| 4 | 回馈上游 | 先在本仓库稳定，M3 之后再挑通用部分（帧路由修复、macOS 测试）给 ChromeHelm 提 PR |

**由此产生的改动**：`extension/manifest.json` 的 `key` 换成新公钥；`shared.mjs` 的 `EXTENSION_ID` 换成上面的 ID；`HOST_NAME` 改为 `com.feahter.browser_takeover`；宿主与凭据目录从 `~/.chrome-agent-bridge` 改为 `~/.dsh/browser-takeover/`，避免与已装的上游 ChromeHelm 互相抢占锁与端口。

---

## 11. Chrome Web Store 准备清单

上架是**公开发布**，必须单独确认；下面是物料与流程，代码侧只需保证 `manifest.json` 可打包。

**代码侧**
- [x] 自己的 RSA 公钥（CWS 会重签并分配新 ID，公钥仅本地开发用）
- [ ] `manifest.json` 只声明实际用到的权限：`tabs, tabGroups, scripting, nativeMessaging, debugger, storage, webNavigation, alarms` + `host_permissions: http/https`
- [ ] 去掉 `key` 字段后再打包（商店构建不带 key，ID 由商店分配）
- [ ] 权限用途逐条写成商店文案（每项一句话，见下）

**商店物料**
- [ ] 图标：128×128 PNG（商店用）+ 小图标 16/32/48
- [ ] 截图：1280×800 至少 1 张（后台窗口干活 + 胶囊接管各一张）
- [ ] 视频（可选）：30 秒「安装 → 开页 → 接管」
- [ ] 隐私说明：**收集的数据：无**；所有请求只在 `127.0.0.1`，不向任何服务器发送页面内容
- [ ] 单一用途声明：「在用户授权下操作其本机 Chrome 完成网页任务」
- [ ] 权限理由：
  - `debugger`：仅在截图/原生输入时临时附加，用完立即 detach
  - `nativeMessaging`：与本机 DSH 进程通信，不连接外网
  - `host_permissions`：用户指定站点上的 DOM 读取与交互
- [ ] 审核账号：给审核员一份「不装 DSH 也能验证扩展可加载」的说明（扩展在无宿主时应显示未连接，不报错）

**流程**
1. 注册开发者账号（一次性 $5）→ 2. 打包 zip（`npm run pack` 待加）→ 3. 填商店条目 → 4. 提交审核（首次 1–3 工作日）→ 5. 通过后把商店 ID 写回 `shared.mjs` 与 native host manifest 的 `allowed_origins`

> 注意：商店版与解压版的扩展 ID 不同，`allowed_origins` 必须同时包含两个 ID，否则装了商店版连不上宿主。

---

## 12. 实施顺序（修订）

原 M1「骨架 + status」与上架耦合太紧（只有 status 的插件上市场没有意义），调整为：

1. **M1a（本次）**：插件宿主半边 —— `index.js` + `lib/bridge.mjs` + `lib/helpers.mjs` + `runner-worker.mjs` + `icon.svg` + `README.md` + `.verify-host.mjs`（用假 bridge 测试）。**不写 `package.json`**，避免插件计数先于功能上线。
2. **M1b**：vendor 扩展与宿主（换 key、换目录、写安装器），手动加载扩展后跑通 `browser_status`。
3. **M2**：`browser_run` 端到端 + 审计 + allowlist，补 `package.json` 并一次性上架（index / 双语 README 表 / llms.txt）。
4. **M3**：CWS 物料与提交。
