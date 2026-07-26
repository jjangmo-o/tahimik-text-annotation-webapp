# Annotator Navigation & Performance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the "unanswered" auto-advance bug, add annotator-relative sentence numbers to browsing/search, remove the 300-row picker cap via virtualization, and eliminate the render/network overhead causing lag — all without removing any feature.

**Architecture:** All new logic lives in pure functions under `src/lib/` (tested with Vitest), wired into the two task components (`NormalizationTask.jsx`, `ReliabilityLabelingTask.jsx`) and the shared `SentencePicker.jsx`. The "unanswered only" mode switches from live filtering to a **snapshot** taken when the filter is toggled on, so answering a sentence no longer removes it from the list mid-session (fixes auto-advance + can't-go-back). Sentence numbers (`seq`) are attached once at load from each annotator's ordered assigned list. The picker gets a small hand-rolled virtualized list (no new runtime dependency).

**Tech Stack:** React 19, Vite 8, Supabase JS, Vitest (new devDependency, test-only).

## Global Constraints

- Repo root: `C:\Users\Kamigumi\Documents\Coding\tahimik-text-annotation-webapp\tahimik-text-annotation-webapp` (the nested folder containing `.git` and `package.json`). All paths below are relative to it.
- **No features may be removed or reduced.** Every existing button, badge, filter, guide, and behavior stays (except the two bugs being fixed: auto-advance-on-answer and the 300-row cap).
- No new runtime dependencies. Vitest is the only new devDependency.
- `sentence.id` is the RAW-ID and stays visible everywhere it is shown today; `seq` (1-based position in the annotator's assigned ordered list) is added alongside it, never replacing it.
- Ids may be number or string in different sources — always compare with `String(id) === String(otherId)` (existing codebase convention).
- Windows environment; run commands from the repo root. `npm test` = `vitest run`.
- Commit after every task with the exact message given in the task.

## File Structure

New files:
- `src/lib/sentenceNumbers.js` — attach `seq` to ordered sentence lists.
- `src/lib/virtualRange.js` — pure windowing math for virtualization.
- `src/lib/unansweredSnapshot.js` — snapshot build/filter for "unanswered only" mode.
- `src/components/VirtualList.jsx` — minimal fixed-row-height virtual scroller.
- `src/components/ReliabilitySidebar.jsx` — memoized label sidebar (extracted).
- `src/components/ReliabilityGuideOverlay.jsx` — memoized expanded guide (extracted).
- `src/components/NormalizationSidebar.jsx` — memoized rules sidebar (extracted).
- `src/components/NormalizationGuideOverlay.jsx` — memoized expanded rules guide (extracted).
- `src/lib/__tests__/sentenceNumbers.test.js`, `src/lib/__tests__/unansweredSearch.test.js`, `src/lib/__tests__/virtualRange.test.js`, `src/lib/__tests__/unansweredSnapshot.test.js`, `src/lib/__tests__/normalizationQueue.test.js`

Modified files:
- `src/lib/unansweredSearch.js`, `src/lib/normalizationQueue.js`, `src/lib/supabaseData.js`
- `src/components/SentencePicker.jsx`, `src/components/ReliabilityLabelingTask.jsx`, `src/components/NormalizationTask.jsx`
- `src/index.css`, `package.json`

---

### Task 1: Test infrastructure + sequence numbers

**Files:**
- Modify: `package.json`
- Create: `src/lib/sentenceNumbers.js`
- Test: `src/lib/__tests__/sentenceNumbers.test.js`
- Modify: `src/components/ReliabilityLabelingTask.jsx` (load + header)
- Modify: `src/components/NormalizationTask.jsx` (load + header)

**Interfaces:**
- Produces: `attachSequenceNumbers(sentences: Array) => Array` — returns a new array where each element is `{ ...sentence, seq: index + 1 }`. Every later task assumes sentences carry `seq`.

- [x] **Step 1: Install Vitest and add the test script**

```bash
npm install --save-dev vitest
```

In `package.json` scripts, add:

```json
"test": "vitest run"
```

- [x] **Step 2: Write the failing test**

Create `src/lib/__tests__/sentenceNumbers.test.js`:

```js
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
```

- [x] **Step 3: Run test to verify it fails**

Run: `npm test`
Expected: FAIL — cannot resolve `../sentenceNumbers`.

- [x] **Step 4: Write the implementation**

Create `src/lib/sentenceNumbers.js`:

```js
// seq is the annotator-facing sentence number: the 1-based position of a
// sentence inside THIS annotator's ordered assigned list (not the RAW id).
export function attachSequenceNumbers(sentences = []) {
  return sentences.map((sentence, index) => ({ ...sentence, seq: index + 1 }));
}
```

- [x] **Step 5: Run test to verify it passes**

Run: `npm test`
Expected: PASS (3 tests).

- [x] **Step 6: Wire into ReliabilityLabelingTask**

In `src/components/ReliabilityLabelingTask.jsx`:

Add import:

```js
import { attachSequenceNumbers } from "../lib/sentenceNumbers";
```

In `loadData` (currently ~line 101), wrap the loaded list:

```js
const ordered = attachSequenceNumbers(
  await getSentencesForAnnotator(userProfile, "reliability"),
);
```

Update the sentence counter span (currently ~line 444-450) to show the sentence number alongside the Rel ID:

```jsx
<span style={{ color: "var(--text-secondary)", fontSize: "0.85rem" }}>
  Sentence {visibleSentences.length === 0 ? 0 : currentIndex + 1} of {visibleSentences.length.toLocaleString()}
  {showUnansweredOnly ? " unanswered" : ""}
  {currentSentence?.seq ? ` - No. ${currentSentence.seq}` : ""}
  {currentSentence?.id ? ` - Rel ID: ${currentSentence.id}` : ""}
</span>
```

- [x] **Step 7: Wire into NormalizationTask**

In `src/components/NormalizationTask.jsx`:

Add import:

```js
import { attachSequenceNumbers } from "../lib/sentenceNumbers";
```

In `loadData` (currently ~line 259):

```js
const sentList = attachSequenceNumbers(
  await getSentencesForAnnotator(userProfile, "normalization"),
);
```

Update the counter span (currently ~line 803-812):

```jsx
<span style={{ color: "var(--text-secondary)", fontSize: "0.85rem" }}>
  Sentence {visibleSentences.length === 0 ? 0 : currentIndex + 1} of{" "}
  {visibleSentences.length.toLocaleString()}
  {showUnansweredOnly ? " unanswered" : ""}
  {currentSentence?.seq ? ` - No. ${currentSentence.seq}` : ""}
  {currentSentence?.id ? ` - Sentence ID: ${currentSentence.id}` : ""}
</span>
```

- [x] **Step 8: Verify lint + build**

Run: `npm run lint` then `npm run build`
Expected: both succeed.

- [x] **Step 9: Commit**

```bash
git add package.json package-lock.json src/lib/sentenceNumbers.js src/lib/__tests__/sentenceNumbers.test.js src/components/ReliabilityLabelingTask.jsx src/components/NormalizationTask.jsx
git commit -m "feat: attach annotator-relative sentence numbers (seq) and show them in task headers"
```

---

### Task 2: Search by sentence number + show seq in picker rows

**Files:**
- Modify: `src/lib/unansweredSearch.js`
- Test: `src/lib/__tests__/unansweredSearch.test.js`
- Modify: `src/components/SentencePicker.jsx`
- Modify: `src/index.css`

**Interfaces:**
- Consumes: sentences carrying `seq` from Task 1.
- Produces: `filterUnansweredSentences(sentences, query)` — unchanged signature; a numeric query (with optional leading `#`) now ALSO exact-matches `seq`; substring matching on id/text/answer is preserved.

- [x] **Step 1: Write the failing test**

Create `src/lib/__tests__/unansweredSearch.test.js`:

```js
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
```

- [x] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL — numeric/`#` seq queries return wrong rows.

- [x] **Step 3: Update the implementation**

Replace the body of `src/lib/unansweredSearch.js` with:

```js
export function filterUnansweredSentences(sentences, query) {
  const raw = String(query || '').trim().toLowerCase();
  const list = sentences || [];
  if (!raw) return list;

  const seqQuery = raw.startsWith('#') ? raw.slice(1) : raw;
  const isSeqQuery = /^\d+$/.test(seqQuery);
  const seqOnly = raw.startsWith('#') && isSeqQuery;

  return list.filter((sentence) => {
    if (isSeqQuery && String(sentence.seq) === seqQuery) return true;
    if (seqOnly) return false;
    const preview = String(sentence.noisy_text || sentence.text || '');
    const answer = String(sentence.answer_preview || '');
    return (
      String(sentence.id).toLowerCase().includes(raw) ||
      preview.toLowerCase().includes(raw) ||
      answer.toLowerCase().includes(raw)
    );
  });
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS.

- [x] **Step 5: Show seq in picker rows and update placeholder**

In `src/components/SentencePicker.jsx`, inside the row button (currently ~line 87-108), add a seq span before the id span:

```jsx
<button
  type="button"
  key={sentence.id}
  className="unanswered-picker-row"
  onClick={() => onSelect(sentence.id)}
>
  <span className="unanswered-picker-seq">
    {sentence.seq ? `#${sentence.seq}` : ""}
  </span>
  <span className="unanswered-picker-id">{sentence.id}</span>
  {/* ...existing preview / showAnswer markup unchanged... */}
</button>
```

Update the search input placeholder (currently ~line 71-75):

```jsx
placeholder={
  showAnswer
    ? "Search by sentence no. (#12), ID, text, or answer..."
    : "Search by sentence no. (#12), ID, or text..."
}
```

- [x] **Step 6: Add the seq CSS class**

In `src/index.css`, directly above the `.unanswered-picker-id` rule (~line 398), add:

```css
.unanswered-picker-seq {
  font-family: "SFMono-Regular", Consolas, monospace;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--text-primary);
  flex-shrink: 0;
  min-width: 56px;
}
```

- [x] **Step 7: Verify lint + build, then commit**

Run: `npm run lint` then `npm run build` — both succeed.

```bash
git add src/lib/unansweredSearch.js src/lib/__tests__/unansweredSearch.test.js src/components/SentencePicker.jsx src/index.css
git commit -m "feat: search pickers by annotator sentence number and show #seq in rows"
```

---

### Task 3: Remove the 300-row cap with a virtualized list

**Files:**
- Create: `src/lib/virtualRange.js`
- Test: `src/lib/__tests__/virtualRange.test.js`
- Create: `src/components/VirtualList.jsx`
- Modify: `src/components/SentencePicker.jsx`
- Modify: `src/index.css`

**Interfaces:**
- Produces: `computeVirtualRange({ scrollTop, viewportHeight, rowHeight, totalRows, overscan = 8 }) => { start, end, offsetY, totalHeight }` (end is exclusive).
- Produces: `<VirtualList items rowHeight height renderRow className overscan? />` — `renderRow(item, index)` returns a React node; rows MUST have exactly `rowHeight` px height (enforced via CSS in this task).

- [x] **Step 1: Write the failing test**

Create `src/lib/__tests__/virtualRange.test.js`:

```js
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
```

- [x] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL — cannot resolve `../virtualRange`.

- [x] **Step 3: Write the implementation**

Create `src/lib/virtualRange.js`:

```js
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
```

- [x] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS.

- [x] **Step 5: Create the VirtualList component**

Create `src/components/VirtualList.jsx`:

```jsx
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
```

- [x] **Step 6: Use VirtualList in SentencePicker and drop the cap**

Rewrite the list portion of `src/components/SentencePicker.jsx`:

1. Delete `const MAX_RENDERED_ROWS = 300;`, the `visible`/`truncated` variables, and the `truncated && ...` hint block at the bottom.
2. Add import: `import VirtualList from "./VirtualList";`
3. Replace the `visible.length === 0 ? ... : <div className="unanswered-picker-list">...</div>` block with:

```jsx
{filtered.length === 0 ? (
  <div className="panel-empty">
    {(sentences || []).length === 0 ? emptyMessage : "No matches."}
  </div>
) : (
  <VirtualList
    className="unanswered-picker-list"
    items={filtered}
    rowHeight={showAnswer ? 64 : 44}
    height={Math.round(
      Math.min(window.innerHeight * 0.55, Math.max(filtered.length, 1) * (showAnswer ? 64 : 44)),
    )}
    renderRow={(sentence) => (
      <button
        type="button"
        key={sentence.id}
        className={`unanswered-picker-row ${showAnswer ? "with-answer" : ""}`}
        onClick={() => onSelect(sentence.id)}
      >
        <span className="unanswered-picker-seq">
          {sentence.seq ? `#${sentence.seq}` : ""}
        </span>
        <span className="unanswered-picker-id">{sentence.id}</span>
        {showAnswer ? (
          <span className="unanswered-picker-main">
            <span className="unanswered-picker-preview">
              {sentence.noisy_text || sentence.text || ""}
            </span>
            <span className="unanswered-picker-answer">
              {sentence.answer_preview || ""}
            </span>
          </span>
        ) : (
          <span className="unanswered-picker-preview">
            {sentence.noisy_text || sentence.text || ""}
          </span>
        )}
      </button>
    )}
  />
)}
```

4. Below the list (where the old truncated hint was), add a count line so annotators know everything is shown:

```jsx
{filtered.length > 0 && (
  <div className="panel-hint">
    Showing all {filtered.length.toLocaleString()} sentence{filtered.length === 1 ? "" : "s"}.
  </div>
)}
```

- [x] **Step 7: Enforce fixed row heights in CSS**

In `src/index.css`, update the picker rules (~lines 365-427):

Replace `.unanswered-picker-list` with (VirtualList controls height inline; remove flex/gap so row math is exact):

```css
.unanswered-picker-list {
  overflow-y: auto;
}
```

Replace `.unanswered-picker-row` with:

```css
.unanswered-picker-row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  height: 44px;
  box-sizing: border-box;
  text-align: left;
  padding: 0 12px;
  border-radius: var(--radius-sm);
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
  contain: content;
  transition:
    background-color 150ms ease,
    border-color 150ms ease;
}

