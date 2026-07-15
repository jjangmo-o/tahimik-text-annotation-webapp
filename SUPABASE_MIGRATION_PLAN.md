# Supabase migration and reliability scoring plan

## Goal
Preserve the current UI/UX while migrating the backend from Firebase to Supabase, integrating tahimikv2-style auth and assignment distribution, and adding Krippendorff's alpha computation for reliability analysis.

## Phase 1 â€” Foundation
- Add Supabase client setup and environment configuration.
- Replace Firebase auth flow with Supabase Auth while keeping the current login screen flow and styling.
- Create a Supabase-backed user profile model for admin/annotator roles.
- Add protected routes and role-based access control using Supabase auth session.

## Phase 2 â€” Data model migration
- Create Supabase tables for:
  - users
  - sentences
  - assignments
  - normalizations
  - labelings
  - events
- Keep the current UI components and form layouts intact.
- Mirror the current app concepts (assignments, annotations, reliability subset) in the new schema.

## Phase 3 â€” Admin endpoints and distribution logic
- Port tahimikv2-style endpoints for:
  - auth/login/session handling
  - assignment generation/distribution
  - import of sentences
  - export of annotations
- Replace current client-driven assignment logic with Supabase-backed assignment generation.
- Keep the current admin panel UI, but switch the data layer to Supabase.

## Phase 4 â€” Annotation workflow migration
- Update normalization and reliability tasks to read/write from Supabase instead of Firestore.
- Preserve the existing task flow, buttons, progress indicators, and styling.
- Ensure autosave and submission logic remain intact.

## Phase 5 â€” Reliability analysis
- Add a structured labeling schema for the reliability subset.
- Compute Krippendorff's alpha continuously during annotation, not only at the end.
- Compute alpha for each label dimension and for the overall reliability set.
- Expose results in the admin panel only.
- Use the following policy:
  - Reliability is computed on structured labels and normalization decisions.
  - Do not compute alpha directly from free-form normalized text.
  - The researcher will decide whether the current alpha is sufficient after all annotators finish the 5k dataset and the 3k reliability subset.
  - If alpha is below the target, the system should surface disagreement cases for review and rulebook revision.
- Add a disagreement report that shows sentences where all 3 annotators disagreed.

## UI/UX preservation plan
- Keep the existing component hierarchy and visual design.
- Reuse the current page structure, cards, forms, and buttons.
- Only swap the backend/API layer underneath the current interface.

## Changes to implement
1. Replace Firebase auth with Supabase Auth.
2. Add Supabase-backed CRUD for sentences, assignments, normalizations, and labelings.
3. Port tahimikv2 assignment distribution logic to Supabase functions or edge functions.
4. Replace Firestore import/export actions with Supabase-backed endpoints.
5. Add a reliability analysis module for Krippendorff's alpha.
6. Add admin views for calibration results and reliability reporting.
7. Keep the current UI/UX intact while changing the data layer.

## Open questions
- Do you want the migration to keep the current Firebase hosting setup for now, or move fully to Supabase hosting as well?
- Should the reliability alpha score be shown only in the admin panel, or also in the annotator dashboard?
- For the first release, should the alpha threshold trigger a warning banner only, or stop further annotation until review is completed?
