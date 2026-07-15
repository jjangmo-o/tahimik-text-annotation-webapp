const DEMO_SENTENCE_IDS = new Set(['demo-s1', 'demo-s2', 'demo-s3']);

export function getDemoSeedIds(rows = []) {
  return rows
    .map((row) => row?.id)
    .filter((id) => DEMO_SENTENCE_IDS.has(id));
}

export function shouldRemoveDemoSeeds(rows = [], isSupabaseConfigured = false) {
  return !isSupabaseConfigured && rows.some((row) => row?.id && !DEMO_SENTENCE_IDS.has(row.id));
}

export const demoSentenceIds = [...DEMO_SENTENCE_IDS];
