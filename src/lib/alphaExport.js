import { MAIN_KALPHA_LABELS } from './krippendorff.js';

function normalizeBinary(value) {
  return value === 1 || value === true || value === '1' ? 1 : 0;
}

// Long-format coding matrix (sentence_id, rater, label, value) used by both
// the admin Reliability (α) tab's "Export alpha coding matrix" and the
// Export Data tab's "Download Reliability CSV" - one shared builder so the
// two can't drift into different shapes. Sorted by sentence_id then rater so
// every sentence's 3 annotators are grouped together in the file, matching
// how the sheet is meant to be read.
export function buildAlphaCodingMatrixRows(labelings, users) {
  const userMap = new Map((users || []).map((user) => [user.id, user]));
  const rows = [];

  (labelings || []).forEach((entry) => {
    const user = userMap.get(entry.user_id);
    const rater = user?.name || user?.email || entry.user_id;
    const needsReview = Boolean(entry.needs_review || entry.labels?.NEEDS_REVIEW);

    MAIN_KALPHA_LABELS.forEach((label) => {
      rows.push({
        sentence_id: entry.sentence_id,
        rater,
        label,
        value: needsReview ? '' : normalizeBinary(entry.labels?.[label]),
      });
    });
  });

  rows.sort((a, b) => {
    const bySentence = String(a.sentence_id).localeCompare(String(b.sentence_id), undefined, { numeric: true });
    if (bySentence !== 0) return bySentence;
    return String(a.rater).localeCompare(String(b.rater));
  });

  return rows;
}
