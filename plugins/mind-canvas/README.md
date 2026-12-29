# 脑图创意画布 · dsh-mind-canvas

DeepSeek Harness 侧栏里的一个无限画布脑图。一句话起根，`Tab` 往右长，差不多了就一键整理成规整的树；可以顺手把自媒体工作台里的灵感拉进来当根节点，也可以让助手把一个节点 AI 发散成几条子想法，还能直接扫描并导入本机已有的脑图文件，最后导出成 Markdown / OPML / FreeMind / JSON / JSON Canvas / PNG。

![总览](docs/overview.webp)

> 画布的相机和坐标思路来自 `dsh-media-desk` 的「灵感墙」——那里是一堆**散落的卡片**，没有层级；这里换成 `@xyflow/react` 的节点图 + `d3-hierarchy` 的 tidy tree，把「散落」变成「结构」。

## 能做什么

**像打字一样画脑图。** 空态输入框回车就是第一颗节点；`Tab` 加子节点并直接进入编辑，`Enter` 编辑，`⌫` 删整棵子树，`⌘Z` 撤销。选中节点后浮动工具栏给出加子节点、AI 发散、换颜色、编辑、删除。

**整理成树。** 用 `d3-hierarchy` 的 tidy tree 重排：父节点居中于子节点、同级不重叠、整体平移到原点附近。能向右长，也能向下长。

**颜色自选，不是随机。** 每张卡片 6 个色相，点哪个是哪个；左侧色条、卡片底色、缩略图同步。子节点默认继承父节点色相。

**主题：跟随宿主，或自己调。** 5 套预设（纸墨 / 深夜 / 森林 / 落日 / 靛蓝）+ 自定义 13 个颜色位。「跟随宿主」时一个颜色都不覆盖，完全继承应用明暗主题；14 组配色的对比度都过了 WCAG 4.5:1。

**导出真的能进别的工具。** Markdown 大纲、OPML 2.0（XMind / MindNode / 幕布可导入）、FreeMind `.mm`、原始 JSON（带坐标，数据备份）、JSON Canvas 1.0 `.canvas`（Obsidian / Heptabase 通用；助手也能导入）、PNG 图片。

**和自媒体工作台联动。** 「从灵感导入」只读 `~/.dsh/media-desk/state.json` 的标题级字段，把选中的灵感落成根节点；「AI 发散」用宿主当前默认模型给出 3–6 个具体子想法，没有可用模型时明确报错，不编数据。

**导入本机脑图文件。** 顶栏「本地文件」打开文件抽屉：扫描常见目录，按格式/文件名筛选，一键导入画布；已导入的文件再次导入会更新原脑图，而不是越导越多。

## 本地脑图文件（v0.6）

- **支持格式**：JSON Canvas `.canvas`、FreeMind `.mm`、OPML `.opml`、XMind `.xmind`（`content.json` / 旧版 `content.xml`）、iThoughts `.itmz`。普通 `.json` 不算脑图，不参与扫描和本地导入。
- **默认扫描范围**：`~/Documents`、`~/Desktop`、`~/Downloads`、iCloud Drive（只收真实存在的目录；macOS 外 iCloud 目录通常不存在）。扫描只读，跳过隐藏目录、`node_modules` 和 `Library` 等系统目录；最多 8 层、1000 个文件、3.5 秒预算（超限会提示，不静默漏）。
- **自己加目录**：在抽屉的「扫描范围」里填路径（支持 `~`），也可以移除；默认目录和自定义目录都保存在 `$DSH_HOME/mind-canvas/library.json`。
- **导入与更新**：导入上限 8MB / 5000 节点；同一个文件路径会认成同一张脑图，更新节点内容但保留你改过的标题、主题和布局。源文件改了之后，已纳管的文件会标出「文件有更新」，点「更新画布」即可同步；也可以「打开」已纳管的原脑图。
- **在访达 / 文件管理器里显示**：每个文件卡片都有定位按钮；macOS 用 `open -R` 在访达选中文件，Windows 用 `explorer.exe /select,`，Linux 用 `xdg-open` 打开所在目录。只允许定位扫描范围内、受支持格式的文件。
- **安全边界**：扫描不会修改或删除任何源文件；导入和定位都会校验路径确实落在扫描范围内（越界返回 403）。

> macOS 桌面端窗口顶部没有标题栏，红绿灯会盖住页面最上面一行。画布顶栏会读取宿主的 `--dsh-frame-top-clearance`（48px）并自动下移，左上角「返回对话」始终可点。

## 语音输入（v0.3）

装了 [realtime-voice](../realtime-voice) 就能直接在画布里说话：

- 空态输入框旁、以及任何正在编辑的节点卡片右下角，都有一个麦克风按钮；
- 语音识别、自动排版、中→英翻译全交给 `voiceInput` 服务，画布只负责把文字插到当前光标处；
- 一句话说完先攒住，等下一句一起排版（realtime-voice 的连句校正），所以断句偏了也能被接回来；
- 没装 realtime-voice 时按钮不出现，画布行为与之前完全一致（可选依赖，不写死）。

接入方式是公开 API：`ctx.get('voiceInput')` → `attach({ id, captureInsertion, insertText })`，见 [realtime-voice 的 INTEGRATION.md](../realtime-voice/docs/INTEGRATION.md)。任何带输入框的插件都能照这个模式接。

## 截图

| 换颜色（6 色自选） | 导出（6 种格式） |
| --- | --- |
| ![换颜色](docs/colors.webp) | ![导出](docs/export.webp) |

| 主题菜单 | 深夜主题 |
| --- | --- |
| ![主题](docs/themes.webp) | ![深夜](docs/midnight.webp) |

