import assert from "node:assert/strict";
import {
  buildUnansweredNormalizationSentences,
  getNextNormalizationIndex,
  getNormalizationText,
  isNormalizationEntryAnswered,
} from "../src/lib/normalizationQueue.js";

const sentences = [
  { id: "s1" },
  { id: "s2" },
  { id: "s3" },
  { id: "s4" },
];

assert.equal(isNormalizationEntryAnswered({ normalized_text: "clean" }), true);
assert.equal(isNormalizationEntryAnswered({ normalized_text: "" }), false);

let unanswered = buildUnansweredNormalizationSentences({
  sentences,
  annotations: { s1: { normalized_text: "done" } },
});
assert.deepEqual(unanswered.map((s) => s.id), ["s2", "s3", "s4"]);

unanswered = buildUnansweredNormalizationSentences({
  sentences,
  annotations: {},
  draftValues: { s1: "answer 1", s2: "answer 2" },
});
assert.deepEqual(unanswered.map((s) => s.id), ["s3", "s4"]);

assert.equal(
  getNormalizationText("s2", { s2: "draft wins" }, { s2: { normalized_text: "saved" } }),
  "draft wins",
);
assert.equal(
  getNormalizationText("s2", {}, { s2: { normalized_text: "saved" } }),
  "saved",
);

const sevenSentences = Array.from({ length: 7 }, (_, index) => ({ id: `s${index + 1}` }));
unanswered = buildUnansweredNormalizationSentences({
  sentences: sevenSentences,
  annotations: {},
  draftValues: { s1: "answer 1", s2: "answer 2", s3: "answer 3" },
});
assert.deepEqual(unanswered.map((s) => s.id), ["s4", "s5", "s6", "s7"]);

unanswered = buildUnansweredNormalizationSentences({
  sentences: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }],
  annotations: { "1": { normalized_text: "answer 1" }, "2": { normalizedText: "answer 2" } },
  draftValues: { "3": "answer 3" },
});
assert.deepEqual(unanswered.map((s) => s.id), [4]);
assert.equal(
  getNextNormalizationIndex({
    visibleSentences: [{ id: "B" }, { id: "C" }],
    currentSentenceId: "A",
    currentIndex: 0,
    direction: 1,
  }),
  0,
);

assert.equal(
  getNextNormalizationIndex({
    visibleSentences: [{ id: "A" }, { id: "B" }, { id: "C" }],
    currentSentenceId: "A",
    currentIndex: 0,
    direction: 1,
  }),
  1,
);

assert.equal(
  getNextNormalizationIndex({
    visibleSentences: [{ id: "A" }, { id: "C" }],
    currentSentenceId: "B",
    currentIndex: 1,
    direction: -1,
  }),
  0,
);
console.log("normalization queue tests passed");
