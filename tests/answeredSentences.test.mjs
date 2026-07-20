import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAnsweredNormalizationSentences,
  buildAnsweredReliabilitySentences,
  getReliabilityAnswerPreview,
} from '../src/lib/answeredSentences.js';

const sentences = [
  { id: 'RAW-00001', noisy_text: 'pls help me' },
  { id: 'RAW-00002', noisy_text: 'd2 ako' },
  { id: 'RAW-00003', noisy_text: 'grabeeee' },
];

test('normalization: includes only sentences with saved text or a draft', () => {
  const annotations = {
    'RAW-00001': { sentence_id: 'RAW-00001', normalized_text: 'please help me' },
    'RAW-00003': { sentence_id: 'RAW-00003', normalized_text: '   ' },
  };
  const result = buildAnsweredNormalizationSentences({ sentences, annotations, draftValues: {} });
  assert.deepEqual(result.map((s) => s.id), ['RAW-00001']);
  assert.equal(result[0].answer_preview, 'please help me');
});

test('normalization: a non-empty draft counts as answered and wins the preview', () => {
  const annotations = {
    'RAW-00001': { sentence_id: 'RAW-00001', normalized_text: 'please help me' },
  };
  const draftValues = { 'RAW-00001': 'please help me po', 'RAW-00002': 'dito ako' };
  const result = buildAnsweredNormalizationSentences({ sentences, annotations, draftValues });
  assert.deepEqual(result.map((s) => s.id), ['RAW-00001', 'RAW-00002']);
  assert.equal(result[0].answer_preview, 'please help me po');
  assert.equal(result[1].answer_preview, 'dito ako');
});

test('normalization: camelCase normalizedText is honored', () => {
  const annotations = { 'RAW-00002': { sentence_id: 'RAW-00002', normalizedText: 'dito ako' } };
  const result = buildAnsweredNormalizationSentences({ sentences, annotations, draftValues: {} });
  assert.deepEqual(result.map((s) => s.id), ['RAW-00002']);
  assert.equal(result[0].answer_preview, 'dito ako');
});

test('normalization: handles missing args without throwing', () => {
  assert.deepEqual(buildAnsweredNormalizationSentences({}), []);
});

test('reliability: includes only sentences with a labeling entry', () => {
  const annotations = {
    'RAW-00001': { sentence_id: 'RAW-00001', labels: { ABBR: 1, CAPS: 0 } },
    'RAW-00003': { sentence_id: 'RAW-00003', labels: {} },
  };
  const result = buildAnsweredReliabilitySentences({ sentences, annotations });
  assert.deepEqual(result.map((s) => s.id), ['RAW-00001', 'RAW-00003']);
  assert.equal(result[0].answer_preview, 'ABBR');
  assert.equal(result[1].answer_preview, 'No noise labels');
});

test('reliability preview joins active labels and accepts 1/true/"1"', () => {
  assert.equal(
    getReliabilityAnswerPreview({ labels: { ABBR: 1, ELONG: true, CAPS: '1', PUNC: 0, CS: false } }),
    'ABBR, ELONG, CAPS',
  );
  assert.equal(getReliabilityAnswerPreview({ labels: {} }), 'No noise labels');
  assert.equal(getReliabilityAnswerPreview(undefined), 'No noise labels');
});

test('reliability: handles missing args without throwing', () => {
  assert.deepEqual(buildAnsweredReliabilitySentences({}), []);
});
