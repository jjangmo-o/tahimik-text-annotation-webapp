# Answered-Sentence Viewer + Cross-Device Resume + GitHub Push — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** (1) Annotators can browse their already-answered sentences (with the saved answer shown) and jump to any of them; (2) on any login — any device — the annotator lands on the last sentence they were viewing, answered or not; (3) all work is committed and pushed to the existing GitHub repo `Kamigumi/tahimik-annotator`.

**Architecture:** Generalize the existing `UnansweredPicker` into a reusable `SentencePicker`, feed it from new pure builder functions in `src/lib/answeredSentences.js`. Persist the last-viewed sentence id per user per task in a new Supabase `user_progress` table (RLS: own rows only), written with a 1s debounce on every sentence change, with the existing localStorage keys kept as an offline/fallback layer. All new logic lives in pure, `node --test`-testable lib modules; components only wire them up.

**Tech Stack:** React 19 + Vite 8 (JSX), Supabase JS v2, plain `node:test` for unit tests, oxlint for linting. No new dependencies.

## Global Constraints

- **Repo root (run every command here):** `C:\Users\Kamigumi\Documents\Coding\tahimik-text-annotation-webapp\tahimik-text-annotation-webapp` (the NESTED folder — the outer folder of the same name is not the repo).
- **Push remote is `myrepo` (`https://github.com/Kamigumi/tahimik-annotator.git`). NEVER push to `origin`** (it belongs to someone else — this rule comes from HANDOFF.md).
- Branch: `main` (pushing `main` auto-deploys to Vercel at tahimik-annotator.vercel.app).
- Test command: `node --test tests/*.test.mjs` — 44 tests pass before this plan; every task must keep the whole suite green.
- Lint command: `npm run lint` (oxlint) — must stay clean.
- The implementer CANNOT run SQL against production Supabase. Schema SQL is added to `supabase_schema.sql` (idempotent) and the user runs it in the Supabase SQL Editor manually. All progress-persistence code must degrade gracefully (silently fall back to localStorage) while the table doesn't exist yet.
- Existing product rules (HANDOFF.md): 3 annotators, tasks "normalization" and "reliability"; do not change assignment/dataset logic.
- End every commit message with: `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`

---

### Task 1: Answered-sentence builder lib

**Files:**
- Create: `src/lib/answeredSentences.js`
- Test: `tests/answeredSentences.test.mjs`

**Interfaces:**
- Consumes: `isNormalizationEntryAnswered(entry)` from `src/lib/normalizationQueue.js` (already exists; returns true when `entry.normalized_text` or `entry.normalizedText` has non-whitespace text).
- Produces:
  - `buildAnsweredNormalizationSentences({ sentences, annotations, draftValues })` → array of `{ ...sentence, answer_preview: string }` for every sentence with a saved answer or a non-empty draft. `answer_preview` is the draft text if present, else the saved normalized text.
  - `buildAnsweredReliabilitySentences({ sentences, annotations })` → array of `{ ...sentence, answer_preview: string }` for every sentence that has a labeling entry. `answer_preview` is the comma-joined list of active label ids (values `1`, `true`, or `"1"`), or `"No noise labels"` if the entry exists but no label is on.
  - `getReliabilityAnswerPreview(entry)` → the preview string described above (exported for direct testing).

- [x] **Step 1: Write the failing test**

Create `tests/answeredSentences.test.mjs`:

```js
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
```

- [x] **Step 2: Run the test to verify it fails**

Run: `node --test tests/answeredSentences.test.mjs`
Expected: FAIL — `Cannot find module ... answeredSentences.js`

- [x] **Step 3: Write the implementation**

Create `src/lib/answeredSentences.js`:

