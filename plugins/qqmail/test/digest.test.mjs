import assert from 'node:assert/strict';
import test from 'node:test';

process.env.DSH_HOME = process.env.DSH_HOME || '/tmp/qqmail-unit';
const mod = await import('../index.js');
const { buildDigest, clampInt, maskAccount, parseEngineOutput, timestampSlug, uidList } = mod.__testing;

test('maskAccount keeps two leading characters', () => {
  assert.equal(maskAccount('123456789@qq.com'), '12*******@qq.com');
  assert.equal(maskAccount('9@qq.com'), '*@qq.com');
  assert.equal(maskAccount(''), '');
});

test('clampInt bounds and falls back', () => {
  assert.equal(clampInt(50, 20, 1, 200), 50);
  assert.equal(clampInt(5000, 20, 1, 200), 200);
  assert.equal(clampInt(-3, 20, 1, 200), 1);
  assert.equal(clampInt('abc', 20, 1, 200), 20);
  assert.equal(clampInt(undefined, 7, 1, 9), 7);
});

test('uidList rejects junk and caps size', () => {
  assert.deepEqual(uidList([1, '2', 'x']), ['1', '2']);
  assert.throws(() => uidList('1'), /array/);
  assert.throws(() => uidList(['x']), /numeric/);
  const many = Array.from({ length: 201 }, (_, index) => String(index + 1));
  assert.throws(() => uidList(many), /at most/);
});

test('parseEngineOutput tolerates noise before the JSON line', () => {
  assert.deepEqual(parseEngineOutput('{"ok":true}'), { ok: true });
  assert.deepEqual(parseEngineOutput('warning\n{"ok":true}\n'), { ok: true });
  assert.equal(parseEngineOutput(''), null);
  assert.equal(parseEngineOutput('not json'), null);
});

test('timestampSlug is stable and sortable', () => {
  assert.equal(timestampSlug(new Date(2026, 11, 11, 9, 5)), '2026-12-11-0905');
});

test('buildDigest renders sections, escapes pipes and never leaks the address', () => {
  const markdown = buildDigest({
    windowDays: 1,
    scanned: 3,
    buckets: { keep: 1, noise: 2, code: 0 },
    noiseTop: [{ addr: 'noreply@example.com', name: 'Example', count: 2 }],
    actionable: [{ uid: '9', fromName: 'A', addr: 'a@b.c', subject: 'a|b', preview: 'x\n y' }],
  }, { account: '12*******@qq.com', generatedAt: new Date(2026, 11, 11, 9, 5) });

  assert.match(markdown, /# 邮件摘要 · 2026-12-11/);
  assert.match(markdown, /需要处理 1 · 通知营销 2 · 验证码 0/);
  assert.match(markdown, /a\\\|b/);
  assert.match(markdown, /noreply@example\.com × 2/);
  assert.match(markdown, /只读生成/);
  assert.doesNotMatch(markdown, /123456789@qq\.com/);
});

test('buildDigest reports an empty actionable bucket honestly', () => {
  const markdown = buildDigest({ windowDays: 1, scanned: 0, buckets: {}, actionable: [], noiseTop: [] });
  assert.match(markdown, /本次窗口内没有需要人工处理的邮件/);
});
