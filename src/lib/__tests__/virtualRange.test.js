import { describe, expect, it } from 'vitest';
import { computeVirtualRange } from '../virtualRange';

describe('computeVirtualRange', () => {
  it('windows the visible rows with overscan', () => {
    const r = computeVirtualRange({
      scrollTop: 440, viewportHeight: 400, rowHeight: 44, totalRows: 5000, overscan: 2,
    });
    // floor(440/44)=10, minus overscan => 8
    expect(r.start).toBe(8);
    // ceil(400/44)=10 visible + 2*overscan=4 => 14 rows from start
    expect(r.end).toBe(22);
    expect(r.offsetY).toBe(8 * 44);
    expect(r.totalHeight).toBe(5000 * 44);
  });

  it('clamps at the top', () => {
    const r = computeVirtualRange({
      scrollTop: 0, viewportHeight: 400, rowHeight: 44, totalRows: 5000, overscan: 8,
    });
    expect(r.start).toBe(0);
    expect(r.offsetY).toBe(0);
  });

  it('clamps at the bottom and handles short lists', () => {
    const r = computeVirtualRange({
      scrollTop: 999999, viewportHeight: 400, rowHeight: 44, totalRows: 10, overscan: 8,
    });
    expect(r.end).toBe(10);
    expect(r.start).toBeLessThanOrEqual(10);
    expect(r.totalHeight).toBe(440);
  });

  it('returns an empty range for zero rows', () => {
    const r = computeVirtualRange({
      scrollTop: 0, viewportHeight: 400, rowHeight: 44, totalRows: 0,
    });
    expect(r).toEqual({ start: 0, end: 0, offsetY: 0, totalHeight: 0 });
  });
});
