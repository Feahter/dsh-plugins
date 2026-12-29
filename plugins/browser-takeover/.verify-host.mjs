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
process.env.HOME = home;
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
    res.end(JSON.stringify({ ok: true, bridgeVersion: '0.1.1', port: server.address().port, pid: process.pid }));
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
    if (method === 'status') return reply({ bridgeVersion: '0.1.1', ownership: received.includes('taken') ? 'user' : 'agent' });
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
const commands = [];
const sections = [];
const logs = [];
let hostQuestionAnswer = undefined;
let hostQuestionError = undefined;
const askedQuestions = [];
const ctx = {
  get: (name) => (name === 'userQuestions' ? {
    ask: async (request) => {
      askedQuestions.push(request);
      if (hostQuestionError !== undefined) throw hostQuestionError;
      if (hostQuestionAnswer === undefined) {
        throw Object.assign(new Error('no user-questions answerer accepted the request'), { code: 'NO_PROVIDER' });
      }
      return hostQuestionAnswer;
    },
  } : undefined),
  logger: {
    info: (line) => logs.push({ level: 'info', line }),
    warn: (line) => logs.push({ level: 'warn', line }),
  },
  systemPrompt: {
    getSectionOrder: () => 100,
    section(definition) { sections.push(definition); return () => {}; },
  },
  commands: {
    register(definition) { commands.push(definition); return () => {}; },
  },
  inject(_names, callback) { callback(ctx); },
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
assert.deepEqual([...registered.keys()].sort(), ['browser_handoff', 'browser_run', 'browser_setup', 'browser_status']);
assert.equal(commands.length, 1, 'the /browser-setup command must register');
assert.equal(sections.length, 1, 'the setup system-prompt section must register');
await new Promise((resolve) => setTimeout(resolve, 100));
assert.equal(logs.length >= 1, true, 'load-time onboarding line must be logged');

const call = (name, args, exec) => registered.get(name).execute(args, exec);

// 1. Not installed: no bridge.json yet, and it must not throw.
const missing = await call('browser_status', {});
assert.equal(missing.installed, false);
assert.equal(missing.reachable, false);
assert.match(missing.hint, /bridge\.json/);
assert.equal(missing.setup.stage, 'needs-host');

// 1b. Setup guide is actionable and install refuses to write without host-UI confirmation.
const guide = await call('browser_setup', {});
assert.equal(guide.stage, 'needs-host');
assert.equal(guide.ready, false);
assert.equal(guide.steps.length, 4);
assert.match(guide.next, /安装本机桥接/);
assert.match(guide.paths.extensionDir, /extension$/);
const gated = await call('browser_setup', { action: 'install' });
assert.equal(gated.needsConfirm, true);
assert.equal(existsSync(join(home, 'app')), false, 'install must not write without a host-UI confirmation');
const gatedWithAgent = await call('browser_setup', { action: 'install' }, { agent: { id: 'a' }, signal: new AbortController().signal });
assert.equal(gatedWithAgent.needsConfirm, true, 'a missing answerer fails closed');
assert.equal(askedQuestions.length, 1, 'install with an agent asks the host question UI');
assert.equal(existsSync(join(home, 'app')), false, 'a missing answerer must not write');
const gatedByRejection = await (async () => {
  hostQuestionAnswer = { answers: [{ id: 'browser-takeover-install', selected: ['取消'] }] };
  return call('browser_setup', { action: 'install' }, { agent: { id: 'a' }, signal: new AbortController().signal });
})();
assert.equal(gatedByRejection.needsConfirm, true, 'a rejected confirmation must not install');
assert.equal(existsSync(join(home, 'app')), false, 'a rejected confirmation must not write');
hostQuestionAnswer = undefined;
const verified = await call('browser_setup', { action: 'verify' });
assert.equal(verified.ok, false);
assert.equal(verified.checks.some((check) => check.id === 'live' && check.ok === false), true);

// 2. Installed but wrong token: unreachable, still no throw.
const bridgeInfo = { host: '127.0.0.1', port, token, bridgeVersion: '0.1.1', pid: process.pid };
writeFileSync(bridgeFile, JSON.stringify({ ...bridgeInfo, token: 'b'.repeat(64) }));
const unauthenticated = await call('browser_status', {});
assert.equal(unauthenticated.installed, true);
assert.equal(unauthenticated.reachable, false);

// 3. Healthy.
writeFileSync(bridgeFile, JSON.stringify(bridgeInfo));
const healthy = await call('browser_status', {});
assert.equal(healthy.reachable, true);
assert.equal(healthy.ownership, 'agent');
assert.equal(healthy.setup.ready, true);
assert.equal(healthy.hint, null);
assert.deepEqual(JSON.parse(JSON.stringify(healthy)), healthy);
const connected = await call('browser_setup', {});
assert.equal(connected.stage, 'connected');
assert.equal(connected.ready, true);

// 3b. The user-facing command returns the same stage-aware guide.
const commandGuide = await commands[0].handler({ rawInput: '' });
assert.equal(commandGuide.kind, 'success');
assert.match(commandGuide.text, /阶段 connected/);
const commandVerify = await commands[0].handler({ rawInput: 'verify' });
assert.equal(commandVerify.kind, 'error', 'verify must not claim success without the host install');
assert.match(commandVerify.text, /安装|install|missing|未通过/);
const commandInstall = await commands[0].handler({ rawInput: 'install' });
assert.equal(commandInstall.kind, 'error', 'command install without a host agent must not install');
assert.match(commandInstall.text, /宿主界面/);
assert.equal(existsSync(join(home, 'app')), false, 'command install without host-UI confirmation must not write');
hostQuestionAnswer = { answers: [{ id: 'browser-takeover-install', selected: ['确认安装'] }] };
const commandInstallConfirmed = await commands[0].handler({ rawInput: 'install', agent: { id: 'a' }, signal: new AbortController().signal });
assert.equal(commandInstallConfirmed.kind, 'success', 'confirmed command install succeeds');
assert.equal(existsSync(join(home, 'app')), true, 'confirmed command install writes the host');
hostQuestionAnswer = undefined;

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
const takenOver = await call('browser_status', {});
assert.equal(takenOver.ownership, 'user');
assert.deepEqual(JSON.parse(JSON.stringify(takenOver)), takenOver);

// 8. Audit trail exists, records runs, and never contains the token or script text.
assert.ok(existsSync(auditFile), 'audit.jsonl missing');
const auditText = readFileSync(auditFile, 'utf8');
assert.ok(auditText.includes('"ok":true'));
assert.ok(!auditText.includes(token), 'token leaked into audit log');
assert.ok(!auditText.includes('示例页面'), 'page text leaked into audit log');

server.close();
console.log('PASS: browser-takeover host half — 4 tools, setup guide (install gated, verify, connected), status states, batch run, timeout, handoff lock, audit without secrets');
