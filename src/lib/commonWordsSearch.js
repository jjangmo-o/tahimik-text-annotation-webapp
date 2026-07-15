export function filterCommonWords(words, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return words || [];
  return (words || []).filter((word) =>
    [word.noisy, word.normalized, word.labels, word.notes]
      .filter(Boolean)
      .some((field) => field.toLowerCase().includes(q)),
  );
}
