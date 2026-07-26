import React, { useState, useEffect, useCallback } from "react";
import { labelDictionary } from "../data/rules";
import { getLabelExamples } from "../data/labelExamples";
import CommonWordsReference from "./CommonWordsReference";
import SentencePicker from "./SentencePicker";
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle,
  Clock,
  AlertCircle,
  ListChecks,
  PanelRightOpen,
  X,
} from "lucide-react";
import {
  getSentencesForAnnotator,
  saveLabeling,
  loadExistingLabeling,
  upsertUserProfile,
} from "../lib/supabaseData";
import { buildAnsweredReliabilitySentences } from "../lib/answeredSentences";
import {
  loadTaskProgress,
  resolveInitialSentenceIndex,
  saveTaskProgress,
} from "../lib/progressPersistence";
import { supabase } from "../lib/supabase";
import { saveBeforeNavigation } from "../lib/saveBeforeNavigation";
import { isEscapeKey } from "../lib/dialogKeyboard";
import { attachSequenceNumbers } from "../lib/sentenceNumbers";
import { buildUnansweredIdSnapshot, filterBySnapshot } from "../lib/unansweredSnapshot";

function SaveStatusBadge({ status }) {
  if (status === "saved")
    return (
      <span className="save-badge saved">
        <CheckCircle size={13} /> All saved
      </span>
    );
  if (status === "saving")
    return (
      <span className="save-badge saving">
        <span className="spinner-xs" /> Saving...</span>
    );
  if (status === "unsaved")
    return (
      <span className="save-badge unsaved">
        <Clock size={13} /> Unsaved changes
      </span>
    );
  if (status === "error")
    return (
      <span className="save-badge error">
        <AlertCircle size={13} /> Save failed
      </span>
    );
  return null;
}

