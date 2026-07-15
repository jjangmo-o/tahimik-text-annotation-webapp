export function annotatorSubtitle(annotator, index) {
  const title = `Annotator ${index + 1}`.toLowerCase();
  return [annotator?.name, annotator?.email]
    .map((value) => String(value || '').trim())
    .find((value) => value && value.toLowerCase() !== title) || '';
}
