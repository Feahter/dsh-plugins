# dsh-search-center · 搜索中心

把 DeepSeek Harness 的搜索能力收拢成一次安装即可用的插件：文本搜索、网页抓取、文搜图、以图搜图，再加一个只读状态诊断。需要 DSH `>=0.2.3-alpha.1 <0.5.0-0`、Node `>=22.15`。

| 能力 | 对外工具 | 提供方 |
|---|---|---|
| 文本搜索 | 内置 `web_search` | DeepSeek Search API（`deepseek-search-api`）：多查询、`site:` / `-site:` / `lang:` / `after:` / `before:` 等查询语法，返回结构化来源 |
| 网页抓取 | 内置 `web_fetch` | 默认本地匿名 HTTP（免费）；可在「网页搜索与获取」设置里切到 DeepSeek Fetch API |
| 文搜图 / 以图搜图 | `web_image_search` | DeepSeek Search API 的 `text_to_image` / `image_to_image` |
| 状态诊断 | `web_search_status` | 只读检查提供方、当前路由的认证就绪度、图片搜索凭据与端点；不联网、不耗额度 |

文本搜索与抓取仍是 DSH 原生工具，插件通过 bundle patch 钉住默认提供方，并补充两个新工具。

## 安装

- 从市场安装，或 `dsh plugin install "git+https://github.com/Feahter/dsh-plugins.git#<commit>&path:/plugins/search-center"`。
- 启用 bundle 后自动生效：`plugins/search-center/cordis.patch.yml` 写入 `web` 的默认选择，并插入 `search-center` 行。
- 本地开发：把 `dsh-search-center` 以 `link:` 加进 profile 的 `package.json` 依赖，并加入 `dsh.profile.bundles`。

## 默认搜索提供方与计费（安装前请读）

- bundle patch 把内置 `web` 行设为 `searchProvider: deepseek-search-api`、`fetchProvider: http`。因此在 DSH 设置「网页搜索与获取」（英文界面 **Web search and fetch**）里，**搜索与抓取提供方菜单**不再提供 **Automatic**；但选用 DeepSeek 搜索提供方时，**Billing（计费）菜单**仍保留 **Automatic / 自动**、已登录的 DeepSeek 账号与 DeepSeek API Key，默认是 Automatic。开启后，在 DeepSeek 模型路由上，`web_search` 从内置 legacy 服务端搜索（不按每次搜索收费，但计入该轮模型 token）切到按成功请求计费的 DeepSeek Search API；其他模型路由原本就使用 Search API。文本搜索需要 DeepSeek 账号登录或 API Key。`web_fetch` 默认走免费的本地匿名 HTTP 抓取。
- 恢复搜索提供方的 Automatic（同时保留免费本地 HTTP 抓取）：在你自己的 profile `cordis.patch.yml` 覆盖 `web` 行时**只写 `fetchProvider: http`**，不要写 `searchProvider`：

```yaml
- id: web
  name: '@deepseek-ai/dsh-web'
  config:
    fetchProvider: http
```

- profile patch 对 `web` 行是**整行替换**，不是深合并：只写一个字段就是只设一个字段，另一个字段回到未设置（即自动选择）。若要像 bundle 默认那样固定搜索提供方，就需要同时写 `searchProvider` 与 `fetchProvider`。
- 也可以在设置页选择其他已注册的搜索提供方；`web_fetch` 可切换为 DeepSeek Fetch API（计费）。

## 配置

在 profile 的 `cordis.patch.yml` 里按行 id 覆盖，都有默认值：

```yaml
- id: search-center
  name: 'dsh-search-center'
  config:
    count: 10              # 默认返回图片条数，1–50
    timeoutMs: 60000       # 图片搜索请求超时，1000–600000
    maxImageBytes: 33554432 # 本地/data URL 图片上限，默认且最大 32 MiB
    summaryMaxChars: 1200  # 每条结果的摘要截断长度，100–5000
    billing: auto          # auto | account | api-key：图片搜索用哪份 DeepSeek 凭据付费
    allowedImageDirs: []   # 会话工作区之外额外允许读取的绝对目录列表；默认空
```

- `maxImageBytes` 超过 32 MiB 或小于 1 KiB 时回落到默认值 32 MiB（受 API 单图 32 MiB / 请求体 48 MiB 限制）。
- `allowedImageDirs` 只接受绝对路径；相对路径和非法值会被忽略。

## 凭据与计费

- 图片搜索复用宿主 `ctx.deepseekAuth`：默认配置下与 `dsh-web-deepseek-api` 使用同一份 DeepSeek 账号登录或 API Key。端点跟随为所选凭据类型**已连接的 DeepSeek 模型路由部署**所登记的 `baseURL`（API Key 还包括其密钥引用），请求路径为 `/v1/tools/search`；没有对应连接时，API Key 回落到官方 `https://api.deepseek.com` 与 `DEEPSEEK_API_KEY`，账号回落到 `DEEPSEEK_BASE_URL`（未设置则为同一官方端点）。**它忽略 `dsh-web-deepseek-api` 的 `searchBaseURL` / `searchApiKeyEnv` / `searchBilling` 覆盖**，由本插件的 `billing` 配置决定走账号还是 API Key。插件不保存、不输出密钥。
- 没有可用凭据时，`web_image_search` 会按 `billing` 报错：`account` 提示登录账号，`api-key` 提示在 Models 页配置 API Key，`auto` 两者都提示。HTTP 401 会尝试作废这次使用的凭据并按其类型给出提示；402/408/413/429/5xx 给出对应提示。
- DeepSeek Search API（文本与图片）按成功请求计费；受账号级 QPS 限制，具体额度见 DeepSeek 官方文档，429 时等待后重试。
- 本地 HTTP 抓取免费；DeepSeek Fetch API 按成功请求计费（$0.75 / 1000 次）。用哪个抓取提供方由「网页搜索与获取」设置决定。
- 图片限制（由 API 校验）：JPEG / PNG / GIF / WebP，单张 ≤ 32 MiB、边长 10–8192 像素；图片 URL ≤ 8192 字符且不含用户名密码；请求体 ≤ 48 MiB。

