// Cross-device "resume where I left off": the last-viewed sentence id per
// user per task lives in Supabase (user_progress), with the pre-existing
// localStorage keys kept as an offline fallback. Every function here
// swallows backend errors so the app keeps working (on localStorage alone)
// until the user_progress table has been created in production.

export function resolveInitialSentenceIndex({
  sentences = [],
  remoteSentenceId = '',
  localSentenceId = '',
  localIndex = 0,
} = {}) {
  const findById = (id) => {
    if (id === null || id === undefined || id === '') return -1;
    return sentences.findIndex((sentence) => String(sentence.id) === String(id));
  };

  const remoteIndex = findById(remoteSentenceId);
  if (remoteIndex >= 0) return remoteIndex;

  const localIdIndex = findById(localSentenceId);
  if (localIdIndex >= 0) return localIdIndex;

  const numeric = Number(localIndex);
  if (!Number.isFinite(numeric)) return 0;
  return Math.max(0, Math.min(Math.max(sentences.length - 1, 0), Math.trunc(numeric)));
}

export async function loadTaskProgress(supabaseClient, userId, task) {
  if (!userId || !task) return null;
  try {
    const { data, error } = await supabaseClient
      .from('user_progress')
      .select('last_sentence_id')
      .eq('user_id', userId)
      .eq('task', task)
      .maybeSingle();
    if (error) return null;
    return data?.last_sentence_id ?? null;
  } catch {
    return null;
  }
}

export async function saveTaskProgress(supabaseClient, userId, task, sentenceId) {
  if (!userId || !task || !sentenceId) return { ok: false };
  try {
    const { error } = await supabaseClient
      .from('user_progress')
      .upsert(
        {
          user_id: userId,
          task,
          last_sentence_id: String(sentenceId),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,task' },
      );
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}
