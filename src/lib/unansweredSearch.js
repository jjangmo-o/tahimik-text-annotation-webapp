export function filterUnansweredSentences(sentences, query) {
  const raw = String(query || '').trim().toLowerCase();
  const list = sentences || [];
  if (!raw) return list;

  const seqQuery = raw.startsWith('#') ? raw.slice(1) : raw;
  const isSeqQuery = /^\d+$/.test(seqQuery);
  const seqOnly = raw.startsWith('#') && isSeqQuery;

  return list.filter((sentence) => {
    if (isSeqQuery && String(sentence.seq) === seqQuery) return true;
    if (seqOnly) return false;
    const preview = String(sentence.noisy_text || sentence.text || '');
    const answer = String(sentence.answer_preview || '');
    return (
      String(sentence.id).toLowerCase().includes(raw) ||
      preview.toLowerCase().includes(raw) ||
      answer.toLowerCase().includes(raw)
    );
  });
}
