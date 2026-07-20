import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveInitialSentenceIndex,
  loadTaskProgress,
  saveTaskProgress,
} from '../src/lib/progressPersistence.js';

const sentences = [
  { id: 'RAW-00001' },
  { id: 'RAW-00002' },
  { id: 'RAW-00003' },
];

test('remote sentence id wins over local id and index', () => {
  const index = resolveInitialSentenceIndex({
    sentences,
    remoteSentenceId: 'RAW-00003',
    localSentenceId: 'RAW-00001',
    localIndex: 0,
  });
  assert.equal(index, 2);
});

test('falls back to local sentence id when remote id is missing or unknown', () => {
  assert.equal(
    resolveInitialSentenceIndex({
      sentences,
      remoteSentenceId: 'RAW-99999',
      localSentenceId: 'RAW-00002',
      localIndex: 0,
    }),
    1,
  );
  assert.equal(
    resolveInitialSentenceIndex({
      sentences,
      remoteSentenceId: null,
      localSentenceId: 'RAW-00002',
      localIndex: 0,
    }),
    1,
  );
});

test('falls back to a clamped numeric index, then 0', () => {
  assert.equal(
    resolveInitialSentenceIndex({ sentences, localIndex: 99 }),
    2,
  );
  assert.equal(
    resolveInitialSentenceIndex({ sentences, localIndex: -5 }),
    0,
  );
  assert.equal(
    resolveInitialSentenceIndex({ sentences, localIndex: Number.NaN }),
    0,
  );
  assert.equal(resolveInitialSentenceIndex({}), 0);
});

function makeFakeSupabase({ selectResult, upsertResult } = {}) {
  const calls = { upserts: [], tables: [] };
  const client = {
    from(table) {
      calls.tables.push(table);
      const builder = {
        select() { return builder; },
        eq() { return builder; },
        maybeSingle: async () => selectResult ?? { data: null, error: null },
        upsert: async (payload, options) => {
          calls.upserts.push({ payload, options });
          return upsertResult ?? { error: null };
        },
      };
      return builder;
    },
  };
  return { client, calls };
}

test('loadTaskProgress returns the stored sentence id', async () => {
  const { client } = makeFakeSupabase({
    selectResult: { data: { last_sentence_id: 'RAW-00042' }, error: null },
  });
  assert.equal(await loadTaskProgress(client, 'user-1', 'normalization'), 'RAW-00042');
});

test('loadTaskProgress returns null on error, missing row, or missing user', async () => {
  const errored = makeFakeSupabase({
    selectResult: { data: null, error: { message: 'relation "user_progress" does not exist' } },
  });
  assert.equal(await loadTaskProgress(errored.client, 'user-1', 'normalization'), null);

  const empty = makeFakeSupabase();
  assert.equal(await loadTaskProgress(empty.client, 'user-1', 'reliability'), null);
  assert.equal(await loadTaskProgress(empty.client, '', 'reliability'), null);
});

test('saveTaskProgress upserts on (user_id, task) and reports ok', async () => {
  const { client, calls } = makeFakeSupabase();
  const result = await saveTaskProgress(client, 'user-1', 'reliability', 'RAW-00007');
  assert.equal(result.ok, true);
  assert.equal(calls.tables[0], 'user_progress');
  assert.equal(calls.upserts.length, 1);
  assert.equal(calls.upserts[0].payload.user_id, 'user-1');
  assert.equal(calls.upserts[0].payload.task, 'reliability');
  assert.equal(calls.upserts[0].payload.last_sentence_id, 'RAW-00007');
  assert.equal(calls.upserts[0].options.onConflict, 'user_id,task');
});

test('saveTaskProgress never throws: missing args and upsert errors return ok:false', async () => {
  const { client } = makeFakeSupabase({ upsertResult: { error: { message: 'nope' } } });
  assert.deepEqual(await saveTaskProgress(client, 'user-1', 'normalization', 'RAW-1'), { ok: false });
  assert.deepEqual(await saveTaskProgress(client, '', 'normalization', 'RAW-1'), { ok: false });
  assert.deepEqual(await saveTaskProgress(client, 'user-1', 'normalization', ''), { ok: false });
});
