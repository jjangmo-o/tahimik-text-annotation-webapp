function hasText(value) {
  return typeof value === "string" ? value.trim().length > 0 : Boolean(value);
}

function getBySentenceId(source = {}, sentenceId) {
  return source[sentenceId] ?? source[String(sentenceId)];
}

function hasAnsweredInSession(answeredInSessionIds, sentenceId) {
  return answeredInSessionIds?.has?.(sentenceId) || answeredInSessionIds?.has?.(String(sentenceId));
}

export function isNormalizationEntryAnswered(entry) {
  return hasText(entry?.normalized_text) || hasText(entry?.normalizedText);
}

export function getNormalizationText(sentenceId, draftValues = {}, annotations = {}) {
  const draftText = getBySentenceId(draftValues, sentenceId);
  const savedEntry = getBySentenceId(annotations, sentenceId);
  return draftText ?? savedEntry?.normalizedText ?? savedEntry?.normalized_text ?? "";
}

export function buildNormalizationVisibleSentences({
  sentences = [],
  annotations = {},
  draftValues = {},
  showUnansweredOnly = false,
  pinnedSentenceId = "",
  answeredInSessionIds = new Set(),
}) {
  if (!showUnansweredOnly) return sentences;
  return sentences.filter((sentence) => {
    const isPinned = String(sentence.id) === String(pinnedSentenceId);
    const isAnswered =
      isNormalizationEntryAnswered(getBySentenceId(annotations, sentence.id)) ||
      hasText(getBySentenceId(draftValues, sentence.id)) ||
      hasAnsweredInSession(answeredInSessionIds, sentence.id);
    return !isAnswered || isPinned;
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