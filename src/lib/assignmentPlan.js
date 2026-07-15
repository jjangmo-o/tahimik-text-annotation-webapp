export function buildAssignmentPlan(sentences = [], annotators = []) {
  if (annotators.length === 0) {
    return {
      assignments: [],
      normalizationAssignments: 0,
      reliabilityAssignments: 0,
    };
  }

  const ordered = [...sentences].sort((left, right) => {
    const indexDifference = (left.original_index ?? 0) - (right.original_index ?? 0);
    return indexDifference || String(left.id).localeCompare(String(right.id));
  });
  const assignments = [];
  let cursor = 0;
  const base = Math.floor(ordered.length / annotators.length);
  const remainder = ordered.length % annotators.length;

  annotators.forEach((annotator, index) => {
    const count = base + (index < remainder ? 1 : 0);
    ordered.slice(cursor, cursor + count).forEach((sentence) => {
      assignments.push({
        sentence_id: sentence.id,
        user_id: annotator.id,
        task: 'normalization',
        status: 'pending',
      });
    });
    cursor += count;
  });

  const reliabilitySentences = ordered.filter((sentence) => sentence.in_reliability);
  reliabilitySentences.forEach((sentence) => {
    annotators.forEach((annotator) => {
      assignments.push({
        sentence_id: sentence.id,
        user_id: annotator.id,
        task: 'labeling',
        status: 'pending',
      });
    });
  });

  return {
    assignments,
    normalizationAssignments: ordered.length,
    reliabilityAssignments: reliabilitySentences.length * annotators.length,
  };
}
