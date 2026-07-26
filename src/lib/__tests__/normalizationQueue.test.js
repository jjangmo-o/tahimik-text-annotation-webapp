import { describe, expect, it } from 'vitest';
import {
  buildUnansweredNormalizationSentences,
  getNextNormalizationIndex,
  isNormalizationEntryAnswered,
} from '../normalizationQueue';

describe('buildUnansweredNormalizationSentences', () => {
  it('excludes sentences with saved text or a non-empty draft', () => {
    const sentences = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];
    const annotations = { 1: { normalized_text: 'done' } };
    const draftValues = { 2: 'typing...', 3: '   ' };
    const result = buildUnansweredNormalizationSentences({
      sentences,
      annotations,
      draftValues,
    });
    expect(result.map((s) => s.id)).toEqual([3, 4]);
  });

  it('matches string/number id mismatches between sources', () => {
    const result = buildUnansweredNormalizationSentences({
      sentences: [{ id: 5 }],
      annotations: { '5': { normalized_text: 'x' } },
      draftValues: {},
    });
    expect(result).toEqual([]);
  });
});

describe('isNormalizationEntryAnswered', () => {
  it('accepts either field spelling and rejects blank text', () => {
    expect(isNormalizationEntryAnswered({ normalized_text: 'x' })).toBe(true);
    expect(isNormalizationEntryAnswered({ normalizedText: 'x' })).toBe(true);
    expect(isNormalizationEntryAnswered({ normalized_text: '  ' })).toBe(false);
    expect(isNormalizationEntryAnswered(undefined)).toBe(false);
  });
});

describe('getNextNormalizationIndex', () => {
  it('steps forward and backward from the current sentence id', () => {
    const visible = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(getNextNormalizationIndex({
      visibleSentences: visible, currentSentenceId: 'b', currentIndex: 1, direction: 1,
    })).toBe(2);
    expect(getNextNormalizationIndex({
      visibleSentences: visible, currentSentenceId: 'b', currentIndex: 1, direction: -1,
    })).toBe(0);
  });
});
