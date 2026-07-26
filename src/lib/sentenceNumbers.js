// seq is the annotator-facing sentence number: the 1-based position of a
// sentence inside THIS annotator's ordered assigned list (not the RAW id).
export function attachSequenceNumbers(sentences = []) {
  return sentences.map((sentence, index) => ({ ...sentence, seq: index + 1 }));
}
