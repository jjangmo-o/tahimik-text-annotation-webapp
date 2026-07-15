import test from 'node:test';
import assert from 'node:assert/strict';
import { toTaskDatasetCounts } from '../src/lib/taskDatasetCounts.js';

test('counts reliability as a subset without subtracting it from normalization', () => {
  assert.deepEqual(toTaskDatasetCounts({ total: 15000, reliability: 3000 }), {
    normalization: 15000,
    reliability: 3000,
  });
});
