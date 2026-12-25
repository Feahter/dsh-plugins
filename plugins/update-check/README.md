# dsh-update-check

DSH Desktop 的「版本更新」面板。除了检查 electron-updater 更新源，它还能把「从 GitHub 下载 DSH 源码 → 本机编译打包 → 校验 → 退出应用后替换安装」固化成插件内置的**源码编译更新**方式。

```
侧边栏「版本更新」
├─ 当前版本   v0.4.0-alpha.1        ← 读安装包本体（Info.plist / 打包 manifest），不是猜的
├─ 最新版本 / 更新源                  ← 读 electron-updater 更新源（app-update.yml）
├─ [立即更新 / 下载安装包] [重新检查]
├─ 源码编译更新（当 Host 提供 source 状态时显示）
│  ├─ 源码版本 dsh-v0.4.0-alpha.1、仓库、工作目录
│  ├─ 阶段：准备 → 拉取源码 → 检测运行时 → 安装依赖 → 编译并打包 → 校验产物（每阶段显示耗时）
│  ├─ 构建进度：下载百分比/对象/已下载字节/速度、依赖解析/下载/写入计数、编译已输出行数
│  ├─ 当前阶段已用时间、总用时、最近一行输出
│  ├─ 成功后的 .app/.dmg 路径与校验时间；待安装时的安装日志/备份路径
│  ├─ 构建日志尾部（最近 24 行）
│  └─ [源码编译更新 / 安排安装更新 / 取消构建 / 取消已安排的安装]
```

## 两种更新方式

### 1. 应用内更新器（原有）

当更新源来自应用自己的 `Resources/app-update.yml` 时，点击按钮通过
`window.dshDesktop.updates.open()` 交给桌面端自带的更新器完成下载、校验、重启。插件不替换应用文件。

### 2. 源码编译更新（新增）

点击「源码编译更新」后，Host 在后台执行固定流水线，不阻塞面板：

1. **prepare**：在非 iCloud 的工作目录创建 `<workDir>/builds/<version>-<id>/` 与 `build.log`。
2. **fetch**：`git clone --progress --depth 1 --branch <tag> --single-branch https://github.com/<repository>.git`。默认 tag 是 GitHub Releases 里 semver 最高的 `dsh-v*`（包含 prerelease），也可在 API 指定 tag；`--progress` 的进度行会被解析成下载进度。
3. **runtime**：读取源码根 `package.json` 的 `engines.node`，在本机挑选满足范围的最高 Node（配置 → 环境变量 → nvm / fnm → Homebrew → PATH → 应用内置 Node）；pnpm 优先用配置或应用内置 `pnpm.mjs`。在构建目录写入 `bin/node`、`bin/pnpm` shim。
4. **install**：`pnpm install --frozen-lockfile --ignore-scripts`。跳过生命周期脚本是为了避免根 postinstall 的 lefthook 覆盖用户全局 `core.hooksPath`。
5. **package**：`pnpm run package:desktop:mac:<arch>:unsigned`。官方脚本内部已包含 `pnpm run build --profile local`、native 构建、runtime 准备、unsigned electron-builder 打包与 DMG 生成；插件设置 `CPLUS_INCLUDE_PATH=$(xcrun --show-sdk-path)/usr/include/c++/v1`，否则 native 的 shared-texture 编译找不到 C++ 标准库头文件。
6. **verify**：检查 `.app` 与 `.dmg` 存在；`Info.plist` 的 `CFBundleShortVersionString` 必须等于目标版本；`codesign --verify --deep --strict <app>`；执行产物内 `Contents/Resources/runtime/cli/bin/dsh --version` 并核对版本。
7. **安装调度**（必须另外显式确认）：生成独立 shell 脚本并 detached 启动。脚本先等待 `pgrep -f "$INSTALLED/Contents/MacOS/"` 找不到进程（即应用完全退出，超时默认 600 秒，超时不动任何文件），再用 `ditto` 复制到同目录暂存名并校验 codesign 与版本，把旧应用 `mv` 到唯一备份 `<installed>.bak-<old>-<timestamp>`，把暂存应用 `mv` 到安装位置，失败则恢复备份，成功后 `open` 新应用。

  > 构建成功**不会自动安装或退出应用**。必须在面板点击「安排安装更新」（或 `POST /source/install` 显式带 `confirm: true`），再完全退出 DeepSeek Harness（Command+Q），脚本才会动应用文件。

