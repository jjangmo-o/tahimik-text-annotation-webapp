import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Clock3, RefreshCw, ShieldAlert, Users } from "lucide-react";
import { supabase } from "../../lib/supabase";
import {
  buildAnnotatorProgressRows,
  formatDateTime,
  formatDuration,
  summarizeProgressRows,
} from "../../lib/adminProgress";
import { subscribeToProgressChanges } from "../../lib/progressRealtime";

function ProgressMeter({ count, total, percent }) {
  return (
    <div className="progress-meter">
      <div className="progress-meter-label">
        <span>{count.toLocaleString()} / {total.toLocaleString()}</span>
        <strong>{percent}%</strong>
      </div>
      <div className="progress-bar-track">
        <div className="progress-bar-fill" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function SignalList({ signals }) {
  if (!signals?.length) return <span className="progress-signal ok">No signals</span>;
  return (
    <div className="progress-signal-list">
      {signals.map((signal) => (
        <span
          key={signal}
          className={`progress-signal ${signal === "No saved activity yet" ? "neutral" : "warn"}`}
        >
          {signal}
        </span>
      ))}
    </div>
  );
}

export default function ProgressTab() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadProgress = useCallback(async ({ preserveRows = false } = {}) => {
    if (!preserveRows) setLoading(true);
    setError("");

    try {
      const [annotatorsResponse, sentencesResponse, assignmentsResponse, normalizationsResponse, labelingsResponse] =
        await Promise.all([
          supabase
            .from("users")
            .select("id, name, email, photo_url, role, status, created_at")
            .order("name"),
          supabase.from("sentences").select("id, in_reliability, noisy_text"),
          supabase.from("assignments").select("sentence_id, user_id, task"),
          supabase.from("normalizations").select("sentence_id, user_id, normalized_text, submitted_at"),
          supabase.from("labelings").select("sentence_id, user_id, labels, submitted_at"),
        ]);

      const responses = [annotatorsResponse, sentencesResponse, assignmentsResponse, normalizationsResponse, labelingsResponse];
      const failed = responses.find((response) => response.error);
      if (failed) throw failed.error;

      const baseAnnotators = (annotatorsResponse.data || []).filter(
        (user) => user.role !== "admin" && (!user.status || user.status === "active"),
      );
      const annotatorMap = new Map(baseAnnotators.map((user) => [user.id, user]));
      [...(normalizationsResponse.data || []), ...(labelingsResponse.data || [])].forEach((entry) => {
        if (entry.user_id && !annotatorMap.has(entry.user_id)) {
          annotatorMap.set(entry.user_id, {
            id: entry.user_id,
            name: entry.user_id,
            email: entry.user_id,
            role: "annotator",
            status: "active",
          });
        }
      });

      setRows(
        buildAnnotatorProgressRows({
          annotators: Array.from(annotatorMap.values()),
          assignments: assignmentsResponse.data || [],
          normalizations: normalizationsResponse.data || [],
          labelings: labelingsResponse.data || [],
          sentences: sentencesResponse.data || [],
        }),
      );
    } catch (err) {
      console.error(err);
      setError(err?.message || "Failed to load progress dashboard.");
      if (!preserveRows) setRows([]);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadProgress();
    return subscribeToProgressChanges(
      supabase,
      () => loadProgress({ preserveRows: true }),
    );
  }, [loadProgress]);

  const summary = useMemo(() => summarizeProgressRows(rows), [rows]);

  return (
    <div className="admin-tab-content admin-progress-page">
      <div className="admin-page-header">
        <div>
          <h2 className="admin-tab-title text-gradient">Progress Dashboard</h2>
          <p className="admin-tab-desc">
            Live annotation progress per annotator, including task completion, time logs, and review signals.
          </p>
        </div>
        <button className="btn btn-secondary" onClick={() => loadProgress()} disabled={loading}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {error && (
        <div className="admin-error-msg progress-message">
          <AlertCircle size={16} /> {error}
        </div>
      )}

      <div className="admin-progress-summary">
        <div className="admin-card progress-summary-card">
          <Users size={18} />
          <span>Annotators</span>
          <strong>{summary.annotators.toLocaleString()}</strong>
        </div>
        <div className="admin-card progress-summary-card wide">
          <Clock3 size={18} />
          <span>Overall completion</span>
          <ProgressMeter count={summary.overallCount} total={summary.overallTotal} percent={summary.overallPct} />
        </div>
        <div className="admin-card progress-summary-card">
          <ShieldAlert size={18} />
          <span>Review signals</span>
          <strong>{summary.signals.toLocaleString()}</strong>
        </div>
        <div className="admin-card progress-summary-card">
          <Clock3 size={18} />
          <span>Latest activity</span>
          <strong className="progress-date-value">{formatDateTime(summary.latestActivity)}</strong>
        </div>
      </div>

      <div className="admin-card progress-guidance-card">
        <h3>Review Signals</h3>
        <p>
          Flags are advisory only: rapid submissions, repeated reliability patterns, all-zero reliability labels,
          and normalized text that exactly matches the source should be checked by a human reviewer.
        </p>
      </div>

      {loading ? (
        <div className="admin-loading">
          <span className="spinner-sm" /> Loading progress...
        </div>
      ) : rows.length === 0 ? (
        <div className="admin-empty progress-empty">
          <p>No annotator progress found yet.</p>
        </div>
      ) : (
        <div className="progress-card-grid">
          {rows.map((row) => (
            <article className="admin-card progress-person-card" key={row.id}>
              <div className="progress-card-head">
                <div className="progress-annotator-cell">
                  {row.photoURL && <img src={row.photoURL} alt="" className="admin-avatar" />}
                  <div>
                    <div className="progress-annotator-name">{row.name || row.email}</div>
                    <div className="progress-annotator-email">{row.email}</div>
                  </div>
                </div>
                <strong className="progress-percent-pill">{row.overallPct}%</strong>
              </div>

              <div className="progress-card-meters">
                <ProgressMeter count={row.overallCount} total={row.overallTotal} percent={row.overallPct} />
                <div className="progress-mini-grid">
                  <div>
                    <span>Normalization</span>
                    <ProgressMeter count={row.normCount} total={row.normTotal} percent={row.normPct} />
                  </div>
                  <div>
                    <span>Reliability</span>
                    <ProgressMeter count={row.relCount} total={row.relTotal} percent={row.relPct} />
                  </div>
                </div>
              </div>

              <div className="progress-time-cell">
                <div>First: {formatDateTime(row.firstActivity)}</div>
                <div>Latest: {formatDateTime(row.lastActivity)}</div>
                <div>Span: {formatDuration(row.activeMs)}</div>
              </div>

              <SignalList signals={row.reviewSignals} />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

