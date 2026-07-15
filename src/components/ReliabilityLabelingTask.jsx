import React, { useState, useEffect, useCallback } from "react";
import { labelDictionary } from "../data/rules";
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle,
  Clock,
  AlertCircle,
} from "lucide-react";
import {
  getSentencesForAnnotator,
  saveLabeling,
  loadExistingLabeling,
  upsertUserProfile,
} from "../lib/supabaseData";
import { saveBeforeNavigation } from "../lib/saveBeforeNavigation";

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

// Fisher-Yates shuffle (returns new array)
function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function ReliabilityLabelingTask({ user, userProfile }) {
  const [sentences, setSentences] = useState([]); // shuffled order
  const [annotations, setAnnotations] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [labels, setLabels] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveStatus, setSaveStatus] = useState("saved");
  const [lastSaveError, setLastSaveError] = useState("");
  const [showUnansweredOnly, setShowUnansweredOnly] = useState(false);
  const latestSaveRef = React.useRef(Promise.resolve({ saved: true }));
  const progressKey = user?.uid ? `tahimik-progress:${user.uid}:reliability` : "";

  
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      setLoadError("");
      try {
        const rawSentences = await getSentencesForAnnotator(
          userProfile,
          "reliability",
        );

        let shuffledIds = userProfile?.reliabilityShuffleOrder;
        if (!shuffledIds || shuffledIds.length !== rawSentences.length) {
          const shuffled = shuffleArray(rawSentences.map((s) => s.id));
          shuffledIds = shuffled;
          await upsertUserProfile({
            id: user.uid,
            email: user.email,
            name: user.displayName,
            photoURL: user.photoURL,
            role: userProfile?.role || "annotator",
            reliabilityShuffleOrder: shuffledIds,
          });
        }

        const idToSentence = Object.fromEntries(
          rawSentences.map((s) => [s.id, s]),
        );
        const ordered = shuffledIds
          .map((id) => idToSentence[id])
          .filter(Boolean);
        const existing = await loadExistingLabeling(user.uid);
        const annMap = Object.fromEntries(
          existing.map((entry) => [entry.sentence_id, entry]),
        );

        const savedIndex = Number(window.localStorage.getItem(progressKey) || 0);
        setSentences(ordered);
        setAnnotations(annMap);
        setCurrentIndex(Math.max(0, Math.min(ordered.length - 1, savedIndex)));
      } catch (err) {
        console.error("Failed to load reliability sentences:", err);
        setLoadError(
          err.message || "Failed to load sentences. Check Firestore rules.",
        );
      }
      setLoading(false);
    };

    loadData();
  }, [user.uid, userProfile?.reliabilityShuffleOrder, progressKey]);

  
  const isReliabilityAnswered = (sentenceId) => {
    const entry = annotations[sentenceId];
    return Boolean(entry);
  };

  const visibleSentences = showUnansweredOnly
    ? sentences.filter((sentence) => !isReliabilityAnswered(sentence.id))
    : sentences;
  const visibleIndex = Math.min(currentIndex, Math.max(visibleSentences.length - 1, 0));
  const currentSentence = visibleSentences[visibleIndex];
    useEffect(() => {
    if (progressKey && sentences.length > 0 && !showUnansweredOnly) {
      window.localStorage.setItem(progressKey, String(currentIndex));
    }
  }, [currentIndex, progressKey, sentences.length, showUnansweredOnly]);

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
      setShowUnansweredOnly(true);
      setCurrentIndex(0);
      return;
    }

    const fullIndex = sentences.findIndex((sentence) => sentence.id === activeSentenceId);
    setShowUnansweredOnly(false);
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

  useEffect(() => {
    if (showUnansweredOnly) {
      setCurrentIndex(0);
      return;
    }
    setCurrentIndex((current) => Math.min(current, Math.max(visibleSentences.length - 1, 0)));
  }, [showUnansweredOnly, visibleSentences.length]);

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
              {currentSentence?.id ? ` - Rel ID: ${currentSentence.id}` : ""}
            </span>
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
              disabled={currentIndex === sentences.length - 1}
            >
              Next <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* Label Dictionary Sidebar */}
      <div className="sidebar glass-panel">
        <h3
          style={{
            marginBottom: "16px",
            borderBottom: "1px solid var(--panel-border)",
            paddingBottom: "12px",
          }}
        >
          Label Dictionary
        </h3>
        {labelDictionary.map((label, idx) => (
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
        ))}
      </div>
    </div>
  );
}








