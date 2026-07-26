import { describe, expect, it } from 'vitest';
import { buildUnansweredIdSnapshot, filterBySnapshot } from '../unansweredSnapshot';

const sentences = [
  { id: 1, seq: 1 },
  { id: 2, seq: 2 },
  { id: 3, seq: 3 },
];

describe('buildUnansweredIdSnapshot', () => {
  it('collects stringified ids of unanswered sentences', () => {
    const answered = { 2: true };
    const snap = buildUnansweredIdSnapshot(sentences, (id) => Boolean(answered[id]));
    expect(snap).toEqual(new Set(['1', '3']));
  });

  it('defaults to everything unanswered', () => {
    expect(buildUnansweredIdSnapshot(sentences)).toEqual(new Set(['1', '2', '3']));
  });
});

describe('filterBySnapshot', () => {
  it('keeps only snapshot members, preserving order, even after they are answered', () => {
    const snap = new Set(['1', '3']);
    expect(filterBySnapshot(sentences, snap).map((s) => s.id)).toEqual([1, 3]);
  });

  it('passes through when no snapshot is active', () => {
    expect(filterBySnapshot(sentences, null)).toBe(sentences);
  });
});
