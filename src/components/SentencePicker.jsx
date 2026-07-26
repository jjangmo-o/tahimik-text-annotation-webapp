import React, { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { isEscapeKey } from "../lib/dialogKeyboard";
import { filterUnansweredSentences } from "../lib/unansweredSearch";
import VirtualList from "./VirtualList";

// Shared by NormalizationTask and ReliabilityLabelingTask: a searchable
// list of sentences (id + noisy-text preview, plus the saved answer when
// showAnswer is set) that jumps straight to whichever one is clicked,
// instead of only being able to step through them via Previous/Next.
export default function SentencePicker({
  open,
  onClose,
  sentences,
  onSelect,
  title = "Unanswered Sentences",
  subtitleSuffix = "left. Click one to jump straight to it.",
  emptyMessage = "Nothing left unanswered.",
  showAnswer = false,
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return undefined;
    setQuery("");
    const handleKeyDown = (event) => {
      if (isEscapeKey(event)) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const filtered = useMemo(
    () => filterUnansweredSentences(sentences, query),
    [sentences, query],
  );

  if (!open) return null;

  return (
    <div className="rules-overlay-backdrop" role="dialog" aria-modal="true">
      <div className="rules-overlay-card">
        <div className="rules-overlay-header">
          <div>
            <h2 className="text-gradient">{title}</h2>
            <p style={{ color: "var(--text-secondary)", marginTop: "4px" }}>
              {(sentences || []).length.toLocaleString()} {subtitleSuffix}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            style={{ padding: "8px 10px" }}
            aria-label={`Close ${title.toLowerCase()} list`}
          >
            <X size={16} />
          </button>
        </div>

        <div className="panel-search">
          <Search size={14} />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={
              showAnswer
                ? "Search by sentence no. (#12), ID, text, or answer..."
                : "Search by sentence no. (#12), ID, or text..."
            }
            aria-label={`Search ${title.toLowerCase()}`}
          />
        </div>

        {filtered.length === 0 ? (
          <div className="panel-empty">
            {(sentences || []).length === 0 ? emptyMessage : "No matches."}
          </div>
        ) : (
          <VirtualList
            className="unanswered-picker-list"
            items={filtered}
            rowHeight={showAnswer ? 64 : 44}
            height={Math.round(
              Math.min(window.innerHeight * 0.55, Math.max(filtered.length, 1) * (showAnswer ? 64 : 44)),
            )}
            renderRow={(sentence) => (
              <button
                type="button"
                key={sentence.id}
                className={`unanswered-picker-row ${showAnswer ? "with-answer" : ""}`}
                onClick={() => onSelect(sentence.id)}
              >
                <span className="unanswered-picker-seq">
                  {sentence.seq ? `#${sentence.seq}` : ""}
                </span>
                <span className="unanswered-picker-id">{sentence.id}</span>
                {showAnswer ? (
                  <span className="unanswered-picker-main">
                    <span className="unanswered-picker-preview">
                      {sentence.noisy_text || sentence.text || ""}
                    </span>
                    <span className="unanswered-picker-answer">
                      {sentence.answer_preview || ""}
                    </span>
                  </span>
                ) : (
                  <span className="unanswered-picker-preview">
                    {sentence.noisy_text || sentence.text || ""}
                  </span>
                )}
              </button>
            )}
          />
        )}
        {filtered.length > 0 && (
          <div className="panel-hint">
            Showing all {filtered.length.toLocaleString()} sentence{filtered.length === 1 ? "" : "s"}.
          </div>
        )}
      </div>
    </div>
  );
}
