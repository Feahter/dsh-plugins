import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildGlossary,
  correctWithContext,
  createContextCorrector,
  describeChanges,
  normalizeTurns,
  cleanContextText,
} from '../src/client/context.js';
import { pinyinKey } from '../src/client/pinyin.js';

// A conversation that already spells the names correctly, which is exactly the
// situation the corrector is designed for.
const TURNS = [
  { role: 'user', text: '我们下周三和飞书的何书宇对一下灵犀项目的迁移方案，重点是他上次提到的版本兼容问题。' },
  { role: 'assistant', text: '好的，我会准备飞书文档，把灵犀 2.0 到 3.0 的接口差异整理出来，并约何书宇周三上午十点过一遍。' },
  { role: 'user', text: '另外提醒一下，何书宇那边还需要 DeepSeek 的转录日志。' },
];

test('pinyin table resolves common hanzi and rejects unknown symbols', () => {
  assert.equal(pinyinKey('何书宇'), pinyinKey('何书雨'));
  assert.notEqual(pinyinKey('何书宇'), pinyinKey('何书文'));
  assert.equal(pinyinKey('A'), null);
});

test('glossary keeps repeated names and drops function-word soup', () => {
  const glossary = buildGlossary(TURNS);
  assert.ok(glossary.terms.has('何书宇'));
  assert.ok(glossary.terms.has('灵犀'));
  assert.ok(glossary.terms.has('飞书'));
  assert.ok(glossary.latin.has('deepseek'));
  for (const noise of ['我们', '这个', '一下', '时候', '项目', '方案']) {
    assert.equal(glossary.terms.has(noise), false, noise + ' must not become a correction target');
  }
});

test('explicitly named terms enter the glossary after one mention', () => {
  const glossary = buildGlossary([{ role: 'user', text: '新的负责人是周牧之，产品叫青岚。' }]);
  assert.ok(glossary.terms.has('周牧之'));
  assert.ok(glossary.terms.has('青岚'));
});

test('quoted terms are correction targets after one mention', () => {
  const glossary = buildGlossary([{ role: 'assistant', text: '把「磐石」这个名字用起来。' }]);
  assert.ok(glossary.terms.has('磐石'));
  const result = correctWithContext('磐石计划下周启动。', glossary);
  assert.equal(result.changes.length, 0, 'already correct text stays put');
  assert.equal(correctWithContext('盘石计划下周启动。', glossary).text, '磐石计划下周启动。');
});

test('repairs person names, product names and homophones', () => {
  const glossary = buildGlossary(TURNS);
  const cases = [
    ['帮我把和何书雨的会议改到周四。', '帮我把和何书宇的会议改到周四。'],
    ['灵西二点零的接口文档发给他。', '灵犀二点零的接口文档发给他。'],
    ['记得用飞输发给他。', '记得用飞书发给他。'],
    ['把这个方案同步给非书的负责人。', '把这个方案同步给飞书的负责人。'],
  ];
  for (const [input, expected] of cases) {
    assert.equal(correctWithContext(input, glossary).text, expected, input);
  }
});

test('canonicalizes latin product spellings through the glossary', () => {
  const glossary = buildGlossary(TURNS);
  const cases = [
    ['让他看一下 deepseek 的转录日志。', '让他看一下 DeepSeek 的转录日志。'],
    ['让他看一下 deep seek 的转录日志。', '让他看一下 DeepSeek 的转录日志。'],
    ['让他看一下 Deep-Seek 的转录日志。', '让他看一下 DeepSeek 的转录日志。'],
  ];
  for (const [input, expected] of cases) {
    assert.equal(correctWithContext(input, glossary).text, expected, input);
  }
});

test('leaves text alone when the conversation never introduced the word', () => {
  const glossary = buildGlossary(TURNS);
  for (const input of ['我们周三见。', '今天的会推迟到下午。', '这个接口要先对齐。']) {
    const result = correctWithContext(input, glossary);
    assert.equal(result.text, input);
    assert.deepEqual(result.changes, []);
  }
});

test('an empty glossary is a no-op', () => {
  const empty = buildGlossary([]);
  assert.equal(correctWithContext('何书雨来了。', empty).text, '何书雨来了。');
  assert.equal(correctWithContext('何书雨来了。', null).text, '何书雨来了。');
});

test('quoted literal spans are never rewritten', () => {
  const glossary = buildGlossary(TURNS);
  const input = '他名字写成「何书雨」三个字。';
  assert.equal(correctWithContext(input, glossary).text, input);
});

test('user dictionary terms win and are always correction targets', () => {
  const glossary = buildGlossary([{ role: 'user', text: '今天开会。' }], {
    dictionary: [{ from: '案板', to: '安磐' }],
  });
  assert.ok(glossary.terms.has('安磐'));
  assert.equal(correctWithContext('安盘的事定了。', glossary).text, '安磐的事定了。');
});

test('turns are trimmed to the recent window and per-turn length', () => {
  const turns = Array.from({ length: 20 }, (_, index) => ({ role: 'user', text: '第' + index + '句：' + '填充'.repeat(400) }));
  const normalized = normalizeTurns(turns, { maxTurns: 3, maxChars: 40 });
  assert.equal(normalized.length, 3);
  assert.ok(normalized.every((turn) => turn.text.length <= 40));
  assert.equal(cleanContextText('a  https://example.com/x  b'), 'a b');
});

test('corrections report what changed for the panel', () => {
  const glossary = buildGlossary(TURNS);
  const result = correctWithContext('让何书雨看一下 deepseek。', glossary);
  assert.equal(result.changes.length, 2);
  assert.equal(describeChanges(result.changes), '何书雨→何书宇，deepseek→DeepSeek');
});

test('a stateful corrector rebuilds its glossary when turns change', () => {
  const corrector = createContextCorrector({ turns: [] });
  assert.equal(corrector.correct('林舟来了。').text, '林舟来了。');
  corrector.setTurns([{ role: 'user', text: '林舟负责这个模块。' }, { role: 'user', text: '林舟明天到。' }]);
  assert.equal(corrector.correct('林州来了。').text, '林舟来了。');
});

test('a one-mention candidate is suggested but not applied', () => {
  const glossary = buildGlossary([{ role: 'user', text: '何书宇今天来。' }])
  const result = correctWithContext('何书雨来了。', glossary)
  assert.equal(result.text, '何书雨来了。')
  assert.deepEqual(result.changes, [])
  assert.ok(result.suggestions.some((item) => item.to === '何书宇' && item.applied === false))
})

test('a repeated whole candidate is applied and records its range values', () => {
  const glossary = buildGlossary([{ role: 'user', text: '何书宇来了。' }, { role: 'user', text: '再找何书宇。' }])
  const result = correctWithContext('请叫何书雨来。', glossary)
  assert.equal(result.text, '请叫何书宇来。')
  assert.deepEqual(result.changes[0].from, '何书雨')
  assert.deepEqual(result.changes[0].to, '何书宇')
})

test('below-threshold homophones remain text and expose an unapplied suggestion', () => {
  const glossary = buildGlossary([{ role: 'user', text: '灵犀。' }])
  const result = correctWithContext('灵西来了。', glossary)
  assert.equal(result.text, '灵西来了。')
  assert.equal(result.changes.length, 0)
  assert.ok(result.suggestions.some((item) => item.from === '灵西' && item.applied === false))
})

test('correction result remains backward-compatible for text and changes', () => {
  const result = correctWithContext('没有上下文。', buildGlossary([]))
  assert.deepEqual(Object.keys(result).sort(), ['changes', 'suggestions', 'text'])
})
