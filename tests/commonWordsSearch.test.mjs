import test from 'node:test';
import assert from 'node:assert/strict';
import { filterCommonWords } from '../src/lib/commonWordsSearch.js';

const words = [
  { noisy: 'n, nah', normalized: 'na', labels: 'ABBR, ORTHO', notes: 'n = shortcut for na' },
  { noisy: 's', normalized: 'sa', labels: 'ABBR', notes: 's is a one-letter shortcut for sa.' },
  { noisy: 'lng', normalized: 'lang', labels: 'ABBR', notes: 'vowel-dropping shortcut for lang.' },
];

test('empty query returns every word unfiltered', () => {
  assert.deepEqual(filterCommonWords(words, ''), words);
  assert.deepEqual(filterCommonWords(words, '   '), words);
});

test('matches on the noisy field, case-insensitively', () => {
  const result = filterCommonWords(words, 'LNG');
  assert.deepEqual(result.map((w) => w.noisy), ['lng']);
});

test('matches on the normalized field', () => {
  const result = filterCommonWords(words, 'lang');
  assert.deepEqual(result.map((w) => w.noisy), ['lng']);
});

test('matches on labels and notes too', () => {
  assert.equal(filterCommonWords(words, 'ORTHO').length, 1);
  assert.equal(filterCommonWords(words, 'one-letter').length, 1);
});

test('returns an empty array when nothing matches', () => {
  assert.deepEqual(filterCommonWords(words, 'zzz-no-match'), []);
});

test('handles a missing/undefined list gracefully', () => {
  assert.deepEqual(filterCommonWords(undefined, 'x'), []);
});
