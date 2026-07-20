export function filterUnansweredSentences(sentences, query) {
  const q = String(query || '').trim().toLowerCase();
  const list = sentences || [];
  if (!q) return list;
  return list.filter((sentence) => {
    const preview = String(sentence.noisy_text || sentence.text || '');
    const answer = String(sentence.answer_preview || '');
    return (
      String(sentence.id).toLowerCase().includes(q) ||
      preview.toLowerCase().includes(q) ||
      answer.toLowerCase().includes(q)
    );
  });
}
