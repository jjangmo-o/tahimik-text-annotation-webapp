import test from 'node:test';
import assert from 'node:assert/strict';
import { isAssignmentAnnotator } from '../src/lib/annotatorFilters.js';

test('accepts a real annotator profile created by an actual login', () => {
  assert.equal(
    isAssignmentAnnotator({ id: 'u1', email: 'annotator1@tahimik.com', role: 'annotator', status: 'active' }),
    true,
  );
});

test('rejects an admin-role row', () => {
  assert.equal(
    isAssignmentAnnotator({ id: 'u1', email: 'admin@tahimik.com', role: 'admin', status: 'active' }),
    false,
  );
});

test('rejects an inactive row', () => {
  assert.equal(
    isAssignmentAnnotator({ id: 'u1', email: 'x@tahimik.com', role: 'annotator', status: 'disabled' }),
    false,
  );
});

// Regression: production had 4 rows (admin + 3 "annotator" role) inserted by
// something other than a real login, all missing email. Because the old
// filter didn't check for email, they were treated as real distribution
// targets and silently absorbed sentence assignments that no real annotator
// account could ever see.
test('rejects a role=annotator row with no email (orphaned/manually-inserted placeholder)', () => {
  assert.equal(
    isAssignmentAnnotator({ id: 'ghost-uuid', email: null, role: 'annotator', status: 'active' }),
    false,
  );
});

test('rejects a row missing id', () => {
  assert.equal(isAssignmentAnnotator({ email: 'x@tahimik.com', role: 'annotator' }), false);
});
