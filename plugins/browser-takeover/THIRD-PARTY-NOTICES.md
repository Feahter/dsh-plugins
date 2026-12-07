# Third-party notices

## ChromeHelm

The page-side engine in this plugin is derived from
[ChromeHelm](https://github.com/Bohanfree/chrome-helm) by Bohan
(`github.com/Bohanfree/chrome-helm`, commit `e0ce73a`, MIT).

Derived files (to be vendored in M1b) and their role:

- `extension/content-core.js` — viewport scan, refs, shadow DOM, CAPTCHA filtering
- `extension/content.js` — takeover capsule and page message dispatch
- `extension/page.mjs` — frame routing, trusted input, screenshots
- `extension/controller.mjs`, `extension/workspaces.mjs` — leases, ownership, workspaces
- `extension/shared.mjs` — constants (extension id, host name, lease timings)

Changed here: extension key and id, host name, runtime directory
(`~/.dsh/browser-takeover`), transport (planned: WebSocket), tool surface.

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
