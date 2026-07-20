# TAHIMIK Annotation Platform - Handoff

Updated 2026-07-15 for continuing development in Claude, Antigravity, or another coding tool.

## Current state

The application is live and connected to Supabase.

- Live site: `https://tahimik-annotator.vercel.app/`
- Deployment repository: `https://github.com/Kamigumi/tahimik-annotator`
- Deployment branch: `main`
- Supabase project ID: `ivugeauyzgtyusxvpweh`
- Current deployed commit: `6cb4d08`
- Push remote: `myrepo`
- Do not push to `origin`; it points to the original repository the user does not own.

Stack: React 19, Vite 8, Supabase Postgres/Auth/Realtime, Vercel. Most code is JavaScript/JSX; the Krippendorff alpha implementation is TypeScript.

## Product decisions

These supersede earlier audit requirements and should not be changed without asking the user.

- Exactly 3 annotators and 1 admin.
- Normalization dataset: 15,000 unique sentences.
- Each normalization sentence is assigned to one annotator: 5,000 per annotator.
- Reliability dataset: 3,000 sentences that are a subset of the same 15,000 rows, marked with `in_reliability = true`.
- Every reliability sentence is assigned to all 3 annotators: 3,000 per annotator and 9,000 reliability assignments total.
- Total assignment rows: 15,000 normalization + 9,000 reliability = 24,000.
- Each annotator has 8,000 tasks: 5,000 normalization + 3,000 reliability.
- Reliability has 9 labels: `ABBR`, `ELONG`, `CAPS`, `PUNC`, `ORTHO`, `EMOJI`, `CS`, `MORPH`, `SLANG`.
- There are 17 normalization rules.
- No NEEDS_REVIEW or Notes controls in the annotator UI. The old backend columns may still exist but are unused.
- Reliability export remains long format; the user chose not to use the earlier wide-format proposal.

## Dataset files and imports

The source files used were:

- `Data Collected (15K) - Raw_Data.csv`
- `Data Collected (15K) - Reliability_Data.csv`

Expected columns:

- Normalization: `Raw_ID, Raw_Noisy_Sentence`
- Reliability: `Reliability_ID, Sentence_ID, Raw_Noisy_Sentence`

For reliability imports, `Sentence_ID` references the normalization row's `Raw_ID`. Importing reliability data updates the existing sentence with `in_reliability = true`; it must not create a separate mutually exclusive pool.

The normalization file contained about 410 broken duplicate-ID rows with blank text. Import skips blank/broken rows. Production now contains exactly 15,000 usable sentences and exactly 3,000 reliability flags.

Important code:

- `src/components/admin/ImportTab.jsx`
- `src/lib/supabaseData.js`
- `src/lib/importPlanning.js`
- `src/lib/taskDatasetCounts.js`

## Production database state

Production was repaired and directly verified on 2026-07-15:

| Item | Count |
|---|---:|
| Unique sentences | 15,000 |
| Reliability subset | 3,000 |
| Active annotators | 3 |
| Normalization assignments | 15,000 |
| Reliability (`task = labeling`) assignments | 9,000 |
| Total assignments | 24,000 |

Per annotator: exactly 5,000 normalization and 3,000 labeling assignments.

No assignment cleanup is pending. The earlier duplicate-key failure and incomplete 1,513-row assignment table have already been repaired.

## Supabase and security

Environment variables are in local `.env.local` and Vercel settings:

```text
VITE_SUPABASE_URL=<project URL>
VITE_SUPABASE_ANON_KEY=<anon key>
```

Never place the service-role key in client code. Credentials for the four known accounts currently live in `src/lib/supabase.js`; do not repeat them in documentation or chat output.

When Supabase variables are absent, the app uses its local/demo fallback in `src/lib/supabase.js`.

Schema and RLS are in `supabase_schema.sql`. It contains idempotent column repairs because the production tables predated the final schema, repaired foreign keys, RLS policies, Realtime publication, and the assignment conflict index:

```sql
assignments_sentence_id_user_id_task_key
```

## Assignment rebuild fixes

Commit `8c048bd` fixed several related production failures.

### Root causes

1. Assignment replacement ignored delete errors.
2. It used plain inserts, so concurrent tabs could hit duplicate unique keys.
3. The delete predicate assumed numeric assignment IDs, but production uses UUID IDs.
4. Supabase's default 1,000-row response cap meant only 1,000 of 15,000 sentences were used to build assignments.
5. Annotator queue reads were also truncated to 1,000 rows.

