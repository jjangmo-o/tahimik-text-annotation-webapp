import { describe, expect, it } from 'vitest';
import { attachSequenceNumbers } from '../sentenceNumbers';

describe('attachSequenceNumbers', () => {
  it('numbers sentences 1..N in given order and keeps fields', () => {
    const input = [
      { id: 'RAW-9', noisy_text: 'a' },
      { id: 'RAW-2', noisy_text: 'b' },
    ];
    const result = attachSequenceNumbers(input);
    expect(result).toEqual([
      { id: 'RAW-9', noisy_text: 'a', seq: 1 },
      { id: 'RAW-2', noisy_text: 'b', seq: 2 },
    ]);
  });

  it('does not mutate the input array or its elements', () => {
    const input = [{ id: 'x' }];
    attachSequenceNumbers(input);
    expect(input[0]).toEqual({ id: 'x' });
  });

  it('handles empty and missing input', () => {
    expect(attachSequenceNumbers([])).toEqual([]);
    expect(attachSequenceNumbers()).toEqual([]);
  });
});
