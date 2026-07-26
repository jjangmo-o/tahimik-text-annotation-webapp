import React, { useEffect, useRef, useState } from "react";
import { computeVirtualRange } from "../lib/virtualRange";

// Minimal fixed-row-height virtual scroller: renders only the rows inside
// the viewport (plus overscan) so lists of thousands stay smooth. Rows must
// be exactly `rowHeight` px tall.
export default function VirtualList({
  items,
  rowHeight,
  height,
  renderRow,
  className = "",
  overscan = 8,
}) {
  const [scrollTop, setScrollTop] = useState(0);
  const containerRef = useRef(null);

  // Reset scroll when the item set changes (e.g. a new search query), so
  // the user is never stranded past the end of a shorter filtered list.
  useEffect(() => {
    setScrollTop(0);
    if (containerRef.current) containerRef.current.scrollTop = 0;
  }, [items]);

  const { start, end, offsetY, totalHeight } = computeVirtualRange({
    scrollTop,
    viewportHeight: height,
    rowHeight,
    totalRows: items.length,
    overscan,
  });

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ height, overflowY: "auto" }}
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
    >
      <div style={{ height: totalHeight, position: "relative" }}>
        <div style={{ transform: `translateY(${offsetY}px)` }}>
          {items.slice(start, end).map((item, i) => renderRow(item, start + i))}
        </div>
      </div>
    </div>
  );
}
