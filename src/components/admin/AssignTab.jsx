import React, { useEffect, useMemo, useState } from "react";
import { RefreshCw, RotateCcw, Search, Trash2 } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { createAssignments, deleteAllData, resetAnnotatorProgress } from "../../lib/supabaseData";
import { LABEL_COLUMNS } from "../../lib/supabaseSchema";
import { isAssignmentAnnotator } from "../../lib/annotatorFilters";
import { annotatorSubtitle } from "../../lib/datasetPresentation";

const PAGE_SIZE = 20;

const RESERVED_ANNOTATORS = [
  { id: "__annotator_1", name: "Annotator 1", email: "Awaiting first login", reserved: true },
  { id: "__annotator_2", name: "Annotator 2", email: "Awaiting first login", reserved: true },
  { id: "__annotator_3", name: "Annotator 3", email: "Awaiting first login", reserved: true },
];

function annotatorTitle(index) {
  return `Annotator ${index + 1}`;
}

function normalizeLabelValue(value) {
  return value === 1 || value === true || value === "1" ? 1 : 0;
}

function LabelVector({ labels }) {
  return (
    <div className="label-vector">
      {LABEL_COLUMNS.map((label) => {
        const active = normalizeLabelValue(labels?.[label]) === 1;
        return (
          <span
            key={label}
            className={`label-chip ${active ? "active" : "inactive"}`}
            title={`${label}: ${active ? 1 : 0}`}
          >
            {label}:{active ? 1 : 0}
          </span>
        );
      })}
    </div>
  );
}

function buildEntryMap(entries) {
  return new Map(
    (entries || []).map((entry) => [`${entry.sentence_id}:${entry.user_id}`, entry]),
  );
}

function getLatestEntryForSentence(entries, sentenceId) {
  return (
    (entries || [])
      .filter((entry) => entry.sentence_id === sentenceId)
      .sort((a, b) => new Date(b.submitted_at || 0) - new Date(a.submitted_at || 0))[0] || null
  );
}

function getAnnotatorOrder(user) {
  const marker = `${user.name || ""} ${user.email || ""}`.toLowerCase();
  const match = marker.match(/annotator\s*([123])|annotator([123])/);
  return match ? Number(match[1] || match[2]) : 99;
}

const isActiveAnnotatorLike = isAssignmentAnnotator;

function isDatasetAnnotator(user, entryUserIds) {
  // A user who actually has saved answers still gets a column even without
  // an email, so real submitted work is never hidden.
  if (user?.id && entryUserIds.has(user.id)) return true;
  return isAssignmentAnnotator(user);
}

function buildAnnotatorColumns(users, entries) {
  const entryUserIds = new Set((entries || []).map((entry) => entry.user_id).filter(Boolean));
  const userMap = new Map((users || []).map((user) => [user.id, user]));
  const candidates = (users || [])
    .filter((user) => isDatasetAnnotator(user, entryUserIds))
    .map((user) => ({
      id: user.id,
      name: user.name || user.email || user.id,
      email: user.email || user.id,
      role: user.role || "annotator",
      reserved: false,
    }))
    .sort((a, b) => {
      const orderDiff = getAnnotatorOrder(a) - getAnnotatorOrder(b);
      if (orderDiff !== 0) return orderDiff;
      return String(a.name || a.email).localeCompare(String(b.name || b.email));
    });

  const columns = candidates.slice(0, 3);
  entryUserIds.forEach((userId) => {
    if (!columns.some((user) => user.id === userId)) {
      const user = userMap.get(userId);
      columns.push({
        id: userId,
        name: user?.name || user?.email || userId,
        email: user?.email || userId,
        role: user?.role || "annotator",
        reserved: false,
      });
    }
  });

  RESERVED_ANNOTATORS.forEach((reserved) => {
    if (columns.length < 3) columns.push(reserved);
  });

  return columns;
}
function sanitizeSearch(value) {
  return String(value || "").trim().replace(/[,%]/g, "");
}

