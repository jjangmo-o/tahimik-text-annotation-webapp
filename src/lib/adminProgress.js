function pct(count, total) {
  return total > 0 ? Math.round((count / total) * 100) : 0;
}

function normalizeText(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function labelsVector(labels) {
  return Object.keys(labels || {})
    .sort()
    .map((key) => `${key}:${Number(labels?.[key] || 0)}`)
    .join('|');
}

export function formatDateTime(value) {
  if (!value) return 'No activity';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'No activity';
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return 'n/a';
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

function getTimeStats(entries) {
  const times = entries
    .map((entry) => new Date(entry.submitted_at || entry.created_at || ''))
    .filter((date) => !Number.isNaN(date.getTime()))
    .sort((a, b) => a - b);

  if (times.length === 0) {
    return { firstActivity: null, lastActivity: null, activeMs: 0, avgSeconds: null };
  }

  const first = times[0];
  const last = times[times.length - 1];
  const activeMs = last - first;
  return {
    firstActivity: first.toISOString(),
    lastActivity: last.toISOString(),
    activeMs,
    avgSeconds: times.length > 1 ? activeMs / 1000 / (times.length - 1) : null,
  };
}

function getReviewSignals({ normEntries, relEntries, sentenceMap, timeStats }) {
  const signals = [];
  const totalEntries = normEntries.length + relEntries.length;

  if (totalEntries >= 10 && timeStats.avgSeconds !== null && timeStats.avgSeconds < 8) {
    signals.push('Rapid submissions: average gap under 8 seconds');
  }

  const exactCopies = normEntries.filter((entry) => {
    const source = sentenceMap.get(entry.sentence_id)?.noisy_text || '';
    return source && normalizeText(entry.normalized_text) === normalizeText(source);
  }).length;
  if (normEntries.length >= 5 && exactCopies / normEntries.length >= 0.8) {
    signals.push('Most normalized outputs exactly match the noisy sentence');
  }

  if (relEntries.length >= 10) {
    const vectors = relEntries.map((entry) => labelsVector(entry.labels));
    const uniqueVectors = new Set(vectors);
    const emptyVectors = relEntries.filter((entry) =>
      Object.values(entry.labels || {}).every((value) => Number(value) === 0),
    ).length;

    if (uniqueVectors.size === 1) {
      signals.push('Reliability labels use one repeated pattern');
    }
    if (emptyVectors / relEntries.length >= 0.95) {
      signals.push('Nearly all reliability rows are all-zero labels');
    }
  }

  if (totalEntries === 0) signals.push('No saved activity yet');
  return signals;
}

function isDoneNormalization(entry) {
  return Boolean(String(entry?.normalized_text || '').trim());
}

function isDoneLabeling(entry) {
  return entry?.labels && Object.keys(entry.labels).length > 0;
}

export function percent(count, total) {
  return pct(count, total);
}

export function buildAnnotatorProgressRows({ annotators, assignments, normalizations, labelings, sentences }) {
  const sentenceMap = new Map((sentences || []).map((sentence) => [sentence.id, sentence]));

  return (annotators || []).map((annotator) => {
    const assignedEntries = (assignments || []).filter((entry) => entry.user_id === annotator.id);
    const normEntries = (normalizations || []).filter(
      (entry) => entry.user_id === annotator.id && isDoneNormalization(entry),
    );
    const relEntries = (labelings || []).filter(
      (entry) => entry.user_id === annotator.id && isDoneLabeling(entry),
    );
    const normTotal = assignedEntries.filter((entry) => entry.task === 'normalization').length;
    const relTotal = assignedEntries.filter((entry) => entry.task === 'labeling').length;
    const timeStats = getTimeStats([...normEntries, ...relEntries]);
    const overallCount = normEntries.length + relEntries.length;
    const overallTotal = normTotal + relTotal;

    return {
      ...annotator,
      photoURL: annotator.photo_url || annotator.photoURL || null,
      normCount: normEntries.length,
      normTotal,
      relCount: relEntries.length,
      relTotal,
      overallCount,
      overallTotal,
      overallPct: pct(overallCount, overallTotal),
      normPct: pct(normEntries.length, normTotal),
      relPct: pct(relEntries.length, relTotal),
      ...timeStats,
      reviewSignals: getReviewSignals({ normEntries, relEntries, sentenceMap, timeStats }),
    };
  });
}

export function summarizeProgressRows(rows) {
  const totals = rows.reduce(
    (acc, row) => ({
      overallCount: acc.overallCount + row.overallCount,
      overallTotal: acc.overallTotal + row.overallTotal,
      signals: acc.signals + row.reviewSignals.filter((signal) => signal !== 'No saved activity yet').length,
      latestActivity:
        !acc.latestActivity || (row.lastActivity && new Date(row.lastActivity) > new Date(acc.latestActivity))
          ? row.lastActivity
          : acc.latestActivity,
    }),
    { overallCount: 0, overallTotal: 0, signals: 0, latestActivity: null },
  );

  return {
    ...totals,
    annotators: rows.length,
    overallPct: pct(totals.overallCount, totals.overallTotal),
  };
}