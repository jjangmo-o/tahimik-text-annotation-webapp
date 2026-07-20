import { isNormalizationEntryAnswered } from './normalizationQueue.js';

function hasText(value) {
  return typeof value === 'string' ? value.trim().length > 0 : Boolean(value);
}

function getBySentenceId(source = {}, sentenceId) {
  return source[sentenceId] ?? source[String(sentenceId)];
}

// Mirrors buildNormalizationVisibleSentences' idea of "answered" (saved text
// OR a non-empty local draft), and carries the answer text along so pickers
// can show what was written without re-deriving it.
export function buildAnsweredNormalizationSentences({
  sentences = [],
  annotations = {},
  draftValues = {},
} = {}) {
  const answered = [];
  sentences.forEach((sentence) => {
    const entry = getBySentenceId(annotations, sentence.id);
    const draft = getBySentenceId(draftValues, sentence.id);
    if (!isNormalizationEntryAnswered(entry) && !hasText(draft)) return;
    const preview = hasText(draft)
      ? String(draft)
      : entry?.normalizedText ?? entry?.normalized_text ?? '';
    answered.push({ ...sentence, answer_preview: preview });
  });
  return answered;
}

export function getReliabilityAnswerPreview(entry) {
  const labels = entry?.labels || {};
  const active = Object.keys(labels).filter(
    (key) => labels[key] === 1 || labels[key] === true || labels[key] === '1',
  );
  return active.length > 0 ? active.join(', ') : 'No noise labels';
}

// Reliability counts a sentence as answered as soon as a labeling row exists
// (matching isReliabilityAnswered in ReliabilityLabelingTask).
export function buildAnsweredReliabilitySentences({
  sentences = [],
  annotations = {},
} = {}) {
  return sentences
    .filter((sentence) => Boolean(getBySentenceId(annotations, sentence.id)))
    .map((sentence) => ({
      ...sentence,
      answer_preview: getReliabilityAnswerPreview(
        getBySentenceId(annotations, sentence.id),
      ),
    }));
}