export default function AssignTab() {
  const [normalizationData, setNormalizationData] = useState([]);
  const [reliabilityData, setReliabilityData] = useState([]);
  const [annotatorsData, setAnnotatorsData] = useState([]);
  const [counts, setCounts] = useState({ normalization: 0, reliability: 0 });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");
  const [deleting, setDeleting] = useState(false);
  const [resettingProgress, setResettingProgress] = useState(false);
  const [activeTab, setActiveTab] = useState("normalization");
  const [page, setPage] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [answeredOnly, setAnsweredOnly] = useState(false);
  const [readableAnswerCount, setReadableAnswerCount] = useState(0);

  const activeCount = activeTab === "normalization" ? counts.normalization : counts.reliability;
  const maxPage = Math.max(0, Math.ceil(activeCount / PAGE_SIZE) - 1);
  const activeRows = activeTab === "normalization" ? normalizationData : reliabilityData;

  const loadCounts = async () => {
    const [{ count: normalizationCount }, { count: reliabilityCount }] = await Promise.all([
      supabase
        .from("sentences")
        .select("id", { count: "exact", head: true }),
      supabase
        .from("sentences")
        .select("id", { count: "exact", head: true })
        .eq("in_reliability", true),
    ]);

    setCounts({
      normalization: normalizationCount || 0,
      reliability: reliabilityCount || 0,
    });
  };

  const ensureAssignments = async () => {
    const [normalizationCountResult, reliabilityCountResult, assignmentCountResult, usersResult] = await Promise.all([
      supabase.from("sentences").select("id", { count: "exact", head: true }),
      supabase.from("sentences").select("id", { count: "exact", head: true }).eq("in_reliability", true),
      supabase.from("assignments").select("id", { count: "exact", head: true }),
      supabase.from("users").select("id, name, email, role, status"),
    ]);

    const normalizationCount = normalizationCountResult.count || 0;
    const reliabilityCount = reliabilityCountResult.count || 0;
    const assignmentCount = assignmentCountResult.count || 0;
    const annotatorCount = Math.min((usersResult.data || []).filter(isActiveAnnotatorLike).length, 3);
    // Normalization covers every sentence (reliability rows are a subset), so
    // one normalization assignment per sentence, plus reliability labeling
    // assignments fanned out to each annotator.
    const expectedAssignments = annotatorCount > 0
      ? normalizationCount + reliabilityCount * annotatorCount
      : 0;

    if (expectedAssignments > 0 && assignmentCount !== expectedAssignments) {
      await createAssignments();
    }
  };
  const loadDataset = async () => {
    setLoading(true);
    setMessage("");

    // ensureAssignments() is best-effort background repair, not a
    // precondition for showing the sentences that already exist. If it
    // fails (e.g. a concurrent run raced it), surface the error but still
    // load and display the dataset below instead of leaving the page blank.
    try {
      await ensureAssignments();
    } catch (syncErr) {
      console.error("Assignment sync failed:", syncErr);
      setMessage(syncErr?.message || "Assignment sync failed; retry with Refresh.");
      setMessageType("error");
    }

    try {
      const cleanSearch = sanitizeSearch(searchQuery);
      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      const [annotatorsResponse] = await Promise.all([
        supabase
          .from("users")
          .select("id, name, email, role, status")
          .order("name"),
        loadCounts(),
      ]);

      if (annotatorsResponse.error) throw annotatorsResponse.error;
      const users = annotatorsResponse.data || [];

      const answeredEntriesResponse = activeTab === "normalization"
        ? await supabase
            .from("normalizations")
            .select("id, sentence_id, user_id, normalized_text, submitted_at")
        : await supabase
            .from("labelings")
            .select("id, sentence_id, user_id, labels, submitted_at");
      if (answeredEntriesResponse.error) throw answeredEntriesResponse.error;
      const readableEntries = answeredEntriesResponse.data || [];
      setReadableAnswerCount(readableEntries.length);
      const answeredSentenceIds = Array.from(
        new Set(readableEntries.map((entry) => entry.sentence_id).filter(Boolean)),
      );

      let sentenceQuery = supabase
        .from("sentences")
        .select("id, noisy_text, in_reliability, original_index", { count: "exact" })
        .order("original_index", { ascending: true });

      if (activeTab === "reliability") {
        sentenceQuery = sentenceQuery.eq("in_reliability", true);
      }

      if (answeredOnly) {
        if (answeredSentenceIds.length === 0) {
          setCounts((prev) => ({ ...prev, [activeTab]: 0 }));
          setAnnotatorsData(buildAnnotatorColumns(users, []));
          if (activeTab === "normalization") setNormalizationData([]);
          else setReliabilityData([]);
          setLoading(false);
          return;
        }
        sentenceQuery = sentenceQuery.in("id", answeredSentenceIds);
      }

      if (cleanSearch) {
        sentenceQuery = sentenceQuery.or(
          `id.ilike.%${cleanSearch}%,noisy_text.ilike.%${cleanSearch}%`,
        );
      }

      sentenceQuery = sentenceQuery.range(from, to);
      const { data: sentencesData, error: sentencesError, count } = await sentenceQuery;
      if (sentencesError) throw sentencesError;

      setCounts((prev) => ({
        ...prev,
        [activeTab]: count || 0,
      }));

      const sentenceIds = (sentencesData || []).map((sentence) => sentence.id);
      const entriesResponse = sentenceIds.length
        ? activeTab === "normalization"
          ? await supabase
              .from("normalizations")
              .select("id, sentence_id, user_id, normalized_text, submitted_at")
              .in("sentence_id", sentenceIds)
          : await supabase
              .from("labelings")
              .select("id, sentence_id, user_id, labels, submitted_at")
              .in("sentence_id", sentenceIds)
        : { data: [], error: null };

      if (entriesResponse.error) throw entriesResponse.error;
      const annotators = buildAnnotatorColumns(users, entriesResponse.data);
      setAnnotatorsData(annotators);
      const entryMap = buildEntryMap(entriesResponse.data);

      if (activeTab === "normalization") {
        setNormalizationData(
          (sentencesData || []).map((sentence) => ({
            id: sentence.id,
            sentenceId: sentence.id,
            originalText: sentence.noisy_text || "N/A",
            annotators: Object.fromEntries(
              annotators.map((annotator) => {
                const entry = entryMap.get(`${sentence.id}:${annotator.id}`) || (annotator.reserved ? getLatestEntryForSentence(entriesResponse.data, sentence.id) : null);
                return [
                  annotator.id,
                  {
                    annotationId: entry?.id || "",
                    normalizedText: entry?.normalized_text || "",
                    submittedAt: entry?.submitted_at || "",
                  },
                ];
              }),
            ),
          })),
        );
      } else {
        setReliabilityData(
          (sentencesData || []).map((sentence) => ({
            id: sentence.id,
            sentenceId: sentence.id,
            originalText: sentence.noisy_text || "N/A",
            annotators: Object.fromEntries(
              annotators.map((annotator) => {
                const entry = entryMap.get(`${sentence.id}:${annotator.id}`) || (annotator.reserved ? getLatestEntryForSentence(entriesResponse.data, sentence.id) : null);
                return [
                  annotator.id,
                  {
                    annotationId: entry?.id || "",
                    labels: entry?.labels || null,
                    submittedAt: entry?.submitted_at || "",
                  },
                ];
              }),
            ),
          })),
        );
      }
    } catch (err) {
      console.error(err);
      setMessage(err?.message || "Failed to load dataset view.");
      setMessageType("error");
    }

    setLoading(false);
  };


  const handleResetProgress = async () => {
    const confirmed = window.confirm(
      "Reset all annotator progress? This permanently deletes every saved normalization and reliability answer for all annotators. " +
        "The imported dataset and task assignments are NOT affected — annotators will see the same sentences, just with nothing answered yet. This cannot be undone.",
    );
    if (!confirmed) return;

    setResettingProgress(true);
    setMessage("");
    try {
      await resetAnnotatorProgress();
      await loadDataset();
      setMessage("Annotator progress reset. All saved answers were cleared; the dataset and assignments are untouched.");
      setMessageType("success");
    } catch (err) {
      console.error(err);
      setMessage(err?.message || "Failed to reset progress.");
      setMessageType("error");
    }
    setResettingProgress(false);
  };

  const handleDeleteAll = async () => {
    const confirmed = window.confirm(
      "Are you sure? This will delete ALL sentences, normalizations, labelings, and assignments. This cannot be undone.",
    );
    if (!confirmed) return;

    setDeleting(true);
    setMessage("");
    try {
      await deleteAllData();
      setMessage("All data deleted successfully.");
      setMessageType("success");
      setNormalizationData([]);
      setReliabilityData([]);
      setCounts({ normalization: 0, reliability: 0 });
    } catch (err) {
      console.error(err);
      setMessage(err?.message || "Failed to delete data.");
      setMessageType("error");
    }
    setDeleting(false);
  };

  const handleSearch = (event) => {
    event.preventDefault();
    setPage(0);
    setSearchQuery(searchInput);
  };

  const clearSearch = () => {
    setSearchInput("");
    setSearchQuery("");
    setPage(0);
  };

  useEffect(() => {
    loadDataset();
  }, [activeTab, page, searchQuery, answeredOnly]);

  useEffect(() => {
    setPage(0);
  }, [activeTab, answeredOnly]);

  const stats = useMemo(
    () => ({
      normalization: counts.normalization,
      reliability: counts.reliability,
      annotators: annotatorsData.length,
    }),
    [annotatorsData.length, counts.normalization, counts.reliability],
  );

  return (
    <div className="admin-tab-content admin-dataset-page">
      <div className="admin-page-header">
        <div>
          <h2 className="admin-tab-title text-gradient">Dataset Sheets</h2>
          <p className="admin-tab-desc">
            Review 20 sentences at a time. Search by sentence ID or noisy text,
            then inspect saved annotator responses side by side.
          </p>
        </div>
        <div className="admin-header-actions">
          <button className="btn btn-secondary" onClick={loadDataset} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </button>
          <button
            className="btn btn-secondary"
            onClick={handleResetProgress}
            disabled={resettingProgress}
            title="Delete every saved answer, keep the dataset and assignments"
          >
            <RotateCcw size={15} /> {resettingProgress ? "Resetting..." : "Reset Progress"}
          </button>
          <button
            className="btn btn-secondary"
            onClick={handleDeleteAll}
            disabled={deleting}
            title="Delete sentences, answers, and assignments — everything"
          >
            <Trash2 size={15} /> {deleting ? "Deleting..." : "Delete All Data"}
          </button>
        </div>
      </div>

      {message && (
        <div
          className={messageType === "error" ? "admin-error-msg" : "admin-success-msg"}
          style={{ marginBottom: "16px" }}
        >
          {message}
        </div>
      )}

      <div className="admin-success-msg" style={{ marginBottom: "16px" }}>
        Readable saved {activeTab === "normalization" ? "normalization answers" : "reliability labels"}: {readableAnswerCount.toLocaleString()}
      </div>

      <div className="admin-dataset-stats">
        <div className="admin-card admin-stat-card">
          <span>Normalization rows</span>
          <strong>{stats.normalization.toLocaleString()}</strong>
        </div>
        <div className="admin-card admin-stat-card">
          <span>Reliability rows</span>
          <strong>{stats.reliability.toLocaleString()}</strong>
        </div>
        <div className="admin-card admin-stat-card">
          <span>Annotators with columns</span>
          <strong>{stats.annotators.toLocaleString()}</strong>
        </div>
      </div>

      <div className="admin-card admin-dataset-shell">
        <div className="admin-tab-nav dataset-tab-nav">
          <button
            className={`admin-tab-btn ${activeTab === "normalization" ? "active" : ""}`}
            onClick={() => setActiveTab("normalization")}
          >
            Normalization ({counts.normalization.toLocaleString()})
          </button>
          <button
            className={`admin-tab-btn ${activeTab === "reliability" ? "active" : ""}`}
            onClick={() => setActiveTab("reliability")}
          >
            Reliability ({counts.reliability.toLocaleString()})
          </button>
        </div>

        <form className="dataset-search-bar" onSubmit={handleSearch}>
          <div className="dataset-search-field">
            <Search size={16} />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search sentence ID or text"
            />
          </div>
          <button className="btn btn-primary" type="submit">Search</button>
          {searchQuery && (
            <button className="btn btn-secondary" type="button" onClick={clearSearch}>
              Clear
            </button>
          )}
          <label className="dataset-filter-toggle">
            <input
              type="checkbox"
              checked={answeredOnly}
              onChange={(event) => {
                setAnsweredOnly(event.target.checked);
                setPage(0);
              }}
            />
            Answered only
          </label>
        </form>

        <div className="dataset-pager">
          <span>
            Showing {activeRows.length.toLocaleString()} of {activeCount.toLocaleString()} rows
            {searchQuery ? ` for "${searchQuery}"` : ""}
          </span>
          <div className="dataset-pager-actions">
            <button
              className="btn btn-secondary"
              onClick={() => setPage((value) => Math.max(0, value - 1))}
              disabled={page === 0 || loading}
            >
              Previous
            </button>
            <span>Page {page + 1} of {maxPage + 1}</span>
            <button
              className="btn btn-secondary"
              onClick={() => setPage((value) => Math.min(maxPage, value + 1))}
              disabled={page >= maxPage || loading}
            >
              Next
            </button>
          </div>
        </div>

        {loading ? (
          <div className="admin-loading">
            <span className="spinner-sm" /> Loading dataset...
          </div>
        ) : activeTab === "normalization" ? (
          <div className="admin-table-wrap dataset-table-wrap">
            <table className="admin-data-table dataset-table">
              <thead>
                <tr>
                  <th>Sentence ID</th>
                  <th>Original noisy text</th>
                  {annotatorsData.map((annotator, index) => (
                    <th key={annotator.id}>
                      <div>{annotatorTitle(index)}</div>
                      <div className="admin-table-sub">{annotatorSubtitle(annotator, index)}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {normalizationData.length === 0 ? (
                  <tr>
                    <td colSpan={2 + annotatorsData.length} className="admin-empty-cell">
                      No normalization rows found.
                    </td>
                  </tr>
                ) : (
                  normalizationData.map((row) => (
                    <tr key={row.id}>
                      <td className="admin-table-main">{row.sentenceId}</td>
                      <td className="admin-table-text dataset-source-cell">{row.originalText}</td>
                      {annotatorsData.map((annotator) => {
                        const data = row.annotators[annotator.id];
                        return (
                          <td key={annotator.id} className="admin-table-text dataset-answer-cell">
                            <span className={data?.normalizedText ? "dataset-cell-value" : "dataset-cell-pending"}>
                              {data?.normalizedText || "Pending"}
                            </span>
                            {data?.annotationId && (
                              <span className="dataset-cell-meta">Norm ID: {data.annotationId}</span>
                            )}
                            {data?.submittedAt && (
                              <span className="dataset-cell-meta">Saved: {new Date(data.submittedAt).toLocaleString()}</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="admin-table-wrap dataset-table-wrap">
            <table className="admin-data-table dataset-table reliability-sheet-table">
              <thead>
                <tr>
                  <th>Rel ID</th>
                  <th>Original noisy text</th>
                  {annotatorsData.map((annotator, index) => (
                    <th key={annotator.id}>
                      <div>{annotatorTitle(index)}</div>
                      <div className="admin-table-sub">{annotatorSubtitle(annotator, index)}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {reliabilityData.length === 0 ? (
                  <tr>
                    <td colSpan={2 + annotatorsData.length} className="admin-empty-cell">
                      No reliability rows found.
                    </td>
                  </tr>
                ) : (
                  reliabilityData.map((row) => (
                    <tr key={row.id}>
                      <td className="admin-table-main">{row.sentenceId}</td>
                      <td className="admin-table-text dataset-source-cell">{row.originalText}</td>
                      {annotatorsData.map((annotator) => {
                        const data = row.annotators[annotator.id];
                        return (
                          <td key={annotator.id} className="dataset-label-cell">
                            {data?.labels ? (
                              <>
                                <LabelVector labels={data.labels} />
                                {data?.annotationId && (
                                  <span className="dataset-cell-meta">Label ID: {data.annotationId}</span>
                                )}
                                {data?.submittedAt && (
                                  <span className="dataset-cell-meta">Saved: {new Date(data.submittedAt).toLocaleString()}</span>
                                )}
                              </>
                            ) : (
                              <span className="dataset-cell-pending">{"Pending"}</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

