import test from 'node:test';
import assert from 'node:assert/strict';

import { createDictation } from '../src/client/dictation.js';
import { createContextCorrector } from '../src/client/context.js';

const TURNS = [
  { role: 'user', text: '下周三和飞书的何书宇对一下灵犀项目的迁移方案。' },
  { role: 'assistant', text: '好的，飞书文档我来准备，何书宇那边我约周三上午。' },
];

function harness(corrector) {
  const inserted = [];
  const corrected = [];
  const dictation = createDictation({
    corrector,
    onCorrected: (changes, text) => corrected.push({ changes, text }),
    getOptions: () => ({}),
  });
  dictation.setActions({ insertText: (value) => { inserted.push(value); return true; } });
  return { dictation, inserted, corrected };
}

test('dictation applies the conversation correction before inserting', () => {
  const corrector = createContextCorrector({ turns: TURNS });
  const { dictation, inserted, corrected } = harness(corrector);
  assert.equal(dictation.insert('帮我把和何书雨的会议改到周四。'), true);
  assert.equal(inserted[0], '帮我把和何书宇的会议改到周四。');
  assert.equal(corrected.length, 1);
  assert.equal(corrected[0].changes[0].from, '何书雨');
  assert.equal(dictation.lastText, '帮我把和何书宇的会议改到周四。');
});

test('dictation without a corrector still polishes and inserts', () => {
  const { dictation, inserted, corrected } = harness(undefined);
  assert.equal(dictation.insert('嗯，我们明天开会。'), true);
  assert.equal(inserted[0], '我们明天开会。');
  assert.deepEqual(corrected, []);
});

test('a disabled corrector (empty turns) leaves language alone', () => {
  const { dictation, inserted } = harness(createContextCorrector({ turns: [] }));
  assert.equal(dictation.insert('让何书雨看一下 deepseek。'), true);
  assert.equal(inserted[0], '让何书雨看一下 deepseek。');
});

test('a corrector that throws never blocks insertion', () => {
  const broken = { correct: () => { throw new Error('boom'); } };
  const { dictation, inserted } = harness(broken);
  assert.equal(dictation.insert('今天下午三点开会。'), true);
  assert.equal(inserted[0], '今天下午三点开会。');
  assert.deepEqual(dictation.lastCorrections, []);
});
