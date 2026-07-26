import React from "react";
import { X } from "lucide-react";
import { labelDictionary } from "../data/rules";
import { getLabelExamples } from "../data/labelExamples";
import CommonWordsReference from "./CommonWordsReference";

function ReliabilityGuideOverlay({ sidebarView, onClose }) {
  return (
    <div className="rules-overlay-backdrop" role="dialog" aria-modal="true">
      <div className="rules-overlay-card">
        <div className="rules-overlay-header">
          <div>
            <h2 className="text-gradient">
              {sidebarView === "words"
                ? "Common Words Reference"
                : "Label Dictionary Guide"}
            </h2>
            <p style={{ color: "var(--text-secondary)", marginTop: "4px" }}>
              {sidebarView === "words"
                ? "Noisy tokens, their normalized form, the noise label(s) they map to, and the rule behind each one."
                : "Each noise category with example noisy text and its cleaned-up form."}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            style={{ padding: "8px 10px" }}
            aria-label="Close expanded guide"
          >
            <X size={16} />
          </button>
        </div>
        {sidebarView === "words" ? (
          <CommonWordsReference expanded />
        ) : (
          labelDictionary.map((label) => (
            <div
              key={label.id}
              style={{
                marginBottom: "20px",
                paddingBottom: "20px",
                borderBottom: "1px solid var(--panel-border)",
              }}
            >
              <div
                style={{
                  fontSize: "1.05rem",
                  color: "var(--accent-primary)",
                  marginBottom: "4px",
                  fontWeight: "600",
                }}
              >
                {label.id}
              </div>
              <div
                style={{
                  fontSize: "0.95rem",
                  color: "var(--text-primary)",
                  marginBottom: "4px",
                }}
              >
                <strong>{label.name}</strong>
              </div>
              <div
                style={{
                  fontSize: "0.88rem",
                  color: "var(--text-secondary)",
                  marginBottom: "8px",
                }}
              >
                {label.definition}
              </div>
              {getLabelExamples(label.id).map((example) => (
                <div className="label-example" key={example.ruleId}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      marginBottom: "6px",
                      color: "var(--text-secondary)",
                      fontSize: "0.75rem",
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                    }}
                  >
                    <span>Before</span>
                    <span>After</span>
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "12px",
                    }}
                  >
                    <span className="rule-example">{example.before}</span>
                    <span className="rule-example">{example.after}</span>
                  </div>
                </div>
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default React.memo(ReliabilityGuideOverlay);
