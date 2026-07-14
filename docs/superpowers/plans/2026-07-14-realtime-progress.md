# Realtime Annotation Progress Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Assign exactly 5,000 normalization and 3,000 reliability items per annotator, save the current item before navigation, and refresh an open admin dashboard through Supabase Realtime after every saved annotation.

**Architecture:** Extract deterministic assignment planning, save-before-navigation sequencing, and progress-channel setup into small pure modules covered by Node tests. Existing React components call those modules, while `supabase_schema.sql` enables the required PostgreSQL publications. The existing query-based dashboard remains the source of truth; realtime events only trigger a debounced reload.

**Tech Stack:** React 19, Vite 8, Supabase JS 2, Node built-in test runner, SQL/PostgreSQL.

## Global Constraints

- Keep exactly 15,000 normalization sentences and 3,000 reliability sentences.
- Each of three annotators receives 5,000 disjoint normalization assignments and all 3,000 reliability assignments.
- Reliability rows update existing sentences by `Sentence_ID`; they do not create a separate pool.
- Previous and Next do not change the selected sentence until the current save succeeds.
- Use Supabase Realtime, not polling; retain manual Refresh as a fallback.
- Keep the existing nine reliability labels and long-format exports unchanged.
- Do not revert unrelated changes in the dirty working tree.

---

### Task 1: Deterministic Assignment Planning

**Files:**
- Create: `src/lib/assignmentPlan.js`
- Modify: `src/lib/supabaseData.js`
- Create: `tests/assignmentPlan.test.mjs`

**Interfaces:**
- Consumes: sentence rows `{ id, original_index, in_reliability? }` and annotator rows `{ id }`.
- Produces: `buildAssignmentPlan(sentences, annotators) -> { assignments, normalizationAssignments, reliabilityAssignments }`.

- [ ] **Step 1: Write failing assignment-count tests**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAssignmentPlan } from '../src/lib/assignmentPlan.js';

test('splits 15000 normalization rows into three disjoint 5000-row queues', () => {
  const sentences = Array.from({ length: 15000 }, (_, index) => ({
    id: `RAW-${String(index + 1).padStart(5, '0')}`,
    original_index: index,
    in_reliability: index < 3000,
  }));
  const annotators = [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }];
  const plan = buildAssignmentPlan(sentences, annotators);
  const normalization = plan.assignments.filter((row) => row.task === 'normalization');

  assert.equal(normalization.length, 15000);
  for (const annotator of annotators) {
    assert.equal(normalization.filter((row) => row.user_id === annotator.id).length, 5000);
  }
  assert.equal(new Set(normalization.map((row) => row.sentence_id)).size, 15000);
});

test('assigns every reliability row to all three annotators', () => {
  const sentences = Array.from({ length: 15000 }, (_, index) => ({
    id: `RAW-${String(index + 1).padStart(5, '0')}`,
    original_index: index,
    in_reliability: index < 3000,
  }));
  const annotators = [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }];
  const plan = buildAssignmentPlan(sentences, annotators);
  const reliability = plan.assignments.filter((row) => row.task === 'labeling');

  assert.equal(reliability.length, 9000);
  for (const annotator of annotators) {
    assert.equal(reliability.filter((row) => row.user_id === annotator.id).length, 3000);
  }
});
```

- [ ] **Step 2: Run tests and verify RED**

Run: `node --test tests/assignmentPlan.test.mjs`

Expected: FAIL because `src/lib/assignmentPlan.js` does not exist.

- [ ] **Step 3: Implement the pure planner**

```js
export function buildAssignmentPlan(sentences = [], annotators = []) {
  const ordered = [...sentences].sort((left, right) =>
    (left.original_index ?? 0) - (right.original_index ?? 0) ||
    String(left.id).localeCompare(String(right.id)),
  );
  const assignments = [];
  let cursor = 0;
  const base = Math.floor(ordered.length / annotators.length);
  const remainder = ordered.length % annotators.length;

  annotators.forEach((annotator, index) => {
    const count = base + (index < remainder ? 1 : 0);
    ordered.slice(cursor, cursor + count).forEach((sentence) => {
      assignments.push({
        sentence_id: sentence.id,
        user_id: annotator.id,
        task: 'normalization',
        status: 'pending',
      });
    });
    cursor += count;
  });

  ordered.filter((sentence) => sentence.in_reliability).forEach((sentence) => {
    annotators.forEach((annotator) => assignments.push({
      sentence_id: sentence.id,
      user_id: annotator.id,
      task: 'labeling',
      status: 'pending',
    }));
  });

  return {
    assignments,
    normalizationAssignments: ordered.length,
    reliabilityAssignments: ordered.filter((sentence) => sentence.in_reliability).length * annotators.length,
  };
}
```

- [ ] **Step 4: Replace duplicated assignment loops in `createAssignments`**

Import `buildAssignmentPlan`, select `in_reliability` with sentence rows, call the planner, then persist `plan.assignments`. Preserve the existing annotator filtering and return shape.

- [ ] **Step 5: Run tests and build**

Run: `node --test tests/assignmentPlan.test.mjs && npm run build`

Expected: two passing tests and a successful Vite build.

- [ ] **Step 6: Commit**

```bash
git add src/lib/assignmentPlan.js src/lib/supabaseData.js tests/assignmentPlan.test.mjs
git commit -m "fix: enforce annotation assignment counts"
```

### Task 2: Remove Demo Seeds During Real Imports

**Files:**
- Modify: `src/lib/supabaseData.js`
- Create: `tests/importPlanning.test.mjs`

**Interfaces:**
- Produces: `getDemoSeedIds(rows) -> string[]`, used before importing real rows only in local fallback mode.

- [ ] **Step 1: Write the failing seed-detection test**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { getDemoSeedIds } from '../src/lib/supabaseData.js';

test('identifies only built-in demo sentence IDs', () => {
  assert.deepEqual(
    getDemoSeedIds([{ id: 'demo-s1' }, { id: 'RAW-00001' }, { id: 'demo-s3' }]),
    ['demo-s1', 'demo-s3'],
  );
});
```

