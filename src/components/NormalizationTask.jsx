import React, { useCallback, useEffect, useRef, useState } from "react";
import { normalizationRules } from "../data/rules";
import CommonWordsReference from "./CommonWordsReference";
import SentencePicker from "./SentencePicker";
import {
  AlertCircle,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  ListChecks,
  PanelRightOpen,
  Save,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  getSentencesForAnnotator,
  loadExistingNormalization,
  saveNormalization,
  upsertUserProfile,
} from "../lib/supabaseData";
import {
  buildNormalizationVisibleSentences,
  getNextNormalizationIndex,
  getNormalizationText,
  isNormalizationEntryAnswered,
} from "../lib/normalizationQueue";
import { buildAnsweredNormalizationSentences } from "../lib/answeredSentences";
import {
  loadTaskProgress,
  resolveInitialSentenceIndex,
  saveTaskProgress,
} from "../lib/progressPersistence";
import { supabase } from "../lib/supabase";
import { saveBeforeNavigation } from "../lib/saveBeforeNavigation";
import { isEscapeKey } from "../lib/dialogKeyboard";
import { attachSequenceNumbers } from "../lib/sentenceNumbers";

const DEBOUNCE_MS = 2000;
const NORMALIZATION_GUIDE_ROWS = [
  {
    normalize: "The full form is clear and the shortcut mainly saves typing.",
    preserve:
      "Recognized acronym, initialism, proper-name abbreviation, or reaction marker.",
    before: "pls help me / bkt siya",
    after: "please help me / bakit siya",
  },
  {
    normalize:
      "Only if there is a formal expansion rule and tone is unchanged.",
    preserve:
      "Known organization, place, disease, program acronym, or reaction marker.",
    before: "OMG ang lala / PUP student ako",
    after: "OMG ang lala / PUP student ako",
  },
  {
    normalize: "The intended word is obvious from context.",
    preserve:
      "The intended word is unclear or multiple standard words are possible.",
    before: "bahat namin / aple",
    after: "bahay namin / apple",
  },
  {
    normalize:
      "Missing letter is clear and the result has an accepted base form.",
    preserve:
      "The omission is part of slang, identity, or the target word is uncertain.",
    before: "kaw ba yan / kumua siya",
    after: "ikaw ba yan / kumuha siya",
  },
  {
    normalize: "The number or symbol replaces a clear sound or repeated unit.",
    preserve: "It is a username, hashtag, code, brand, or proper name.",
    before: "d2 ako / gus2 ko / ku2ha",
    after: "dito ako / gusto ko / kukuha",
  },
  {
    normalize: "Repetition only lengthens an otherwise clear word.",
    preserve:
      "Repetition is part of a proper name, username, or unclear base form.",
    before: "grabeeee naman / cuteee",
    after: "grabe naman / cute",
  },
  {
    normalize: "Casing is accidental, mixed, or hurts readability.",
    preserve: "Valid acronym, initialism, or intentionally emphatic all-caps.",
    before: "aNG Ganda niya",
    after: "Ang ganda niya",
  },
  {
    normalize:
      "Fix casing only after protected leading items; do not capitalize just because a sentence starts with username, hashtag, URL, emoji, acronym, or stylized name.",
    preserve:
      "Starting item is a valid acronym, username, hashtag, URL, emoji, emoticon, code-like text, or stylized proper name.",
    before:
      "😭 sakit naman\n@ANON kaw ba yan\niPhone gamit ko\nOMG ang lala",
    after:
      "😭 sakit naman\n@ANON ikaw ba yan\niPhone gamit ko\nOMG ang lala",
  },
  {
    normalize: "Not applicable.",
    preserve:
      "All-caps clearly signals shouting, anger, excitement, or strong emotion.",
    before: "AYOKO NA",
    after: "AYOKO NA",
  },
  {
    normalize:
      "Punctuation breaks readability, creates false pauses, or is accidentally repeated.",
    preserve: "Terminal expressive punctuation carries tone.",
    before: "hindi,,,, bagay kayo",
    after: "hindi, bagay kayo",
  },
  {
    normalize:
      "Only normalize punctuation that is clearly accidental and not expressive.",
    preserve:
      "It expresses shock, anger, sarcasm, excitement, doubt, or intensity.",
    before: "ayoko na!!! / bakit???",
    after: "ayoko na!!! / bakit???",
  },
  {
    normalize: "Do not normalize by adding punctuation.",
    preserve:
      "The sentence has no final period, question mark, or exclamation mark.",
    before: "di ko alam bakit ganun",
    after: "hindi ko alam bakit ganoon",
  },
  {
    normalize: "Only fix noise around Tagalog or English words.",
    preserve: "Tagalog-English mix is meaningful and natural.",
    before: "di ko gets yan",
    after: "hindi ko gets yan",
  },
  {
    normalize:
      "Affix-root boundary is unclear, missing, or inconsistently hyphenated.",
    preserve: "The English root and Filipino affix are meaningful and natural.",
    before: "nagconnect ako / mag review tayo",
    after: "nag-connect ako / mag-review tayo",
  },
  {
    normalize:
      "Only fix spelling noise around slang if the slang itself is intended.",
    preserve: "It carries identity, humor, tone, or community meaning.",
    before: "lodi ang galing / charot lang",
    after: "lodi ang galing / charot lang",
  },
  {
    normalize:
      "Never convert emoji to words unless the task explicitly requires it.",
    preserve: "Emoji conveys emotion, sentiment, tone, or pragmatic meaning.",
    before:
      "sakit 😭 / haha 😂",
    after:
      "sakit 😭 / haha 😂",
  },
  {
    normalize: "Not applicable.",
    preserve: "Always preserve original uncertainty and flag for adjudication.",
    before: "bhay ko siya",
    after: "NEEDS_REVIEW",
  },
];

