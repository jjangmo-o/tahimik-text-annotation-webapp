# TAHIMIK Annotation Platform — Handoff

Written 2026-07-15 for continuing this work in a different tool (Codex). Read this
before touching anything — several fixes were deployed to production data, and
one thing is still **PENDING confirmation from the user** (see top of To-Do).

## What this project is

A 3-annotator + 1-admin web app for two linked tasks over a Filipino social-media
text dataset:
- **Normalization** — annotators clean up noisy text (typos, elongation, slang → standard form).
- **Reliability labeling** — annotators tag noise categories (9 labels) on a subset
  of the same sentences, for inter-annotator agreement (Krippendorff's α).

Stack: React 19 + Vite 8 (plain JS/JSX, one `.ts` file), Supabase (Postgres + Auth +
Realtime) as backend, deployed on Vercel.

## Where things live

| What | Where |
|---|---|
| Code (deploy source) | `github.com/Kamigumi/tahimik-annotator`, branch `main` — **this is the repo Vercel imports from**. The user does not own the original `jjangmo-o/tahimik-text-annotation-webapp` repo this was cloned from originally, so all work moved to their own repo. |
| Live site | `https://tahimik-annotator.vercel.app/` |
| Supabase project | `ivugeauyzgtyusxvpweh` (`https://ivugeauyzgtyusxvpweh.supabase.co`) |
| Local project dir | `tahimik-text-annotation-webapp/` (this file's directory) |
| Local git remotes | `origin` = the repo the user doesn't own (do not push there); `myrepo` = `Kamigumi/tahimik-annotator` (push here) |

## Accounts

Login is email+password against Supabase Auth. The app **auto-creates** each
account (with the correct role) on its first sign-in — nothing to provision
manually, as long as Supabase's "Confirm email" setting is OFF (it was turned
off; if login ever starts failing, check that setting first).

Four accounts: admin, annotator1, annotator2, annotator3, all `@...tahimik.com`.
Credentials are **not repeated here** — they're defined in
`src/lib/supabase.js` (`KNOWN_TEST_ACCOUNTS`), which is already committed to
this repo. Ask the user directly for the passwords rather than duplicating
them into another file. `@tahimik.com` (not `.local`) because Supabase's
signup validator rejects `.local` addresses; no email is ever sent to these —
they're login IDs only.

Env vars (`.env.local`, not committed — also set in Vercel's project settings):
```
VITE_SUPABASE_URL=https://ivugeauyzgtyusxvpweh.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key, ask the user — never the service_role key>
```
Without these set, the app runs in **local/demo mode** (data in `localStorage`
only, fake Supabase client in `src/lib/supabase.js`) — useful for offline demos,
useless for real multi-annotator work.

**Local dev gotcha:** `vite.config.js` pins `root`/`envDir` to the project
directory so `.env.local` loads regardless of launch cwd — this was fixed
because running `npm run dev` via `npm --prefix <dir>` from one level up
silently dropped into demo mode. Always `cd` into the project dir first, or
rely on the pinned config.

## The core data model (the thing most likely to get re-broken)

- `sentences` table: **15,000 rows total.** 3,000 of those *same* rows are also
  flagged `in_reliability = true`. Reliability is a **subset of normalization**,
  not a separate pool — this was explicitly confirmed with the user twice.
- **Normalization**: every one of the 15,000 sentences is assigned to exactly
  one of the 3 annotators (5,000 each, disjoint, ordered by `original_index`).
- **Reliability**: the 3,000 `in_reliability = true` sentences are each
  assigned to **all 3** annotators (so the same 3,000 get labeled 3× for
  agreement scoring).
- Reliability labels: **9 categories** (ABBR, ELONG, CAPS, PUNC, ORTHO, EMOJI,
  CS, MORPH, SLANG) — the user explicitly confirmed this is correct, *not* the
  larger 14-label set that was in an earlier spec draft. Krippendorff's α in
  the admin "Reliability (α)" tab is computed over these same 9.
- Import: two separate CSVs (`Raw_ID, Raw_Noisy_Sentence` for normalization;
  `Reliability_ID, Sentence_ID, Raw_Noisy_Sentence` for reliability). The
  reliability CSV's `Sentence_ID` column points back into the normalization
  CSV's `Raw_ID` — importing it flips `in_reliability = true` on the
  **existing** row rather than creating a new one. This is implemented in
  `importSentenceRows()` in `src/lib/supabaseData.js`.
- `NORMALIZE_GUIDE` rules count is **17**, not 16 — confirmed correct by the
  user despite an earlier spec saying 16. No NEEDS_REVIEW toggle or Notes
  field exists in the UI — confirmed intentional (backend columns exist but
  stay unused).

## Everything done so far, in order

### 1. Full feature audit (static + live, local/demo mode)
Read every component, ran build/lint, drove the app in a browser as each role.
Produced a scored report (pass/partial/fail/missing) against a large feature
spec. Key findings the user then triaged one by one (see next section).

### 2. Fixes approved from that audit (all shipped, commit `b5ead59` onward)
- Import recognizes `Sentence_ID` and preserves provided IDs (previously
  ignored the exact column name the spec asked for and generated random IDs).
- Normalization `<textarea>` gets `autoCorrect/autoCapitalize/autoComplete="off"`,
  `spellCheck={false}`.
- Krippendorff α narrowed to the 9 real labels (was 11, included 2 the UI
  can't even set).
- Reliability made a subset of normalization (see data model above) —
  previously the two were disjoint pools.
- Fixed mojibake (corrupted emoji) in the normalization rules overlay.
- Added RLS DELETE policies for `normalizations`/`labelings`/`events` (only
  select/insert/update existed; admin's "Delete All Data" would have failed
  against real RLS).
- Normalization CSV export gained the original noisy-text column.
- Fixed the "Reliability (α)" tab's heading literally rendering `α` as
  text instead of the α glyph (JSX text nodes don't interpret `\u` escapes).

**Explicitly confirmed as correct, NOT bugs** (don't "fix" these again):
9 reliability labels (not 14), 17 normalization rules (not 16), no
NEEDS_REVIEW/Notes UI, no tab/window-switch detection (doesn't exist, and
that's fine).

### 3. Realtime progress + assignment-count plan (commit `b5ead59`)
A separate plan (`docs/superpowers/plans/2026-07-14-realtime-progress.md`) had
already been implemented in the working tree (by an earlier session/tool) when
this session picked it up — this session verified it, ran its test suite, and
committed/deployed it. What it does:
- `src/lib/assignmentPlan.js` — pure function building the exact 5,000+3,000
  per-annotator split described above. Tested in `tests/assignmentPlan.test.mjs`.
- `src/lib/importPlanning.js` — removes the 3 built-in demo seed sentences
  (`demo-s1/2/3`) automatically the first time a real CSV is imported in local
  fallback mode, so they don't linger in a real dataset.
- `src/lib/saveBeforeNavigation.js` — Normalization/Reliability screens now
  await the save before advancing on Next/Previous, so clicking through fast
  can't silently skip an unsaved answer.
- `src/lib/progressRealtime.js` — admin Progress tab subscribes to Supabase
  Realtime on `normalizations/labelings/assignments/sentences/users` and
  debounce-reloads on any change, instead of requiring a manual Refresh.
  **This is unit-tested and code-verified but not live-verified** (never
  confirmed two simultaneous browser sessions actually push without a
  manual reload) — worth doing once there's a live multi-user session to test with.
- `supabase_schema.sql` publishes those 5 tables to `supabase_realtime`.

### 4. Deployment (commits through `b5ead59`)
- `vercel.json`, `.vercelignore`, `.env.example`, `vite.config.js` env pinning.
- Pushed to `Kamigumi/tahimik-annotator` (the user's own repo, not the
  original) because the user doesn't own the original repo and Vercel needs
  push access. Imported into Vercel, env vars set, live and confirmed working
  (admin login succeeded against real Supabase on first try).

### 5. Production bugs found via `/systematic-debugging`, after data started flowing (commits `5033d28` → `77f1cf8`)
These all trace back to one root cause: **the live Supabase database predates
the current `supabase_schema.sql`**, so `create table if not exists` (which
never retroactively fixes an existing table) left it missing things the file
declares. Found and fixed three layers of this:

1. **Missing columns**: `users.email` didn't exist on the live table →
   profile saves silently failed. Then `sentences.original_index` didn't
   exist → CSV import failed outright with "Could not find the
   'original_index' column." Fixed comprehensively: `supabase_schema.sql` now
   has `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` guards for **every column
   of every table**, not just the two that had already been hit, plus a
   `NOTIFY pgrst, 'reload schema'` to force PostgREST to pick it up
   immediately. (commits `5033d28`, `e3be23f`)

2. **Orphaned `users` rows corrupting distribution**: 4 rows existed with
   `role` set (1 admin, 3 annotator) but `email: null`, all inserted by
   something other than a real login (same creation microsecond — a bulk
   insert, not 4 separate signups). The annotator-selection logic only
   checked `role`/`status`, so these phantom rows were being treated as real
   distribution targets, corrupting the 5,000/3,000 split. Fixed by
   requiring a real `email` (only ever set by an actual login) before a row
   counts as a real annotator — consolidated three separately-duplicated
   copies of this check into one shared, tested function,
   `src/lib/annotatorFilters.js`. (commit `8d10190`)

3. **`createAssignments()` race condition**: it does a non-atomic
   `DELETE all → INSERT all` against `assignments`, triggered from 3
   uncoordinated places (after each CSV import, and every Dataset-tab load).
   Concurrent triggers raced and threw `duplicate key value violates unique
   constraint "assignments_..._key"`. Fixed with an in-flight-promise guard
   so concurrent callers share one run instead of racing. Also fixed:
   `AssignTab.jsx`'s `loadDataset()` was letting that error abort the whole
   function before it ever ran the actual sentence-listing query — so the
   Dataset tab showed 0 rows even though the 15,000/3,000 sentences were
   completely fine the whole time. The error was also rendered in the green
   "success" box by mistake (a shared `message` state with no error/success
   distinction). Both fixed. (commit `8d10190`)

4. **FK cascade behavior also predated the schema file**: same root cause,
   one layer deeper. `assignments_user_id_fkey` blocked deleting a `users`
   row that still had assignment rows pointing at it (`ON DELETE NO ACTION`
   instead of the `CASCADE` the schema file declares — Postgres has no
   "alter constraint" to change just the delete action). Fixed by dropping
   and recreating all 8 foreign keys across the 4 tables by their default
   auto-generated names, so live behavior always matches what's declared.
   (commit `77f1cf8`)

## To-Do — do this first

**PENDING, not yet confirmed done by the user as of this writing.** Two SQL
blocks need to run in the Supabase SQL Editor, in this order:

1. Re-run the **entire** `supabase_schema.sql` (idempotent, safe to run
   anytime) — picks up the FK cascade fix from item 4 above.
2. Then run this cleanup (assignments table only had ~1,000 stale/corrupted
   rows at the time this was written — safe to wipe, it's fully regenerable,
   no real annotator answers live there; `normalizations`/`labelings` are
   untouched):
   ```sql
   delete from public.assignments;

   delete from public.users
   where email is null
     and id in (
       '18db9a7f-13f2-48de-a056-088bb3244bb3',
       '599d80b7-b130-4083-aab6-75c9bb721e4b',
       '11989632-0d95-4d6f-88ad-587080b651a3',
       'ece6c67a-2c17-4858-ab5a-f6248e77617b'
     );
   ```

**After that**, trigger a fresh distribution (load the admin Dataset tab, or
re-run an import — `ensureAssignments()` will notice the mismatch and rebuild)
and verify: **24,000 total assignment rows** = 15,000 normalization (5,000 per
annotator, disjoint) + 9,000 labeling (3,000 reliability sentences × 3
annotators). All 4 real accounts already exist (confirmed via the Supabase
table editor) — admin, annotator1, annotator2, annotator3, all with real
`@tahimik.com` emails.

## Known-safe-as-is (verified, don't second-guess these)

- Local/demo fallback mode (no Supabase configured) works standalone —
  useful for quick demos without touching production data.
- Import CSVs (comma-delimited only in the UI, though the underlying function
  takes a `delimiter` option) skip blank rows and report which were skipped.
- Export tools: normalization CSV is `annotator_id/email/name, sentence_id,
  noisy_text, normalized_text, status, saved_at`; reliability CSV is
  long-format (one row per annotator-per-sentence, 9 label columns) — the
  user explicitly chose to keep this long format rather than a wide/pivoted
  one.
- Krippendorff's α formula (`src/lib/krippendorff.ts`) was verified by
  extracting it and running it in Node against a known test vector
  (D=9,E=3,F=6,G=4 → α≈0.111) and the "all-zero → undefined, not α=1" edge
  case — both correct.
- `src/lib/krippendorffAlpha.js` is dead code (a different, wrong formula,
  never imported anywhere) — safe to delete if doing cleanup, not urgent.
- Node test suite: `node --test tests/*.test.mjs` — 17 tests, all passing as
  of the last commit. Run this after any change to `src/lib/*`.

## Reference: full commit list on `myrepo/main`

```
77f1cf8 Repair FK cascade behavior that predates this schema file
8d10190 Fix corrupted task distribution: require real email for annotator accounts
e3be23f Extend column-repair migration to every table, not just users
5033d28 Repair users table missing columns from partial schema application
b5ead59 Wire up Supabase backend, realtime progress, and deploy config
21fd82d docs: plan realtime annotation progress
70f4a1e docs: define realtime progress behavior
3a28716 initial commit
```
