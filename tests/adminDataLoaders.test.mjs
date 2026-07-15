import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadProgressSourceData,
  loadReliabilitySourceData,
  summarizeReliabilityCoverage,
} from '../src/lib/adminDataLoaders.js';

function createClient(tables) {
  return {
    from(table) {
      let rows = tables[table] || [];
      const query = {
        select() { return this; },
        order(column) {
          rows = [...rows].sort((a, b) => String(a[column] ?? '').localeCompare(String(b[column] ?? '')));
          return this;
        },
        eq(column, value) {
          rows = rows.filter((row) => row[column] === value);
          return this;
        },
        async range(from, to) {
          return { data: rows.slice(from, to + 1), error: null };
        },
      };
      return query;
    },
  };
}

test('progress loader includes rows beyond Supabase first page', async () => {
  const assignments = Array.from({ length: 2401 }, (_, index) => ({ id: `a${index}`, task: 'normalization' }));
  const normalizations = Array.from({ length: 1201 }, (_, index) => ({ id: `n${index}` }));
  const client = createClient({ users: [{ id: 'u1' }], sentences: [], assignments, normalizations, labelings: [] });

  const result = await loadProgressSourceData(client);

  assert.equal(result.assignments.length, 2401);
  assert.equal(result.normalizations.length, 1201);
});

test('distinguishes saved reliability ratings from comparable sentences', () => {
  const coverage = summarizeReliabilityCoverage([
    { sentence_id: 's1' },
    { sentence_id: 's2' },
    { sentence_id: 's3' },
  ]);

  assert.deepEqual(coverage, { savedRatings: 3, ratedSentences: 3, comparableSentences: 0 });
});

test('reliability loader retains ratings outside the first sentence page', async () => {
  const sentences = Array.from({ length: 1501 }, (_, index) => ({ id: `s${String(index).padStart(4, '0')}`, in_reliability: true }));
  const labelings = [{ id: 'l1', sentence_id: 's1500', user_id: 'u1', labels: { ABBR: 1 } }];
  const client = createClient({ sentences, labelings, users: [{ id: 'u1' }] });

  const result = await loadReliabilitySourceData(client);

  assert.equal(result.sentences.length, 1501);
  assert.deepEqual(result.labelings, labelings);
});