export default function ReliabilityLabelingTask({ user, userProfile }) {
  const [sentences, setSentences] = useState([]); // same order for every annotator
  const [annotations, setAnnotations] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [labels, setLabels] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveStatus, setSaveStatus] = useState("saved");
  const [lastSaveError, setLastSaveError] = useState("");
  const [showUnansweredOnly, setShowUnansweredOnly] = useState(false);
  const [unansweredSnapshot, setUnansweredSnapshot] = useState(null);
  const [showUnansweredPicker, setShowUnansweredPicker] = useState(false);
  const [showAnsweredPicker, setShowAnsweredPicker] = useState(false);
  const [sidebarView, setSidebarView] = useState("labels"); // "labels" | "words"
  const [showExpandedGuide, setShowExpandedGuide] = useState(false);
  const latestSaveRef = React.useRef(Promise.resolve({ saved: true }));
  const progressKey = user?.uid ? `tahimik-progress:${user.uid}:reliability` : "";
  const progressIdKey = user?.uid
    ? `tahimik-progress:${user.uid}:reliability:selected-id`
    : "";
  const progressServerSaveRef = React.useRef(null);
  const currentSentenceIdRef = React.useRef(null);

  useEffect(() => {
    if (!showExpandedGuide) return undefined;

    const handleKeyDown = (event) => {
      if (isEscapeKey(event)) setShowExpandedGuide(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showExpandedGuide]);


  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      setLoadError("");
      try {
        // Same order for every annotator (original_index, from
        // getSentencesForAnnotator) rather than a per-annotator shuffle, so
        // completed sentence sets overlap as annotators progress instead of
        // only converging once everyone finishes their own random order.
        const ordered = attachSequenceNumbers(
          await getSentencesForAnnotator(userProfile, "reliability"),
        );
        const existing = await loadExistingLabeling(user.uid);
        const annMap = Object.fromEntries(
          existing.map((entry) => [entry.sentence_id, entry]),
        );

        const savedIndex = Number(window.localStorage.getItem(progressKey) || 0);
        const savedSentenceId = progressIdKey
          ? window.localStorage.getItem(progressIdKey)
          : "";
        const remoteSentenceId = await loadTaskProgress(
          supabase,
          user.uid,
          "reliability",
        );
        setSentences(ordered);
        setAnnotations(annMap);
        setCurrentIndex(
          resolveInitialSentenceIndex({
            sentences: ordered,
            remoteSentenceId,
            localSentenceId: savedSentenceId,
            localIndex: savedIndex,
          }),
        );
      } catch (err) {
        console.error("Failed to load reliability sentences:", err);
        setLoadError(
          err.message || "Failed to load sentences. Check Firestore rules.",
        );
      }
      setLoading(false);
    };

    loadData();
  }, [user.uid, progressKey, progressIdKey]);

  
  const isReliabilityAnswered = (sentenceId) => {
    const entry = annotations[sentenceId];
    return Boolean(entry);
  };

  const unansweredSentences = sentences.filter(
    (sentence) => !isReliabilityAnswered(sentence.id),
  );
  const answeredSentences = buildAnsweredReliabilitySentences({
    sentences,
    annotations,
  });
  const visibleSentences = showUnansweredOnly
    ? filterBySnapshot(sentences, unansweredSnapshot)
    : sentences;
  const visibleIndex = Math.min(currentIndex, Math.max(visibleSentences.length - 1, 0));
  const currentSentence = visibleSentences[visibleIndex];
    useEffect(() => {
    if (progressKey && sentences.length > 0 && !showUnansweredOnly) {
      window.localStorage.setItem(progressKey, String(currentIndex));
    }
  }, [currentIndex, progressKey, sentences.length, showUnansweredOnly]);

  useEffect(() => {
    const sentenceId = currentSentence?.id;
    if (!sentenceId) return;
    currentSentenceIdRef.current = sentenceId;
    if (progressIdKey) {
      window.localStorage.setItem(progressIdKey, String(sentenceId));
    }
    clearTimeout(progressServerSaveRef.current);
    progressServerSaveRef.current = setTimeout(() => {
      saveTaskProgress(supabase, user.uid, "reliability", sentenceId);
    }, 1000);
  }, [currentSentence?.id, progressIdKey, user.uid]);

  useEffect(() => {
    return () => {
      clearTimeout(progressServerSaveRef.current);
      const sentenceId = currentSentenceIdRef.current;
      if (user?.uid && sentenceId) {
        saveTaskProgress(supabase, user.uid, "reliability", sentenceId);
      }
    };
  }, [user?.uid]);

  useEffect(() => {
    if (sentences.length === 0) return;
    const s = currentSentence;
    if (!s) {
      setLabels({});
      return;
    }
    const existing = annotations[s.id] || {};
    const labelValues = existing.labels || {};
    const initial = {};
    labelDictionary.forEach((l) => {
      initial[l.id] =
        labelValues[l.id] === 1 ||
        labelValues[l.id] === true ||
        labelValues[l.id] === "1";
    });
    setLabels(initial);
  }, [currentSentence?.id, annotations]);

  
  const saveAnnotation = useCallback(
    async (sentenceId, labelState) => {
      if (!sentenceId) return;
      setSaveStatus("saving");
      setLastSaveError("");
      try {
        const labels = {};
        labelDictionary.forEach((label) => {
          labels[label.id] = labelState[label.id] ? 1 : 0;
        });
        await upsertUserProfile({
          id: user.uid,
          email: user.email,
          name: userProfile?.name || user.displayName || user.email,
          photoURL: user.photoURL,
          role: userProfile?.role || user.role || "annotator",
          reliabilityShuffleOrder: userProfile?.reliabilityShuffleOrder || null,
        });
        const result = await saveLabeling(user.uid, sentenceId, labels, false);
        const savedEntry = result?.data || null;
        const data = {
          sentence_id: sentenceId,
          labels,
          submitted_at: savedEntry?.submitted_at || new Date().toISOString(),
        };
        setAnnotations((prev) => ({ ...prev, [sentenceId]: data }));
        setSaveStatus("saved");
        return data;
      } catch (err) {
        console.error("Save failed", err);
        setLastSaveError(err?.message || "Save failed. Check Supabase permissions and network.");
        setSaveStatus("error");
        return null;
      }
    },
    [user.uid, user.email, user.displayName, user.photoURL, user.role, userProfile],
  );

  
  const handleToggle = (labelId) => {
    const newLabels = { ...labels, [labelId]: !labels[labelId] };
    setLabels(newLabels);
    setSaveStatus("unsaved");
    
    const sid = currentSentence?.id;
    if (sid) {
      latestSaveRef.current = latestSaveRef.current
        .catch(() => null)
        .then(() => saveAnnotation(sid, newLabels));
    }
  };

  const handleUnansweredToggle = (checked) => {
    const activeSentenceId = currentSentence?.id;

    if (checked) {
      setUnansweredSnapshot(
        buildUnansweredIdSnapshot(sentences, (id) => Boolean(annotations[id])),
      );
      setShowUnansweredOnly(true);
      setCurrentIndex(0);
      return;
    }

    const fullIndex = sentences.findIndex((sentence) => sentence.id === activeSentenceId);
    setShowUnansweredOnly(false);
    setUnansweredSnapshot(null);
    setCurrentIndex(fullIndex >= 0 ? fullIndex : 0);
  };

  const navigate = async (dir) => {
    await saveBeforeNavigation(() => latestSaveRef.current, () => {
      setCurrentIndex((prev) => {
        const next = Math.max(0, Math.min(visibleSentences.length - 1, prev + dir));
        if (progressKey && !showUnansweredOnly) window.localStorage.setItem(progressKey, String(next));
        return next;
      });
    });
  };

  const handleJumpToSentence = async (sentenceId) => {
    await saveBeforeNavigation(() => latestSaveRef.current, () => {
      const index = visibleSentences.findIndex((sentence) => sentence.id === sentenceId);
      const target = Math.max(0, index);
      setCurrentIndex(target);
      if (progressKey && !showUnansweredOnly) window.localStorage.setItem(progressKey, String(target));
    });
    setShowUnansweredPicker(false);
  };

  const handleJumpToAnswered = async (sentenceId) => {
    await saveBeforeNavigation(() => latestSaveRef.current, () => {
      const index = sentences.findIndex(
        (sentence) => String(sentence.id) === String(sentenceId),
      );
      setShowUnansweredOnly(false);
      setUnansweredSnapshot(null);
      setCurrentIndex(Math.max(0, index));
    });
    setShowAnsweredPicker(false);
  };

  useEffect(() => {
    setCurrentIndex((current) =>
      Math.min(current, Math.max(visibleSentences.length - 1, 0)),
    );
  }, [visibleSentences.length]);

  const doneCount = Object.keys(annotations).length;

  
  if (loading) {
    return (
      <div className="task-waiting">
        <span className="spinner-lg" />
        <p style={{ marginTop: "16px", color: "var(--text-secondary)" }}>
          Loading reliability sentences...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="task-waiting">
        <AlertCircle
          size={48}
          style={{ color: "var(--danger)", opacity: 0.6, marginBottom: "16px" }}
        />
        <h3>Failed to load sentences</h3>
        <p
          style={{
            fontSize: "0.85rem",
            marginTop: "8px",
            maxWidth: "500px",
            wordBreak: "break-word",
          }}
        >
          {loadError}
        </p>
        <button
          className="btn btn-secondary"
          style={{ marginTop: "20px" }}
          onClick={() => window.location.reload()}
        >
          Retry
        </button>
      </div>
    );
  }

  if (sentences.length === 0) {
    return (
      <div className="task-waiting">
        <Clock size={48} style={{ opacity: 0.3, marginBottom: "16px" }} />
        <h3>No reliability sentences yet</h3>
        <p>Ask the admin to import them.</p>
      </div>
    );
  }


  return (
    <div className="main-content">
      <div className="workspace glass-panel workspace-panel">
        <div className="task-surface">
          {/* Header */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "16px",
              flexWrap: "wrap",
              gap: "12px",
            }}
          >
            <div>
              <h2 className="text-gradient">Reliability Labeling Task</h2>
              <div
                style={{
                  fontSize: "0.85rem",
                  color: "var(--text-secondary)",
                  marginTop: "4px",
                }}
              >
                {doneCount.toLocaleString()} /{" "}
                {sentences.length.toLocaleString()} done
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
              <label className="task-filter-toggle">
                <input
                  type="checkbox"
                  checked={showUnansweredOnly}
                  onChange={(event) => {
                    handleUnansweredToggle(event.target.checked);
                  }}
                />
                Unanswered only
              </label>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowUnansweredPicker(true)}
                style={{ padding: "7px 12px", fontSize: "0.85rem" }}
                title="Browse unanswered sentences by ID or preview"
              >
                <ListChecks size={15} /> Browse Unanswered ({unansweredSentences.length.toLocaleString()})
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowAnsweredPicker(true)}
                style={{ padding: "7px 12px", fontSize: "0.85rem" }}
                title="Browse answered sentences and their labels"
              >
                <CheckCircle size={15} /> Browse Answered ({answeredSentences.length.toLocaleString()})
              </button>
              <SaveStatusBadge status={saveStatus} />
              {lastSaveError && (
                <span className="save-badge error"><AlertCircle size={13} /> {lastSaveError}</span>
              )}
            </div>
          </div>

          {/* Progress bar */}
          <div className="progress-bar-track" style={{ marginBottom: "20px" }}>
            <div
              className="progress-bar-fill"
              style={{ width: `${(doneCount / sentences.length) * 100}%` }}
            />
          </div>

          {/* Sentence counter */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginBottom: "8px",
            }}
          >
            <span
              style={{ color: "var(--text-secondary)", fontSize: "0.85rem" }}
            >
              Sentence {visibleSentences.length === 0 ? 0 : currentIndex + 1} of {visibleSentences.length.toLocaleString()}
              {showUnansweredOnly ? " unanswered" : ""}
              {currentSentence?.seq ? ` - No. ${currentSentence.seq}` : ""}
              {currentSentence?.id ? ` - Rel ID: ${currentSentence.id}` : ""}
            </span>
            {isReliabilityAnswered(currentSentence?.id) && (
              <span
                style={{
                  color: "var(--success)",
                  fontSize: "0.85rem",
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <CheckCircle size={13} /> Answered
              </span>
            )}
          </div>

          {/* Original sentence */}
          <div style={{ marginBottom: "24px" }}>
            <h4
              style={{
                color: "var(--text-secondary)",
                marginBottom: "8px",
                textTransform: "uppercase",
                fontSize: "0.8rem",
                letterSpacing: "0.05em",
              }}
            >
              Original Noisy Sentence
            </h4>
            <div
              style={{
                fontSize: "0.96rem",
                fontWeight: "500",
                padding: "16px",
                background: "rgba(15, 23, 42, 0.05)",
                color: "var(--text-secondary)",
                borderRadius: "var(--radius-md)",
                lineHeight: "1.6",
              }}
            >
              {currentSentence?.noisy_text || currentSentence?.text || "N/A"}
            </div>
          </div>

          {/* Noise category toggles */}
          <h4
            style={{
              color: "var(--text-secondary)",
              marginBottom: "16px",
              textTransform: "uppercase",
              fontSize: "0.8rem",
              letterSpacing: "0.05em",
            }}
          >
            Noise Categories Present
          </h4>
          <div className="toggle-grid">
            {labelDictionary.map((label) => (
              <div
                key={label.id}
                className={`toggle-item ${labels[label.id] ? "active" : ""}`}
                onClick={() => handleToggle(label.id)}
              >
                <div style={{ fontWeight: "500", fontSize: "0.95rem" }}>
                  {label.id}
                </div>
                <div className="toggle-switch" />
              </div>
            ))}
          </div>

          {/* Navigation */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginTop: "32px",
            }}
          >
            <button
              className="btn btn-secondary"
              onClick={() => navigate(-1)}
              disabled={currentIndex === 0 || visibleSentences.length === 0}
            >
              <ChevronLeft size={18} /> Previous
            </button>
            <button
              className="btn btn-primary"
              onClick={() => navigate(1)}
              disabled={
                currentIndex >= visibleSentences.length - 1 || visibleSentences.length === 0
              }
            >
              Next <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* Label Dictionary / Common Words Sidebar */}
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
              onClick={() => setSidebarView("labels")}
            >
              Labels
            </button>
            <button
              type="button"
              className={`sidebar-tab-btn ${sidebarView === "words" ? "active" : ""}`}
              onClick={() => setSidebarView("words")}
            >
              Common Words
            </button>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowExpandedGuide(true)}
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

      {showExpandedGuide && (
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
                onClick={() => setShowExpandedGuide(false)}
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
      )}
      <SentencePicker
        open={showUnansweredPicker}
        onClose={() => setShowUnansweredPicker(false)}
        sentences={unansweredSentences}
        onSelect={handleJumpToSentence}
      />
      <SentencePicker
        open={showAnsweredPicker}
        onClose={() => setShowAnsweredPicker(false)}
        sentences={answeredSentences}
        onSelect={handleJumpToAnswered}
        title="Answered Sentences"
        subtitleSuffix="answered so far. Click one to jump straight to it."
        emptyMessage="No answered sentences yet."
        showAnswer
      />
    </div>
  );
}