### 进度与编译状态展示

构建运行期间，面板每 1 秒轮询 `GET /source/status`（失败不隐藏已有状态），并展示：

- **源码下载**：从 `git --progress` 的 `Receiving objects` 行提取百分比、`对象 received/total`、已下载字节与速度，渲染确定进度条；`Resolving deltas` 阶段显示增量进度（进度条按已下载 100% 展示）。下载百分比单调不减，避免进度回退。
- **依赖安装**：从 pnpm 的 `Packages: +N` 与 `Progress: resolved/reused/downloaded/added` 行展示依赖包总数、解析/复用/下载/写入计数、阶段文字（解析依赖 / 下载依赖包 / 写入依赖）；pnpm 不提供总百分比，使用不确定进度条。
- **编译打包**：显示已输出日志行数、最近一行输出（`activity`）、当前阶段已用秒数；编译阶段没有可靠百分比，使用不确定进度条（遵循 `prefers-reduced-motion`）。
- **阶段与耗时**：六个阶段 chip 显示各阶段状态与已执行秒数；进度区显示 `阶段 X/6`、总用时和当前阶段用时。
- **结果信息**：成功时展示安装镜像、应用包路径与校验时间；安排安装后展示安装日志与旧版备份路径。
- **可访问性**：进度条使用 `role="progressbar"` 与 `aria-valuemin/max/now`（不确定进度不设置 `aria-valuenow`）；阶段状态与最近输出为文本行。

## 前置条件与限制

- 目前源码构建/安装仅支持 **macOS x64 / arm64 的 unsigned 打包**。
- 需要 `git`、Xcode Command Line Tools（`xcrun`、`codesign`、`/usr/libexec/PlistBuddy`、`ditto`、`open`）。
- 需要满足目标源码 `engines.node` 的 Node.js；生成的 `bin/node`、`bin/pnpm` shim 会自动放在 PATH 前。
- 需要能访问 GitHub API 与 GitHub 仓库：`https://api.github.com/repos/<repository>/releases?per_page=100`、`https://github.com/<repository>.git`。若遇匿名限流，可设 `GITHUB_TOKEN` 或 `GH_TOKEN`（仅用于 GitHub API 请求头，不传给 git/pnpm/打包/安装/校验子进程，不写入日志或状态）。
- 工作目录**不能位于 iCloud 同步范围**（`~/Documents`、`~/Desktop`、`~/Library/Mobile Documents`）：iCloud 会给 `.app` 重新附加 `com.apple.FinderInfo` 等 xattr，导致 electron-builder 的 codesign 报 `resource fork, Finder information, or similar detritus not allowed`。默认使用 `~/.dsh/updater`；如确需使用 iCloud 目录，必须显式设置 `source.allowICloudWorkDir: true`。
- 完整构建约 30 分钟，源码 + `node_modules` + 产物约 6–7 GB，请保证磁盘空间并在完成后清理 `<workDir>/builds/` 下的旧目录。
- 本插件不发布插件到市场，也不修改 DSH 上游仓库。

## 配置

插件配置位于插件条目的 `config`（字段均可选）：

