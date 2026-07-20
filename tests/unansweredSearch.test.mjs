import test from 'node:test';
import assert from 'node:assert/strict';
import { filterUnansweredSentences } from '../src/lib/unansweredSearch.js';

const sentences = [
  { id: 'RAW-00001', noisy_text: '@USER omg sabi na nga ba sha yan' },
  { id: 'RAW-00007', noisy_text: '@USER kanina pa ko naggaganyan hahaha' },
  { id: 'RAW-12884', noisy_text: 'grabe naman to charot lang' },
];

test('empty query returns every sentence unfiltered', () => {
  assert.deepEqual(filterUnansweredSentences(sentences, ''), sentences);
  assert.deepEqual(filterUnansweredSentences(sentences, '   '), sentences);
});

test('matches on sentence id, case-insensitively', () => {
  const result = filterUnansweredSentences(sentences, 'raw-12884');
  assert.deepEqual(result.map((s) => s.id), ['RAW-12884']);
});

test('matches on the noisy text preview', () => {
  const result = filterUnansweredSentences(sentences, 'charot');
  assert.deepEqual(result.map((s) => s.id), ['RAW-12884']);
});

test('supports the reliability task field name (text instead of noisy_text)', () => {
  const altShape = [{ id: 'REL-1', text: 'hello world' }];
  assert.equal(filterUnansweredSentences(altShape, 'hello').length, 1);
});

test('returns an empty array when nothing matches', () => {
  assert.deepEqual(filterUnansweredSentences(sentences, 'zzz-no-match'), []);
});

test('handles a missing/undefined list gracefully', () => {
  assert.deepEqual(filterUnansweredSentences(undefined, 'x'), []);
});

test('matches on the answer preview when present', () => {
  const answered = [
    { id: 'RAW-00001', noisy_text: 'pls help me', answer_preview: 'please help me' },
    { id: 'RAW-00002', noisy_text: 'd2 ako', answer_preview: 'dito ako' },
  ];
  const result = filterUnansweredSentences(answered, 'dito');
  assert.deepEqual(result.map((s) => s.id), ['RAW-00002']);
});