```js
import { isNormalizationEntryAnswered } from './normalizationQueue';

function hasText(value) {
  return typeof value === 'string' ? value.trim().length > 0 : Boolean(value);
}

function getBySentenceId(source = {}, sentenceId) {
  return source[sentenceId] ?? source[String(sentenceId)];
}

// Mirrors buildNormalizationVisibleSentences' idea of "answered" (saved text
// OR a non-empty local draft), and carries the answer text along so pickers
// can show what was written without re-deriving it.
export function buildAnsweredNormalizationSentences({
  sentences = [],
  annotations = {},
  draftValues = {},
} = {}) {
  const answered = [];
  sentences.forEach((sentence) => {
    const entry = getBySentenceId(annotations, sentence.id);
    const draft = getBySentenceId(draftValues, sentence.id);
    if (!isNormalizationEntryAnswered(entry) && !hasText(draft)) return;
    const preview = hasText(draft)
      ? String(draft)
      : entry?.normalizedText ?? entry?.normalized_text ?? '';
    answered.push({ ...sentence, answer_preview: preview });
  });
  return answered;
}

export function getReliabilityAnswerPreview(entry) {
  const labels = entry?.labels || {};
  const active = Object.keys(labels).filter(
    (key) => labels[key] === 1 || labels[key] === true || labels[key] === '1',
  );
  return active.length > 0 ? active.join(', ') : 'No noise labels';
}

// Reliability counts a sentence as answered as soon as a labeling row exists
// (matching isReliabilityAnswered in ReliabilityLabelingTask).
export function buildAnsweredReliabilitySentences({
  sentences = [],
  annotations = {},
} = {}) {
  return sentences
    .filter((sentence) => Boolean(getBySentenceId(annotations, sentence.id)))
    .map((sentence) => ({
      ...sentence,
      answer_preview: getReliabilityAnswerPreview(
        getBySentenceId(annotations, sentence.id),
      ),
    }));
}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `node --test tests/answeredSentences.test.mjs`
Expected: PASS (7 tests). Then run the full suite: `node --test tests/*.test.mjs` — all pass. Run `npm run lint` — clean.

- [x] **Step 5: Commit**

```bash
git add src/lib/answeredSentences.js tests/answeredSentences.test.mjs
git commit -m "feat: add answered-sentence builders for normalization and reliability

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 2: Picker search matches the saved answer too

**Files:**
- Modify: `src/lib/unansweredSearch.js`
- Test: `tests/unansweredSearch.test.mjs` (append one test)

**Interfaces:**
- Produces: `filterUnansweredSentences(sentences, query)` (same export name; now also matches `sentence.answer_preview` when present). Task 3's `SentencePicker` uses this for both the unanswered and answered pickers.

- [x] **Step 1: Write the failing test**

Append to `tests/unansweredSearch.test.mjs`:

```js
test('matches on the answer preview when present', () => {
  const answered = [
    { id: 'RAW-00001', noisy_text: 'pls help me', answer_preview: 'please help me' },
    { id: 'RAW-00002', noisy_text: 'd2 ako', answer_preview: 'dito ako' },
  ];
  const result = filterUnansweredSentences(answered, 'dito');
  assert.deepEqual(result.map((s) => s.id), ['RAW-00002']);
});
```

- [x] **Step 2: Run the test to verify it fails**

Run: `node --test tests/unansweredSearch.test.mjs`
Expected: FAIL — the new test returns `[]` (answer_preview not searched yet).

- [x] **Step 3: Update the implementation**

Replace the body of `src/lib/unansweredSearch.js` with:

```js
export function filterUnansweredSentences(sentences, query) {
  const q = String(query || '').trim().toLowerCase();
  const list = sentences || [];
  if (!q) return list;
  return list.filter((sentence) => {
    const preview = String(sentence.noisy_text || sentence.text || '');
    const answer = String(sentence.answer_preview || '');
    return (
      String(sentence.id).toLowerCase().includes(q) ||
      preview.toLowerCase().includes(q) ||
      answer.toLowerCase().includes(q)
    );
  });
}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `node --test tests/unansweredSearch.test.mjs` → PASS (7 tests). Full suite `node --test tests/*.test.mjs` → all pass. `npm run lint` → clean.

- [x] **Step 5: Commit**

```bash
git add src/lib/unansweredSearch.js tests/unansweredSearch.test.mjs
git commit -m "feat: picker search also matches the saved answer preview

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 3: Generalize UnansweredPicker into SentencePicker

**Files:**
- Create: `src/components/SentencePicker.jsx`
- Delete: `src/components/UnansweredPicker.jsx`
- Modify: `src/components/NormalizationTask.jsx` (import at line 4, JSX near line 1038)
- Modify: `src/components/ReliabilityLabelingTask.jsx` (import at line 5, JSX near line 643)
- Modify: `src/index.css` (append two classes after `.unanswered-picker-preview`, which ends near line 412)

**Interfaces:**
- Consumes: `filterUnansweredSentences` from Task 2; `isEscapeKey` from `src/lib/dialogKeyboard.js`.
- Produces: default export `SentencePicker({ open, onClose, sentences, onSelect, title, subtitleSuffix, emptyMessage, showAnswer })`. Defaults reproduce the old UnansweredPicker exactly: `title="Unanswered Sentences"`, `subtitleSuffix="left. Click one to jump straight to it."`, `emptyMessage="Nothing left unanswered."`, `showAnswer=false`. Tasks 4 and 5 render it a second time with answered-flavored props.

- [x] **Step 1: Create `src/components/SentencePicker.jsx`**

```jsx
import React, { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { isEscapeKey } from "../lib/dialogKeyboard";
import { filterUnansweredSentences } from "../lib/unansweredSearch";

const MAX_RENDERED_ROWS = 300;

// Shared by NormalizationTask and ReliabilityLabelingTask: a searchable
// list of sentences (id + noisy-text preview, plus the saved answer when
// showAnswer is set) that jumps straight to whichever one is clicked,
// instead of only being able to step through them via Previous/Next.
export default function SentencePicker({
  open,
  onClose,
  sentences,
  onSelect,
  title = "Unanswered Sentences",
  subtitleSuffix = "left. Click one to jump straight to it.",
  emptyMessage = "Nothing left unanswered.",
  showAnswer = false,
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return undefined;
    setQuery("");
    const handleKeyDown = (event) => {
      if (isEscapeKey(event)) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const filtered = useMemo(
    () => filterUnansweredSentences(sentences, query),
    [sentences, query],
  );

  const visible = filtered.slice(0, MAX_RENDERED_ROWS);
  const truncated = filtered.length > visible.length;

  if (!open) return null;

  return (
    <div className="rules-overlay-backdrop" role="dialog" aria-modal="true">
      <div className="rules-overlay-card">
        <div className="rules-overlay-header">
          <div>
            <h2 className="text-gradient">{title}</h2>
            <p style={{ color: "var(--text-secondary)", marginTop: "4px" }}>
              {(sentences || []).length.toLocaleString()} {subtitleSuffix}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            style={{ padding: "8px 10px" }}
            aria-label={`Close ${title.toLowerCase()} list`}
          >
            <X size={16} />
          </button>
        </div>

        <div className="panel-search">
          <Search size={14} />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={
              showAnswer
                ? "Search by sentence ID, text, or answer..."
                : "Search by sentence ID or text..."
            }
            aria-label={`Search ${title.toLowerCase()}`}
          />
        </div>

        {visible.length === 0 ? (
          <div className="panel-empty">
            {(sentences || []).length === 0 ? emptyMessage : "No matches."}
          </div>
        ) : (
          <div className="unanswered-picker-list">
            {visible.map((sentence) => (
              <button
                type="button"
                key={sentence.id}
                className="unanswered-picker-row"
                onClick={() => onSelect(sentence.id)}
              >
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
            ))}
          </div>
        )}
        {truncated && (
          <div className="panel-hint">
            Showing the first {MAX_RENDERED_ROWS.toLocaleString()} of{" "}
            {filtered.length.toLocaleString()} — search to narrow it down.
          </div>
        )}
      </div>
    </div>
  );
}
```

- [x] **Step 2: Append the two new CSS classes to `src/index.css`**

Insert directly after the `.unanswered-picker-preview { ... }` block (ends near line 412):

```css
.unanswered-picker-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.unanswered-picker-answer {
  font-size: 0.78rem;
  color: var(--success);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
```

- [x] **Step 3: Swap both call sites to SentencePicker (unchanged behavior)**

In `src/components/NormalizationTask.jsx`, change line 4:

```jsx
// old
import UnansweredPicker from "./UnansweredPicker";
// new
import SentencePicker from "./SentencePicker";
```

and near line 1038 replace:

```jsx
      <UnansweredPicker
        open={showUnansweredPicker}
        onClose={() => setShowUnansweredPicker(false)}
        sentences={unansweredSentences}
        onSelect={handleJumpToSentence}
      />
```

with:

```jsx
      <SentencePicker
        open={showUnansweredPicker}
        onClose={() => setShowUnansweredPicker(false)}
        sentences={unansweredSentences}
        onSelect={handleJumpToSentence}
      />
```

In `src/components/ReliabilityLabelingTask.jsx`, change line 5 the same way (`import SentencePicker from "./SentencePicker";`) and near line 643 replace the `<UnansweredPicker ... />` block with the identical `<SentencePicker ... />` block (same four props: `open={showUnansweredPicker}`, `onClose`, `sentences={unansweredSentences}`, `onSelect={handleJumpToSentence}`).

- [x] **Step 4: Delete the old component**

```bash
git rm src/components/UnansweredPicker.jsx
```

- [x] **Step 5: Verify**

Run: `node --test tests/*.test.mjs` → all pass. `npm run lint` → clean. `npm run build` → succeeds (this catches any missed import of the deleted file).

- [x] **Step 6: Commit**

```bash
git add -A src/components src/index.css
git commit -m "refactor: generalize UnansweredPicker into reusable SentencePicker

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 4: "Browse Answered" in NormalizationTask

**Files:**
- Modify: `src/components/NormalizationTask.jsx`

**Interfaces:**
- Consumes: `buildAnsweredNormalizationSentences` (Task 1), `SentencePicker` with `showAnswer` (Task 3), existing `flushCurrentDraft`.
- Produces: UI only — a "Browse Answered (N)" button beside "Browse Unanswered" opening an answered-sentence picker; clicking a row jumps to that sentence (and turns off the unanswered-only filter so the sentence is actually visible).

- [x] **Step 1: Add the import**

After the `normalizationQueue` import block (ends line 29), add:

```jsx
import { buildAnsweredNormalizationSentences } from "../lib/answeredSentences";
```

- [x] **Step 2: Add state, data, and jump handler**

Next to the existing `const [showUnansweredPicker, setShowUnansweredPicker] = useState(false);` (line 207) add:

```jsx
  const [showAnsweredPicker, setShowAnsweredPicker] = useState(false);
```

Directly after the `unansweredSentences` computation (ends near line 483) add:

```jsx
  const answeredSentences = buildAnsweredNormalizationSentences({
    sentences,
    annotations,
    draftValues,
  });
```

Directly after `handleJumpToSentence` (ends near line 543) add:

```jsx
  const handleJumpToAnswered = async (sentenceId) => {
    await flushCurrentDraft();
    setPinnedSentenceId("");
    setShowUnansweredOnly(false);
    setSelectedSentenceId(sentenceId);
    setShowAnsweredPicker(false);
  };
```

(`setShowUnansweredOnly(false)` matters: an answered sentence is filtered out of the unanswered-only view, so jumping while the filter is on would silently fail without it. The existing sync effect then recomputes `currentIndex` from the full list.)

- [x] **Step 3: Add the button**

Directly after the "Browse Unanswered" `<button>...</button>` (ends near line 733), add:

```jsx
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowAnsweredPicker(true)}
                style={{ padding: "7px 12px", fontSize: "0.85rem" }}
                title="Browse answered sentences and their saved answers"
              >
                <CheckCircle size={15} /> Browse Answered ({answeredSentences.length.toLocaleString()})
              </button>
```

(`CheckCircle` is already imported at the top of the file.)

- [x] **Step 4: Render the answered picker**

Directly after the existing unanswered `<SentencePicker ... />` (from Task 3, near the end of the JSX), add:

```jsx
      <SentencePicker
        open={showAnsweredPicker}
        onClose={() => setShowAnsweredPicker(false)}
        sentences={answeredSentences}
        onSelect={handleJumpToAnswered}
        title="Answered Sentences"
        subtitleSuffix="answered so far. Click one to jump straight to it."
        emptyMessage="No answered sentences yet."
        showAnswer
      />
```

- [x] **Step 5: Verify**

`node --test tests/*.test.mjs` → all pass; `npm run lint` → clean; `npm run build` → succeeds.
If Supabase credentials exist in `.env.local`, also verify live: `npm run dev`, open the app, sign in as an annotator, click "Browse Answered" — answered rows show the original text plus the saved answer in green; clicking one jumps to it even with "Unanswered only" checked.

- [x] **Step 6: Commit**

```bash
git add src/components/NormalizationTask.jsx
git commit -m "feat: browse answered sentences in normalization task

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 5: "Browse Answered" in ReliabilityLabelingTask

**Files:**
- Modify: `src/components/ReliabilityLabelingTask.jsx`

**Interfaces:**
- Consumes: `buildAnsweredReliabilitySentences` (Task 1), `SentencePicker` with `showAnswer` (Task 3), existing `saveBeforeNavigation` + `latestSaveRef`.
- Produces: UI only — same button/picker pattern; answered preview shows the active labels ("ABBR, CAPS" or "No noise labels").

- [x] **Step 1: Add the import**

After the `supabaseData` import block (ends line 21), add:

```jsx
import { buildAnsweredReliabilitySentences } from "../lib/answeredSentences";
```

- [x] **Step 2: Add state, data, and jump handler**

Next to `const [showUnansweredPicker, setShowUnansweredPicker] = useState(false);` (line 62) add:

```jsx
  const [showAnsweredPicker, setShowAnsweredPicker] = useState(false);
```

Directly after the `unansweredSentences` computation (lines 119-121) add:

```jsx
  const answeredSentences = buildAnsweredReliabilitySentences({
    sentences,
    annotations,
  });
```

Directly after `handleJumpToSentence` (ends near line 235) add:

```jsx
  const handleJumpToAnswered = async (sentenceId) => {
    await saveBeforeNavigation(() => latestSaveRef.current, () => {
      const index = sentences.findIndex(
        (sentence) => String(sentence.id) === String(sentenceId),
      );
      setShowUnansweredOnly(false);
      setCurrentIndex(Math.max(0, index));
    });
    setShowAnsweredPicker(false);
  };
```

- [x] **Step 3: Add the button**

Directly after the "Browse Unanswered" `<button>...</button>` (ends near line 345), add:

```jsx
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowAnsweredPicker(true)}
                style={{ padding: "7px 12px", fontSize: "0.85rem" }}
                title="Browse answered sentences and their labels"
              >
                <CheckCircle size={15} /> Browse Answered ({answeredSentences.length.toLocaleString()})
              </button>
```

(`CheckCircle` is already imported.)

- [x] **Step 4: Render the answered picker**

Directly after the existing unanswered `<SentencePicker ... />` near the end of the JSX, add:

```jsx
      <SentencePicker
        open={showAnsweredPicker}
        onClose={() => setShowAnsweredPicker(false)}
        sentences={answeredSentences}
        onSelect={handleJumpToAnswered}
        title="Answered Sentences"
        subtitleSuffix="answered so far. Click one to jump straight to it."
        emptyMessage="No answered sentences yet."
        showAnswer
      />
```

- [x] **Step 5: Verify**

`node --test tests/*.test.mjs` → all pass; `npm run lint` → clean; `npm run build` → succeeds. Live check (if credentials available): Reliability tab → "Browse Answered" shows label lists; clicking jumps correctly.

- [x] **Step 6: Commit**

```bash
git add src/components/ReliabilityLabelingTask.jsx
git commit -m "feat: browse answered sentences in reliability task

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 6: Progress-persistence lib + user_progress schema

**Files:**
- Create: `src/lib/progressPersistence.js`
- Modify: `supabase_schema.sql` (append at end of file)
- Test: `tests/progressPersistence.test.mjs`

**Interfaces:**
- Consumes: a Supabase client instance (passed in, so the lib stays testable with a fake).
- Produces (Tasks 7 and 8 rely on these exact signatures):
  - `resolveInitialSentenceIndex({ sentences, remoteSentenceId, localSentenceId, localIndex })` → number. Priority: remote id match > local id match > clamped numeric index > 0.
  - `loadTaskProgress(supabaseClient, userId, task)` → `Promise<string|null>` (never throws; null on any error, e.g. table not created yet).
  - `saveTaskProgress(supabaseClient, userId, task, sentenceId)` → `Promise<{ ok: boolean }>` (never throws).
  - `task` is exactly `"normalization"` or `"reliability"`.

- [x] **Step 1: Write the failing test**

Create `tests/progressPersistence.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveInitialSentenceIndex,
  loadTaskProgress,
  saveTaskProgress,
} from '../src/lib/progressPersistence.js';

const sentences = [
  { id: 'RAW-00001' },
  { id: 'RAW-00002' },
  { id: 'RAW-00003' },
];

test('remote sentence id wins over local id and index', () => {
  const index = resolveInitialSentenceIndex({
    sentences,
    remoteSentenceId: 'RAW-00003',
    localSentenceId: 'RAW-00001',
    localIndex: 0,
  });
  assert.equal(index, 2);
});

test('falls back to local sentence id when remote id is missing or unknown', () => {
  assert.equal(
    resolveInitialSentenceIndex({
      sentences,
      remoteSentenceId: 'RAW-99999',
      localSentenceId: 'RAW-00002',
      localIndex: 0,
    }),
    1,
  );
  assert.equal(
    resolveInitialSentenceIndex({
      sentences,
      remoteSentenceId: null,
      localSentenceId: 'RAW-00002',
      localIndex: 0,
    }),
    1,
  );
});

test('falls back to a clamped numeric index, then 0', () => {
  assert.equal(
    resolveInitialSentenceIndex({ sentences, localIndex: 99 }),
    2,
  );
  assert.equal(
    resolveInitialSentenceIndex({ sentences, localIndex: -5 }),
    0,
  );
  assert.equal(
    resolveInitialSentenceIndex({ sentences, localIndex: Number.NaN }),
    0,
  );
  assert.equal(resolveInitialSentenceIndex({}), 0);
});

function makeFakeSupabase({ selectResult, upsertResult } = {}) {
  const calls = { upserts: [], tables: [] };
  const client = {
    from(table) {
      calls.tables.push(table);
      const builder = {
        select() { return builder; },
        eq() { return builder; },
        maybeSingle: async () => selectResult ?? { data: null, error: null },
        upsert: async (payload, options) => {
          calls.upserts.push({ payload, options });
          return upsertResult ?? { error: null };
        },
      };
      return builder;
    },
  };
  return { client, calls };
}

test('loadTaskProgress returns the stored sentence id', async () => {
  const { client } = makeFakeSupabase({
    selectResult: { data: { last_sentence_id: 'RAW-00042' }, error: null },
  });
  assert.equal(await loadTaskProgress(client, 'user-1', 'normalization'), 'RAW-00042');
});

test('loadTaskProgress returns null on error, missing row, or missing user', async () => {
  const errored = makeFakeSupabase({
    selectResult: { data: null, error: { message: 'relation "user_progress" does not exist' } },
  });
  assert.equal(await loadTaskProgress(errored.client, 'user-1', 'normalization'), null);

  const empty = makeFakeSupabase();
  assert.equal(await loadTaskProgress(empty.client, 'user-1', 'reliability'), null);
  assert.equal(await loadTaskProgress(empty.client, '', 'reliability'), null);
});

test('saveTaskProgress upserts on (user_id, task) and reports ok', async () => {
  const { client, calls } = makeFakeSupabase();
  const result = await saveTaskProgress(client, 'user-1', 'reliability', 'RAW-00007');
  assert.equal(result.ok, true);
  assert.equal(calls.tables[0], 'user_progress');
  assert.equal(calls.upserts.length, 1);
  assert.equal(calls.upserts[0].payload.user_id, 'user-1');
  assert.equal(calls.upserts[0].payload.task, 'reliability');
  assert.equal(calls.upserts[0].payload.last_sentence_id, 'RAW-00007');
  assert.equal(calls.upserts[0].options.onConflict, 'user_id,task');
});

test('saveTaskProgress never throws: missing args and upsert errors return ok:false', async () => {
  const { client } = makeFakeSupabase({ upsertResult: { error: { message: 'nope' } } });
  assert.deepEqual(await saveTaskProgress(client, 'user-1', 'normalization', 'RAW-1'), { ok: false });
  assert.deepEqual(await saveTaskProgress(client, '', 'normalization', 'RAW-1'), { ok: false });
  assert.deepEqual(await saveTaskProgress(client, 'user-1', 'normalization', ''), { ok: false });
});
```

- [x] **Step 2: Run the test to verify it fails**

Run: `node --test tests/progressPersistence.test.mjs`
Expected: FAIL — module not found.

- [x] **Step 3: Write the implementation**

Create `src/lib/progressPersistence.js`:

```js
// Cross-device "resume where I left off": the last-viewed sentence id per
// user per task lives in Supabase (user_progress), with the pre-existing
// localStorage keys kept as an offline fallback. Every function here
// swallows backend errors so the app keeps working (on localStorage alone)
// until the user_progress table has been created in production.

export function resolveInitialSentenceIndex({
  sentences = [],
  remoteSentenceId = '',
  localSentenceId = '',
  localIndex = 0,
} = {}) {
  const findById = (id) => {
    if (id === null || id === undefined || id === '') return -1;
    return sentences.findIndex((sentence) => String(sentence.id) === String(id));
  };

  const remoteIndex = findById(remoteSentenceId);
  if (remoteIndex >= 0) return remoteIndex;

  const localIdIndex = findById(localSentenceId);
  if (localIdIndex >= 0) return localIdIndex;

  const numeric = Number(localIndex);
  if (!Number.isFinite(numeric)) return 0;
  return Math.max(0, Math.min(Math.max(sentences.length - 1, 0), Math.trunc(numeric)));
}

export async function loadTaskProgress(supabaseClient, userId, task) {
  if (!userId || !task) return null;
  try {
    const { data, error } = await supabaseClient
      .from('user_progress')
      .select('last_sentence_id')
      .eq('user_id', userId)
      .eq('task', task)
      .maybeSingle();
    if (error) return null;
    return data?.last_sentence_id ?? null;
  } catch {
    return null;
  }
}

export async function saveTaskProgress(supabaseClient, userId, task, sentenceId) {
  if (!userId || !task || !sentenceId) return { ok: false };
  try {
    const { error } = await supabaseClient
      .from('user_progress')
      .upsert(
        {
          user_id: userId,
          task,
          last_sentence_id: String(sentenceId),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,task' },
      );
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `node --test tests/progressPersistence.test.mjs` → PASS (7 tests). Full suite → all pass. `npm run lint` → clean.

- [x] **Step 5: Append the schema block to `supabase_schema.sql`**

Append at the very end of the file:

```sql
-- Last-viewed sentence per user per task ("resume where I left off" across
-- devices; localStorage only survives on a single browser). Safe to rerun.
create table if not exists public.user_progress (
  user_id uuid not null references public.users(id) on delete cascade,
  task text not null,
  last_sentence_id text,
  updated_at timestamptz default now(),
  primary key (user_id, task)
);

alter table public.user_progress enable row level security;

drop policy if exists "user_progress read own or admin" on public.user_progress;
create policy "user_progress read own or admin" on public.user_progress
  for select to authenticated using (user_id = auth.uid() or public.is_tahimik_admin());

drop policy if exists "user_progress insert own" on public.user_progress;
create policy "user_progress insert own" on public.user_progress
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "user_progress update own" on public.user_progress;
create policy "user_progress update own" on public.user_progress
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

notify pgrst, 'reload schema';
```

(Do NOT attempt to run this against production — the user runs it in the Supabase SQL Editor; it is listed as a manual step in Task 9.)

- [x] **Step 6: Commit**

```bash
git add src/lib/progressPersistence.js tests/progressPersistence.test.mjs supabase_schema.sql
git commit -m "feat: add user_progress persistence lib and schema

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 7: Resume-on-login wiring in NormalizationTask

**Files:**
- Modify: `src/components/NormalizationTask.jsx`

**Interfaces:**
- Consumes: `loadTaskProgress`, `saveTaskProgress`, `resolveInitialSentenceIndex` from Task 6; `supabase` from `src/lib/supabase.js`.
- Produces: behavior only — on mount the task opens at the server-recorded last-viewed sentence (falling back to the localStorage id, then index); every sentence change debounce-saves (1s) the id to `user_progress`, and unmount flushes it.

- [x] **Step 1: Add imports**

After the `answeredSentences` import added in Task 4, add:

```jsx
import {
  loadTaskProgress,
  resolveInitialSentenceIndex,
  saveTaskProgress,
} from "../lib/progressPersistence";
import { supabase } from "../lib/supabase";
```

- [x] **Step 2: Add the debounce ref**

Next to `const debounceRef = useRef(null);` (line 212) add:

```jsx
  const progressServerSaveRef = useRef(null);
```

- [x] **Step 3: Use the server-side id when picking the initial sentence**

In `loadData`, replace this block (lines 274-280):

```jsx
        const savedIdIndex = sentList.findIndex(
          (sentence) => String(sentence.id) === String(savedSentenceId),
        );
        const initialIndex =
          savedIdIndex >= 0
            ? savedIdIndex
            : Math.max(0, Math.min(sentList.length - 1, savedIndex));
```

with:

```jsx
        const remoteSentenceId = await loadTaskProgress(
          supabase,
          user.uid,
          "normalization",
        );
        const initialIndex = resolveInitialSentenceIndex({
          sentences: sentList,
          remoteSentenceId,
          localSentenceId: savedSentenceId,
          localIndex: savedIndex,
        });
```

- [x] **Step 4: Debounce-save the current sentence id to the server**

In the effect that tracks the current sentence (starts near line 495), replace:

```jsx
    currentIdRef.current = sentence.id;
    if (progressIdKey) {
      window.localStorage.setItem(progressIdKey, String(sentence.id));
    }
```

with:

```jsx
    currentIdRef.current = sentence.id;
    if (progressIdKey) {
      window.localStorage.setItem(progressIdKey, String(sentence.id));
    }
    clearTimeout(progressServerSaveRef.current);
    progressServerSaveRef.current = setTimeout(() => {
      saveTaskProgress(supabase, user.uid, "normalization", sentence.id);
    }, 1000);
```

- [x] **Step 5: Flush on unmount**

In the unmount cleanup effect (starts near line 308), replace:

```jsx
      const sentenceId = currentIdRef.current;
      if (progressIdKey && sentenceId) {
        window.localStorage.setItem(progressIdKey, String(sentenceId));
      }

      if (!user?.uid || !sentenceId) return;
```

with:

```jsx
      const sentenceId = currentIdRef.current;
      if (progressIdKey && sentenceId) {
        window.localStorage.setItem(progressIdKey, String(sentenceId));
      }

      clearTimeout(progressServerSaveRef.current);
      if (user?.uid && sentenceId) {
        saveTaskProgress(supabase, user.uid, "normalization", sentenceId);
      }

      if (!user?.uid || !sentenceId) return;
```

- [x] **Step 6: Verify**

`node --test tests/*.test.mjs` → all pass; `npm run lint` → clean; `npm run build` → succeeds.
Live check (if credentials available): navigate a few sentences, reload the page — it reopens on the same sentence. (Server-side persistence only takes effect after the Task 9 manual SQL step; until then behavior falls back to localStorage exactly as before.)

- [x] **Step 7: Commit**

```bash
git add src/components/NormalizationTask.jsx
git commit -m "feat: resume normalization at last-viewed sentence via user_progress

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 8: Resume-on-login wiring in ReliabilityLabelingTask

**Files:**
- Modify: `src/components/ReliabilityLabelingTask.jsx`

**Interfaces:**
- Consumes: same Task 6 functions; `supabase` from `src/lib/supabase.js`.
- Produces: behavior only — reliability now tracks the last-viewed sentence **id** (it previously only stored a list index), persists it to localStorage + `user_progress`, and restores it on mount.

- [x] **Step 1: Add imports**

After the `answeredSentences` import added in Task 5, add:

```jsx
import {
  loadTaskProgress,
  resolveInitialSentenceIndex,
  saveTaskProgress,
} from "../lib/progressPersistence";
import { supabase } from "../lib/supabase";
```

- [x] **Step 2: Add the id-based progress key and refs**

After `const progressKey = ...` (line 66) add:

```jsx
  const progressIdKey = user?.uid
    ? `tahimik-progress:${user.uid}:reliability:selected-id`
    : "";
  const progressServerSaveRef = React.useRef(null);
  const currentSentenceIdRef = React.useRef(null);
```

- [x] **Step 3: Restore by id on load**

In `loadData`, replace (lines 97-100):

```jsx
        const savedIndex = Number(window.localStorage.getItem(progressKey) || 0);
        setSentences(ordered);
        setAnnotations(annMap);
        setCurrentIndex(Math.max(0, Math.min(ordered.length - 1, savedIndex)));
```

with:

```jsx
        const savedIndex = Number(window.localStorage.getItem(progressKey) || 0);
        const savedSentenceId = progressIdKey
          ? window.localStorage.getItem(progressIdKey)
          : "";
        const remoteSentenceId = await loadTaskProgress(
          supabase,
          user.uid,
          "reliability",
        );
        setSentences(ordered);
        setAnnotations(annMap);
        setCurrentIndex(
          resolveInitialSentenceIndex({
            sentences: ordered,
            remoteSentenceId,
            localSentenceId: savedSentenceId,
            localIndex: savedIndex,
          }),
        );
```

and change the effect dependency array on line 111 from `[user.uid, progressKey]` to `[user.uid, progressKey, progressIdKey]`.

- [x] **Step 4: Persist the last-viewed id (localStorage + debounced server save)**

Directly after the existing effect that writes `progressKey` (lines 125-129), add:

```jsx
  useEffect(() => {
    const sentenceId = currentSentence?.id;
    if (!sentenceId) return;
    currentSentenceIdRef.current = sentenceId;
    if (progressIdKey) {
      window.localStorage.setItem(progressIdKey, String(sentenceId));
    }
    clearTimeout(progressServerSaveRef.current);
    progressServerSaveRef.current = setTimeout(() => {
      saveTaskProgress(supabase, user.uid, "reliability", sentenceId);
    }, 1000);
  }, [currentSentence?.id, progressIdKey, user.uid]);

  useEffect(() => {
    return () => {
      clearTimeout(progressServerSaveRef.current);
      const sentenceId = currentSentenceIdRef.current;
      if (user?.uid && sentenceId) {
        saveTaskProgress(supabase, user.uid, "reliability", sentenceId);
      }
    };
  }, [user?.uid]);
```

Note: this records the sentence id even while "Unanswered only" is checked (the requirement is "the last sentence he's at, regardless"); restore always maps the id back to the full list, since the filter resets to off on reload.

- [x] **Step 5: Verify**

`node --test tests/*.test.mjs` → all pass; `npm run lint` → clean; `npm run build` → succeeds. Live check: same reload test as Task 7, on the Reliability tab — reopens on the same sentence id even if that sentence already has toggles set (the old index-only restore is now the last-resort fallback).

- [x] **Step 6: Commit**

```bash
git add src/components/ReliabilityLabelingTask.jsx
git commit -m "feat: resume reliability labeling at last-viewed sentence via user_progress

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 9: Docs, final verification, and push to GitHub

**Files:**
- Modify: `HANDOFF.md`
- Commit: `Normalization Rules and Reliability Labeling Guide.xlsx` (currently untracked; the sibling dataset CSVs are already tracked, so this follows the repo's convention)
- Commit: `docs/superpowers/plans/2026-07-20-answered-viewer-and-resume.md` (this plan)

**Interfaces:**
- Consumes: all previous tasks committed.
- Produces: `main` pushed to `myrepo` (`github.com/Kamigumi/tahimik-annotator`), which auto-deploys to Vercel.

- [x] **Step 1: Update HANDOFF.md**

In the "Current state" section, update the `Current deployed commit:` line to the latest commit hash (fill in after the final commit). Then add a new section after "Four testing-feedback changes":

```markdown
## Answered viewer + cross-device resume (2026-07-20)

1. **Browse Answered**: both tasks now have a "Browse Answered (N)" button next
   to "Browse Unanswered". It opens the shared `SentencePicker`
   (`src/components/SentencePicker.jsx`, which replaced `UnansweredPicker.jsx`)
   with `showAnswer`, listing each answered sentence with its saved answer
   (normalized text, or the active reliability labels). Clicking a row jumps to
   it and turns off the "Unanswered only" filter so the target is visible.
   Builders: `src/lib/answeredSentences.js` (unit tested).
2. **Resume where you left off, on any device**: the last-viewed sentence id per
   user per task is upserted (1s debounce) into the new `user_progress` table
   (`src/lib/progressPersistence.js`, unit tested; schema at the end of
   `supabase_schema.sql`). On load the priority is: server id > localStorage id
   > localStorage index > 0. All backend errors are swallowed, so until the
   SQL below is run the app just keeps using localStorage.

**Manual step (run once in the Supabase SQL Editor):** the
`user_progress` block at the end of `supabase_schema.sql` (create table +
RLS policies + `notify pgrst, 'reload schema'`).
```

- [x] **Step 2: Final verification**

Run and confirm all of:

```bash
node --test tests/*.test.mjs   # expected: all tests pass (44 pre-existing + ~15 new), 0 fail
npm run lint                   # expected: no errors
npm run build                  # expected: vite build succeeds
git status --short             # expected: only HANDOFF.md, the xlsx, and the plan file remain
```

- [x] **Step 3: Commit the docs and remaining files**

```bash
git add HANDOFF.md "Normalization Rules and Reliability Labeling Guide.xlsx" docs/superpowers/plans/2026-07-20-answered-viewer-and-resume.md
git commit -m "docs: handoff notes for answered viewer + cross-device resume

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

Then put the real hash into HANDOFF.md's `Current deployed commit:` line (`git log -1 --format=%h`), and amend is NOT needed — make a tiny follow-up commit only if the hash line was left stale.

- [ ] **Step 4: Push to GitHub (myrepo ONLY)**

```bash
git push myrepo main
```

Expected: push succeeds to `https://github.com/Kamigumi/tahimik-annotator.git`. **Never run `git push origin ...`.**

- [ ] **Step 5: Report the manual follow-up**

In the final report, remind the user to run the `user_progress` SQL block (end of `supabase_schema.sql`) in the Supabase SQL Editor — cross-device resume stays localStorage-only until then.

---

## Self-Review (completed)

- **Spec coverage:** Req 1 (view answered) → Tasks 1-5. Req 2 (resume last sentence, answered or not, on re-login) → Tasks 6-8 (id-based, server-backed, works regardless of answer state; reliability upgraded from index-only to id-based). Req 3 (GitHub upload) → Task 9 (repo already exists at Kamigumi/tahimik-annotator; work is committed per task and pushed to `myrepo`).
- **Placeholder scan:** every code step contains the full code; no TBDs.
- **Type consistency:** `answer_preview` (snake_case, matching `noisy_text` convention) used in Tasks 1, 2, 3; `resolveInitialSentenceIndex/loadTaskProgress/saveTaskProgress` signatures identical across Tasks 6, 7, 8; `SentencePicker` prop names identical across Tasks 3, 4, 5.