```yaml
config:
  feedUrl: null            # 覆盖更新源；不配则读 app-update.yml
  channel: null            # 覆盖 channel；不配则读 app-update.yml
  cacheSeconds: 60         # 更新源检查缓存秒数；source 版本列表也用这个窗口
  source:
    enabled: true
    repository: deepseek-ai/deepseek-harness
    workDir: ~/.dsh/updater
    nodePath: null          # 显式指定 Node 可执行文件；不满足 engines.node 会明确报错
    pnpmPath: null          # 指定 pnpm 可执行文件或 pnpm.mjs（.js/.mjs/.cjs 会当脚本执行）
    allowICloudWorkDir: false
    installWaitSeconds: 600 # 安装脚本等待应用退出的最长时间（30–7200 秒）
    cacheSeconds: 60        # 源码 release 列表缓存（0–86400 秒）
    maxLogLines: 240        # 单次任务保留的日志行数
```

`source.repository` 必须形如 `owner/repo`，否则回退到默认仓库。tag 必须是 `dsh-v<semver>`（`0.4.0-alpha.1`、`v0.4.0-alpha.1` 会自动补全前缀）；非法 tag 直接拒绝。

## Host API

全部路由同源 + 鉴权：旧版 Harness 走 `connection.requestRejection`（缺 `connection` 时 503 fail-closed），0.4 无该方法时交由 Web 载体默认鉴权；JSON 响应 `cache-control: no-store`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/dsh-update-check/status` | 更新源状态；`?refresh=1` 绕过缓存 |
| POST | `/api/dsh-update-check/check` | 清缓存并强制检查更新源 |
| GET | `/api/dsh-update-check/version` | 本插件自身版本检查 |
| GET | `/api/dsh-update-check/source/status` | 源码更新状态：当前版本、最新 tag、当前任务阶段/各阶段耗时、进度详情（`progress`）、最近输出（`activity`）、日志尾部、待安装状态；`?refresh=1` 刷新 release 列表 |
| POST | `/api/dsh-update-check/source/start` | 启动源码构建，body `{ tag?, force? }`；不传 tag 选择最高 `dsh-v*` release（含 prerelease）；`force: true` 允许同版本/未知版本重装 |
| POST | `/api/dsh-update-check/source/cancel` | 取消正在运行的构建任务并结束其子进程组 |
| POST | `/api/dsh-update-check/source/install` | 调度安装，body `{ jobId, confirm: true }`；缺少 `confirm: true` 返回 400 |
| POST | `/api/dsh-update-check/source/install/cancel` | 终止等待退出应用的安装脚本（仅当脚本尚未完成替换且 pid 可用） |

错误统一为 `{ ok: false, error: { kind, message } }`。常见状态码：`400` invalid-request / invalid-tag / unsafe-workdir / unsupported-platform；`403` source-disabled；`404` release-not-found / job-not-found；`409` source-busy / already-current / install-pending / job-not-ready / no-running-build / no-pending-install / artifact-invalid / installed-app-missing；`502` release-unreachable；`503` source-unavailable。`GET /source/status` 永不 reject，内部错误也不缓存。

## 安全边界

- 不自动修改应用：构建成功后仅停留在 `succeeded`，安装必须显式 `confirm: true`，前端还会弹 `window.confirm`。
- 安装脚本只在目标应用进程完全退出后操作 `.app`；超时不动文件。
- 替换前校验产物版本与 codesign；替换失败会恢复备份。
- 所有进入 shell 脚本的路径/版本均用单引号转义；tag 仅允许 `[0-9A-Za-z.+-]`；请求体上限 64 KiB，非法 JSON 返回 400。
- 日志不含 GitHub token；token 也不会进入 git/pnpm/打包/安装/校验子进程环境。状态只暴露构建阶段、进度/耗时、最近输出、日志尾部和产物路径，不返回环境变量。
- 插件卸载或 Host 关闭时 `dispose()` 会取消仍在运行的构建子进程；不会杀死已 detached 的安装脚本。

## 日志与产物

- 构建日志：`<workDir>/builds/<version>-<id>/build.log`（状态里同时保留最后 40 行，面板展示最近 24 行）。
- 构建产物：`<sourceDir>/apps/desktop/.desktop-build/targets/mac-<arch>/unsigned-artifacts/` 下的 `mac-arm64/DeepSeek Harness.app`（arm64）或 `mac/DeepSeek Harness.app`（x64），以及 `deepseek-harness-<version>-mac-<arch>-unsigned.dmg`。
- 安装脚本：`<workDir>/install-<version>-<jobId>.sh`；安装日志：`<workDir>/install-<version>-<jobId>.log`。
- 备份应用：安装位置旁的 `<installed>.bak-<old-version>-<timestamp>`（不会自动删除，确认新版正常后可手动清理）。
- 磁盘清理：确认不再需要某个构建后，可直接删除 `<workDir>/builds/<单个构建目录>`；`workDir` 本身由插件保留。

## 安装

### 从插件市场索引安装（推荐）

DSH Web UI 打开 **Plugins → Discover**，添加索引地址：

```text
https://raw.githubusercontent.com/Feahter/dsh-plugins/main/index.json
```

搜索 **Version update check · 版本更新检查**，安装即可。

### 手动安装（钉住某个版本）

```bash
dsh plugin install "git+https://github.com/Feahter/dsh-plugins.git#<commit>&path:/plugins/update-check"
```

### 本地目录开发安装

DSH 插件管理器按「本地目录」安装（`plugin_manager install_bundle`，绝对路径）。`dsh plugin --profile desktop add …` 无法托管 `desktop` profile。改完 profile 需重启 Desktop（Host 启动时按 profile 装载 bundle）。

> 一个坏掉的 client bundle 会让整个页面卡在 “Failed to load plugins”，所以安装前先跑 `node test/run-all.mjs`。

## 验证

```bash
node test/run-all.mjs
```

当前 41 项检查，无框架、无外网依赖，覆盖：

- 原有 20 项：semver、feed 解析、安装版本读取、真实本地 feed HTTP 路由与鉴权/缓存/刷新/错误、client 渲染与原有更新器交接；
- 源码更新 21 项：tag 校验与 Node range（`^24.22.3 || >=26.13.1`）、iCloud 工作目录防护、release 最高 prerelease 选择与缓存/错误重试、模拟完整流水线（clone → install → package → verify → 日志/环境变量）、失败/busy/取消、默认 Node/pnpm 运行时探测、安装脚本 hostile 路径单引号转义与 `bash -n`、源码路由鉴权/JSON 校验/状态码、client 源码卡片/启动/轮询状态/确认安装/取消构建/取消安装；其中进度展示 6 项：git/pnpm 进度行解析、运行中任务的下载进度与阶段耗时、依赖安装计数与编译最近输出/日志行数、client 确定进度条（下载/增量）与依赖计数、client 编译状态与不确定进度条、结果/安装日志/备份路径展示。

### 尚未在本插件测试中真实执行的项

- 没有通过插件实际跑完一次完整的 30 分钟源码构建与打包（测试使用注入的 `runCommand` 与模拟产物）。上一轮人工已独立验证过 `deepseek-ai/deepseek-harness` `dsh-v0.4.0-alpha.1` 的源码构建、unsigned 打包、产物校验与替换安装；插件把同一流程固化后仍需在真实宿主中跑一次确认。
- 安装脚本只做了内容断言与 `bash -n` 语法检查；没有在测试中实际退出应用、替换 `/Applications/DeepSeek Harness.app`、备份/恢复和重新打开。
- 进度行解析使用固定样例（`git --progress` / pnpm 输出格式）与注入的模拟 runner 验证；没有在真实的长时构建中观察 git/pnpm 实时输出、1 秒轮询更新与进度条动画。测试验证的是任务状态和 React 渲染树，不是真实浏览器中的视觉效果。
- 新 Host 路由和新 client UI 需要在插件重载/重启 DSH Desktop（或新会话重新加载插件）后才会在当前运行中的 GUI 生效；本次未重启当前宿主，也没有杀掉运行中的应用。