### Current behavior

- `src/lib/assignmentPersistence.js` deletes assignments using the stable `task` column, checks errors, then performs conflict-aware upserts.
- Writes are batched in groups of 1,000.
- `src/lib/supabasePagination.js` pages all large Supabase reads.
- `src/lib/assignmentPlan.js` creates the exact 15,000 + 9,000 distribution.
- An in-tab in-flight promise guard still prevents duplicate rebuilds in the same browser tab.
- Cross-tab collisions are handled by the unique-key upsert.

## Save and Realtime behavior

- Next/Previous waits for save success before navigation through `src/lib/saveBeforeNavigation.js`.
- Normalization and reliability save each item immediately; progress does not wait for task completion.
- Admin Progress subscribes to Supabase Realtime through `src/lib/progressRealtime.js`.
- Published tables include `normalizations`, `labelings`, `assignments`, `sentences`, and `users`.
- Manual Refresh remains available.

## Admin Progress and Reliability fixes

Commit `235ce8f` fixed admin views that were also affected by Supabase's 1,000-row cap.

- `src/lib/adminDataLoaders.js` paginates all large Progress and alpha inputs.
- Progress now uses all 24,000 assignments, not the first 1,000.
- Correct denominators are 5,000 normalization, 3,000 reliability, and 8,000 overall per annotator.
- The Reliability alpha page loads all 3,000 reliability sentences and all saved labelings.
- It shows `Saved Ratings` separately from `Comparable Sentences`.

At the last production verification there were 9 saved reliability ratings across 9 different sentences. Therefore there were 0 comparable sentences with at least 2 raters. Alpha showing insufficient ratings was mathematically correct, not a loading failure. As annotators work through independently shuffled queues, alpha becomes computable only when their completed sentence sets overlap.

Krippendorff alpha implementation: `src/lib/krippendorff.ts`.

- Uses the 9 current labels.
- Known formula vector produces approximately `0.111`.
- All-zero/no-variation labels are reported as alpha undefined, not alpha 1.
- `src/lib/krippendorffAlpha.js` is old unused code and should not be substituted for the active implementation.

## Dataset sheet fixes

- The Dataset page shows 20 rows per page and uses exact database counts.
- Normalization displays all 15,000 rows; Reliability displays the 3,000-row subset.
- It shows saved annotation IDs and timestamps where available.
- Annotator headers no longer repeat `Annotator 1` twice. If the account name matches the generated title, the email is used as the subtitle. See `src/lib/datasetPresentation.js`.

## Normalization rules dialog

Commit `6504cee` changed the expanded rules guide:

- The guide surface is fully opaque: `#ffffff` in light mode and `#0f172a` in dark mode.
- The backdrop remains dimmed and blurred.
- Pressing Escape closes the guide.
- The existing close button still works.
- Keyboard helper: `src/lib/dialogKeyboard.js`.

## Common Words reference (shared by both task screens)

- `src/data/commonWords.js`, generated from `Common words.csv`
  (admin-provided reference sheet, 123 entries, tracked in git as an
  exception to the `*.csv` gitignore rule) via `scripts/buildCommonWords.mjs`.
  Re-run that script if the source sheet changes; do not hand-edit
  `commonWords.js`.
- `src/components/CommonWordsReference.jsx` is the single shared component
  used by both `NormalizationTask.jsx` and `ReliabilityLabelingTask.jsx` —
  do not re-duplicate this per screen. Takes an `expanded` prop: `false`
  renders the compact 2-column sidebar table (Noisy Text / Suggested
  Normalized Form), `true` renders the 4-column overlay table (adds
  Label(s) / Rule-notes).
- Has its own search box in both states (`src/lib/commonWordsSearch.js`,
  matches noisy/normalized/labels/notes, case-insensitive). Each rendered
  instance keeps its own independent search text — opening the expanded
  overlay does not inherit whatever was typed in the compact sidebar.
- Reached via a `Rules`/`Labels` <-> `Common Words` toggle above the sidebar
  list on both screens (`sidebar-tab-switcher`/`sidebar-tab-btn` in
  `src/index.css`) plus the existing `Expand` button/overlay pattern — same
  fixed-size panel, content swaps in place.

## Reliability Labeling: expand + label examples

`ReliabilityLabelingTask.jsx` got the same toggle/expand pattern
Normalization already had:

