// Before/after examples for the expanded Label Dictionary view in the
// Reliability Labeling task. Reuses the existing, already-verified example
// text from normalizationRules (src/data/rules.js) instead of inventing new
// examples, keyed by which normalization rule(s) exhibit each noise label.
import { normalizationRules } from './rules.js';

const LABEL_RULE_IDS = {
  ABBR: ['N-ABBR-01', 'N-ABBR-02'],
  ELONG: ['N-ELONG-01'],
  CAPS: ['N-CAPS-01', 'N-CAPS-02', 'N-CAPS-03'],
  PUNC: ['N-PUNC-01', 'N-PUNC-02', 'N-PUNC-03'],
  ORTHO: ['N-ORTHO-01', 'N-ORTHO-02', 'N-ORTHO-03'],
  EMOJI: ['N-EMOJI-01'],
  CS: ['N-CS-01'],
  MORPH: ['N-MORPH-01'],
  SLANG: ['N-SLANG-01'],
};

const rulesById = Object.fromEntries(normalizationRules.map((rule) => [rule.id, rule]));

export function getLabelExamples(labelId) {
  const ruleIds = LABEL_RULE_IDS[labelId] || [];
  return ruleIds
    .map((ruleId) => rulesById[ruleId])
    .filter(Boolean)
    .map((rule) => ({
      ruleId: rule.id,
      before: rule.exampleBefore,
      after: rule.exampleAfter,
    }));
}