.unanswered-picker-row.with-answer {
  height: 64px;
}
```

(Keep the existing `:hover` and dark-theme hover rules unchanged. `.unanswered-picker-preview`, `.unanswered-picker-answer`, and `.unanswered-picker-main` already ellipsize on one line — leave them as they are.)

- [x] **Step 8: Verify in the browser**

Start the dev server (`npm run dev` or the preview tooling), open a task with many sentences, open "Browse Unanswered" and "Browse Answered":
- All rows reachable by scrolling (footer says "Showing all N sentences").
- Scrolling is smooth; searching `#5` jumps to exactly one row.

- [x] **Step 9: Commit**

```bash
git add src/lib/virtualRange.js src/lib/__tests__/virtualRange.test.js src/components/VirtualList.jsx src/components/SentencePicker.jsx src/index.css
git commit -m "feat: virtualize sentence pickers and remove the 300-row cap"
```

---

### Task 4: Snapshot-based "Unanswered only" mode — ReliabilityLabelingTask

**Files:**
- Create: `src/lib/unansweredSnapshot.js`
- Test: `src/lib/__tests__/unansweredSnapshot.test.js`
- Modify: `src/components/ReliabilityLabelingTask.jsx`

**Interfaces:**
- Produces: `buildUnansweredIdSnapshot(sentences, isAnswered) => Set<string>` — ids (stringified) of sentences where `isAnswered(sentence.id)` is falsy.
- Produces: `filterBySnapshot(sentences, snapshotIds) => Array` — sentences whose `String(id)` is in the set, original order preserved; returns `sentences` unchanged when `snapshotIds` is null/undefined.

