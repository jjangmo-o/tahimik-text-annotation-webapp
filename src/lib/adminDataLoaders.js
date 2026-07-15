import { fetchAllRows } from './supabasePagination.js';

export async function loadProgressSourceData(client) {
  const [annotators, sentences, assignments, normalizations, labelings] = await Promise.all([
    fetchAllRows(client, 'users', 'id, name, email, photo_url, role, status, created_at', 'id'),
    fetchAllRows(client, 'sentences', 'id, in_reliability, noisy_text', 'id'),
    fetchAllRows(client, 'assignments', 'id, sentence_id, user_id, task', 'id'),
    fetchAllRows(client, 'normalizations', 'id, sentence_id, user_id, normalized_text, submitted_at', 'id'),
    fetchAllRows(client, 'labelings', 'id, sentence_id, user_id, labels, submitted_at', 'id'),
  ]);

  return { annotators, sentences, assignments, normalizations, labelings };
}

export async function loadReliabilitySourceData(client) {
  const [sentences, allLabelings, users] = await Promise.all([
    fetchAllRows(
      client,
      'sentences',
      'id, noisy_text, in_reliability, original_index',
      'original_index',
      1000,
      (query) => query.eq('in_reliability', true),
    ),
    fetchAllRows(client, 'labelings', 'id, sentence_id, user_id, labels, needs_review, submitted_at', 'id'),
    fetchAllRows(client, 'users', 'id, name, email, role, status', 'id'),
  ]);
  const reliabilityIds = new Set(sentences.map((sentence) => sentence.id));
  const labelings = allLabelings.filter((entry) => reliabilityIds.has(entry.sentence_id));

  return { sentences, labelings, users };
}

export function summarizeReliabilityCoverage(labelings = []) {
  const ratingsPerSentence = new Map();
  labelings.forEach((entry) => {
    ratingsPerSentence.set(
      entry.sentence_id,
      (ratingsPerSentence.get(entry.sentence_id) || 0) + 1,
    );
  });

  return {
    savedRatings: labelings.length,
    ratedSentences: ratingsPerSentence.size,
    comparableSentences: [...ratingsPerSentence.values()].filter((count) => count >= 2).length,
  };
}
