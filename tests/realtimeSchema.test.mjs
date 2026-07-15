import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('publishes every progress table to Supabase Realtime idempotently', async () => {
  const sql = await readFile(new URL('../supabase_schema.sql', import.meta.url), 'utf8');
  const tables = ['normalizations', 'labelings', 'assignments', 'sentences', 'users'];

  assert.match(sql, /pg_publication_tables/i);
  for (const table of tables) {
    assert.match(
      sql,
      new RegExp(`alter\\s+publication\\s+supabase_realtime\\s+add\\s+table\\s+public\\.${table}`, 'i'),
    );
  }
});
