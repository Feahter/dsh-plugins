# Browser Takeover · 接管浏览器

Drive your own logged-in Chrome from DeepSeek Harness: a background window, real DOM actions, automatic cleanup, and a takeover capsule the agent cannot unlock by itself.

让 AI 直接操作你正在用的那个 Chrome：登录态、Cookie、扩展、代理全部现成，不开调试端口、不换 Profile；任务结束自动关掉它开的标签；需要你时把控制权锁给你，只有你真人点击才能交还。

## Setup

The plugin owns the wiring guide: on load it self-checks the host install and logs the next step; type `/browser-setup` (or ask the agent to call `browser_setup`) for the full stage-aware guide. The agent is instructed to drive the four steps in order, and never to claim the browser works while `setup.ready` is false.

1. **Host** — `/browser-setup install` or `browser_setup({ action: "install" })` asks you to confirm in the host UI, then copies the Native Messaging host to `~/.dsh/browser-takeover/app` and registers `com.feahter.browser_takeover` with Chrome (macOS, reversible). The model cannot answer that confirmation; with no host-UI confirmation channel the install fails closed. `node plugins/browser-takeover/install.mjs` does the same from a terminal you control.
2. **Extension** — `chrome://extensions` → Developer mode → **Load unpacked** → `plugins/browser-takeover/extension` (one time; unpacked extensions cannot be installed headlessly). The guide prints the absolute path.
3. **Connect** — open Chrome; the extension starts the host and writes `bridge.json`. Re-run `/browser-setup` to confirm `stage: connected`.
4. **Verify** — `/browser-setup verify` checks install bytes/modes plus the live bridge; `node plugins/browser-takeover/tools/verify-installed.mjs` additionally launches the Native host without Chrome (authenticated `/health`, large Unicode RPC, clean stdin EOF).

## Tools

| Tool | What it does |
| --- | --- |
| `browser_status` | Self-diagnosis: bridge installed? host reachable? who owns the browser? which temporary workspaces exist. Never throws. |
| `browser_run` | Runs one JavaScript batch against the page and returns the last expression plus `console.log` output. Put a whole flow in one script instead of calling step by step. |
| `browser_handoff` | Locks control to the human for a login or CAPTCHA. Only a real click on the page capsule can unlock. |
| `browser_setup` | First-run wiring: `guide` (default) shows the stage-aware steps, `verify` checks install + live bridge, `install` asks you to confirm in the host UI, then writes the host and Chrome registration. |

Helpers inside `browser_run`: `enterWorkspace, switchWorkspace, keepWorkspace, complete, listWorkspaces, listTabs, openTab, selectTab, closeTab, moveTabsToWorkspace, pinTab, unpinTab, unloadTabs, navigate, back, forward, reload, waitForLoad, pageInfo, observe, viewportSnapshot, readerArticle, click, hover, fill, press, type, scroll, evalInPage, waitFor, screenshot, detach, status, health, clientId, sleep`.

```js
await enterWorkspace('Agent', { create: true })
const tab = await openTab('https://example.com/', { active: false, waitLoad: true })
console.log(await viewportSnapshot())
await click('@12')
await complete()
```

## Limits

- Default actions are untrusted DOM events (no debugger banner). Pass `{ trusted: true }` for native input, or use `screenshot()` — both attach Chrome's debugger briefly and detach immediately.
- No CAPTCHA solving, no login bypass, no incognito tabs. A real login wall or challenge stops the run and asks the user to take over.
- One Chrome profile per machine; mutating operations are serialized. Reads can overlap across tabs.
- Chrome 120+ and a one-time unpacked extension load. The extension is not yet on the Chrome Web Store.

## Data

`~/.dsh/browser-takeover/`: `bridge.json` (loopback port + token, 0600), `audit.jsonl` (one line per run: time, ok, duration, script size, RPC method names — never tokens, form values or page text), `screenshots/`.

## Credits

The page-side engine (viewport scan, refs, shadow DOM, frame routing, leases, takeover) is derived from [ChromeHelm](https://github.com/Bohanfree/chrome-helm) by Bohan, MIT. See `THIRD-PARTY-NOTICES.md`.

MIT.