森林主题：

![森林](docs/forest.webp)

## 快捷键

| 操作 | 效果 |
| --- | --- |
| 中间输入框回车 / 双击空白 | 新建根节点（双击会落到那个位置） |
| `Tab` | 给选中节点加子节点，直接进入编辑 |
| `Enter` | 编辑选中节点 |
| `⌘/Ctrl + Enter` | 对选中节点 AI 发散 |
| `⌫` / `Delete` | 删除选中节点及其整棵子树 |
| `⌘/Ctrl + Z` / `Shift + ⌘/Ctrl + Z` | 撤销 / 重做 |
| `Esc` | 关弹层 → 退出编辑 → 取消选中 |
| 「向右长 / 向下长」 | tidy tree 重排 |

## 数据

一份 JSON 管所有脑图，存在 `$DSH_HOME/mind-canvas/state.json`：

```jsonc
{
  "version": 1,
  "activeId": "d_...",
  "revision": 12,
  "docs": [{
    "id": "d_...",
    "title": "AI 工具怎么讲才不像广告",
    "layout": "tree-right",
    "theme": { "preset": "auto" },        // 或 { preset:"custom", custom:{ bg:"#…", accent:"#…" } }
    "view": { "x": 120, "y": 80, "zoom": 0.9 },
    "nodes": [{
      "id": "n_...", "text": "先讲一次真实翻车",
      "parentId": "n_...", "x": 300, "y": 0,
      "tone": "a", "source": { "kind": "ai" }
    }]
  }]
}
```

写入是 tmp + rename 的原子替换，坏文件不会把好文件写坏；读到坏 JSON 会退回上一份能用的快照。宿主连不上时界面自动退到浏览器本地存储，并在左下角标出来，不白屏。

## 助手工具

装了插件之后，助手多四个工具：

- `mind_canvas_read` —— 把某张脑图读成 Markdown 大纲（带节点数 / 根数 / 层数）。
- `mind_canvas_add` —— 在某个节点下面加子节点（`parent` 用文字部分匹配，匹配不到就落到根上）。
- `mind_canvas_export_json_canvas` —— 把某张脑图导出成 JSON Canvas 1.0（`pretty` 控制缩进）。
- `mind_canvas_import_json_canvas` —— 吃一份 JSON Canvas，转成新脑图或合并进已有脑图；file / link / 未知节点、孤边、环跳过并计入 `{imported, skipped, warnings[]}`。

于是「把这几个想法整理成一张脑图」可以直接在对话里做完，画布刷新即见。Markdown 大纲与 JSON Canvas 都只有一份实现（`src/export.js`），界面导出、宿主工具和测试共用它。

## 技术选择

- **[@xyflow/react](https://reactflow.dev) 12.12.1**（MIT）：无限画布的平移 / 缩放 / 拖拽 / 连线 / fitView / MiniMap 都是现成的，节点是真 React 组件，卡片内联编辑和中文输入法都可控。
- **[d3-hierarchy](https://github.com/d3/d3-hierarchy) 3.1.2**（MIT）：`tree()` 的 tidy tree 负责「整理成树」。
- **html-to-image 1.11.13**（MIT）：只用来导出 PNG。
- 除 React / ReactDOM 走宿主 seed 模块表外，其余全打进包内 chunk：首屏入口 `client.js` 约 16KB，画布本体 `client.panel.js` 约 305KB，首次打开面板时才加载。
- 宿主半片**零运行时依赖**，只用 Node 内置模块 —— 少一个装不上的包就少一类启动失败。
- 主题不写死在 CSS 里：每个颜色都是 `var(--mc-*, var(--dsw-…))`，`theme.js` 只产出 `--mc-*` 覆盖。

## 安装

```bash
dsh plugin install "git+https://github.com/Feahter/dsh-plugins.git#<commit>&path:/plugins/mind-canvas"
```

或在 Harness 的 设置 → 插件 里指向这个目录。桌面端的实际情况（实测）：

- `dsh plugin add` 只跑 pnpm，**不会**把包追加进 `dsh.profile.bundles`，要手动加或走 设置 → 插件。
- 写进 bundles 并软链进 `~/.dsh/profiles/desktop/node_modules/` 之后，**宿主半片会被 loader 热加载** —— `mind_canvas_*` 工具和 `/mind-canvas` 路由当场就活。
- **浏览器半片要刷新一次页面**才出现；之后改 `client.js` 会被 client-hmr 在 500ms 内热替换。

## 开发

```bash
npm install
npm run build        # client-src/ → client.js（esbuild，套 __ModuleLoader__ 外壳）
npm test             # node --test：树逻辑、布局、存储、路由、工具、导出格式、主题
node dev/verify.mjs  # 真 Chromium 端到端：懒加载、画布交互、导入导出、主题、本地文件库与 macOS 安全区，截图到 test/screens/
node dev/shots.mjs   # 生成 README 示意图到 /tmp/mc-shots/
```

`dev/` 是本地验证用的假宿主（模拟 `__ModuleLoader__`、seed 模块表和 Cordis ctx），不随包发布。

> `dev/verify.mjs` 优先用 Playwright 自带 Chromium；本机没装时自动退回系统 Chrome（`channel: 'chrome'`）。改动 `dev/harness.mjs` 后需要重建 `dev/harness.bundle.js`（该文件在 `.gitignore` 里）：
>
> ```bash
> ./node_modules/.bin/esbuild dev/harness.mjs --bundle --format=iife --platform=browser --target=chrome110 --define:process.env.NODE_ENV='"production"' --outfile=dev/harness.bundle.js
> ```

## License

MIT
