# Third-party notices

## ChromeHelm

The page-side engine in this plugin is derived from
[ChromeHelm](https://github.com/Bohanfree/chrome-helm) by Bohan
(`github.com/Bohanfree/chrome-helm`, commit `e0ce73a`, MIT).

Vendored files (M1b) and their role:

- `extension/content-core.js` — viewport scan, refs, shadow DOM, CAPTCHA filtering
- `extension/content.js` — takeover capsule and page message dispatch
- `extension/page.mjs` — frame routing, trusted input, screenshots
- `extension/controller.mjs`, `extension/workspaces.mjs` — leases, ownership, workspaces
- `extension/shared.mjs` — constants (extension id, host name, lease timings)
- `extension/background.js`, `extension/manifest.json` — MV3 wiring and permissions
- `host/main.mjs`, `host/native.mjs`, `host/http.mjs`, `host/host.sh`, `host/host.cmd` — Native Messaging host and loopback RPC
- `test/controller.test.mjs`, `test/protocol.test.mjs` — upstream regression baseline
- `tools/probe-native.mjs` — Native Messaging probe (paths adapted)

Changed here: extension key and id, host name, runtime directory
(`~/.dsh/browser-takeover`), the installer (native host + manifest only; no
skills directories, no extension copy), tool surface. The capsule label reads
「接管浏览器」. Transport is still Native Messaging; the WebSocket variant is
planned (M4).

---

MIT License

Copyright (c) 2026 Bohan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