- Contracted Label Dictionary view is unchanged (id/name/definition cards).
- Expanded view (new) adds before/after examples per label. Sourced from
  `src/data/labelExamples.js`, which maps each of the 9 reliability labels
  to its related `normalizationRules` entries and reuses their existing
  `exampleBefore`/`exampleAfter` text rather than inventing new examples —
  single source of truth. 16 example blocks total across the 9 labels.
- Same `Common Words` tab as Normalization (shared component, see above).

## Known-fixed contrast bug: `.rule-example` had no explicit color

While verifying the above in dark mode, found `.rule-example` (the
monospace "before"/"after" example chips) had never had its own `color` —
it silently inherited from `body`, and `body`'s computed color turned out
to sometimes resolve incorrectly in dark mode (confirmed via computed
styles, reproducible on fresh page load, not just a runtime theme toggle).
This affected the *pre-existing* Normalization Rules Guide table too, not
just the new label-example blocks — a real latent bug, not something this
session introduced. Fixed by giving `.rule-example` its own explicit
`color: var(--text-primary)` so it never depends on inheritance. If body's
color anomaly resurfaces elsewhere, don't rely on inherited text color
anywhere in this app — always set it explicitly on the element in question.

## Admin: Reset Progress

Admin → Dataset page has a `Reset Progress` button next to `Delete All Data`,
for wiping test-team answers before real annotators start, without needing
to re-import or re-distribute:

- `resetAnnotatorProgress()` in `supabaseData.js` deletes every row in
  `normalizations` and `labelings` only. `sentences`, `assignments`, and
  `users` are untouched — annotators keep the same assigned sentences, just
  with nothing answered.
- Distinct from `Delete All Data`, which also wipes `sentences` and
  `assignments` and would require a full re-import + re-distribution
  afterward. Don't conflate the two.
- Uses a `.not(column, 'is', null)` match-everything delete predicate
  (`sentence_id` is `not null` on both tables) rather than a sentinel-value
  comparison — same robust pattern `assignmentPersistence.js` already uses.
- Fixed a real, separate pre-existing bug found while verifying this in demo
  mode: the fallback (local/demo) Supabase client had no `.not()` method at
  all, so `createAssignments()` (via `replaceAssignments()`, which needs
  `.not('task','is',null)`) has been silently broken in local/demo mode
  since that fix landed — not something this change introduced, but it's
  fixed now (`.not()` added to the fallback query engine in `supabase.js`).

## Four testing-feedback changes (commit `6cb4d08`)

1. **`@juan` → `@ANON`** in the N-CAPS-02 rule example — fixed in both
   `data/rules.js` (sidebar list) and `NormalizationTask.jsx`'s
   `NORMALIZATION_GUIDE_ROWS` (the separate hardcoded array the expanded
   overlay reads from — these two arrays still aren't unified into one
   source of truth; a future cleanup could fix that, but wasn't in scope
   here, just keep both in sync if either changes again).

2. **No more per-annotator reliability shuffle.** `ReliabilityLabelingTask.jsx`
   used to generate a random per-user order (`reliability_shuffle_order` on
   `users`) so all 3 annotators saw the same 3,000 sentences in different
   orders. Now everyone gets the same `original_index` order straight from
   `getSentencesForAnnotator`. This directly targets the "0 comparable
   sentences" issue noted earlier in this file — independently shuffled
   queues meant nobody's completed sets overlapped until they'd each
   finished almost everything, so alpha was uncomputable for a long time.
   Same order means overlap starts almost immediately. The `reliability_
   shuffle_order` column/field is still written on save (harmless no-op,
   nothing reads it for ordering anymore) — left alone rather than touching
   more files than the fix needed.

