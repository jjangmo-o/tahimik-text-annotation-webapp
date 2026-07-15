# Supabase migration and reliability tracking changes

## Implemented
- Added Supabase client initialization in src/lib/supabase.js.
- Replaced Firebase-based login with Supabase OAuth sign-in.
- Switched the app shell to use Supabase sign-out.
- Added a new auth hook that reads the Supabase session and builds a user profile.
- Added a new admin reliability tab for alpha tracking and disagreement reporting.
- Added a Krippendorff alpha utility for structured label agreement.
- Recorded the migration plan in SUPABASE_MIGRATION_PLAN.md.

## Notes
- The app now uses Supabase auth primitives, but the rest of the annotation workflow still needs a Supabase-backed schema and data layer to fully replace Firestore.
- To make the app fully functional in Supabase, create the following tables in your Supabase project:
  - users
  - sentences
  - assignments
  - normalizations
  - labelings
  - events
- Configure the following environment variables:
  - VITE_SUPABASE_URL
  - VITE_SUPABASE_ANON_KEY

## Verification
- Verified with: npm run build
- Result: build completed successfully.
