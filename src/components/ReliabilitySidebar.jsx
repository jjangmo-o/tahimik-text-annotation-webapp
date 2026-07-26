import React from "react";
import { PanelRightOpen } from "lucide-react";
import { labelDictionary } from "../data/rules";
import CommonWordsReference from "./CommonWordsReference";

function ReliabilitySidebar({ sidebarView, onViewChange, onExpand }) {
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
            className={`sidebar-tab-btn ${sidebarView === "labels" ? "active" : ""}`}
            onClick={() => onViewChange("labels")}
          >
            Labels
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
              : "Open expanded label dictionary with examples"
          }
        >
          <PanelRightOpen size={15} /> Expand
        </button>
      </div>
      {sidebarView === "labels" ? (
        labelDictionary.map((label, idx) => (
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
                fontSize: "1rem",
                color: "var(--accent-primary)",
                marginBottom: "4px",
                fontWeight: "600",
              }}
            >
              {label.id}
            </div>
            <div
              style={{
                fontSize: "0.9rem",
                color: "var(--text-primary)",
                marginBottom: "4px",
              }}
            >
              <strong>{label.name}</strong>
            </div>
            <div
              style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}
            >
              {label.definition}
            </div>
          </div>
        ))
      ) : (
        <CommonWordsReference expanded={false} />
      )}
    </div>
  );
}

export default React.memo(ReliabilitySidebar);
