/**
 * Standalone verification for the Host half. Imports the plugin with a mock
 * Cordis context, points the engine at a scripted fake, and drives every tool
 * through the real execute path. No network, no real mailbox, no real
 * credentials: DSH_HOME is redirected to a throwaway directory first.
 */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sandbox = await mkdtemp(join(tmpdir(), 'qqmail-verify-'));
process.env.DSH_HOME = sandbox;
process.env.QQMAIL_PYTHON = process.execPath;

// The fake engine speaks the same stdin/stdout JSON contract as mailbox.py.
const fakeEngine = join(sandbox, 'fake-engine.mjs');
await writeFile(fakeEngine, `
let raw = '';
process.stdin.on('data', (chunk) => { raw += chunk; });
process.stdin.on('end', () => {
  const args = JSON.parse(raw || '{}');
  if (args.cmd === 'status') {
    process.stdout.write(JSON.stringify({ ok: true, account: '123456789@qq.com', credentialSource: 'file', folders: ['INBOX'], inbox: { total: 10, unread: 4 } }));
    return;
  }
  if (args.cmd === 'triage') {
    process.stdout.write(JSON.stringify({ ok: true, account: '123456789@qq.com', windowDays: args.days, scanned: 12,
      buckets: { keep: 1, noise: 10, code: 1 },
      noiseTop: [{ addr: 'noreply@example.com', name: 'Example', count: 9 }],
      actionable: [{ uid: '42', from: 'A <a@b.c>', fromName: 'A', addr: 'a@b.c', subject: 'Need your answer', date: '', preview: 'short body' }] }));
    return;
  }
  if (args.cmd === 'apply' && args.confirm !== true) {
    process.stdout.write(JSON.stringify({ ok: false, error: { message: 'refusing to change mailbox state without confirm: true', code: 'confirmation-required' } }));
    return;
  }
  process.stdout.write(JSON.stringify({ ok: true, echo: args.cmd, limit: args.limit, uids: args.uids }));
});
`, 'utf8');

const captured = { tools: new Map(), effects: 0 };
const ctx = {
  tools: {
    register(definition) {
      assert.equal(captured.tools.has(definition.name), false, 'duplicate tool ' + definition.name);
      captured.tools.set(definition.name, definition);
      return () => captured.tools.delete(definition.name);
    },
  },
  effect(callback) {
    captured.effects += 1;
    const disposer = callback();
    return typeof disposer === 'function' ? disposer : () => {};
  },
};

const mod = await import('./index.js');
mod.apply(ctx);
mod.__testing.setEnginePath(fakeEngine);

assert.equal(captured.effects, 6, 'apply must register one effect per tool');
assert.deepEqual([...captured.tools.keys()].sort(), [
  'qqmail_apply', 'qqmail_digest', 'qqmail_list', 'qqmail_read', 'qqmail_status', 'qqmail_triage',
]);

const status = await captured.tools.get('qqmail_status').execute({});
assert.equal(status.account, '12*******@qq.com', 'status must mask the account');
assert.equal(status.inbox.unread, 4);

const listed = await captured.tools.get('qqmail_list').execute({ limit: 500 });
assert.equal(listed.limit, 200, 'limit must clamp to 200');

await assert.rejects(
  () => captured.tools.get('qqmail_apply').execute({ action: 'mark-read', uids: ['1', '2'] }),
  /confirmation required/,
  'apply must refuse without confirm: true',
);

await assert.rejects(
  () => captured.tools.get('qqmail_apply').execute({ action: 'delete', uids: ['1'], confirm: true }),
  /mark-read/,
  'apply must reject unknown actions',
);

const applied = await captured.tools.get('qqmail_apply').execute({ action: 'mark-read', uids: ['7'], confirm: true, archiveFolder: 'Archive' });
assert.equal(applied.ok, true);
assert.deepEqual(applied.uids, ['7']);

const digest = await captured.tools.get('qqmail_digest').execute({ days: 2 });
assert.ok(digest.path, 'digest must be written');
const written = await readFile(digest.path, 'utf8');
assert.match(written, /## 需要你处理/);
assert.match(written, /Need your answer/);
assert.match(written, /12\*+@qq\.com/, 'digest must not contain the full address');
assert.equal(digest.digestsOnDisk.length >= 1, true);

console.log('verify-host: 6 tools registered, masking, clamping, confirmation gate and digest write all pass');
