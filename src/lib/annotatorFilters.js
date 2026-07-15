// A `users` row only gets a real email from the app's own login flow
// (loadProfile in useAuth.js always sets it on every insert/update). A row
// without one was never created by a real sign-in — it's an orphaned or
// manually-inserted placeholder — and must never be treated as a real
// annotator: not for work distribution, not for counting expected
// assignments, not for admin dataset columns. This one predicate is shared
// by every place that used to duplicate this logic, so the check can't
// drift out of sync between copies again.
export function isAssignmentAnnotator(user) {
  if (!user?.id || user.role === 'admin') return false;
  if (user.status && user.status !== 'active') return false;
  if (!user.email) return false;
  const marker = [user.name, user.email].filter(Boolean).join(' ').toLowerCase();
  return user.role === 'annotator' || user.role === 'authenticated' || marker.includes('annotator');
}