**Behavior being fixed:** toggling a label while "Unanswered only" is on currently saves the answer, which removes the sentence from the live-filtered list — the UI silently jumps to the next sentence and Previous can't go back. After this task, the unanswered list is frozen at the moment the checkbox is ticked: answering keeps the sentence in place, Previous/Next work normally, and the list refreshes only when the checkbox is toggled again.

- [x] **Step 1: Write the failing test**

Create `src/lib/__tests__/unansweredSnapshot.test.js`:

```js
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
```

- [x] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL — cannot resolve `../unansweredSnapshot`.

- [x] **Step 3: Write the implementation**

Create `src/lib/unansweredSnapshot.js`:

```js
// "Unanswered only" mode freezes its list when the filter is switched on.
// Answering a sentence must NOT remove it from the visible list mid-session
// (that caused an unwanted auto-advance and made Previous unable to reach
// it). The set is rebuilt only when the filter is toggled on again.
export function buildUnansweredIdSnapshot(sentences = [], isAnswered = () => false) {
  const ids = new Set();
  sentences.forEach((sentence) => {
    if (!isAnswered(sentence.id)) ids.add(String(sentence.id));
  });
  return ids;
}

export function filterBySnapshot(sentences = [], snapshotIds = null) {
  if (!snapshotIds) return sentences;
  return sentences.filter((sentence) => snapshotIds.has(String(sentence.id)));
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS.

- [x] **Step 5: Wire the snapshot into ReliabilityLabelingTask**

In `src/components/ReliabilityLabelingTask.jsx`:

1. Add import:

```js
import { buildUnansweredIdSnapshot, filterBySnapshot } from "../lib/unansweredSnapshot";
```

2. Add state next to `showUnansweredOnly` (~line 68):

```js
const [unansweredSnapshot, setUnansweredSnapshot] = useState(null);
```

3. Replace the `visibleSentences` line (~line 154):

```js
const visibleSentences = showUnansweredOnly
  ? filterBySnapshot(sentences, unansweredSnapshot)
  : sentences;
