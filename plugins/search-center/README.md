# dsh-search-center · 搜索中心

把 DeepSeek Harness 的搜索能力收拢成一次安装即可用的插件：文本搜索、网页抓取、文搜图、以图搜图，再加一个只读状态诊断。

| 能力 | 对外工具 | 提供方 |
|---|---|---|
| 文本搜索 | 内置 `web_search` | DeepSeek Search API（`deepseek-search-api`）：多查询、`site:` / `-site:` / `lang:` / `after:` / `before:` 等查询语法，返回结构化来源 |
| 网页抓取 | 内置 `web_fetch` | 默认本地匿名 HTTP（免费）；可在「网页搜索与获取」设置里切到 DeepSeek Fetch API |
| 文搜图 / 以图搜图 | `web_image_search` | DeepSeek Search API 的 `text_to_image` / `image_to_image` |
| 状态诊断 | `web_search_status` | 只读检查提供方、当前路由就绪度、图片搜索凭据与端点；不联网、不耗额度 |

文本搜索与抓取仍是 DSH 原生工具，插件通过 bundle patch 钉住默认提供方，并补充两个新工具。

## 安装

- 从市场安装，或 `dsh plugin install "git+https://github.com/Feahter/dsh-plugins.git#<commit>&path:/plugins/search-center"`。
- 启用 bundle 后自动生效：`plugins/search-center/cordis.patch.yml` 写入 `web` 的默认选择，并插入 `search-center` 行。
- 本地开发：把 `dsh-search-center` 以 `link:` 加进 profile 的 `package.json` 依赖，并加入 `dsh.profile.bundles`。

## 配置

在 profile 的 `cordis.patch.yml` 里按行 id 覆盖，都有默认值：

```yaml
- id: search-center
  name: 'dsh-search-center'
  config:
    count: 10              # 默认返回图片条数，1–50
    timeoutMs: 60000       # 图片搜索请求超时，1000–600000
    maxImageBytes: 33554432 # 本地/data URL 图片上限，默认 32 MiB
    summaryMaxChars: 1200  # 每条结果的摘要截断长度，100–5000
    billing: auto          # auto | account | api-key：图片搜索用哪份 DeepSeek 凭据付费
```

bundle patch 默认把内置 `web` 行设为 `searchProvider: deepseek-search-api`、`fetchProvider: http`；如果你自己的 profile 也写了 `web` 行，profile 优先。

## 凭据与计费

- 图片搜索复用宿主 `ctx.deepseekAuth`：DeepSeek 账号登录或 API Key 自动选择，和 `dsh-web-deepseek-api` 同一份凭据；端点跟随当前部署 origin 的 `/v1/tools/search`。插件不保存、不输出密钥。
- 没有可用凭据时，`web_image_search` 会报错并提示登录账号或在 Models 页配置 API Key；HTTP 401 会尝试作废这次使用的凭据，402/429/5xx 给出对应提示。
- DeepSeek Search API（文本与图片）按成功请求计费；Search API 账号级限流约 5 QPS。
- 本地 HTTP 抓取免费；DeepSeek Fetch API 按成功请求计费（$0.75 / 1000 次）。用哪个抓取提供方由「网页搜索与获取」设置决定。
- 图片限制（由 API 校验）：JPEG / PNG / GIF / WebP，单张 ≤ 32 MiB、边长 10–8192 像素；图片 URL ≤ 8192 字符且不含用户名密码；请求体 ≤ 48 MiB。

## 工具

### `web_image_search`

- **文搜图**：只传 `query` → `text_to_image`。
- **以图搜图**：传 `image`（http(s) URL、本地文件路径或 `data:image/...;base64,...`），可加 `query` 辅助文本、`region` 相对坐标裁剪（`x_min/y_min/x_max/y_max`，0–1）→ `image_to_image`。
- 可选 `count`（1–50，默认 10）、`need_content`（默认 false，通常不需要）。
- 返回每条结果的页面链接，以及图片 / 缩略图 / 原图链接、alt、摘要、日期、站点与 rerank 分数；输出带外部内容不可信提示与引用提醒。
- 会自动把当前用户问题的前 128 字符作为 `ori_question` 带上，帮助理解搜图意图。

### `web_search_status`

只读诊断，用于排查「搜索工具报缺少凭据」或确认当前配置：

- 列出已注册的搜索 / 抓取提供方；
- 检查 `web_search` / `web_fetch` 在当前模型路由下的就绪度（原生工具只在选中提供方可用时暴露）；
- 列出图片搜索允许的凭据类型（account / api-key）、是否已配置、各自端点和 API Key 引用名；
- 给出下一步修复提示。它只查配置，不验证密钥有效性，也不发网络请求。

## 验证

```bash
cd plugins/search-center
npm test
```

单测覆盖：工具注册与清单、参数校验（缺查询、非法 count、region 边界、文件不存在、URL 凭据、超限 data URL）、鉴权请求与请求体、文搜图/以图搜图请求体、401 作废凭据、错误响应提示、异常响应体、状态诊断的就绪 / 缺失 / 异常分支。

## 范围与限制

- 本插件聚焦 DeepSeek 官方搜索栈与 DSH 原生 `web_search` / `web_fetch`。第三方搜索引擎的 HTML 抓取（例如 multi-search-engine 技能里的 17 个引擎）不在插件内；需要时仍可用该技能配合 `web_fetch` / 浏览器完成。
- 状态诊断不验证密钥有效性、不预检配额；真正的可用性以实际调用为准。
- 不修改 DSH 上游代码，不写入 DSH 安装目录。

## 数据与隐私

只有执行 `web_image_search` 时，才会把查询文本、图片（或图片 URL / base64）、裁剪区域与 `ori_question` 发往 DeepSeek API；凭据由宿主注入请求头，插件不落盘、不写入日志。`web_search` / `web_fetch` 的网络行为由宿主提供方决定（Search API 或本地 HTTP 抓取）。
