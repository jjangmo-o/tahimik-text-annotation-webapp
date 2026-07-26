import React from "react";
import { X } from "lucide-react";
import CommonWordsReference from "./CommonWordsReference";

const NORMALIZATION_GUIDE_ROWS = [
  {
    normalize: "The full form is clear and the shortcut mainly saves typing.",
    preserve:
      "Recognized acronym, initialism, proper-name abbreviation, or reaction marker.",
    before: "pls help me / bkt siya",
    after: "please help me / bakit siya",
  },
  {
    normalize:
      "Only if there is a formal expansion rule and tone is unchanged.",
    preserve:
      "Known organization, place, disease, program acronym, or reaction marker.",
    before: "OMG ang lala / PUP student ako",
    after: "OMG ang lala / PUP student ako",
  },
  {
    normalize: "The intended word is obvious from context.",
    preserve:
      "The intended word is unclear or multiple standard words are possible.",
    before: "bahat namin / aple",
    after: "bahay namin / apple",
  },
  {
    normalize:
      "Missing letter is clear and the result has an accepted base form.",
    preserve:
      "The omission is part of slang, identity, or the target word is uncertain.",
    before: "kaw ba yan / kumua siya",
    after: "ikaw ba yan / kumuha siya",
  },
  {
    normalize: "The number or symbol replaces a clear sound or repeated unit.",
    preserve: "It is a username, hashtag, code, brand, or proper name.",
    before: "d2 ako / gus2 ko / ku2ha",
    after: "dito ako / gusto ko / kukuha",
  },
  {
    normalize: "Repetition only lengthens an otherwise clear word.",
    preserve:
      "Repetition is part of a proper name, username, or unclear base form.",
    before: "grabeeee naman / cuteee",
    after: "grabe naman / cute",
  },
  {
    normalize: "Casing is accidental, mixed, or hurts readability.",
    preserve: "Valid acronym, initialism, or intentionally emphatic all-caps.",
    before: "aNG Ganda niya",
    after: "Ang ganda niya",
  },
  {
    normalize:
      "Fix casing only after protected leading items; do not capitalize just because a sentence starts with username, hashtag, URL, emoji, acronym, or stylized name.",
    preserve:
      "Starting item is a valid acronym, username, hashtag, URL, emoji, emoticon, code-like text, or stylized proper name.",
    before:
      "😭 sakit naman\n@ANON kaw ba yan\niPhone gamit ko\nOMG ang lala",
    after:
      "😭 sakit naman\n@ANON ikaw ba yan\niPhone gamit ko\nOMG ang lala",
  },
  {
    normalize: "Not applicable.",
    preserve:
      "All-caps clearly signals shouting, anger, excitement, or strong emotion.",
    before: "AYOKO NA",
    after: "AYOKO NA",
  },
  {
    normalize:
      "Punctuation breaks readability, creates false pauses, or is accidentally repeated.",
    preserve: "Terminal expressive punctuation carries tone.",
    before: "hindi,,,, bagay kayo",
    after: "hindi, bagay kayo",
  },
  {
    normalize:
      "Only normalize punctuation that is clearly accidental and not expressive.",
    preserve:
      "It expresses shock, anger, sarcasm, excitement, doubt, or intensity.",
    before: "ayoko na!!! / bakit???",
    after: "ayoko na!!! / bakit???",
  },
  {
    normalize: "Do not normalize by adding punctuation.",
    preserve:
      "The sentence has no final period, question mark, or exclamation mark.",
    before: "di ko alam bakit ganun",
    after: "hindi ko alam bakit ganoon",
  },
  {
    normalize: "Only fix noise around Tagalog or English words.",
    preserve: "Tagalog-English mix is meaningful and natural.",
    before: "di ko gets yan",
    after: "hindi ko gets yan",
  },
  {
    normalize:
      "Affix-root boundary is unclear, missing, or inconsistently hyphenated.",
    preserve: "The English root and Filipino affix are meaningful and natural.",
    before: "nagconnect ako / mag review tayo",
    after: "nag-connect ako / mag-review tayo",
  },
  {
    normalize:
      "Only fix spelling noise around slang if the slang itself is intended.",
    preserve: "It carries identity, humor, tone, or community meaning.",
    before: "lodi ang galing / charot lang",
    after: "lodi ang galing / charot lang",
  },
  {
    normalize:
      "Never convert emoji to words unless the task explicitly requires it.",
    preserve: "Emoji conveys emotion, sentiment, tone, or pragmatic meaning.",
    before:
      "sakit 😭 / haha 😂",
    after:
      "sakit 😭 / haha 😂",
  },
  {
    normalize: "Not applicable.",
    preserve: "Always preserve original uncertainty and flag for adjudication.",
    before: "bhay ko siya",
    after: "NEEDS_REVIEW",
  },
];

function NormalizationGuideOverlay({ sidebarView, onClose }) {
  return (
    <div className="rules-overlay-backdrop" role="dialog" aria-modal="true">
      <div className="rules-overlay-card">
        <div className="rules-overlay-header">
          <div>
            <h2 className="text-gradient">
              {sidebarView === "words"
                ? "Common Words Reference"
                : "Normalization Rules Guide"}
            </h2>
            <p style={{ color: "var(--text-secondary)", marginTop: "4px" }}>
              {sidebarView === "words"
                ? "Noisy tokens, their normalized form, the noise label(s) they map to, and the rule behind each one."
                : "Expanded normalize/preserve guidance and examples."}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            style={{ padding: "8px 10px" }}
            aria-label="Close normalization rules guide"
          >
            <X size={16} />
          </button>
        </div>
        {sidebarView === "words" ? (
          <CommonWordsReference expanded />
        ) : (
          <table className="rules-table">
            <thead>
              <tr>
                <th>Normalize / standardize when...</th>
                <th>Preserve when...</th>
                <th>Before</th>
                <th>After</th>
              </tr>
            </thead>
            <tbody>
              {NORMALIZATION_GUIDE_ROWS.map((row, index) => (
                <tr key={index}>
                  <td>{row.normalize}</td>
                  <td>{row.preserve}</td>
                  <td>
                    <span className="rule-example">{row.before}</span>
                  </td>
                  <td>
                    <span className="rule-example">{row.after}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export default React.memo(NormalizationGuideOverlay);