3. **Reliability export unified.** Export Data → "Download Reliability CSV"
   used to be a different, wider shape (9 separate label columns) than the
   Reliability (α) tab's "Export alpha coding matrix" (`sentence_id, rater,
   label, value`). User confirmed they want the long format everywhere, so
   both now share one row-builder: `src/lib/alphaExport.js`'s
   `buildAlphaCodingMatrixRows(labelings, users)`. Sorted by sentence_id
   then rater so a sentence's 3 annotators always sit together in the file.
   Also fixed in passing: the old `exportReliability()` did a bare
   `.select("*")` with no pagination — same "silently caps at Supabase's
   1,000-row default" class of bug already fixed elsewhere in the admin
   views — now reuses the already-paginated `loadReliabilitySourceData()`.
   **Not directly unit-testable**: `alphaExport.js` imports `MAIN_KALPHA_
   LABELS` from `krippendorff.ts`, and TypeScript source can't run under
   plain `node --test`. Verified live in the browser instead (captured the
   actual CSV blob content and checked it byte-for-byte against the
   expected format) — same approach `krippendorff.ts` itself needs.

4. **"Browse Unanswered" picker**, both task screens: a searchable list
   (sentence ID or text preview) of the annotator's remaining unanswered
   sentences; clicking one jumps straight to it instead of only being
   reachable by stepping through Previous/Next one at a time.
   - Shared component: `src/components/UnansweredPicker.jsx`, used
     identically by both `NormalizationTask.jsx` and
     `ReliabilityLabelingTask.jsx` — don't fork it per screen.
   - Reuses each screen's *existing* unanswered-filtering logic rather than
     re-implementing it: `buildNormalizationVisibleSentences(...,
     showUnansweredOnly: true)` for Normalization, a plain `.filter(...
     !isReliabilityAnswered)` for Reliability (matches what its
     "Unanswered only" checkbox already used).
   - Search logic extracted to `src/lib/unansweredSearch.js`
     (`filterUnansweredSentences`), unit tested.
   - Caps rendered rows at 300 (a fresh annotator can have 5,000 unanswered
     normalization sentences — don't render all of them unfiltered; the
     search box is the intended way to actually find something in a list
     that size). Shows a hint when truncated.
   - Jumping always flushes/awaits whatever save is in flight first
     (`flushCurrentDraft()` for Normalization, `saveBeforeNavigation(...
     latestSaveRef...)` for Reliability) so nothing in progress is lost.

Also generalized the shared search-box/empty-state CSS classes (were
`common-words-*`, now `panel-*`) since `CommonWordsReference.jsx` and the
new picker both need them now, not just the word reference.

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

## Verification

Current verification results at commit `6cb4d08`:

- `node --test tests/*.test.mjs`: 44/44 passing.
- `npm run build`: passing.
- `npm run lint`: exits successfully with existing warnings (no new ones).
- Verified live in a local dev session (demo/local-fallback mode, seeded
  with 10 sentences for a more meaningful test than the 3-row default): both
  annotator1 and annotator2 land on the same `RAW-00001` first and step
  through the same `RAW-00002...00005` sequence — no shuffle. Browse
  Unanswered on both screens: count updates correctly after answering one,
  search narrows to an exact match, clicking closes the overlay and jumps to
  the right sentence. `@ANON` confirmed in the expanded rules overlay,
  `@juan` fully gone. Reliability CSV export captured directly from the
  Blob before download and diffed against the expected
  `sentence_id,rater,label,value` shape, byte for byte.
- Confirmed live on Vercel afterward — see commit hash above matches what
  `Current deployed commit` at the top of this file says once updated.

Run before every deployment:

```powershell
node --test tests/*.test.mjs
npm run build
npm run lint
git diff --check
```

Known lint warnings are currently in `supabase.js`, `ImportTab.jsx`, `AssignTab.jsx`, `ReliabilityLabelingTask.jsx`, and `NormalizationTask.jsx`. Do not claim lint is warning-free; it exits zero with warnings.

## Deployment workflow

```powershell
git status --short
git add <only intended files>
git commit -m "Concise description"
git push myrepo main
```

Vercel deploys `myrepo/main`. Confirm the live HTML serves the new hashed JS/CSS assets after pushing.

## Recent commits

```text
6cb4d08 Anonymize example username, drop reliability shuffle, unify export, add unanswered picker
e0e542d Add Reset Progress: clear saved answers without touching the dataset
65bb017 Add expand/search to Reliability labels, share Common Words everywhere
7be174a Add Common Words reference alongside Normalization Rules in the sidebar
6504cee Make rules guide opaque and Escape-dismissible
235ce8f Fix admin progress and reliability pagination
8c048bd Fix Supabase assignment rebuild and pagination
f24f150 Add handoff documentation for continuing work in another tool
77f1cf8 Repair FK cascade behavior that predates this schema file
8d10190 Fix corrupted task distribution: require real email for annotator accounts
e3be23f Extend column-repair migration to every table, not just users
5033d28 Repair users table missing columns from partial schema application
b5ead59 Wire up Supabase backend, realtime progress, and deploy config
```

## Suggested first steps for the next agent

1. Read this file and `git log --oneline -10`.
2. Confirm `git status --short` before editing.
3. Read the relevant component and shared library before changing behavior.
4. Add a failing regression test before each bug fix.
5. Verify against real Supabase data when the change concerns counts, assignments, saves, RLS, or Realtime.
6. Never infer a runtime pass from rendering or static code alone.
