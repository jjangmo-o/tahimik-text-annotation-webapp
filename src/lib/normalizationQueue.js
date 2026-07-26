function hasText(value) {
  return typeof value === "string" ? value.trim().length > 0 : Boolean(value);
}

function getBySentenceId(source = {}, sentenceId) {
  return source[sentenceId] ?? source[String(sentenceId)];
}

export function isNormalizationEntryAnswered(entry) {
  return hasText(entry?.normalized_text) || hasText(entry?.normalizedText);
}

export function getNormalizationText(sentenceId, draftValues = {}, annotations = {}) {
  const draftText = getBySentenceId(draftValues, sentenceId);
  const savedEntry = getBySentenceId(annotations, sentenceId);
  return draftText ?? savedEntry?.normalizedText ?? savedEntry?.normalized_text ?? "";
}

// Live list of not-yet-answered sentences (no saved text AND no non-empty
// draft). Feeds the Browse Unanswered picker/count and new snapshots; the
// visible list in unanswered mode is a frozen snapshot (see
// unansweredSnapshot.js), not this live list.
export function buildUnansweredNormalizationSentences({
  sentences = [],
  annotations = {},
  draftValues = {},
} = {}) {
  return sentences.filter((sentence) => {
    const entry = getBySentenceId(annotations, sentence.id);
    const draft = getBySentenceId(draftValues, sentence.id);
    return !isNormalizationEntryAnswered(entry) && !hasText(draft);
  });
}
export function getNextNormalizationIndex({
  visibleSentences = [],
  currentSentenceId = "",
  currentIndex = 0,
  direction = 1,
}) {
  if (visibleSentences.length === 0) return 0;

  const currentVisibleIndex = visibleSentences.findIndex(
    (sentence) => String(sentence.id) === String(currentSentenceId),
  );

  const targetIndex = currentVisibleIndex >= 0
    ? currentVisibleIndex + direction
    : direction > 0
      ? currentIndex
      : currentIndex + direction;

  return Math.max(0, Math.min(visibleSentences.length - 1, targetIndex));
}