import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAssignmentPlan } from '../src/lib/assignmentPlan.js';

function makeSentences() {
  return Array.from({ length: 15000 }, (_, index) => ({
    id: `RAW-${String(index + 1).padStart(5, '0')}`,
    original_index: index,
    in_reliability: index < 3000,
  }));
}

const annotators = [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }];

test('splits 15000 normalization rows into three disjoint 5000-row queues', () => {
  const plan = buildAssignmentPlan(makeSentences(), annotators);
  const normalization = plan.assignments.filter((row) => row.task === 'normalization');

  assert.equal(normalization.length, 15000);
  for (const annotator of annotators) {
    assert.equal(normalization.filter((row) => row.user_id === annotator.id).length, 5000);
  }
  assert.equal(new Set(normalization.map((row) => row.sentence_id)).size, 15000);
  assert.equal(plan.normalizationAssignments, 15000);
});

test('assigns every reliability row to all three annotators', () => {
  const plan = buildAssignmentPlan(makeSentences(), annotators);
  const reliability = plan.assignments.filter((row) => row.task === 'labeling');

  assert.equal(reliability.length, 9000);
  for (const annotator of annotators) {
    assert.equal(reliability.filter((row) => row.user_id === annotator.id).length, 3000);
  }
  assert.equal(plan.reliabilityAssignments, 9000);
});