- [ ] **Step 2: Run test and verify RED**

Run: `node --test tests/importPlanning.test.mjs`

Expected: FAIL because `getDemoSeedIds` is not exported.

- [ ] **Step 3: Implement seed cleanup**

Add `getDemoSeedIds`, and in `importSentenceRows`, when `isSupabaseConfiguredFlag === false` and incoming rows contain a non-demo ID, delete `demo-s1`, `demo-s2`, and `demo-s3` before upsert. Do not delete real imported data on repeated imports.

- [ ] **Step 4: Run tests**

Run: `node --test tests/importPlanning.test.mjs tests/assignmentPlan.test.mjs`

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/lib/supabaseData.js tests/importPlanning.test.mjs
git commit -m "fix: remove demo seeds before dataset import"
```

### Task 3: Save-Before-Navigation Sequencing

**Files:**
- Create: `src/lib/saveBeforeNavigation.js`
- Modify: `src/components/NormalizationTask.jsx`
- Modify: `src/components/ReliabilityLabelingTask.jsx`
- Create: `tests/saveBeforeNavigation.test.mjs`

**Interfaces:**
- Produces: `saveBeforeNavigation(saveCurrent, navigate) -> Promise<{ moved: boolean, value?: unknown }>`.

- [ ] **Step 1: Write failing sequencing tests**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { saveBeforeNavigation } from '../src/lib/saveBeforeNavigation.js';

test('waits for save success before navigating', async () => {
  const calls = [];
  const result = await saveBeforeNavigation(
    async () => { calls.push('save'); return { sentence_id: 's1' }; },
    () => calls.push('navigate'),
  );
  assert.deepEqual(calls, ['save', 'navigate']);
  assert.equal(result.moved, true);
});

test('does not navigate when save fails', async () => {
  let navigated = false;
  const result = await saveBeforeNavigation(
    async () => null,
    () => { navigated = true; },
  );
  assert.equal(result.moved, false);
  assert.equal(navigated, false);
});
```

- [ ] **Step 2: Run test and verify RED**

Run: `node --test tests/saveBeforeNavigation.test.mjs`

Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement the helper**

```js
export async function saveBeforeNavigation(saveCurrent, navigate) {
  const value = await saveCurrent();
  if (!value) return { moved: false };
  navigate();
  return { moved: true, value };
}
```

- [ ] **Step 4: Wire normalization navigation**

Wrap the existing `flushCurrentDraft()` and index update with `saveBeforeNavigation`. Because `flushCurrentDraft` can skip a redundant save and return the existing entry, unchanged saved rows still navigate normally. Failed saves return `null` and keep the current sentence selected.

- [ ] **Step 5: Wire reliability navigation**

Add `latestSaveRef`. `handleToggle` stores the promise returned by `saveAnnotation`. Previous and Next call `saveBeforeNavigation(() => latestSaveRef.current, updateIndex)`. Initialize the ref with `Promise.resolve({ saved: true })` so untouched sentences can be skipped without creating an all-zero labeling.

- [ ] **Step 6: Run tests and build**

Run: `node --test tests/saveBeforeNavigation.test.mjs && npm run build`

