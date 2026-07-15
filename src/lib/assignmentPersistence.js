function throwIfError(response, action) {
  if (response?.error) {
    throw new Error(`${action}: ${response.error.message}`);
  }
}

export async function replaceAssignments(client, assignments = [], batchSize = 1000) {
  const deleteResponse = await client
    .from('assignments')
    .delete()
    .not('task', 'is', null);
  throwIfError(deleteResponse, 'Delete existing assignments');

  if (assignments.length === 0) return;

  for (let start = 0; start < assignments.length; start += batchSize) {
    const batch = assignments.slice(start, start + batchSize);
    const upsertResponse = await client
      .from('assignments')
      .upsert(batch, { onConflict: 'sentence_id,user_id,task' });
    throwIfError(upsertResponse, `Save assignments ${start + 1}-${start + batch.length}`);
  }
}
