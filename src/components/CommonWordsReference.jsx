import React, { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { commonWords } from "../data/commonWords";
import { filterCommonWords } from "../lib/commonWordsSearch";

// Shared by NormalizationTask (sidebar + expanded overlay) and
// ReliabilityLabelingTask (sidebar + expanded overlay) so the word list,
// search behavior, and column layout can't drift apart between the two
// screens. `expanded` swaps between the compact 2-column sidebar table and
// the full 4-column reference table shown in the overlay dialog.
export default function CommonWordsReference({ expanded = false }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => filterCommonWords(commonWords, query), [query]);

  return (
    <div>
      <div className="common-words-search">
        <Search size={14} />
        <input
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search noisy or normalized word..."
          aria-label="Search common words"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="common-words-empty">No matching words.</div>
      ) : expanded ? (
        <table className="rules-table">
          <thead>
            <tr>
              <th>Noisy Text</th>
              <th>Suggested Normalized Form</th>
              <th>Label(s)</th>
              <th>Rule / notes</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((word, index) => (
              <tr key={index}>
                <td>
                  <span className="rule-example">{word.noisy}</span>
                </td>
                <td>
                  <span className="rule-example">{word.normalized}</span>
                </td>
                <td>{word.labels || "—"}</td>
                <td>{word.notes || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <table className="common-words-compact-table">
          <thead>
            <tr>
              <th>Noisy Text</th>
              <th>Suggested Normalized Form</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((word, index) => (
              <tr key={index}>
                <td className="common-word-noisy">{word.noisy}</td>
                <td className="common-word-normalized">{word.normalized}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