Expected: tests pass and Vite build succeeds.

- [ ] **Step 7: Commit**

```bash
git add src/lib/saveBeforeNavigation.js src/components/NormalizationTask.jsx src/components/ReliabilityLabelingTask.jsx tests/saveBeforeNavigation.test.mjs
git commit -m "fix: save annotations before navigation"
```

### Task 4: Supabase Realtime Progress Subscription

**Files:**
- Create: `src/lib/progressRealtime.js`
- Modify: `src/components/admin/ProgressTab.jsx`
- Modify: `src/lib/supabase.js`
- Create: `tests/progressRealtime.test.mjs`

**Interfaces:**
- Produces: `subscribeToProgressChanges(client, onChange, options?) -> () => void`.
- `options.delayMs` defaults to 250 milliseconds and is injectable for tests.

- [ ] **Step 1: Write failing subscription tests**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { subscribeToProgressChanges } from '../src/lib/progressRealtime.js';

test('subscribes to five progress tables and debounces reloads', async () => {
  const handlers = [];
  let reloads = 0;
  let removed = null;
  const channel = {
    on(_type, config, handler) { handlers.push({ table: config.table, handler }); return this; },
    subscribe() { return this; },
  };
  const client = {
    channel() { return channel; },
    removeChannel(value) { removed = value; },
  };

  const cleanup = subscribeToProgressChanges(client, () => { reloads += 1; }, { delayMs: 5 });
  assert.deepEqual(handlers.map((entry) => entry.table), [
    'normalizations', 'labelings', 'assignments', 'sentences', 'users',
  ]);
  handlers[0].handler({});
  handlers[1].handler({});
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(reloads, 1);
  cleanup();
  assert.equal(removed, channel);
});
```

- [ ] **Step 2: Run test and verify RED**

Run: `node --test tests/progressRealtime.test.mjs`

Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement the subscription helper**

Create one uniquely named channel, register `postgres_changes` listeners with `{ event: '*', schema: 'public', table }`, debounce `onChange`, subscribe, and return cleanup that clears the timer and calls `client.removeChannel(channel)`.

- [ ] **Step 4: Integrate `ProgressTab`**

Wrap `loadProgress` in `useCallback`. Preserve existing rows during a realtime reload failure. In the mount effect, call `loadProgress()`, subscribe with `subscribeToProgressChanges(supabase, () => loadProgress({ preserveRows: true }))`, and return cleanup. Keep the Refresh button calling `loadProgress()`.

- [ ] **Step 5: Make local fallback channel-compatible**

Add no-op `channel()` and `removeChannel()` methods to the fallback Supabase client so demo mode remains usable. The fallback channel implements chainable `on()` and `subscribe()` methods.

- [ ] **Step 6: Run tests and build**

Run: `node --test tests/progressRealtime.test.mjs && npm run build`

Expected: test passes and Vite build succeeds.

- [ ] **Step 7: Commit**

```bash
git add src/lib/progressRealtime.js src/components/admin/ProgressTab.jsx src/lib/supabase.js tests/progressRealtime.test.mjs
git commit -m "feat: refresh admin progress with Supabase Realtime"
```

### Task 5: Enable Realtime Publication and Verify End-to-End

**Files:**
- Modify: `supabase_schema.sql`

**Interfaces:**
- Publishes changes for `public.normalizations`, `public.labelings`, `public.assignments`, `public.sentences`, and `public.users` through `supabase_realtime`.

- [ ] **Step 1: Add idempotent publication SQL**

Append a `DO $$ ... $$` block that checks `pg_publication_tables` before each `ALTER PUBLICATION supabase_realtime ADD TABLE ...` statement. This allows the schema script to be rerun safely.

- [ ] **Step 2: Run the complete automated verification**

Run:

```bash
node --test tests/*.test.mjs
npm run build
npm run lint
```

Expected: all tests pass, build succeeds, and lint introduces no new warnings beyond the repository's existing warning set.

- [ ] **Step 3: Verify runtime behavior**

Start `npm run dev`. Confirm local/demo mode loads without errors. With real Supabase credentials available, open two sessions:

1. Admin session: open Progress and record current normalization/reliability counts.
2. Annotator session: edit one normalization and press Next; verify navigation waits for “All saved.”
3. Admin session: verify normalization count increments without Refresh.
4. Annotator session: toggle one reliability label and press Next immediately.
5. Admin session: verify reliability count increments without Refresh.

If credentials are unavailable, report the realtime path as code-verified and automated-test-verified, not runtime-verified.

- [ ] **Step 4: Commit**

```bash
git add supabase_schema.sql
git commit -m "chore: publish progress tables for realtime"
```