## 工具

### `web_image_search`

- **文搜图**：只传 `query` → `text_to_image`。
- **以图搜图**：传 `image`（http(s) URL、会话工作区内的本地文件路径，或 `data:image/...;base64,...`），可加 `query` 辅助文本、`region` 相对坐标裁剪（`x_min/y_min/x_max/y_max`，0–1）→ `image_to_image`。
- 可选 `count`（1–50，默认取配置的 `count`）、`need_content`（必须是布尔值，默认 false，通常不需要）。
- **参数严格校验**：根参数必须是对象，拒绝未知字段；`query` / `image` 若出现必须是非空字符串，`need_content` 必须是布尔值，`count` 必须是 1–50 的整数，`region` 只允许四个坐标键且必须在 0–1、`x_max > x_min`、`y_max > y_min`。校验在任何文件读取、鉴权或网络请求之前完成。
- **本地文件安全边界**：相对路径按会话工作目录解析；只允许读取会话工作目录或 `allowedImageDirs` 内的普通文件，经 `realpath` 解析后再次校验，阻止符号链接逃逸到目录之外。最终以 `O_NOFOLLOW` 打开解析后的文件，并在同一句柄上 `stat` / 读取，拒绝校验后被替换为符号链接的竞态。本地路径仅适用于本地执行主机；会话在其他执行主机上、或查询执行主机信息失败时都会拒绝本地路径，请改用 URL 或 data URL。
- **图片类型校验**：本地文件与 data URL 读取后先校验 magic bytes（JPEG / PNG / GIF / WebP），不是图片或 base64 非法会直接拒绝，不会上传；大小上限在解码前后都检查。
- 返回每条结果的页面链接，以及图片 / 缩略图 / 原图链接、alt、摘要、日期、站点与 rerank 分数；`content` 为对象数组时会提取 `text` 部件（图片部件取 `img_alt`）；输出带外部内容不可信提示与引用提醒。
- 会自动把当前用户问题的前 128 字符作为 `ori_question` 带上，帮助理解搜图意图。

### `web_search_status`

只读诊断，用于排查「搜索工具报缺少凭据」或确认当前配置：

- 列出已注册的搜索 / 抓取提供方；
- 检查 `web_search` / `web_fetch` 在当前模型路由下的认证就绪度；`ready=false` 时内置工具不会在该路由暴露，但 `ready=true` 只表示选中的提供方没有报告缺少认证，**提供方选择失败与密钥有效性不在检查范围内**，调用时仍可能报错；
- 列出图片搜索允许的凭据类型（account / api-key）、是否已配置、各自端点和 API Key 引用名。就绪判断与真正调用时的 `authorize` 顺序一致：遇到 unresolved 立即停止并判为未就绪，`configured()` 抛错立即停止，首个已配置的候选即判为就绪，后续候选不再读取；
- 给出按 `billing` 区分的下一步修复提示。它只查配置，不验证密钥有效性，也不发网络请求。

## 验证

```bash
cd plugins/search-center
npm test
```

单测覆盖：工具注册与 host 标记、配置边界与 `allowedImageDirs` 归一化、严格参数校验与「校验失败前不触发鉴权/网络」、查询长度的 Unicode 码点计数与 `ori_question` 截断、图片大小上限的字节格式化、文搜图/以图搜图请求体、`content` 对象数组与畸形结果项、本地文件的工作区限制/白名单/符号链接逃逸/非本地主机与主机查询异常拒绝、本地与 data URL 的 magic bytes 与非图片拒绝、缺凭据的 `billing` 差异提示、401 作废凭据、408/413/429/504 等错误提示、异常响应体、状态诊断的短路顺序/异常分支/文案。

## 范围与限制

- 本插件聚焦 DeepSeek 官方搜索栈与 DSH 原生 `web_search` / `web_fetch`。第三方搜索引擎的 HTML 抓取（例如 multi-search-engine 技能里的 17 个引擎）不在插件内；需要时仍可用该技能配合 `web_fetch` / 浏览器完成。
- 状态诊断不验证密钥有效性、不预检配额，也不覆盖提供方选择失败；真正的可用性以实际调用为准。
- `web_image_search` / `web_search_status` 声明为 `host: 'independent'`（不随执行主机切换，DSH 0.3.0-alpha.1 起支持）；本地图片文件只从本机读取。0.2.3-alpha.1–alpha.3 尚无远程执行主机；0.2.3-alpha.4 上该标记被忽略，DSH 会把工具包装成按主机解析的目标，远程会话里整个调用会被 `ENVIRONMENT_UNSUPPORTED` 拒绝（URL 与 data URL 也不可用）。0.3.0-alpha.1+ 的远程会话可用 URL / data URL，本地文件仍只读取本机。
- 不修改 DSH 上游代码，不写入 DSH 安装目录。

## 数据与隐私

只有执行 `web_image_search` 时，才会把查询文本、图片（或图片 URL / base64）、裁剪区域与 `ori_question` 发往 DeepSeek API；选择本地文件时，会读取会话工作区（或 `allowedImageDirs`）内该图片的字节并上传。凭据由宿主注入请求头，插件不落盘、不写入日志。`web_search` / `web_fetch` 的网络行为由宿主提供方决定（Search API 或本地 HTTP 抓取）。
