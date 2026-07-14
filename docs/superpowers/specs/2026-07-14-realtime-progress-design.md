# Realtime Annotation Progress Design

## Goal

Keep the dataset model at exactly 15,000 normalization sentences and 3,000 reliability sentences, save each item before navigation completes, and update an open admin progress dashboard immediately through Supabase Realtime.

## Dataset and assignment model

- The raw import contains 15,000 valid sentences after rows with duplicate IDs and blank text are skipped.
- All 15,000 sentences remain eligible for normalization, including the 3,000 reliability sentences.
- Normalization assignments are three disjoint, deterministic slices of 5,000 sentences.
- The 3,000 rows marked `in_reliability = true` are additionally assigned to all three annotators for reliability labeling.
- A production import must not create separate reliability sentence records. `Reliability_Data.csv` updates the existing row identified by `Sentence_ID`.
- Local/demo imports remove the three built-in `demo-s*` sentences before real CSV rows are written so demo seeds cannot inflate imported dataset counts.

## Save and navigation behavior

### Normalization

- Previous and Next flush the current draft and await the Supabase upsert before changing the selected sentence.
- Navigation stops on save failure and leaves the current sentence visible with an error state.
- The existing debounced autosave and manual Save button remain available.

### Reliability

- Label toggles continue to save immediately.
- The task tracks the latest in-flight save promise.
- Previous and Next await the in-flight save before changing sentences.
- Navigation stops on save failure and leaves the current sentence visible with an error state.

Each successful upsert writes `submitted_at`, allowing progress to reflect every saved item rather than task completion.

## Admin dashboard realtime flow

- `ProgressTab` performs its existing initial query when mounted.
- It opens one Supabase channel and subscribes to `postgres_changes` for:
  - `normalizations`
  - `labelings`
  - `assignments`
  - `sentences`
  - `users`
- Any INSERT, UPDATE, or DELETE schedules a short debounced progress reload. Bursts therefore produce one query instead of a query per event.
- The channel is removed and pending debounce work is cancelled when the component unmounts.
- The manual Refresh button remains as an operational fallback.
- Realtime refresh failures show the existing dashboard error without destroying the last successfully loaded rows.

## Supabase configuration

`supabase_schema.sql` adds the five subscribed tables to the `supabase_realtime` publication idempotently. RLS remains authoritative: annotators can only write their own rows, while the admin can read all progress data.

## Testing

- Unit-test assignment planning with 15,000 sentences and three annotators: exactly 5,000 normalization assignments each.
- Unit-test 3,000 reliability rows: exactly 3,000 labeling assignments per annotator and no extra sentence records.
- Test that normalization navigation does not advance until save resolves and does not advance after rejection.
- Test that reliability navigation awaits its latest save.
- Test that realtime events are debounced and trigger progress reloads, and that cleanup removes the channel.
- Run the complete test suite, production build, and lint.
- Runtime verification uses two browser sessions: save one normalization and one reliability item as an annotator while the admin Progress tab is already open; both counters must update without pressing Refresh.

## Out of scope

- Removing the manual Refresh button.
- Replacing Supabase Realtime with polling.
- Changing the nine reliability labels or the CSV export format.
