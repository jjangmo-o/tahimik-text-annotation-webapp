import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('declares the assignment conflict key used by replacement upserts', async () => {
  const sql = await readFile(new URL('../supabase_schema.sql', import.meta.url), 'utf8');

  assert.match(
    sql,
    /create\s+unique\s+index\s+if\s+not\s+exists\s+assignments_sentence_id_user_id_task_key\s+on\s+public\.assignments\s*\(\s*sentence_id\s*,\s*user_id\s*,\s*task\s*\)/i,
  );
});
