import React from "react";
import { PanelRightOpen } from "lucide-react";
import { normalizationRules } from "../data/rules";
import CommonWordsReference from "./CommonWordsReference";

function getActionBadge(action) {
  if (action === "FIX")
    return <span className="badge badge-fix">{action}</span>;
  if (action === "KEEP")
    return <span className="badge badge-keep">{action}</span>;
  if (action === "STANDARDIZE")
    return <span className="badge badge-standardize">{action}</span>;
  return <span className="badge badge-review">{action}</span>;
}

function NormalizationSidebar({ sidebarView, onViewChange, onExpand }) {
  return (
    <div className="sidebar glass-panel">
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          marginBottom: "16px",
          borderBottom: "1px solid var(--panel-border)",
          paddingBottom: "12px",
        }}
      >
        <div className="sidebar-tab-switcher">
          <button
            type="button"
            className={`sidebar-tab-btn ${sidebarView === "rules" ? "active" : ""}`}
            onClick={() => onViewChange("rules")}
          >
            Rules
          </button>
          <button
            type="button"
            className={`sidebar-tab-btn ${sidebarView === "words" ? "active" : ""}`}
            onClick={() => onViewChange("words")}
          >
            Common Words
          </button>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onExpand}
          style={{ padding: "7px 10px", fontSize: "0.82rem" }}
          title={
            sidebarView === "words"
              ? "Open expanded common words reference"
              : "Open expanded normalization rules"
          }
        >
          <PanelRightOpen size={15} /> Expand
        </button>
      </div>
      {sidebarView === "rules"
        ? normalizationRules.map((rule, idx) => (
            <div
              key={idx}
              style={{
                marginBottom: "16px",
                paddingBottom: "16px",
                borderBottom: "1px solid rgba(255,255,255,0.05)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  marginBottom: "8px",
                }}
              >
                <strong>{rule.id}</strong>
                {getActionBadge(rule.action)}
              </div>
              <div
                style={{
                  fontSize: "0.9rem",
                  color: "var(--text-primary)",
                  marginBottom: "4px",
                }}
              >
                <strong>{rule.name}</strong>
              </div>
              <div
                style={{
                  fontSize: "0.85rem",
                  color: "var(--text-secondary)",
                  marginBottom: "4px",
                }}
              >
                <em>When to apply:</em> {rule.condition}
              </div>
              <div style={{ fontSize: "0.85rem", color: "var(--warning)" }}>
                <em>Exception:</em> {rule.exception}
              </div>
            </div>
          ))
        : <CommonWordsReference expanded={false} />}
    </div>
  );
}

export default React.memo(NormalizationSidebar);
