import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Download, RefreshCw } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { computeAlphaReport, MAIN_KALPHA_LABELS } from "../../lib/krippendorff";

const THRESHOLD = 0.8;

function formatAlpha(value) {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(3) : value;
}

function normalizeBinary(value) {
  return value === 1 || value === true || value === "1" ? 1 : 0;
}

function csvEscape(value) {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function interpretationClass(interpretation) {
  if (interpretation === "Reliable") return "success";
  if (interpretation === "Review Needed") return "warning";
  if (interpretation === "Revise Rulebook") return "danger";
  return "neutral";
}

function InterpretationBadge({ value }) {
  const tone = interpretationClass(value);
  const colorMap = {
    success: "var(--success)",
    warning: "var(--warning)",
    danger: "var(--danger)",
    neutral: "var(--text-secondary)",
  };
  return (
    <span
      className={`progress-signal ${tone === "success" ? "ok" : tone === "warning" ? "warn" : "neutral"}`}
      style={{ color: colorMap[tone] }}
    >
      {value}
    </span>
  );
}

export default function ReliabilityTab() {
  const [labelings, setLabelings] = useState([]);
  const [sentences, setSentences] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const sentencesResponse = await supabase
        .from("sentences")
        .select("id, noisy_text, in_reliability")
        .eq("in_reliability", true)
        .order("original_index", { ascending: true });
      if (sentencesResponse.error) throw sentencesResponse.error;

      const reliabilitySentences = sentencesResponse.data || [];
      const sentenceIds = reliabilitySentences.map((sentence) => sentence.id);
      const [labelingsResponse, usersResponse] = await Promise.all([
        sentenceIds.length
          ? supabase
              .from("labelings")
              .select("sentence_id, user_id, labels, needs_review, submitted_at")
              .in("sentence_id", sentenceIds)
          : { data: [], error: null },
        supabase.from("users").select("id, name, email, role, status"),
      ]);

      if (labelingsResponse.error) throw labelingsResponse.error;
      if (usersResponse.error) throw usersResponse.error;

      setSentences(reliabilitySentences);
      setLabelings(labelingsResponse.data || []);
      setUsers(usersResponse.data || []);
    } catch (err) {
      console.error(err);
      setError(err?.message || "Failed to load reliability alpha data.");
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const alphaInput = useMemo(
    () =>
      labelings.map((entry) => {
        const needsReview = Boolean(entry.needs_review || entry.labels?.NEEDS_REVIEW);
        return {
          sentenceId: entry.sentence_id,
          needsReview,
          labels: needsReview
            ? null
            : Object.fromEntries(
                MAIN_KALPHA_LABELS.map((label) => [label, normalizeBinary(entry.labels?.[label])]),
              ),
        };
      }),
    [labelings],
  );

  const report = useMemo(() => computeAlphaReport(alphaInput, THRESHOLD), [alphaInput]);

  const sentenceMap = useMemo(
    () => new Map(sentences.map((sentence) => [sentence.id, sentence])),
    [sentences],
  );

  const userMap = useMemo(
    () => new Map(users.map((user) => [user.id, user])),
    [users],
  );

  const fullDisagreements = useMemo(() => {
    const bySentence = new Map();
    labelings.forEach((entry) => {
      if (entry.needs_review || entry.labels?.NEEDS_REVIEW) return;
      const current = bySentence.get(entry.sentence_id) || [];
      current.push(entry);
      bySentence.set(entry.sentence_id, current);
    });

    return Array.from(bySentence.entries())
      .filter(([, entries]) => entries.length >= 3)
      .filter(([, entries]) => {
        const vectors = entries.map((entry) =>
          MAIN_KALPHA_LABELS.map((label) => normalizeBinary(entry.labels?.[label])).join("-"),
        );
        return new Set(vectors).size >= 3;
      })
      .map(([sentenceId, entries]) => ({ sentenceId, entries }));
  }, [labelings]);

  const exportCodingMatrix = () => {
    const header = ["sentence_id", "rater", "label", "value"];
    const rows = [header];
    labelings.forEach((entry) => {
      const user = userMap.get(entry.user_id);
      const rater = user?.name || user?.email || entry.user_id;
      const needsReview = Boolean(entry.needs_review || entry.labels?.NEEDS_REVIEW);
      MAIN_KALPHA_LABELS.forEach((label) => {
        rows.push([
          entry.sentence_id,
          rater,
          label,
          needsReview ? "" : normalizeBinary(entry.labels?.[label]),
        ]);
      });
    });

    const csv = rows.map((row) => row.map(csvEscape).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "kalpha_coding_matrix.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="admin-tab-content admin-dataset-page">
      <div className="admin-page-header">
        <div>
          <h2 className="admin-tab-title text-gradient">Reliability (α)</h2>
          <p className="admin-tab-desc">
            Workbook-matched Krippendorff alpha for the reliability subset. Computed only on the 9 main labels.
          </p>
        </div>
        <div className="admin-header-actions">
          <button className="btn btn-secondary" onClick={loadData} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button className="btn btn-primary" onClick={exportCodingMatrix} disabled={loading || labelings.length === 0}>
            <Download size={14} /> Export alpha coding matrix
          </button>
        </div>
      </div>

      {error && (
        <div className="admin-error-msg" style={{ marginBottom: "16px" }}>
          {error}
        </div>
      )}

      {loading ? (
        <div className="admin-loading">
          <span className="spinner-sm" /> Loading reliability alpha...
        </div>
      ) : (
        <>
          <div className="admin-dataset-stats">
            <div className="admin-card admin-stat-card">
              <span>Weighted Alpha</span>
              <strong>{formatAlpha(report.weightedAlpha)}</strong>
            </div>
            <div className="admin-card admin-stat-card">
              <span>Pooled Alpha</span>
              <strong>{formatAlpha(report.pooledAlpha)}</strong>
            </div>
            <div className="admin-card admin-stat-card">
              <span>Numeric Labels</span>
              <strong>{report.labelsComputed} / {MAIN_KALPHA_LABELS.length}</strong>
            </div>
            <div className="admin-card admin-stat-card">
              <span>Reliable Labels</span>
              <strong>{report.labelsReliable}</strong>
            </div>
          </div>

          <div className="admin-card admin-dataset-shell">
            <div className="admin-table-wrap dataset-table-wrap">
              <table className="admin-data-table dataset-table reliability-sheet-table">
                <thead>
                  <tr>
                    <th>Label</th>
                    <th>Alpha / Status</th>
                    <th>Units</th>
                    <th>Valid ratings</th>
                    <th>0 count</th>
                    <th>1 count</th>
                    <th>Observed sum</th>
                    <th>Interpretation</th>
                  </tr>
                </thead>
                <tbody>
                  {report.perLabel.map((row) => (
                    <tr key={row.label}>
                      <td className="admin-table-main">{row.label}</td>
                      <td className="admin-table-text">
                        {row.alpha === null ? row.status : row.alpha.toFixed(3)}
                      </td>
                      <td>{row.units.toLocaleString()}</td>
                      <td>{row.D.toLocaleString()}</td>
                      <td>{row.E.toLocaleString()}</td>
                      <td>{row.F.toLocaleString()}</td>
                      <td>{row.G.toFixed(3)}</td>
                      <td><InterpretationBadge value={row.interpretation} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="admin-card" style={{ marginTop: "16px" }}>
            <h3 style={{ marginBottom: "12px" }}>Sentences with Full Annotator Disagreement</h3>
            {fullDisagreements.length === 0 ? (
              <p style={{ color: "var(--text-secondary)" }}>No full disagreements detected yet.</p>
            ) : (
              <div style={{ display: "grid", gap: "10px" }}>
                {fullDisagreements.slice(0, 20).map((row) => (
                  <div key={row.sentenceId} className="admin-card" style={{ padding: "12px", marginBottom: 0 }}>
                    <div className="admin-table-main">{row.sentenceId}</div>
                    <div style={{ color: "var(--text-secondary)", margin: "6px 0" }}>
                      {sentenceMap.get(row.sentenceId)?.noisy_text || ""}
                    </div>
                    <div style={{ color: "var(--warning)", display: "flex", alignItems: "center", gap: "6px" }}>
                      <AlertTriangle size={15} /> The three annotators produced distinct label vectors.
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

