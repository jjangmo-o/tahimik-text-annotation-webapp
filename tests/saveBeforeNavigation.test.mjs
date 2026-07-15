import test from 'node:test';
import assert from 'node:assert/strict';
import { saveBeforeNavigation } from '../src/lib/saveBeforeNavigation.js';

test('waits for save success before navigating', async () => {
  const calls = [];
  const result = await saveBeforeNavigation(
    async () => {
      calls.push('save');
      return { sentence_id: 's1' };
    },
    () => calls.push('navigate'),
  );

  assert.deepEqual(calls, ['save', 'navigate']);
  assert.equal(result.moved, true);
});

test('does not navigate when save returns no saved entry', async () => {
  let navigated = false;
  const result = await saveBeforeNavigation(
    async () => null,
    () => {
      navigated = true;
    },
  );

  assert.equal(result.moved, false);
  assert.equal(navigated, false);
});

test('does not navigate when save rejects', async () => {
  let navigated = false;

  await assert.rejects(
    saveBeforeNavigation(
      async () => {
        throw new Error('save failed');
      },
      () => {
        navigated = true;
      },
    ),
    /save failed/,
  );
  assert.equal(navigated, false);
});
