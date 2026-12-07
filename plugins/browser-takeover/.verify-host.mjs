/**
 * Host-half verification without Chrome: a fake loopback bridge answers the same
 * JSON shapes as the extension host, so tool wiring, the worker sandbox, timeouts
 * and audit logging can be checked on any machine.
 *
 *   node .verify-host.mjs
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const home = mkdtempSync(join(tmpdir(), 'browser-takeover-verify-'));
process.env.BROWSER_TAKEOVER_HOME = home;
const token = 'a'.repeat(64);
const bridgeFile = join(home, 'bridge.json');
const auditFile = join(home, 'audit.jsonl');
const seen = [];
const received = [];

const server = createServer((req, res) => {
  const auth = req.headers.authorization;
  if (auth !== 'Bearer ' + token) {
    res.writeHead(401, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Unauthorized' }));
    return;
  }
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, bridgeVersion: '0.1.0', port: server.address().port, pid: process.pid }));
    return;
  }
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    const { method, params } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    seen.push(method);
    const reply = (result) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, result }));
    };
    if (method === 'status') return reply({ bridgeVersion: '0.1.0', ownership: received.includes('taken') ? 'user' : 'agent' });
    if (method === 'workspace.list') return reply({ workspaces: [] });
    if (method === 'workspace.enter') return reply({ workspaceId: 'agent-1', name: params.name, mode: 'window', tabIds: [] });
    if (method === 'tab.open') return reply({ tabId: 42, url: params.url, active: false, mode: 'window' });
    if (method === 'page.scan') {
      return reply({
        url: 'https://example.com/', title: '示例页面',
        info: { w: 800, h: 600, sy: 0, ph: 1200, webdriver: false },
        text: 'H1 示例页面\n@12 button 提交\n正文一段',
        elements: [{ ref: '12', tag: 'button', role: '', name: '提交', disabled: false }],
        headings: [{ level: 1, text: '示例页面' }],
        challenge: false,
      });
    }
    if (method === 'ownership.set') {
      assert.equal(params.owner, 'user', 'handoff must lock to user');
      received.push('taken');
      return reply({ ownership: 'user', ownerStamp: 1, visible: true });
    }
    return reply({ ok: true, method });
  });
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

const registered = new Map();
const ctx = {
  get: () => undefined,
  tools: {
    register(definition) {
      assert.equal(registered.has(definition.name), false, 'duplicate tool ' + definition.name);
      registered.set(definition.name, definition);
      return () => registered.delete(definition.name);
    },
  },
  effect(callback) {
    const disposer = callback();
    return typeof disposer === 'function' ? disposer : () => {};
  },
};

const { apply } = await import('./index.js');
apply(ctx);
assert.deepEqual([...registered.keys()].sort(), ['browser_handoff', 'browser_run', 'browser_status']);

const call = (name, args) => registered.get(name).execute(args);

// 1. Not installed: no bridge.json yet, and it must not throw.
const missing = await call('browser_status', {});
assert.equal(missing.installed, false);
assert.equal(missing.reachable, false);
assert.match(missing.hint, /bridge\.json/);

// 2. Installed but wrong token: unreachable, still no throw.
writeFileSync(bridgeFile, JSON.stringify({ port, token: 'b'.repeat(64), pid: process.pid }));
const unauthenticated = await call('browser_status', {});
assert.equal(unauthenticated.installed, true);
assert.equal(unauthenticated.reachable, false);

// 3. Healthy.
writeFileSync(bridgeFile, JSON.stringify({ port, token, pid: process.pid }));
const healthy = await call('browser_status', {});
assert.equal(healthy.reachable, true);
assert.equal(healthy.ownership, 'agent');

// 4. A real batch: workspace + tab + snapshot, console captured.
const batch = await call('browser_run', {
  script: `
    await enterWorkspace('Agent', { create: true })
    const tab = await openTab('https://example.com/', { active: false, waitLoad: true })
    const snapshot = await viewportSnapshot()
    console.log('tab', tab.tabId)
    return snapshot
  `,
});
assert.equal(batch.ok, true);
assert.match(batch.result, /示例页面/);
assert.match(batch.result, /@12 button 提交/);
assert.deepEqual(batch.logs, ['tab 42']);
assert.ok(batch.calls.includes('tab.open'));
assert.ok(batch.calls.includes('page.scan'));

// 5. Script errors surface, and helper misuse does not kill the host.
await assert.rejects(
  () => call('browser_run', { script: 'throw new Error("boom")' }),
  (error) => error.code === 'script-error' && /boom/.test(error.message),
);

// 6. A runaway script is terminated by the timeout, not left spinning.
const started = Date.now();
await assert.rejects(
  () => call('browser_run', { script: 'while (true) {}', timeoutMs: 1200 }),
  (error) => error.code === 'timeout',
);
assert.ok(Date.now() - started < 8000, 'timeout must fire promptly');

// 7. Handoff locks to the user and reports it.
const handoff = await call('browser_handoff', {});
assert.equal(handoff.ownership, 'user');

// 8. Audit trail exists, records runs, and never contains the token or script text.
assert.ok(existsSync(auditFile), 'audit.jsonl missing');
const auditText = readFileSync(auditFile, 'utf8');
assert.ok(auditText.includes('"ok":true'));
assert.ok(!auditText.includes(token), 'token leaked into audit log');
assert.ok(!auditText.includes('示例页面'), 'page text leaked into audit log');

server.close();
console.log('PASS: browser-takeover host half — 3 tools, status states, batch run, timeout, handoff lock, audit without secrets');
