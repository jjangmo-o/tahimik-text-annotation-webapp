import test from 'node:test';
import assert from 'node:assert/strict';
import { getDemoSeedIds, shouldRemoveDemoSeeds } from '../src/lib/importPlanning.js';

test('identifies only built-in demo sentence IDs', () => {
  assert.deepEqual(
    getDemoSeedIds([{ id: 'demo-s1' }, { id: 'RAW-00001' }, { id: 'demo-s3' }]),
    ['demo-s1', 'demo-s3'],
  );
});

test('removes demo seeds only when real rows are imported in fallback mode', () => {
  assert.equal(shouldRemoveDemoSeeds([{ id: 'RAW-00001' }], false), true);
  assert.equal(shouldRemoveDemoSeeds([{ id: 'demo-s1' }], false), false);
  assert.equal(shouldRemoveDemoSeeds([{ id: 'RAW-00001' }], true), false);
});
