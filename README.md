# dsh-plugins

[![License: MIT](https://img.shields.io/badge/license-MIT-2f9e44.svg)](./LICENSE)
[![DeepSeek Harness](https://img.shields.io/badge/DSH-0.2.3--alpha.1%2B-4c6ef5.svg)](https://github.com/deepseek-ai/deepseek-harness)
[![Plugins](https://img.shields.io/badge/plugins-15-7048e8.svg)](#plugin-catalog)
[![Topic](https://img.shields.io/badge/topic-dsh--plugin-1c7ed6.svg)](https://github.com/topics/dsh-plugin)

**English** · [简体中文](README.zh-CN.md)

**dsh-plugins is a collection of fifteen open-source plugins for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (`dsh`) — the open-source agent harness built on the everything-is-a-plugin [Cordis](https://github.com/cordiverse/cordis) architecture — plus the self-hosted, machine-readable plugin market index that installs them.**

The plugins cover voice input and speech output, GitHub project management, session archiving with a PDCA self-improvement loop, skills and agent-instruction health checks, mind mapping, a local context library, an external task ledger, version update checks, web search with text-to-image and image-to-image search, and a full novel-writing pipeline. Each one is a standard DSH bundle: a Host half, an optional Web client half, and a `cordis.patch.yml` that wires it into the app.

- **One index URL, no build step.** Add the index in DSH's plugin market and install any of the fifteen.
- **Local first.** Recognition, scanning, scoring and ledger data stay on the machine; the few features that call out are listed under [Privacy and data](#privacy-and-data).
- **MIT licensed.** Every plugin, including the index format, is in this repository.

**Docs site:** <https://feahter.github.io/dsh-plugins/> — the same catalog as a static landing page, with one anchor per plugin (`#novel-forge`, `#voice-companion`, …), an install block and an FAQ. Its plugin list, anchors and versions are checked against `index.json` by `docs/verify-readme.mjs`, so it never lists a plugin the market does not have.

## Contents

- [Install](#install)
- [Plugin catalog](#plugin-catalog)
- [Plugins](#plugins)
- [Which plugin do I need?](#which-plugin-do-i-need)
- [Privacy and data](#privacy-and-data)
- [Compatibility](#compatibility)
- [FAQ](#faq)
- [The plugin index](#the-plugin-index)
- [Repository layout](#repository-layout)
- [Contributing](#contributing)
- [License](#license)

## Install

### From the plugin market (recommended)

1. Open the DSH Web UI and go to **Plugins → Discover** (or **Settings → Plugins → Discover**).
2. Add this index URL:

   ```
   https://raw.githubusercontent.com/Feahter/dsh-plugins/main/index.json
   ```

3. Search for a plugin by its market title (for example *Mind canvas* or *Task ledger*) and install it.

The index pins an exact commit for every published version, so the code you install is the code that was released — not whatever `main` happens to contain later.

### From the command line

Manual installs use the same commit as the index:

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

Replace `<commit>` with the commit recorded for the version you want in [`index.json`](./index.json). For local development, point the plugin manager at a checkout of the corresponding `plugins/<name>` directory instead.

### Requirements at a glance

- DSH **`>=0.2.3-alpha.1`** — the minimum for `search-center`, which requires the host `ctx.deepseekAuth` service (available since 0.2.3-alpha.1); the other plugins accept `>=0.2.1-rc.4`, except `sidebar-entries` (`>=0.4.0-alpha.1`). All fifteen accept DSH `<0.5.0-0` (see each package's `engines.dsh`; developer preview, breaking changes can happen between releases).
- Node **22.15** or newer — declared by all fifteen packages; `archive-rsi` and `dsh-360` need it to decode concatenated-zstd session logs.
- macOS for the `context-lib` document previews (`textutil`, `qlmanage`), `browser-takeover`'s Native Messaging host, and `update-check`'s optional source builds; the rest of their functionality is cross-platform.
- The experimental **Voice input** bundle, a microphone, and a TTS provider on the Host for the two voice plugins.
- A configured model for `novel-forge` and for `mind-canvas`'s **AI branch**.
- `gh auth login` or `GH_TOKEN` / `GITHUB_TOKEN` for `github-manager`.
- A DeepSeek account sign-in or DeepSeek API key for `search-center`; under the default configuration it uses the same host DeepSeek authentication as the built-in web search.

## Plugin catalog

Fifteen plugins, grouped by what they are for. Thirteen are actively maintained; `voice-control` is retired and `realtime-voice` is superseded by Voice companion. The market title in brackets is the name shown in DSH Discover.

| Plugin | Category | What it does |
| --- | --- | --- |
| [Realtime voice input](./plugins/realtime-voice) | Voice | Continuous offline dictation: speak, and each sentence is cleaned up and written into the composer. Optional dictation translation. |
| [Voice companion](./plugins/voice-companion) | Voice | Streaming hands-free calls with barge-in, dictation, a hold-to-talk hotkey, instant voice commands with double-Esc stop, and a living DeepSeek Navigator avatar (customizable with your own image or three views) that shows what it is doing. |
| [Voice control](./plugins/voice-control) | Voice | Hold a key, speak, and the sentence is routed to the session it belongs to and the reply is spoken back. The router is one tested pure function that asks instead of guessing. |
| [GitHub project manager](./plugins/github-manager) | Developer tools | A sidebar GitHub panel plus `github_*` agent tools: repositories, branches, issues, pull requests, comments. Reuses your existing `gh` login. |
| [Browser Takeover](./plugins/browser-takeover) | Developer tools | Drives the Chrome you are already signed into: four `browser_*` tools, background windows, automatic tab cleanup, and a takeover capsule only you can unlock. |
| [Session archive + PDCA alchemy](./plugins/archive-rsi) | Context engineering | Curate DSH session history (tags, notes, search, trash) and mine it for measurable context fixes with a PDCA loop. |
| [dsh-360](./plugins/dsh-360) | Context engineering | Three health checks in one panel: the skills catalog, everything injected into context (`AGENTS.md`, subagent definitions, agent presets), and installed plugins (read-only). |
| [Mind canvas](./plugins/mind-canvas) | Creative | An infinite-canvas mind map in the sidebar: `Tab` to branch, tidy into a tree, AI-expand a node, import local mind-map files, export Markdown/OPML/FreeMind/JSON/PNG. |
| [Context library](./plugins/context-lib) | Context engineering | Indexes documents, code, images and session logs already on the machine into one searchable library with nine `context_lib_*` tools. |
| [Task ledger](./plugins/task-ledger) | Context engineering | Moves goals, decisions and evidence out of the transcript into an external ledger, so a task resumes after any session ends. |
| [QQ Mail Assistant](./plugins/qqmail) | Productivity | Triages unseen QQ Mail into actionable / newsletter-noise / verification-code buckets, writes one daily brief, and archives or marks read only after an explicit confirmation. |
| [Search Center](./plugins/search-center) | Web & search | One install for the official search stack: `web_search` / `web_fetch` default to the DeepSeek Search API and free local HTTP fetch; `web_image_search` adds text-to-image and image-to-image search from URLs, workspace-local files or data URLs; `web_search_status` diagnoses provider authentication readiness and image-search credentials without network calls. |
| [Version update check](./plugins/update-check) | Developer tools | Reads the installed version and update feed, hands upgrades to the in-app updater, and can build a tagged source release locally with live download, dependency and packaging progress, then opens the DMG after confirmation for you to drag into Applications. |
| [Sidebar entries](./plugins/sidebar-entries) | Developer tools | Adds an Entry settings row to the sidebar: reorder entries and hide the ones you rarely open, both persisted across reloads and restarts. |
| [Ink Furnace — novel forge](./plugins/novel-forge) | Creative | Premise to finished novel: world bible, characters, outline, beats, prose, continuity review, revision, Markdown/EPUB export. |

`plugins/voice-control` is retired: its hotkey moved into **Voice companion**, and it should not be enabled alongside it.

## Plugins

### [Realtime voice input](./plugins/realtime-voice)

Continuous dictation for the composer. Click the microphone once, speak, and each paused sentence is written into the input box. Recognition runs on the local CPU with SenseVoiceSmall (ONNX, int8), so audio never leaves the device.

- **Sentence cleanup, offline.** Fillers are removed, repeated words merged, self-corrections followed ("no, I mean…"), punctuation and casing normalized. No model tokens are spent.
- **Paired-sentence correction.** Neighbouring sentences are polished together, so a misplaced pause or a half-corrected sentence does not get inserted as-is.
- **Optional dictation translation.** In `translate` mode, a spoken Chinese sentence is written in English (or another target language). If translation is unavailable it falls back to the original text and says so.
- **Reusable service.** Exposes `ctx.get('voiceInput')` with `attach/start/stop/toggle/settings`, so other input surfaces can reuse the audio stack.
- **One microphone.** Registers at `conversation.input.activity` with `priority: -1`, replacing the built-in dictation button instead of sitting next to it.

*Requirements:* DSH ≥ 0.2.1-rc.4 with the experimental **Voice input** bundle enabled (it provides the local SenseVoice recognizer and the `speech` Host Remote), plus a microphone. Only translation mode sends the sentence text to your translation provider.

### [Voice companion](./plugins/voice-companion)

One floating panel for the whole voice surface: **streaming call mode** (the model writes, the host splits sentences, TTS starts on the first one in 0.4–1.1 s, and talking over it stops playback, the model request and in-flight TTS), **composer dictation** with conversation-aware homophone correction, and a **global hold-to-talk hotkey** (`Ctrl+Shift+Space`).

- **Works without looking.** Fixed voice commands — stop, repeat, hang up — bypass the model, and double-Esc within one second stops speech and cancels running voice-dispatched tasks.
- **A companion that shows state.** The default DeepSeek whale-girl Navigator avatar (a three-view crop embedded offline) has listening/speaking halos driven by mic level, plus working, done-landed and error-shake feedback; switch to the original 3D WebGL core, whale or chibi, or upload your own single image or three-view sheet (front / side / back).
- **Look and voice on your terms.** Scale the mascot 60–160%, customize button colour, radius and size, save up to 24 custom voice presets (plus three voice slots, speaking speed and pitch), and keep everything in local storage.
- **Local-first voice, visible work.** SenseVoice recognition runs on-device, dictation fixes homophones from recent conversation, and every spoken task becomes a node chain (heard → dispatched → tool calls → delivered) with a spoken announcement on completion. Dispatching keeps the session's existing permission preset — any wider access goes through the host's own permission prompt where you confirm. Task results persist to `~/.dsh/voice-companion/memory.json`, come back by time or keyword, and the latest results feed the persona context.
- **Absorbs two earlier plugins.** The dictation half of `dsh-realtime-voice-feahter` and the hotkey of `dsh-voice-control-feahter` now live here.

*Requirements:* DSH ≥ 0.2.1-rc.4 with the experimental **Voice input** bundle, a microphone, and a TTS provider on the Host for `/speak`; do not enable `voice-control` alongside it (both bind `Ctrl+Shift+Space`). Routes: under `/api/voice-companion`: `GET /health`, `/characters`, `/events`, `/tasks`, `/context`, `/memory`; `POST /turn`, `/turn/stream`, `/speak`, `/dispatch`, `/transcribe`, `/plan`, `/send`, `/memory`, `/memory/feedback`.

### [GitHub project manager](./plugins/github-manager)

A sidebar GitHub panel and a family of `github_*` agent tools: browse repositories and branches, triage issues, inspect pull requests, create or close issues, and comment — from the Web UI or from chat.

- **Credentials stay on the Host.** Tokens are resolved from your existing `gh auth login` (including the macOS keyring) or from `GH_TOKEN` / `GITHUB_TOKEN`; the token never reaches the browser.
- **Chat and panel share one implementation,** so an issue created from a tool call shows up in the panel without a refresh dance.

*Requirements:* DSH ≥ 0.2.1-rc.4, a GitHub account, and `gh auth login` or a token with `repo` scope. GitHub API calls go to github.com; nothing else leaves the machine.

### [Session archive + PDCA alchemy](./plugins/archive-rsi)

Two layers over the Harness's own session history.

- **Archive curation.** One `session_archive` tool (`action`: sync, list, read, update, autotag, delete) adds what the Harness lacks — tags, notes, search, trash — over `~/.dsh/sessions`. The Harness's own archive/pin state is mirrored read-only rather than forked, and original session files are never modified, moved or deleted.
- **PDCA over the corpus.** `rsi` (`action`: plan, run, status) computes tool-error rate, correction rate, the edit-then-no-verification gap, context pressure and tool-catalog cost and turns the outliers into findings carrying `sessionId + seq` evidence; `rsi_apply` (`action`: act, adopt) emits context patches (prompt lessons, `AGENTS.md` rules, skill candidates) and applies or reverts one. Observations that cannot become an adoptable patch stay findings instead of unadoptable proposals.
- **Adopt, then measure again.** A patch can be adopted and later re-evaluated against the sessions on both sides of the adoption. The boot-time run now does that re-measurement itself (`autoEvaluate`), so the loop — observe, patch the context, measure again — closes without anyone remembering to ask. `scripts/rsi-heartbeat.mjs` runs sync → due PDCA → proposals → re-measure on an external schedule (writes `heartbeat.json`), `scripts/rsi-evals.mjs` checks ten system invariants, and `exposeTools: false` keeps just the panel and lessons injection. That is tool-layer recursive self-improvement.

*Requirements:* DSH ≥ 0.2.1-rc.4 and Node ≥ 22.15 (session logs are concatenated-zstd containers decoded through `node:zlib`). Data lives in `~/.dsh/archive-rsi/`. All computation is local and calls no LLM.

### [dsh-360](./plugins/dsh-360)

One plugin, three health-check surfaces, one sidebar panel with three tabs and one shared **18-bucket S~E grade scale** (S+/S/S−/A+/A/A−/…/E−).

- **Skills surface.** Scores each catalog entry's on-demand loading path: catalog selectability, real load evidence, trigger uniqueness, progressive disclosure, actionability, boundaries, hygiene, evolution.
- **Agents surface.** Scores everything that gets injected — instruction files (`AGENTS.md` / `CLAUDE.md`), subagent definitions and agent presets: injection hit rate, resident token cost, layering, imperative rules with verification commands, scope and cross-file conflicts, hygiene, evolution.
- **Plugins surface (v0.4, read-only).** Scores the plugins installed in the current profile: whether each is enabled and actually used, how much model context its tool schemas, guidance, preset prefixes and bundled skill catalog consume, static device-resource signals (`setInterval` / `fs.watch` / child processes / dependencies / code size / routes), and plugin-market updates, supersession notices and more adopted alternatives. Static scanning only — never executes plugin code and never edits the profile; all findings are manual.
- **Classification and a meta-skill layer.** A four-axis classification (role / kind / scope / state) plus a skills-only split between meta skills and task skills.
- **Snapshot-first panel.** The last scan paints before revalidation; filters collapse behind one icon; optimization-effect cards show what changed and offer a real undo. v0.2 scans about 3× faster; the v0.4 plugins tab reuses the same snapshot-first panel.

*Requirements:* DSH ≥ 0.2.1-rc.4 and Node ≥ 22.15 (session-log evidence is read from concatenated-zstd logs). Supersedes `skills-360` + `agents-360` — do not enable them side by side. Data lives in `~/.dsh/dsh-360/`. Four `dsh360_*` tools take a `surface` parameter; scan/report accept `skills` / `agents` / `plugins` / `both` / `all`, while optimize/evolve stay limited to `skills` / `agents`. Plugin checks are read-only; every skills/agents write is backed up and undoable.

### [Mind canvas](./plugins/mind-canvas)

A mind map on an infinite canvas inside the sidebar. Jot a thought and press Enter for the first node; `Tab` grows a child and drops straight into editing; `⌘Z` undoes; deleting a node takes its whole subtree.

![Mind canvas: a themed mind map with a tidy tree layout in the DSH sidebar](./plugins/mind-canvas/docs/overview.webp)

- **Tidy tree layouts.** `Tidy up` runs a d3-hierarchy tidy tree so siblings never overlap, growing right or down; any node can collapse its subtree.
- **Themes.** Five presets (paper / midnight / forest / sunset / indigo) plus a custom palette of 13 colour slots; `Follow app` inherits the host's light and dark tokens, and all 14 colour pairs pass WCAG 4.5:1.
- **Import and AI branch.** **From inspirations** imports entries from the Media desk plugin as roots; **Local files** scans common folders (Documents, Desktop, Downloads, iCloud Drive) and imports JSON Canvas / FreeMind / OPML / XMind `.xmind` (content.json or legacy content.xml) / iThoughts `.itmz` files (plain `.json` is not scanned) — re-importing the same path updates that map while keeping your title, theme and layout; **AI branch** asks the host's default model for 3–6 concrete child ideas, failing loudly instead of inventing content when no model is configured.
- **Export.** Markdown outline, OPML (XMind / MindNode), FreeMind `.mm`, JSON Canvas `.canvas`, raw JSON and PNG. Markdown has exactly one implementation, shared by the UI export and the `mind_canvas_read` tool.
- **Agent tools.** `mind_canvas_read` (outline + stats) and `mind_canvas_add` (branch a node by text match).

*Requirements:* DSH ≥ 0.2.1-rc.4. Data lives in `~/.dsh/mind-canvas/state.json`; the scanned-folder list is saved in `$DSH_HOME/mind-canvas/library.json`; the host half has zero runtime dependencies.

### [Context library](./plugins/context-lib)

One searchable index of what is already on this machine — Markdown notes, code, images, PDFs, Office files, session logs — plus the agent tools to use it as context.

- **Sources are directories.** Scans respect a depth cap and an extension whitelist, register files by size and mtime so rescans are incremental, and only ever describe linked files — never move or delete them.
- **Panel for the human half.** Search, type/collection/tag filters, detail view with editing, notes, trash and restore, and four view modes (list, cards, table, gallery).
- **Local previews, no parser zoo.** `textutil` converts doc/docx/rtf/odt, `qlmanage` renders pdf/xlsx/ppt thumbnails (cached by file + size + mtime), and HTML is stripped to text.

*Requirements:* DSH ≥ 0.2.1-rc.4; macOS for the `textutil` / `qlmanage` previews. Data lives in `~/.dsh/context-lib/` (`index.json`, `notes/`, `blobs/`, `cache/thumbs/`). Tools: `context_lib_search`, `read`, `put`, `update`, `delete`, `scan`, `stats`, `sources`, `pack`; a short library briefing is injected every turn.

### [Task ledger](./plugins/task-ledger)

State that outlives the session. Goals, decisions, evidence and next actions are written to an external ledger (`~/.dsh/task-ledger/`) instead of the transcript, so a task survives closing every conversation, switching model or switching agent: hand back the `task_id` and it resumes from the ledger.

- **Five tools.** `task_list`, `task_open`, `task_resume` (takes the single-writer lease and returns a `run_id`), `task_checkpoint` (evidence, claims, decisions, next actions, optimistic `expected_version`) and `task_close`.
- **Evidence gate.** Every run closes with `task_close`; a failing gate downgrades `done` to `blocked` unless the override is recorded as a decision.
- **A panel that reads the ledger directly,** rather than a second copy of it.

*Requirements:* DSH ≥ 0.2.1-rc.4. A failed ledger write is reported in the run report, never silently swallowed.

### [QQ Mail Assistant](./plugins/qqmail)

A neglected inbox becomes one short brief. Six tools wrap a bundled IMAP engine: `qqmail_status`, `qqmail_list`, `qqmail_read`, `qqmail_triage`, `qqmail_digest` and `qqmail_apply`.

- **Triage instead of scroll.** Unseen mail in a window is split into actionable, newsletter-noise and verification-code buckets, with the loudest senders counted — so a 2,000-unread inbox becomes "these four need you".
- **Read-only by default.** Only `qqmail_apply` changes mailbox state, and only with `confirm: true`: mark read, or copy to an archive folder. It never deletes and never sends.
- **One fixed daily brief.** `qqmail_digest` writes `~/.dsh/qqmail/digests/YYYY-MM-DD-HHmm.md`; the process around it (triggers, gates, judgement rules) is specified in `plugins/qqmail/docs/WORKFLOW.md`.
- **Credentials stay local.** A QQ Mail authorization code is read by the engine from `~/.dsh/qqmail/credentials.json`; the agent only sees a masked address.

*Requirements:* DSH ≥ 0.2.1-rc.4 and `python3` on `PATH` (standard library only). Data: `~/.dsh/qqmail/` (credentials, optional `rules.json`, `digests/`). Classification is data, not code: override domains and subject patterns in `~/.dsh/qqmail/rules.json`.

### [Search Center](./plugins/search-center)

One install wires the whole official search stack. The native `web_search` and `web_fetch` tools keep their names and behavior, while the bundle patch selects the DeepSeek Search API as the search provider and free local HTTP as the fetch provider; the plugin adds image search and a readiness diagnostic.

- **Billing and Automatic change with the defaults.** The bundle patch sets `web.searchProvider: deepseek-search-api` and `web.fetchProvider: http`. After install, the **provider menus** (search and fetch) in Settings → Web search and fetch no longer offer **Automatic**, while the **Billing** menu, shown when a DeepSeek provider is selected, still offers **Automatic** (the default), the signed-in DeepSeek account and the DeepSeek API key. On DeepSeek model routes, `web_search` moves from the built-in legacy server-side search (no per-search charge, but billed with that model turn's tokens) to the billed DeepSeek Search API; other model routes already used the Search API. `web_fetch` stays on free local HTTP. To restore the search provider's Automatic (keeping the free local HTTP fetch), override the `web` row in your profile patch with only `fetchProvider: http` — a profile row replaces the whole `config`, it is not deep-merged:

  ```yaml
  - id: web
    name: '@deepseek-ai/dsh-web'
    config:
      fetchProvider: http
  ```

- **Text search and fetch stay native.** `web_search` returns structured sources from the DeepSeek Search API with multiple queries and operators such as `site:`, `lang:`, `after:` and `before:`; `web_fetch` uses free local anonymous HTTP by default, and the DeepSeek Fetch API can be selected in Settings → Web search and fetch.
- **Image search, both directions.** `web_image_search` calls the official Search API: text-to-image with `query`; image-to-image with `image` (http(s) URL, a local file inside the session workspace, or a base64 data URL), an optional auxiliary query and a relative crop `region`; 1–50 results with page, image, thumbnail and original links. Local files and data URLs must be JPEG/PNG/GIF/WebP (checked by magic bytes) and are capped at 32 MiB; local paths are resolved against the session working directory and confined to it (plus optional `allowedImageDirs`), with symlink escapes rejected and non-local execution hosts refused.
- **DeepSeek credential.** Image search reuses `ctx.deepseekAuth` (DeepSeek account sign-in or API key) through the host and stores no extra secret; under default configuration this is the same credential the built-in web search uses. The endpoint follows the DeepSeek model-route deployment connected for the chosen credential kind (its `baseURL`, and for API key its key reference). With no such connection, API key falls back to the official `https://api.deepseek.com` and `DEEPSEEK_API_KEY`, and account falls back to `DEEPSEEK_BASE_URL` or that official endpoint. It ignores `dsh-web-deepseek-api`'s `searchBaseURL`, `searchApiKeyEnv` and `searchBilling` overrides, with this plugin's `billing` setting choosing account or API key. HTTP 401 invalidates the rejected credential; 402/408/413/429/5xx carry specific hints.
- **Diagnose before you retry.** `web_search_status` lists registered search/fetch providers, reports the provider authentication readiness that the built-in `web_search` / `web_fetch` tools see on the current route, and reports which credential kind image search would use and to which endpoint — configuration only, no network call and no quota. Readiness covers authentication checks only: provider selection failures and key validity are not checked, and the image-search check follows the same short-circuit order as authorization.
- **Strict arguments and safe content handling.** `web_image_search` rejects unknown fields, wrong types and out-of-range values before any file read or network call. Page-content arrays are read as text (and image alt text) parts.
- **Defaults you can override.** `count`, `timeoutMs`, `maxImageBytes` (default and maximum 32 MiB), `summaryMaxChars`, `billing` and `allowedImageDirs` can be set in the profile patch; profile settings for the `web` row override the bundle patch.

*Requirements:* DSH ≥ 0.2.3-alpha.1 and a DeepSeek account sign-in or DeepSeek API key for text and image search. Search API text and image searches are billed per successful request; local HTTP fetch is free, DeepSeek Fetch API is billed per successful request. The built-in Settings → Web search and fetch page can switch providers.

### [Version update check](./plugins/update-check)

A sidebar panel that answers "what am I running, and is there anything newer?"

- **The installed version is read from the app bundle itself** (Info.plist / packaged manifest, not guessed); the newest version comes from your update source (the same `app-update.yml` electron-updater uses).
- **One button hands the upgrade to the in-app updater:** download, verify, confirm restart.
- **Optional source build with live progress.** Pick a `dsh-v*` release, clone it, install and package it on this Mac with Node/pnpm, and watch git download percentage, dependency counts, compile output and per-stage timing; the `.app` and `.dmg` are checked against the target version and `codesign` before the panel offers the DMG. Downloads and the pnpm store are cached across builds.
- **Never touches the running app.** A successful build only offers "Open DMG"; after explicit confirmation it runs `open <dmg>` so you drag DeepSeek Harness into Applications yourself. The plugin writes no install script, backs up and replaces nothing, and never waits for the app to quit.
- **Degrades honestly.** The in-app updater path does not shell out; in a plain browser with no preload bridge, it says so and turns the button into a download link.

*Requirements:* DSH ≥ 0.2.1-rc.4 < 0.5.0-0. Source builds are macOS-only for now and need a Node satisfying the target release, pnpm, Xcode command-line tools and GitHub access; work files default to `~/.dsh/updater/`, while version checks only read the app bundle and feed.

### [Ink Furnace — novel forge](./plugins/novel-forge)

One premise in, a finished novel out: premise → world bible → characters → emotional spine → outline → per-chapter beats → prose → continuity review → revision → Markdown/EPUB.

- **A generic stage engine.** The novel recipe drives a stage engine that does not know what a novel is, so every stage is resumable per item and a run can be stopped and continued at chapter granularity.
- **Continuity review that survives bad JSON.** Findings are salvaged instead of discarded, summaries are written in the same call as the prose they belong to (78 → 54 calls and −27% input on a 12 × 3000-word book), and failed attempts are still counted in the run's real cost.
- **Pronouns tracked per character,** so a female lead is never rewritten as "him".

*Requirements:* DSH ≥ 0.2.1-rc.4 and a configured model — a missing key fails fast with a config hint instead of retrying three times. Data lives in `~/.dsh/novel-forge/`; projects export to Markdown or EPUB.

### [Sidebar entries](./plugins/sidebar-entries)

An **Entry settings** row below *More* in the sidebar: reorder the left-hand entries, hide the ones you rarely open, and keep both choices after a reload or a full restart.

- **Persisted, not in-memory.** Order and visibility live in `localStorage` (`dsh.sidebar.entryPrefs.v1`); the official sidebar keeps its pin set in memory only, so it forgets on refresh.
- **Nothing gets lost.** A hidden entry stays reachable under *More*, and *Plugins* is the fallback route, so it can never be hidden. *Reset* clears both lists.
- **One row, two controls.** Each dialog row is the original icon and label plus move-up / move-down buttons and a visibility checkbox; collapsed to the rail, the settings row shows its gear icon only.
- **It replaces the core sidebar.** The plugin ships the sidebar client bundle with that patch applied and disables the core row through its own `cordis.patch.yml`; uninstalling restores the official sidebar.

*Requirements:* DSH ≥ 0.4.0-alpha.1 < 0.5.0-0 (use 0.1.0 on DSH 0.2.x / 0.3.x). Restart the app after installing — the client bundle is read once at host start. Data: one `localStorage` key; no host files.

## Which plugin do I need?

| If you want to… | Install |
| --- | --- |
| Dictate instead of typing, offline | [Realtime voice input](./plugins/realtime-voice) |
| Talk to the agent, hear replies, and keep a mascot on screen | [Voice companion](./plugins/voice-companion) |
| Browse repositories and triage issues without leaving DSH | [GitHub project manager](./plugins/github-manager) |
| Find out where your sessions lose time, and fix the context | [Session archive + PDCA alchemy](./plugins/archive-rsi) |
| See whether your skills, `AGENTS.md` and installed plugins earn their context | [dsh-360](./plugins/dsh-360) |
| Think in a tree and export it to XMind or Markdown | [Mind canvas](./plugins/mind-canvas) |
| Make the files already on disk searchable for the agent | [Context library](./plugins/context-lib) |
| Keep the sidebar short, and in my own order | [Sidebar entries](./plugins/sidebar-entries) |
| Keep a long task alive across sessions and models | [Task ledger](./plugins/task-ledger) |
| Know what in a 2,000-unread inbox actually needs me | [QQ Mail Assistant](./plugins/qqmail) |
| Search the web, fetch pages, or run text-to-image / reverse image search | [Search Center](./plugins/search-center) |
| Know whether your DSH install is current | [Version update check](./plugins/update-check) |
| Write a long novel with continuity checks | [Ink Furnace — novel forge](./plugins/novel-forge) |

## Privacy and data

Everything that can run locally does. This table is the complete list of exceptions:

| Plugin | Leaves the machine |
| --- | --- |
| Realtime voice input | Nothing by default. Only `translate` mode sends that sentence's text to your translation provider. |
| Voice companion | Speech recognition and task memory are local; the reply text goes to your TTS provider for `/speak`. |
| GitHub project manager | GitHub API calls only, made from the Host with your token. |
| Session archive + PDCA alchemy | Nothing. All metrics are computed locally from session logs. |
| dsh-360 | Reads local session logs; the plugins surface also fetches the configured plugin-market index URLs (no local scan data is sent). |
| Mind canvas | Nothing, except the prompt sent to your default model when you use **AI branch**. |
| Context library | Nothing. Index, notes and thumbnails live under `~/.dsh/context-lib/`. |
| Task ledger | Nothing. The ledger is a directory on disk. |
| QQ Mail Assistant | Nothing but IMAP traffic to `imap.qq.com:993`. |
| Search Center | Built-in `web_search` sends queries to the selected search provider (DeepSeek Search API after this plugin's defaults); `web_fetch` retrieves the requested URL (local HTTP by default); `web_image_search` sends the query, image URL or image bytes (including a local image file it reads inside the session workspace or `allowedImageDirs`), crop region and current-question snippet to the DeepSeek Search API with your DeepSeek credential. `web_search_status` makes no network request. |
| Version update check | Reads your configured update feed; for an explicit source build it downloads a selected GitHub release and dependencies locally, sends `GITHUB_TOKEN`/`GH_TOKEN` only in GitHub API headers, and opens the generated DMG after confirmation so you drag the app into Applications. |
| Ink Furnace — novel forge | Prompts and prose go to your configured model provider. |

Original session files and scanned documents are never modified, moved or deleted by any plugin in this repository.

## Compatibility

- **DSH version.** All fifteen plugins accept DSH `<0.5.0-0`. `search-center` needs `>=0.2.3-alpha.1` (it requires the host `ctx.deepseekAuth` service) and `sidebar-entries` needs `>=0.4.0-alpha.1`; the rest accept `>=0.2.1-rc.4`. A newer major line needs its own `engines` update and release. DSH is in developer preview, so pin the version you install and read the release notes before upgrading.
- **Node.** `archive-rsi` and `dsh-360` need Node `22.15+` to decode concatenated-zstd session logs.
- **Platform.** macOS is required for `context-lib` previews, `browser-takeover`'s Native Messaging host and `update-check`'s optional source builds; everything else is cross-platform.
- **Optional capabilities.** The voice plugins need the experimental Voice input bundle and a microphone; `voice-companion` and `novel-forge` need a TTS provider or a configured model respectively; `search-center` needs a DeepSeek account sign-in or DeepSeek API key for text and image search (local HTTP fetch needs none).
- **Superseded packages.** The standalone `realtime-voice` dictation is folded into `voice-companion`; `skills-360` and `agents-360` are folded into `dsh-360`. `voice-control` hotkeys and per-session routing have also been folded into `voice-companion` ≥0.4.0; it remains in the index only for existing installs and no longer receives new features. It and `voice-companion` both bind `Ctrl+Shift+Space`, so enable one of the two, not both.

## FAQ

**What is DeepSeek Harness?**
DeepSeek Harness (`dsh`) is an open-source agent harness from DeepSeek AI, built on an everything-is-a-plugin architecture powered by Cordis. It runs as a local Web UI / desktop app, and plugins add panels, tools and services to it.

**What is dsh-plugins?**
A repository of fifteen DSH plugins plus a self-hosted format-1 plugin market index (`index.json`). Adding the index URL to DSH Discover makes all fifteen installable with one click.

**Are these official DeepSeek plugins?**
No. dsh-plugins is an independent community project maintained by [Feahter](https://github.com/Feahter). It targets the public DSH plugin API and is not published or endorsed by DeepSeek.

**How do I install a plugin?**
Open **Plugins → Discover** in DSH, add `https://raw.githubusercontent.com/Feahter/dsh-plugins/main/index.json`, then search for the market title. Command-line installs are listed under [Install](#install).

**Do the plugins send my data anywhere?**
Almost never. Recognition, session analysis, scoring, indexing and the ledger are local. The complete exception list is the [Privacy and data](#privacy-and-data) table — translation, TTS, model calls, the GitHub API, and the DeepSeek Search API or requested web pages touched by Search Center's search and image-search tools.

**Do I need an API key?**
Only for features that call a model or the DeepSeek Search API: `novel-forge`, `mind-canvas`'s AI branch, `realtime-voice` translation, `voice-companion` TTS, and `search-center` (or the built-in `web_search` / `web_image_search` tools configured by it), which uses your DeepSeek account sign-in or a DeepSeek API key. Everything else runs without one.

**Which plugin should I install first?**
If you want to stop typing, start with **Realtime voice input**; if you want the agent's state to survive sessions, start with **Task ledger**. The [use-case table](#which-plugin-do-i-need) maps goals to plugins.

**Where is plugin data stored?**
Under `~/.dsh/<plugin>/`. Each plugin's section above names its directory; nothing is written into the DSH app bundle. update-check can open a built DMG after you confirm, but replacing the app is done by your drag in the system installer dialog, never by the plugin.

**Can I host my own index?**
Yes. The format is documented by the index itself — copy [`index.json`](./index.json), change the plugins and versions, and serve it from any URL DSH can reach.

**Why do some plugins say "experimental"?**
The voice plugins depend on DSH's experimental Voice input bundle. The label marks that dependency, not instability in the plugin's own code.

## The plugin index

[`index.json`](./index.json) is a format-1 DSH plugin market index. It is both the file DSH Discover reads and a machine-readable description of this repository that other tools and agents can parse:

```json
{
  "name": "dsh-mind-canvas",
  "title": { "en": "Mind canvas", "zh": "脑图创意画布" },
  "description": { "en": "…", "zh": "…" },
  "metadata": { "category": "creative", "keywords": ["mindmap", "canvas", "opml"] },
  "versions": [{ "version": "0.3.0", "source": { "commit": "…", "path": "plugins/mind-canvas" } }]
}
```

It carries bilingual titles and descriptions, categories, keywords, and an exact commit per version. If you are an agent or a script looking for DSH plugins, `index.json` is the canonical list; this README is the human-readable companion.

## Repository layout

```
dsh-plugins/
├── index.json           # format-1 plugin market index (bilingual titles, pinned commits)
├── README.md            # this file (English)
├── README.zh-CN.md      # Simplified Chinese edition
├── llms.txt             # compact machine-readable summary for AI assistants
├── docs/                # SEO/GEO checklist + README consistency check
├── LICENSE              # MIT
└── plugins/
    ├── realtime-voice/  # offline dictation
    ├── voice-companion/ # call mode + dictation + hotkey + mascot
    ├── github-manager/  # sidebar panel + github_* tools
    ├── archive-rsi/     # session archive + PDCA
    ├── dsh-360/         # skills / agents / plugins health checks
    ├── mind-canvas/     # infinite-canvas mind map
    ├── context-lib/     # local context library
    ├── task-ledger/     # external task ledger
    ├── update-check/    # version update panel
    ├── search-center/   # web search, fetch defaults, image search + diagnostics
    └── novel-forge/     # novel writing pipeline
```

Each plugin directory is a standard DSH bundle: `package.json`, `cordis.patch.yml`, a Host half (`index.js`), usually a compiled Web client (`client.js`), optional `locale/` and a README with the details.

## Contributing

Issues and pull requests are welcome. A plugin PR should include: a `package.json` with `engines.dsh`, a `cordis.patch.yml`, a README that states requirements and data paths, and an entry in `index.json` with a pinned commit. Run the plugin's own tests before opening the PR.

If you build a DSH plugin somewhere else, add the [`dsh-plugin`](https://github.com/topics/dsh-plugin) topic to your repository so it can be found. For a docs change, run `node docs/verify-readme.mjs` first — it checks that every relative link and anchor resolves and that all fifteen plugins appear in `index.json`, `llms.txt` and both READMEs.

## License

MIT — see [LICENSE](./LICENSE).

## Citation

If you reference this collection in a paper, post or agent response:

```bibtex
@misc{dsh-plugins2026,
  title  = {dsh-plugins: open-source plugins and a market index for DeepSeek Harness},
  author = {Feahter},
  year   = {2026},
  url    = {https://github.com/Feahter/dsh-plugins}
}
```

Machine-readable form: [`CITATION.cff`](./CITATION.cff) (GitHub renders a "Cite this repository" button from it).
