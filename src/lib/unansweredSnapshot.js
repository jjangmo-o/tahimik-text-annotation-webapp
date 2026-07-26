// "Unanswered only" mode freezes its list when the filter is switched on.
// Answering a sentence must NOT remove it from the visible list mid-session
// (that caused an unwanted auto-advance and made Previous unable to reach
// it). The set is rebuilt only when the filter is toggled on again.
export function buildUnansweredIdSnapshot(sentences = [], isAnswered = () => false) {
  const ids = new Set();
  sentences.forEach((sentence) => {
    if (!isAnswered(sentence.id)) ids.add(String(sentence.id));
  });
  return ids;
}

export function filterBySnapshot(sentences = [], snapshotIds = null) {
  if (!snapshotIds) return sentences;
  return sentences.filter((sentence) => snapshotIds.has(String(sentence.id)));
}
