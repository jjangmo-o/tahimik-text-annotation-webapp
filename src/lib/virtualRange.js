// Pure windowing math for a fixed-row-height virtual list. `end` is
// exclusive, so items.slice(start, end) is the render window.
export function computeVirtualRange({
  scrollTop = 0,
  viewportHeight = 0,
  rowHeight = 1,
  totalRows = 0,
  overscan = 8,
}) {
  if (totalRows <= 0) return { start: 0, end: 0, offsetY: 0, totalHeight: 0 };
  const first = Math.floor(scrollTop / rowHeight);
  const start = Math.min(Math.max(0, first - overscan), totalRows);
  const visibleCount = Math.ceil(viewportHeight / rowHeight) + overscan * 2;
  const end = Math.min(totalRows, start + visibleCount);
  return {
    start,
    end,
    offsetY: start * rowHeight,
    totalHeight: totalRows * rowHeight,
  };
}