function SaveStatusBadge({ status }) {
  if (status === "saved") {
    return (
      <span className="save-badge saved">
        <CheckCircle size={13} /> All saved
      </span>
    );
  }
  if (status === "saving") {
    return (
      <span className="save-badge saving">
        <span className="spinner-xs" /> Saving...
      </span>
    );
  }
  if (status === "unsaved") {
    return (
      <span className="save-badge unsaved">
        <Clock size={13} /> Unsaved changes
      </span>
    );
  }
  if (status === "error") {
    return (
      <span className="save-badge error">
        <AlertCircle size={13} /> Save failed
      </span>
    );
  }
  return null;
}

export default function NormalizationTask({ user, userProfile }) {
  const [sentences, setSentences] = useState([]);
  const [annotations, setAnnotations] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedSentenceId, setSelectedSentenceId] = useState("");
  const [inputValue, setInputValue] = useState("");
  const [draftValues, setDraftValues] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveStatus, setSaveStatus] = useState("saved");
  const [pasteWarning, setPasteWarning] = useState("");
  const [lastSaveError, setLastSaveError] = useState("");
  const [showRulesGuide, setShowRulesGuide] = useState(false);
  const [sidebarView, setSidebarView] = useState("rules"); // "rules" | "words"
  const [showUnansweredOnly, setShowUnansweredOnly] = useState(false);
  const [showUnansweredPicker, setShowUnansweredPicker] = useState(false);
  const [showAnsweredPicker, setShowAnsweredPicker] = useState(false);
  const [pinnedSentenceId, setPinnedSentenceId] = useState("");
  const [answeredInUnansweredIds, setAnsweredInUnansweredIds] = useState(
    () => new Set(),
  );
  const debounceRef = useRef(null);
  const progressServerSaveRef = useRef(null);
  const pasteWarningTimeoutRef = useRef(null);
  const currentIdRef = useRef(null);
  const inputValueRef = useRef("");
  const draftValuesRef = useRef({});
  const annotationsRef = useRef({});
  const progressKey = user?.uid
    ? `tahimik-progress:${user.uid}:normalization`
    : "";
  const progressIdKey = user?.uid
    ? `tahimik-progress:${user.uid}:normalization:selected-id`
    : "";
  useEffect(() => {
    if (!showRulesGuide) return undefined;

    const handleKeyDown = (event) => {
      if (isEscapeKey(event)) setShowRulesGuide(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showRulesGuide]);

  const setDraftValueForSentence = useCallback((sentenceId, text) => {
    if (!sentenceId) return;
    const nextDraftValues = {
      ...draftValuesRef.current,
      [sentenceId]: text,
    };
    draftValuesRef.current = nextDraftValues;
    setDraftValues(nextDraftValues);
  }, []);
  useEffect(() => {
    if (!user?.uid || !userProfile?.id) return;

    const loadData = async () => {
      setLoading(true);
      setLoadError("");
      try {
        const sentList = attachSequenceNumbers(
          await getSentencesForAnnotator(userProfile, "normalization"),
        );
        const existing = await loadExistingNormalization(user.uid);
        const annMap = Object.fromEntries(
          existing.map((entry) => [entry.sentence_id, entry]),
        );

        const savedSentenceId = progressIdKey
          ? window.localStorage.getItem(progressIdKey)
          : "";
        const savedIndex = Number(
          window.localStorage.getItem(progressKey) || 0,
        );
        const draftMap = Object.fromEntries(
          existing.map((entry) => [
            entry.sentence_id,
            entry.normalizedText || entry.normalized_text || "",
          ]),
        );

        annotationsRef.current = annMap;
        draftValuesRef.current = draftMap;
        const remoteSentenceId = await loadTaskProgress(
          supabase,
          user.uid,
          "normalization",
        );
        const initialIndex = resolveInitialSentenceIndex({
          sentences: sentList,
          remoteSentenceId,
          localSentenceId: savedSentenceId,
          localIndex: savedIndex,
        });
        setSentences(sentList);
        setAnnotations(annMap);
        setDraftValues(draftMap);
        setCurrentIndex(initialIndex);
        setSelectedSentenceId(sentList[initialIndex]?.id || "");
      } catch (err) {
        console.error("Failed to load sentences:", err);
        setLoadError(err.message || "Failed to load assigned sentences.");
      }
      setLoading(false);
    };

    loadData();
  }, [user.uid, userProfile?.id, progressKey, progressIdKey]);

  useEffect(() => {
    if (progressKey && sentences.length > 0 && !showUnansweredOnly) {
      window.localStorage.setItem(progressKey, String(currentIndex));
    }
  }, [currentIndex, progressKey, sentences.length, showUnansweredOnly]);

  useEffect(() => {
    if (progressIdKey && currentIdRef.current) {
      window.localStorage.setItem(progressIdKey, String(currentIdRef.current));
    }
  }, [currentIndex, progressIdKey, selectedSentenceId]);

  useEffect(() => {
    return () => {
      clearTimeout(debounceRef.current);

      const sentenceId = currentIdRef.current;
      if (progressIdKey && sentenceId) {
        window.localStorage.setItem(progressIdKey, String(sentenceId));
      }

      clearTimeout(progressServerSaveRef.current);
      if (user?.uid && sentenceId) {
        saveTaskProgress(supabase, user.uid, "normalization", sentenceId);
      }

      if (!user?.uid || !sentenceId) return;

      const text = inputValueRef.current;
      const savedEntry =
        annotationsRef.current[sentenceId] ||
        annotationsRef.current[String(sentenceId)];
      const savedText =
        savedEntry?.normalizedText ?? savedEntry?.normalized_text ?? "";

      if (text === savedText) return;

      saveNormalization(user.uid, sentenceId, text, false, "").catch((err) => {
        console.error("Final normalization save failed:", err);
      });
    };
  }, [progressIdKey, user?.uid]);

  const saveAnnotation = useCallback(
    async (sentenceId, text) => {
      if (!sentenceId) return;
      setSaveStatus("saving");
      setLastSaveError("");
      try {
        await upsertUserProfile({
          id: user.uid,
          email: user.email,
          name: userProfile?.name || user.displayName || user.email,
          photoURL: user.photoURL,
          role: userProfile?.role || user.role || "annotator",
          reliabilityShuffleOrder: userProfile?.reliabilityShuffleOrder || null,
        });
        const result = await saveNormalization(
          user.uid,
          sentenceId,
          text,
          false,
          "",
        );
        const savedEntry = result?.data || null;
        const annData = {
          sentence_id: sentenceId,
          normalizedText: text,
          normalized_text: text,
          status: text.trim() ? "done" : "pending",
          submitted_at: savedEntry?.submitted_at || new Date().toISOString(),
        };
        annotationsRef.current = {
          ...annotationsRef.current,
          [sentenceId]: annData,
        };
        setAnnotations(annotationsRef.current);
        setDraftValueForSentence(sentenceId, text);
        setAnsweredInUnansweredIds((prev) => {
          const next = new Set(prev);
          if (text.trim()) next.add(sentenceId);
          else next.delete(sentenceId);
          return next;
        });
        setSaveStatus("saved");
        return annData;
      } catch (err) {
        console.error("Save failed", err);
        setLastSaveError(
          err?.message ||
            "Save failed. Check Supabase permissions and network.",
        );
        setSaveStatus("error");
        return null;
      }
    },
    [
      user.uid,
      user.email,
      user.displayName,
      user.photoURL,
      user.role,
      userProfile,
      setDraftValueForSentence,
    ],
  );

  const handleChange = (value) => {
    const sentenceId = currentIdRef.current || "";
    inputValueRef.current = value;
    if (showUnansweredOnly) setPinnedSentenceId(sentenceId);
    setInputValue(value);
    setDraftValueForSentence(sentenceId, value);
    setSaveStatus("unsaved");
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      saveAnnotation(sentenceId, value);
    }, DEBOUNCE_MS);
  };

  const flushCurrentDraft = useCallback(async () => {
    clearTimeout(debounceRef.current);
    const sentenceId = currentIdRef.current;
    if (!sentenceId) return null;

    const text = inputValueRef.current;
    const savedEntry =
      annotationsRef.current[sentenceId] ||
      annotationsRef.current[String(sentenceId)];
    const savedText =
      savedEntry?.normalizedText ?? savedEntry?.normalized_text ?? "";

    setDraftValueForSentence(sentenceId, text);
    setAnsweredInUnansweredIds((prev) => {
      const next = new Set(prev);
      if (text.trim()) next.add(sentenceId);
      else next.delete(sentenceId);
      return next;
    });

    if (text === savedText && saveStatus !== "unsaved") {
      return savedEntry || { sentence_id: sentenceId, unchanged: true };
    }

    return saveAnnotation(sentenceId, text);
  }, [saveAnnotation, saveStatus, setDraftValueForSentence]);

  const handleManualSave = async () => {
    await flushCurrentDraft();
  };

  const showPasteWarning = () => {
    setPasteWarning(
      "Copy/paste is disabled for normalization. Type your answer, or use the original sentence as a draft.",
    );
    window.clearTimeout(pasteWarningTimeoutRef.current);
    pasteWarningTimeoutRef.current = window.setTimeout(
      () => setPasteWarning(""),
      4500,
    );
  };

  const handlePasteBlocked = (event) => {
    event.preventDefault();
    showPasteWarning();
  };

  const handleKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "v") {
      event.preventDefault();
      showPasteWarning();
    }
  };

  const isNormalizationAnswered = (sentenceId) =>
    isNormalizationEntryAnswered(annotations[sentenceId]);

  const visibleSentences = buildNormalizationVisibleSentences({
    sentences,
    annotations,
    draftValues,
    showUnansweredOnly,
    pinnedSentenceId,
    answeredInSessionIds: answeredInUnansweredIds,
  });
  const unansweredSentences = buildNormalizationVisibleSentences({
    sentences,
    annotations,
    draftValues,
    showUnansweredOnly: true,
    pinnedSentenceId: "",
    answeredInSessionIds: answeredInUnansweredIds,
  });
  const answeredSentences = buildAnsweredNormalizationSentences({
    sentences,
    annotations,
    draftValues,
  });
  const indexedSentence =
    visibleSentences[
      Math.min(currentIndex, Math.max(visibleSentences.length - 1, 0))
    ];
  const selectedSentence = selectedSentenceId
    ? visibleSentences.find(
        (sentence) => String(sentence.id) === String(selectedSentenceId),
      )
    : null;
  const currentSentence = selectedSentence || indexedSentence;

  useEffect(() => {
    if (sentences.length === 0) return;
    const sentence = currentSentence;
    if (!sentence) {
      currentIdRef.current = null;
      inputValueRef.current = "";
      setInputValue("");
      return;
    }
    currentIdRef.current = sentence.id;
    if (progressIdKey) {
      window.localStorage.setItem(progressIdKey, String(sentence.id));
    }
    clearTimeout(progressServerSaveRef.current);
    progressServerSaveRef.current = setTimeout(() => {
      saveTaskProgress(supabase, user.uid, "normalization", sentence.id);
    }, 1000);
    if (String(selectedSentenceId) !== String(sentence.id)) {
      setSelectedSentenceId(sentence.id);
    }
    const visibleIndex = visibleSentences.findIndex(
      (visibleSentence) => String(visibleSentence.id) === String(sentence.id),
    );
    if (visibleIndex >= 0 && visibleIndex !== currentIndex) {
      setCurrentIndex(visibleIndex);
    }
    const text = getNormalizationText(
      sentence.id,
      draftValuesRef.current,
      annotationsRef.current,
    );
    inputValueRef.current = text;
    setInputValue(text);
  }, [
    currentSentence?.id,
    currentIndex,
    progressIdKey,
    selectedSentenceId,
    sentences.length,
    visibleSentences,
  ]);

  const handleUseOriginalAsDraft = () => {
    const source = currentSentence?.noisy_text || currentSentence?.text || "";
    handleChange(source);
  };

  const handleJumpToSentence = async (sentenceId) => {
    await flushCurrentDraft();
    setPinnedSentenceId("");
    setSelectedSentenceId(sentenceId);
    setShowUnansweredPicker(false);
  };

  const handleJumpToAnswered = async (sentenceId) => {
    await flushCurrentDraft();
    setPinnedSentenceId("");
    setShowUnansweredOnly(false);
    setSelectedSentenceId(sentenceId);
    setShowAnsweredPicker(false);
  };

  const handleUnansweredToggle = async (checked) => {
    const activeSentenceId = currentIdRef.current;
    setPinnedSentenceId("");
    await flushCurrentDraft();

    if (checked) {
      const upcomingVisible = buildNormalizationVisibleSentences({
        sentences,
        annotations: annotationsRef.current,
        draftValues: draftValuesRef.current,
        showUnansweredOnly: true,
        pinnedSentenceId: "",
        answeredInSessionIds: answeredInUnansweredIds,
      });
      const firstUnansweredId = upcomingVisible[0]?.id || "";
      setSelectedSentenceId(firstUnansweredId);
      setShowUnansweredOnly(true);
      setCurrentIndex(0);
      return;
    }

    const fullIndex = sentences.findIndex(
      (sentence) => String(sentence.id) === String(activeSentenceId),
    );
    setPinnedSentenceId("");
    setShowUnansweredOnly(false);
    setSelectedSentenceId(activeSentenceId || sentences[fullIndex]?.id || "");
    setCurrentIndex(fullIndex >= 0 ? fullIndex : 0);
  };

  const navigate = async (dir) => {
    const activeSentenceId = currentIdRef.current;
    await saveBeforeNavigation(flushCurrentDraft, () => {
      const upcomingVisible = buildNormalizationVisibleSentences({
        sentences,
        annotations: annotationsRef.current,
        draftValues: draftValuesRef.current,
        showUnansweredOnly,
        pinnedSentenceId: "",
        answeredInSessionIds: answeredInUnansweredIds,
      });
      const next = getNextNormalizationIndex({
        visibleSentences: upcomingVisible,
        currentSentenceId: activeSentenceId,
        currentIndex,
        direction: dir,
      });

      const nextSentenceId = upcomingVisible[next]?.id || "";
      setPinnedSentenceId("");
      setSelectedSentenceId(nextSentenceId);
      setCurrentIndex(next);
      if (progressKey && !showUnansweredOnly) {
        window.localStorage.setItem(progressKey, String(next));
      }
    });
  };

  useEffect(() => {
    setCurrentIndex((current) =>
      Math.min(current, Math.max(visibleSentences.length - 1, 0)),
    );
  }, [visibleSentences.length]);

  const assignedSentenceIds = new Set(sentences.map((sentence) => sentence.id));
  const doneCount = Object.values(annotations).filter(
    (entry) =>
      assignedSentenceIds.has(entry.sentence_id || entry.sentenceId) &&
      (entry.status === "done" ||
        entry.normalized_text ||
        entry.normalizedText),
  ).length;

  const getActionBadge = (action) => {
    if (action === "FIX")
      return <span className="badge badge-fix">{action}</span>;
    if (action === "KEEP")
      return <span className="badge badge-keep">{action}</span>;
    if (action === "STANDARDIZE")
      return <span className="badge badge-standardize">{action}</span>;
    return <span className="badge badge-review">{action}</span>;
  };

  if (loading) {
    return (
      <div className="task-waiting">
        <span className="spinner-lg" />
        <p style={{ marginTop: "16px", color: "var(--text-secondary)" }}>
          Loading your assigned sentences...
        </p>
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
        <p>
          No assigned normalization sentences yet. Ask the admin to distribute
          the dataset.
        </p>
      </div>
    );
  }

  return (
    <div className="main-content">
      <div className="workspace glass-panel workspace-panel">
        <div className="task-surface">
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
              <h2 className="text-gradient">Normalization Task</h2>
              <div
                style={{
                  fontSize: "0.85rem",
                  color: "var(--text-secondary)",
                  marginTop: "4px",
                }}
              >
                Assigned normalization set &nbsp;-&nbsp;
                {doneCount.toLocaleString()} /{" "}
                {sentences.length.toLocaleString()} done
              </div>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                flexWrap: "wrap",
              }}
            >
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
                title="Browse answered sentences and their saved answers"
              >
                <CheckCircle size={15} /> Browse Answered ({answeredSentences.length.toLocaleString()})
              </button>
              <SaveStatusBadge status={saveStatus} />
              <button
                className="btn btn-secondary"
                onClick={handleManualSave}
                disabled={saveStatus === "saving" || saveStatus === "saved"}
              >
                <Save size={15} /> Save
              </button>
            </div>
          </div>

          <div className="progress-bar-track" style={{ marginBottom: "20px" }}>
            <div
              className="progress-bar-fill"
              style={{ width: `${(doneCount / sentences.length) * 100}%` }}
            />
          </div>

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
              Sentence {visibleSentences.length === 0 ? 0 : currentIndex + 1} of{" "}
              {visibleSentences.length.toLocaleString()}
              {showUnansweredOnly ? " unanswered" : ""}
              {currentSentence?.seq ? ` - No. ${currentSentence.seq}` : ""}
              {currentSentence?.id
                ? ` - Sentence ID: ${currentSentence.id}`
                : ""}
            </span>
            {annotations[currentSentence?.id]?.status === "done" && (
              <span
                style={{
                  color: "var(--success)",
                  fontSize: "0.85rem",
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <CheckCircle size={13} /> Done
              </span>
            )}
          </div>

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
            <button
              className="btn btn-secondary"
              onClick={handleUseOriginalAsDraft}
              style={{
                marginTop: "10px",
                padding: "7px 12px",
                fontSize: "0.82rem",
              }}
            >
              <ClipboardCheck size={14} /> Use original as draft
            </button>
          </div>

          <div>
            <h4
              style={{
                color: "var(--text-secondary)",
                marginBottom: "8px",
                textTransform: "uppercase",
                fontSize: "0.8rem",
                letterSpacing: "0.05em",
              }}
            >
              Normalized Output
            </h4>
            {lastSaveError && (
              <div className="paste-warning" role="alert">
                <AlertCircle size={16} />
                <span>{lastSaveError}</span>
              </div>
            )}
            {pasteWarning && (
              <div className="paste-warning" role="alert">
                <ShieldAlert size={16} />
                <span>{pasteWarning}</span>
              </div>
            )}
            <textarea
              className="input-field"
              rows={4}
              value={inputValue}
              onChange={(event) => handleChange(event.target.value)}
              onPaste={handlePasteBlocked}
              onKeyDown={handleKeyDown}
              onDrop={handlePasteBlocked}
              onCopy={handlePasteBlocked}
              onCut={handlePasteBlocked}
              autoCorrect="off"
              autoCapitalize="off"
              autoComplete="off"
              spellCheck={false}
              placeholder="Type the normalized/cleaned sentence here..."
              style={{ resize: "vertical" }}
            />
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginTop: "24px",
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
                currentIndex >= visibleSentences.length - 1 ||
                visibleSentences.length === 0
              }
            >
              Next <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>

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
              onClick={() => setSidebarView("rules")}
            >
              Rules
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
            onClick={() => setShowRulesGuide(true)}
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
      {showRulesGuide && (
        <div className="rules-overlay-backdrop" role="dialog" aria-modal="true">
          <div className="rules-overlay-card">
            <div className="rules-overlay-header">
              <div>
                <h2 className="text-gradient">
                  {sidebarView === "words"
                    ? "Common Words Reference"
                    : "Normalization Rules Guide"}
                </h2>
                <p style={{ color: "var(--text-secondary)", marginTop: "4px" }}>
                  {sidebarView === "words"
                    ? "Noisy tokens, their normalized form, the noise label(s) they map to, and the rule behind each one."
                    : "Expanded normalize/preserve guidance and examples."}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowRulesGuide(false)}
                style={{ padding: "8px 10px" }}
                aria-label="Close normalization rules guide"
              >
                <X size={16} />
              </button>
            </div>
            {sidebarView === "words" ? (
              <CommonWordsReference expanded />
            ) : (
              <table className="rules-table">
                <thead>
                  <tr>
                    <th>Normalize / standardize when...</th>
                    <th>Preserve when...</th>
                    <th>Before</th>
                    <th>After</th>
                  </tr>
                </thead>
                <tbody>
                  {NORMALIZATION_GUIDE_ROWS.map((row, index) => (
                    <tr key={index}>
                      <td>{row.normalize}</td>
                      <td>{row.preserve}</td>
                      <td>
                        <span className="rule-example">{row.before}</span>
                      </td>
                      <td>
                        <span className="rule-example">{row.after}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
