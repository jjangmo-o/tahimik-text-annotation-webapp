import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchAllRows, fetchRowsByIds } from '../src/lib/supabasePagination.js';

test('loads every Supabase page until the final short page', async () => {
  const ranges = [];
  const filters = [];
  const rows = Array.from({ length: 2501 }, (_, index) => ({ id: `s${index}` }));
  const client = {
    from(table) {
      assert.equal(table, 'sentences');
      return {
        select(columns) {
          assert.equal(columns, 'id');
          const query = {
            order(column, options) {
              assert.equal(column, 'original_index');
              assert.deepEqual(options, { ascending: true });
              return this;
            },
            eq(column, value) {
              filters.push([column, value]);
              return this;
            },
            async range(from, to) {
              ranges.push([from, to]);
              return { data: rows.slice(from, to + 1), error: null };
            },
          };
          return query;
        },
      };
    },
  };

  const result = await fetchAllRows(
    client,
    'sentences',
    'id',
    'original_index',
    1000,
    (query) => query.eq('in_reliability', true),
  );

  assert.equal(result.length, 2501);
  assert.deepEqual(ranges, [[0, 999], [1000, 1999], [2000, 2999]]);
  assert.deepEqual(filters, [
    ['in_reliability', true],
    ['in_reliability', true],
    ['in_reliability', true],
  ]);
});

test('loads large ID sets in bounded requests', async () => {
  const batches = [];
  const client = {
    from: () => ({
      select: () => ({
        async in(column, ids) {
          assert.equal(column, 'id');
          batches.push(ids);
          return { data: ids.map((id) => ({ id })), error: null };
        },
      }),
    }),
  };
  const ids = Array.from({ length: 1201 }, (_, index) => `s${index}`);

  const rows = await fetchRowsByIds(client, 'sentences', '*', 'id', ids, 500);

  assert.equal(rows.length, 1201);
  assert.deepEqual(batches.map((batch) => batch.length), [500, 500, 201]);
});
