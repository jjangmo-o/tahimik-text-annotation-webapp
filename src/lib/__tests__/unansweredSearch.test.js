import { describe, expect, it } from 'vitest';
import { filterUnansweredSentences } from '../unansweredSearch';

const sentences = [
  { id: 'RAW-120', seq: 1, noisy_text: 'kaw ba yan' },
  { id: 'RAW-7', seq: 12, noisy_text: 'd2 ako', answer_preview: 'dito ako' },
  { id: 'RAW-8', seq: 120, noisy_text: 'grabeee' },
];

describe('filterUnansweredSentences', () => {
  it('returns all sentences for an empty query', () => {
    expect(filterUnansweredSentences(sentences, '')).toEqual(sentences);
  });

  it('matches seq exactly for a numeric query, plus id substrings', () => {
    const result = filterUnansweredSentences(sentences, '120');
    // seq 120 exact match + id RAW-120 substring match
    expect(result.map((s) => s.id)).toEqual(['RAW-120', 'RAW-8']);
  });

  it('matches seq with a leading # (exact only)', () => {
    const result = filterUnansweredSentences(sentences, '#12');
    expect(result.map((s) => s.id)).toEqual(['RAW-7']);
  });

  it('still matches text and answer previews', () => {
    expect(filterUnansweredSentences(sentences, 'dito').map((s) => s.id)).toEqual(['RAW-7']);
    expect(filterUnansweredSentences(sentences, 'grabe').map((s) => s.id)).toEqual(['RAW-8']);
  });
});