```

(`unansweredSentences` — the live list feeding the "Browse Unanswered" picker and its count — stays exactly as it is.)

4. Replace `handleUnansweredToggle` (~line 258-270):

```js
const handleUnansweredToggle = (checked) => {
  const activeSentenceId = currentSentence?.id;

  if (checked) {
    setUnansweredSnapshot(
      buildUnansweredIdSnapshot(sentences, (id) => Boolean(annotations[id])),
    );
    setShowUnansweredOnly(true);
    setCurrentIndex(0);
    return;
  }

  const fullIndex = sentences.findIndex((sentence) => sentence.id === activeSentenceId);
  setShowUnansweredOnly(false);
  setUnansweredSnapshot(null);
  setCurrentIndex(fullIndex >= 0 ? fullIndex : 0);
};
```

5. Replace the effect that force-reset the index in unanswered mode (~line 303-309) with a pure clamp (the old `setCurrentIndex(0)` on every list change was part of the auto-advance bug):

```js
useEffect(() => {
  setCurrentIndex((current) =>
    Math.min(current, Math.max(visibleSentences.length - 1, 0)),
  );
}, [visibleSentences.length]);
```

6. `handleJumpToSentence` already searches `visibleSentences`; picker targets are always unanswered, and every unanswered sentence is in the snapshot (answers only leave the snapshot's superset), so no change needed there. `handleJumpToAnswered` already exits unanswered mode; add `setUnansweredSnapshot(null);` right after its `setShowUnansweredOnly(false);` line.

7. Add an "Answered" confirmation next to the counter so annotators see their toggle registered without being moved (place it in the counter row div, after the existing span):

```jsx
{isReliabilityAnswered(currentSentence?.id) && (
  <span
    style={{
      color: "var(--success)",
      fontSize: "0.85rem",
      display: "flex",
      alignItems: "center",
      gap: "4px",
    }}
  >
    <CheckCircle size={13} /> Answered
  </span>
)}
```

8. Fix the Next button's disabled condition (~line 526), which compares against the FULL list even in filtered mode:

```jsx
disabled={
  currentIndex >= visibleSentences.length - 1 || visibleSentences.length === 0
}
```

- [x] **Step 6: Verify in the browser**

With the dev server running, in Reliability Labeling:
- Tick "Unanswered only", toggle a label on a sentence → the view stays on that sentence and shows "✓ Answered".
- Click Next then Previous → you land back on the sentence you just answered, labels still shown.
- Untick and re-tick "Unanswered only" → the answered sentence is now gone from the refreshed unanswered list.

- [x] **Step 7: Run all tests, lint, build**

Run: `npm test`, `npm run lint`, `npm run build`
Expected: all pass.

- [x] **Step 8: Commit**

```bash
git add src/lib/unansweredSnapshot.js src/lib/__tests__/unansweredSnapshot.test.js src/components/ReliabilityLabelingTask.jsx
git commit -m "fix: stop unanswered-only mode from auto-advancing after labeling (reliability)"
```

---

### Task 5: Snapshot-based "Unanswered only" mode — NormalizationTask

**Files:**
- Modify: `src/lib/normalizationQueue.js`
- Test: `src/lib/__tests__/normalizationQueue.test.js`
- Modify: `src/components/NormalizationTask.jsx`
- Modify: `src/lib/answeredSentences.js` (no change expected — verify only)

**Interfaces:**
- Consumes: `buildUnansweredIdSnapshot` / `filterBySnapshot` from Task 4.
- Produces: `buildUnansweredNormalizationSentences({ sentences, annotations, draftValues }) => Array` in `normalizationQueue.js` — replaces `buildNormalizationVisibleSentences` (which is deleted along with the pinning machinery it existed for; the snapshot supersedes pinning).
- Unchanged exports that stay: `isNormalizationEntryAnswered`, `getNormalizationText`, `getNextNormalizationIndex`.

- [x] **Step 1: Write the failing test**

Create `src/lib/__tests__/normalizationQueue.test.js`:

```js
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
```

- [x] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL — `buildUnansweredNormalizationSentences` is not exported.

- [x] **Step 3: Update normalizationQueue.js**

In `src/lib/normalizationQueue.js`: delete `buildNormalizationVisibleSentences` and `hasAnsweredInSession`, and add:

```js
// Live list of not-yet-answered sentences (no saved text AND no non-empty
// draft). Feeds the Browse Unanswered picker/count and new snapshots; the
// visible list in unanswered mode is a frozen snapshot (see
// unansweredSnapshot.js), not this live list.
export function buildUnansweredNormalizationSentences({
  sentences = [],
  annotations = {},
  draftValues = {},
} = {}) {
  return sentences.filter((sentence) => {
    const entry = getBySentenceId(annotations, sentence.id);
    const draft = getBySentenceId(draftValues, sentence.id);
    return !isNormalizationEntryAnswered(entry) && !hasText(draft);
  });
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS.

- [x] **Step 5: Rewire NormalizationTask to the snapshot**

In `src/components/NormalizationTask.jsx`:

1. Update imports: remove `buildNormalizationVisibleSentences`, add `buildUnansweredNormalizationSentences` (same import block from `../lib/normalizationQueue`), and add:

```js
import { buildUnansweredIdSnapshot, filterBySnapshot } from "../lib/unansweredSnapshot";
```

2. Delete state `pinnedSentenceId` / `setPinnedSentenceId` and `answeredInUnansweredIds` / `setAnsweredInUnansweredIds` (~lines 216-219) and EVERY use of them:
   - the `setPinnedSentenceId(sentenceId)` call in `handleChange`
   - both `setAnsweredInUnansweredIds(...)` blocks (in `saveAnnotation` and `flushCurrentDraft`)
   - the `setPinnedSentenceId("")` calls in `handleJumpToSentence`, `handleJumpToAnswered`, `handleUnansweredToggle`, and `navigate`

3. Add snapshot state next to `showUnansweredOnly`:

```js
const [unansweredSnapshot, setUnansweredSnapshot] = useState(null);
```

4. Replace the `visibleSentences` / `unansweredSentences` computations (~lines 486-501) with:

```js
const visibleSentences = showUnansweredOnly
  ? filterBySnapshot(sentences, unansweredSnapshot)
  : sentences;
const unansweredSentences = buildUnansweredNormalizationSentences({
  sentences,
  annotations,
  draftValues,
});
```

5. Replace `handleUnansweredToggle` (~lines 580-608):

```js
const handleUnansweredToggle = async (checked) => {
  const activeSentenceId = currentIdRef.current;
  await flushCurrentDraft();

  if (checked) {
    const snapshot = buildUnansweredIdSnapshot(sentences, (id) => {
      const entry =
        annotationsRef.current[id] ?? annotationsRef.current[String(id)];
      const draft =
        draftValuesRef.current[id] ?? draftValuesRef.current[String(id)];
      return (
        isNormalizationEntryAnswered(entry) ||
        (typeof draft === "string" ? draft.trim().length > 0 : Boolean(draft))
      );
    });
    const firstId =
      sentences.find((sentence) => snapshot.has(String(sentence.id)))?.id || "";
    setUnansweredSnapshot(snapshot);
    setSelectedSentenceId(firstId);
    setShowUnansweredOnly(true);
    setCurrentIndex(0);
    return;
  }

  const fullIndex = sentences.findIndex(
    (sentence) => String(sentence.id) === String(activeSentenceId),
  );
  setShowUnansweredOnly(false);
  setUnansweredSnapshot(null);
  setSelectedSentenceId(activeSentenceId || sentences[fullIndex]?.id || "");
  setCurrentIndex(fullIndex >= 0 ? fullIndex : 0);
};
```

6. Simplify `navigate` (~lines 610-636) — the visible list is now stable during answering, so no rebuild is needed:

```js
const navigate = async (dir) => {
  const activeSentenceId = currentIdRef.current;
  await saveBeforeNavigation(flushCurrentDraft, () => {
    const next = getNextNormalizationIndex({
      visibleSentences,
      currentSentenceId: activeSentenceId,
      currentIndex,
      direction: dir,
    });
    const nextSentenceId = visibleSentences[next]?.id || "";
    setSelectedSentenceId(nextSentenceId);
    setCurrentIndex(next);
    if (progressKey && !showUnansweredOnly) {
      window.localStorage.setItem(progressKey, String(next));
    }
  });
};
```

7. In `handleJumpToAnswered`, add `setUnansweredSnapshot(null);` right after `setShowUnansweredOnly(false);`.

- [x] **Step 6: Verify in the browser**

In Normalization with "Unanswered only" ticked:
- Type an answer → sentence stays put (green Done appears after the debounced save).
- Next, then Previous → you return to the sentence you just answered, your text intact.
- Untick and re-tick the filter → newly answered sentences are gone from the fresh list.
- With the filter off, Previous/Next and Browse pickers behave as before.

- [x] **Step 7: Run all tests, lint, build**

Run: `npm test`, `npm run lint`, `npm run build`
Expected: all pass. (`buildAnsweredNormalizationSentences` in `answeredSentences.js` imports only `isNormalizationEntryAnswered`, which still exists — verify the build confirms this.)

- [x] **Step 8: Commit**

```bash
git add src/lib/normalizationQueue.js src/lib/__tests__/normalizationQueue.test.js src/components/NormalizationTask.jsx
git commit -m "fix: snapshot-based unanswered-only mode for normalization; remove pinning workaround"
```

---

### Task 6: Render performance — memoize derived data and static panels

**Files:**
- Create: `src/components/ReliabilitySidebar.jsx`
- Create: `src/components/ReliabilityGuideOverlay.jsx`
- Create: `src/components/NormalizationSidebar.jsx`
- Create: `src/components/NormalizationGuideOverlay.jsx`
- Modify: `src/components/ReliabilityLabelingTask.jsx`
- Modify: `src/components/NormalizationTask.jsx`

**Interfaces:**
- Consumes: everything as wired in Tasks 4-5.
- Produces: `<ReliabilitySidebar sidebarView onViewChange onExpand />`, `<ReliabilityGuideOverlay sidebarView onClose />`, `<NormalizationSidebar sidebarView onViewChange onExpand />`, `<NormalizationGuideOverlay sidebarView onClose />` — all `React.memo` components whose props are stable state setters/values, so they skip re-rendering on every keystroke/toggle.

Why: every keystroke in the normalization textarea and every label toggle re-renders the whole 700-1100-line component, re-mapping rules/labels sidebars and rebuilding three derived arrays over up to ~5,000 sentences. Memoizing the derived arrays and extracting the static panels removes almost all of that per-keystroke work.

- [x] **Step 1: Extract the reliability sidebar**

Create `src/components/ReliabilitySidebar.jsx`. Move the entire `<div className="sidebar glass-panel">...</div>` block from `ReliabilityLabelingTask.jsx` (~lines 535-616) into it verbatim, parameterized:

```jsx
import React from "react";
import { PanelRightOpen } from "lucide-react";
import { labelDictionary } from "../data/rules";
import CommonWordsReference from "./CommonWordsReference";

function ReliabilitySidebar({ sidebarView, onViewChange, onExpand }) {
  return (
    <div className="sidebar glass-panel">
      {/* header row: move lines ~536-576 verbatim, replacing
          setSidebarView("labels") with onViewChange("labels"),
          setSidebarView("words") with onViewChange("words"),
          and setShowExpandedGuide(true) with onExpand() */}
      {/* body: move the sidebarView === "labels" ? labelDictionary.map(...) : <CommonWordsReference expanded={false} /> block verbatim */}
    </div>
  );
}

export default React.memo(ReliabilitySidebar);
```

(The JSX inside is a verbatim move from `ReliabilityLabelingTask.jsx` — copy it exactly, only renaming the three callbacks as noted.)

- [x] **Step 2: Extract the reliability expanded guide**

Create `src/components/ReliabilityGuideOverlay.jsx`. Move the `showExpandedGuide && (...)` overlay JSX (~lines 618-717 of `ReliabilityLabelingTask.jsx`) into it verbatim:

```jsx
import React from "react";
import { X } from "lucide-react";
import { labelDictionary } from "../data/rules";
import { getLabelExamples } from "../data/labelExamples";
import CommonWordsReference from "./CommonWordsReference";

function ReliabilityGuideOverlay({ sidebarView, onClose }) {
  return (
    /* the full .rules-overlay-backdrop JSX moved verbatim, with
       setShowExpandedGuide(false) replaced by onClose() */
  );
}

export default React.memo(ReliabilityGuideOverlay);
```

In `ReliabilityLabelingTask.jsx`, render them as:

```jsx
<ReliabilitySidebar
  sidebarView={sidebarView}
  onViewChange={setSidebarView}
  onExpand={handleOpenExpandedGuide}
/>
...
{showExpandedGuide && (
  <ReliabilityGuideOverlay sidebarView={sidebarView} onClose={handleCloseExpandedGuide} />
)}
```

with stable callbacks defined once in the component:

```js
const handleOpenExpandedGuide = useCallback(() => setShowExpandedGuide(true), []);
const handleCloseExpandedGuide = useCallback(() => setShowExpandedGuide(false), []);
```

Remove the now-unused imports from `ReliabilityLabelingTask.jsx` (`labelDictionary` stays — it is still used by `handleToggle`/`saveAnnotation`/the toggle grid; remove `getLabelExamples`, `CommonWordsReference`, `PanelRightOpen`, `X` if no longer referenced).

- [x] **Step 3: Memoize reliability derived data**

In `ReliabilityLabelingTask.jsx`, wrap the derived lists (Task 4 versions) in `useMemo` (add `useMemo` to the React import):

```js
const unansweredSentences = useMemo(
  () => sentences.filter((sentence) => !annotations[sentence.id]),
  [sentences, annotations],
);
const answeredSentences = useMemo(
  () => buildAnsweredReliabilitySentences({ sentences, annotations }),
  [sentences, annotations],
);
const visibleSentences = useMemo(
  () =>
    showUnansweredOnly ? filterBySnapshot(sentences, unansweredSnapshot) : sentences,
  [showUnansweredOnly, sentences, unansweredSnapshot],
);
const doneCount = useMemo(() => Object.keys(annotations).length, [annotations]);
```

(The old inline `sentences.filter((sentence) => !isReliabilityAnswered(sentence.id))` and plain `doneCount` lines are replaced by these.)

- [x] **Step 4: Extract the normalization sidebar and guide overlay**

Same pattern for `NormalizationTask.jsx`:

1. Create `src/components/NormalizationSidebar.jsx`: move the `<div className="sidebar glass-panel">...</div>` block (~lines 937-1024) verbatim; props `{ sidebarView, onViewChange, onExpand }`; move the `getActionBadge` helper (~lines 653-661) into this file too (it is only used by the sidebar). Export `React.memo(NormalizationSidebar)`.
2. Create `src/components/NormalizationGuideOverlay.jsx`: move the `showRulesGuide && (...)` overlay (~lines 1025-1081) verbatim; props `{ sidebarView, onClose }`; ALSO move the `NORMALIZATION_GUIDE_ROWS` constant (lines 41-165) verbatim into this file (it is only used here). Export `React.memo(NormalizationGuideOverlay)`.
3. In `NormalizationTask.jsx` render:

```jsx
<NormalizationSidebar
  sidebarView={sidebarView}
  onViewChange={setSidebarView}
  onExpand={handleOpenRulesGuide}
/>
...
{showRulesGuide && (
  <NormalizationGuideOverlay sidebarView={sidebarView} onClose={handleCloseRulesGuide} />
)}
```

```js
const handleOpenRulesGuide = useCallback(() => setShowRulesGuide(true), []);
const handleCloseRulesGuide = useCallback(() => setShowRulesGuide(false), []);
```

4. Remove imports that moved (`normalizationRules`, `CommonWordsReference`, `PanelRightOpen`, `X` — keep any still referenced elsewhere in the file).

- [x] **Step 5: Memoize normalization derived data and stop per-keystroke state churn**

In `NormalizationTask.jsx`:

1. Wrap derived lists in `useMemo`:

```js
const visibleSentences = useMemo(
  () =>
    showUnansweredOnly ? filterBySnapshot(sentences, unansweredSnapshot) : sentences,
  [showUnansweredOnly, sentences, unansweredSnapshot],
);
const unansweredSentences = useMemo(
  () =>
    buildUnansweredNormalizationSentences({ sentences, annotations, draftValues }),
  [sentences, annotations, draftValues],
);
const answeredSentences = useMemo(
  () => buildAnsweredNormalizationSentences({ sentences, annotations, draftValues }),
  [sentences, annotations, draftValues],
);
const doneCount = useMemo(() => {
  const assignedIds = new Set(sentences.map((sentence) => String(sentence.id)));
  return Object.values(annotations).filter(
    (entry) =>
      assignedIds.has(String(entry.sentence_id || entry.sentenceId)) &&
      (entry.status === "done" || entry.normalized_text || entry.normalizedText),
  ).length;
}, [sentences, annotations]);
```

(Delete the old `assignedSentenceIds` + `doneCount` lines ~644-651.)

2. In `handleChange`, remove the `setDraftValueForSentence(sentenceId, value)` call (the per-keystroke state write). Keep `inputValueRef.current = value;` and add a direct ref write so refs stay current between saves:

```js
const handleChange = (value) => {
  const sentenceId = currentIdRef.current || "";
  inputValueRef.current = value;
  draftValuesRef.current = { ...draftValuesRef.current, [sentenceId]: value };
  setInputValue(value);
  setSaveStatus("unsaved");
  clearTimeout(debounceRef.current);
  debounceRef.current = setTimeout(() => {
    saveAnnotation(sentenceId, value);
  }, DEBOUNCE_MS);
};
```

`flushCurrentDraft` and `saveAnnotation` still call `setDraftValueForSentence(...)`, which syncs `draftValues` state (and therefore picker counts) on every save/navigation — that is frequent enough for the counts to stay fresh without paying O(5000) recomputes on every keystroke.

- [x] **Step 6: Verify behavior and feel in the browser**

- Normalization: type rapidly in the textarea — no visible stutter; counts on "Browse Unanswered/Answered" update after the debounced save or on navigation.
- Reliability: toggle labels rapidly — instant response.
- Sidebars, Expand guides, Common Words tab, dark mode: all render identically to before.

- [x] **Step 7: Run all tests, lint, build**

Run: `npm test`, `npm run lint`, `npm run build`
Expected: all pass.

- [x] **Step 8: Commit**

```bash
git add src/components/ReliabilitySidebar.jsx src/components/ReliabilityGuideOverlay.jsx src/components/NormalizationSidebar.jsx src/components/NormalizationGuideOverlay.jsx src/components/ReliabilityLabelingTask.jsx src/components/NormalizationTask.jsx
git commit -m "perf: memoize derived sentence lists and extract static sidebar/guide panels"
```

---

### Task 7: Network overhead — one profile upsert per session, skip redundant read-back

**Files:**
- Modify: `src/components/ReliabilityLabelingTask.jsx`
- Modify: `src/components/NormalizationTask.jsx`
- Modify: `src/lib/supabaseData.js`

Why: today EVERY save (each label toggle, each debounced keystroke save) first awaits `upsertUserProfile` — an extra network round-trip that delays the save badge and stacks up latency. The profile does not change mid-session. Additionally `saveNormalization` always performs a verification read-back even when the upsert already returned the row.

- [x] **Step 1: Upsert the profile once per session (reliability)**

In `ReliabilityLabelingTask.jsx`, add near the other refs:

```js
const profileSyncedRef = React.useRef(false);
```

In `saveAnnotation`, wrap the `upsertUserProfile` call:

```js
if (!profileSyncedRef.current) {
  await upsertUserProfile({
    id: user.uid,
    email: user.email,
    name: userProfile?.name || user.displayName || user.email,
    photoURL: user.photoURL,
    role: userProfile?.role || user.role || "annotator",
    reliabilityShuffleOrder: userProfile?.reliabilityShuffleOrder || null,
  });
  profileSyncedRef.current = true;
}
```

(On failure the whole save fails as before and `profileSyncedRef` stays false, so the next save retries the upsert.)

- [x] **Step 2: Same change in NormalizationTask**

In `NormalizationTask.jsx`, add `const profileSyncedRef = useRef(false);` and apply the identical guard around its `upsertUserProfile` call inside `saveAnnotation`.

- [x] **Step 3: Skip the redundant read-back in saveNormalization**

In `src/lib/supabaseData.js`, replace the read-back section of `saveNormalization` (~lines 143-159) with:

```js
  // The upsert's own .select() normally returns the saved row. Only fall
  // back to an explicit read-back when it doesn't (e.g. RLS allows insert
  // but the select needs verifying) so the common path is one round-trip.
  if (upsertResponse.data) {
    return upsertResponse;
  }

  const readBackResponse = assertSupabaseOk(
    await supabase
      .from('normalizations')
      .select('*')
      .eq('sentence_id', sentenceId)
      .eq('user_id', userId)
      .maybeSingle(),
    'Verify saved normalization',
  );

  if (!readBackResponse.data) {
    throw new Error(
      'Save normalization: row was not readable after save. Check RLS policies for normalizations select/insert/update.',
    );
  }

  return { ...upsertResponse, data: readBackResponse.data };
```

- [x] **Step 4: Verify in the browser**

- Reliability: toggle a label → badge goes Saving → All saved noticeably faster; a second toggle saves without the profile request (check the Network tab: `users` upsert appears only once per session).
- Normalization: type, wait 2s → one `normalizations` request per save, no follow-up select, no `users` upsert after the first save.
- Reload the page → saved answers still load correctly.

- [x] **Step 5: Run all tests, lint, build, commit**

Run: `npm test`, `npm run lint`, `npm run build` — all pass.

```bash
git add src/components/ReliabilityLabelingTask.jsx src/components/NormalizationTask.jsx src/lib/supabaseData.js
git commit -m "perf: one profile upsert per session and skip redundant save read-back"
```

---

### Task 8: CSS compositing hints + final verification

**Files:**
- Modify: `src/index.css`

Why: the fixed full-viewport `body::before` ornament uses `filter: blur(36px)` and the login orbs `blur(40px)`/`blur(80px)`; without their own compositor layers they can force expensive repaints. Promoting them to layers is visually identical.

- [x] **Step 1: Promote blurred ornaments to compositor layers**

In `src/index.css`:

To the `body::before` rule (~line 100-120), add:

```css
  transform: translateZ(0);
  will-change: transform;
```

To BOTH `.login-bg-orb` rules (~line 934 and ~line 1168), add:

```css
  transform: translateZ(0);
```

- [x] **Step 2: Full verification pass**

Run: `npm test` — all suites pass.
Run: `npm run lint` — clean.
Run: `npm run build` — succeeds.

In the browser (both light and dark themes):
1. Reliability, "Unanswered only": answer a sentence → stays put, Previous works, re-toggling the filter refreshes the list.
2. Normalization, "Unanswered only": same checks; typed drafts persist across Previous/Next.
3. Browse Unanswered / Browse Answered on both tasks: all rows present, `#N` seq shown, search by `#N`, plain number, RAW-ID, and text all work; smooth scrolling through thousands of rows.
4. Header shows `No. <seq>` alongside the RAW-ID on both tasks.
5. Typing/toggling is fluid; save badge cycles correctly; a save failure (e.g. brief offline) shows the error badge and recovers.

- [x] **Step 3: Commit**

```bash
git add src/index.css
git commit -m "perf: give blurred background ornaments their own compositor layers"
```

---

## Self-Review Notes

- **Spec coverage:** (1) auto-advance fix → Tasks 4-5; (2) sentence-number-ordered browsing → Tasks 1-2 (lists derive from the ordered assigned array, so they are already sequential by seq); (3) show all + search by sentence no. → Tasks 2-3; (4) optimization without feature loss → Tasks 3, 6, 7, 8.
- **Type consistency:** `seq` is a number attached in Task 1 and read in Tasks 2-3; snapshot sets always hold stringified ids; `filterBySnapshot(sentences, null)` passes through, used by both tasks.
- **Deliberate deletions** (bug-fix scope, not feature loss): `MAX_RENDERED_ROWS` cap + truncation hint (replaced by virtualized full list with "Showing all N"), `buildNormalizationVisibleSentences`/pinning/`answeredInUnansweredIds` (superseded by snapshots), per-save profile upsert + unconditional read-back (replaced by equivalent lazier behavior).
