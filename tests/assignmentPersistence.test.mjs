import test from 'node:test';
import assert from 'node:assert/strict';
import { replaceAssignments } from '../src/lib/assignmentPersistence.js';

test('stops and reports the delete error before writing replacements', async () => {
  let writeAttempted = false;
  const client = {
    from() {
      return {
        delete() {
          return {
            not: async () => ({ data: null, error: { message: 'delete denied' } }),
          };
        },
        upsert() {
          writeAttempted = true;
          return Promise.resolve({ error: null });
        },
      };
    },
  };

  await assert.rejects(
    replaceAssignments(client, [{ sentence_id: 's1', user_id: 'u1', task: 'normalization' }]),
    /Delete existing assignments: delete denied/,
  );
  assert.equal(writeAttempted, false);
});

test('uses the assignment unique key for an idempotent replacement write', async () => {
  const calls = [];
  const query = {
    delete() {
      calls.push('delete');
      return {
        not: async (column, operator, value) => {
          calls.push({ operation: 'delete-filter', column, operator, value });
          return { data: [], error: null };
        },
      };
    },
    async upsert(rows, options) {
      calls.push({ operation: 'upsert', rows, options });
      return { data: rows, error: null };
    },
  };
  const client = { from: () => query };
  const assignments = [
    { sentence_id: 's1', user_id: 'u1', task: 'normalization', status: 'pending' },
  ];

  await replaceAssignments(client, assignments);

  assert.equal(calls[0], 'delete');
  assert.deepEqual(calls[1], {
    operation: 'delete-filter',
    column: 'task',
    operator: 'is',
    value: null,
  });
  assert.deepEqual(calls[2], {
    operation: 'upsert',
    rows: assignments,
    options: { onConflict: 'sentence_id,user_id,task' },
  });
});

test('writes large assignment plans in bounded batches', async () => {
  const batchSizes = [];
  const query = {
    delete: () => ({ not: async () => ({ error: null }) }),
    async upsert(rows) {
      batchSizes.push(rows.length);
      return { error: null };
    },
  };
  const assignments = Array.from({ length: 2501 }, (_, index) => ({
    sentence_id: `s${index}`,
    user_id: 'u1',
    task: 'normalization',
  }));

  await replaceAssignments({ from: () => query }, assignments, 1000);

  assert.deepEqual(batchSizes, [1000, 1000, 501]);
});
