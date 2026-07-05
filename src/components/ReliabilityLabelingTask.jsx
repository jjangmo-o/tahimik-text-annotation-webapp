import React, { useState, useEffect, useCallback } from 'react';
import {
  collection, query, where, getDocs,
  doc, setDoc, updateDoc, serverTimestamp
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { labelDictionary } from '../data/rules';
import { ChevronLeft, ChevronRight, Save, CheckCircle, Clock, AlertCircle } from 'lucide-react';

function SaveStatusBadge({ status }) {
  if (status === 'saved')   return <span className="save-badge saved"><CheckCircle size={13} /> All saved</span>;
  if (status === 'saving')  return <span className="save-badge saving"><span className="spinner-xs" /> Saving…</span>;
  if (status === 'unsaved') return <span className="save-badge unsaved"><Clock size={13} /> Unsaved changes</span>;
  if (status === 'error')   return <span className="save-badge error"><AlertCircle size={13} /> Save failed</span>;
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
  const [sentences, setSentences]     = useState([]); // shuffled order
  const [annotations, setAnnotations] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [labels, setLabels]           = useState({});
  const [loading, setLoading]         = useState(true);
  const [loadError, setLoadError]     = useState('');
  const [saveStatus, setSaveStatus]   = useState('saved');

  // ── Load sentences (with shuffle) + annotations ────────────────────────────
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      setLoadError('');
      try {
        // No orderBy — sort client-side to avoid composite index requirement
        const sentQ = query(
          collection(db, 'sentences'),
          where('isReliability', '==', true)
        );
        const sentSnap = await getDocs(sentQ);
        const rawSentences = sentSnap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.originalIndex ?? 0) - (b.originalIndex ?? 0));

        // Determine shuffled order
        let shuffledIds = userProfile?.reliabilityShuffleOrder;
        if (!shuffledIds || shuffledIds.length !== rawSentences.length) {
          const shuffled = shuffleArray(rawSentences.map(s => s.id));
          shuffledIds = shuffled;
          await updateDoc(doc(db, 'users', user.uid), {
            reliabilityShuffleOrder: shuffledIds,
          });
        }

        const idToSentence = Object.fromEntries(rawSentences.map(s => [s.id, s]));
        const ordered = shuffledIds.map(id => idToSentence[id]).filter(Boolean);

        const annSnap = await getDocs(
          collection(db, 'reliability', user.uid, 'annotations')
        );
        const annMap = {};
        annSnap.docs.forEach(d => { annMap[d.id] = d.data(); });

        setSentences(ordered);
        setAnnotations(annMap);
      } catch (err) {
        console.error('Failed to load reliability sentences:', err);
        setLoadError(err.message || 'Failed to load sentences. Check Firestore rules.');
      }
      setLoading(false);
    };

    loadData();
  }, [user.uid, userProfile?.reliabilityShuffleOrder]);

  // ── Sync labels when navigating ────────────────────────────────────────────
  useEffect(() => {
    if (sentences.length === 0) return;
    const s = sentences[currentIndex];
    if (!s) return;
    const existing = annotations[s.id] || {};
    const initial = {};
    labelDictionary.forEach(l => {
      initial[l.id] = existing[l.id] === 1 || existing[l.id] === true || existing[l.id] === '1';
    });
    setLabels(initial);
  }, [currentIndex, sentences, annotations]);

  // ── Save to Firestore ──────────────────────────────────────────────────────
  const saveAnnotation = useCallback(async (sentenceId, labelState) => {
    if (!sentenceId) return;
    setSaveStatus('saving');
    try {
      const data = { sentenceId, savedAt: serverTimestamp(), lastModified: serverTimestamp() };
      labelDictionary.forEach(l => { data[l.id] = labelState[l.id] ? 1 : 0; });
      await setDoc(
        doc(db, 'reliability', user.uid, 'annotations', sentenceId),
        data,
        { merge: true }
      );
      setAnnotations(prev => ({ ...prev, [sentenceId]: data }));
      setSaveStatus('saved');
    } catch (err) {
      console.error('Save failed', err);
      setSaveStatus('error');
    }
  }, [user.uid]);

  // ── Toggle handler — saves immediately on change ───────────────────────────
  const handleToggle = (labelId) => {
    const newLabels = { ...labels, [labelId]: !labels[labelId] };
    setLabels(newLabels);
    setSaveStatus('unsaved');
    // Immediate save (no debounce) — toggles are discrete, not continuous
    const sid = sentences[currentIndex]?.id;
    if (sid) saveAnnotation(sid, newLabels);
  };

  const handleManualSave = () => {
    const sid = sentences[currentIndex]?.id;
    if (sid) saveAnnotation(sid, labels);
  };

  const navigate = (dir) => {
    setCurrentIndex(prev => Math.max(0, Math.min(sentences.length - 1, prev + dir)));
  };

  const doneCount = Object.keys(annotations).length;

  // ── Loading / empty states ─────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="task-waiting">
        <span className="spinner-lg" />
        <p style={{ marginTop: '16px', color: 'var(--text-secondary)' }}>Loading reliability sentences…</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="task-waiting">
        <AlertCircle size={48} style={{ color: 'var(--danger)', opacity: 0.6, marginBottom: '16px' }} />
        <h3>Failed to load sentences</h3>
        <p style={{ fontSize: '0.85rem', marginTop: '8px', maxWidth: '500px', wordBreak: 'break-word' }}>{loadError}</p>
        <button className="btn btn-secondary" style={{ marginTop: '20px' }} onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );
  }

  if (sentences.length === 0) {
    return (
      <div className="task-waiting">
        <Clock size={48} style={{ opacity: 0.3, marginBottom: '16px' }} />
        <h3>No reliability sentences yet</h3>
        <p>Ask the admin to import them.</p>
      </div>
    );
  }

  const currentSentence = sentences[currentIndex];

  return (
    <div className="main-content">
      <div className="workspace">
        <div className="glass-panel" style={{ padding: '24px' }}>
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h2 className="text-gradient">Reliability Labeling Task</h2>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                {doneCount.toLocaleString()} / {sentences.length.toLocaleString()} labeled
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <SaveStatusBadge status={saveStatus} />
              <button className="btn btn-secondary" onClick={handleManualSave} disabled={saveStatus === 'saving' || saveStatus === 'saved'}>
                <Save size={15} /> Save
              </button>
            </div>
          </div>

          {/* Progress bar */}
          <div className="progress-bar-track" style={{ marginBottom: '20px' }}>
            <div className="progress-bar-fill" style={{ width: `${(doneCount / sentences.length) * 100}%` }} />
          </div>

          {/* Sentence counter */}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
              Sentence {currentIndex + 1} of {sentences.length.toLocaleString()}
            </span>
            {annotations[currentSentence?.id] && (
              <span style={{ color: 'var(--success)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <CheckCircle size={13} /> Labeled
              </span>
            )}
          </div>

          {/* Original sentence */}
          <div style={{ marginBottom: '24px' }}>
            <h4 style={{ color: 'var(--text-secondary)', marginBottom: '8px', textTransform: 'uppercase', fontSize: '0.8rem', letterSpacing: '0.05em' }}>
              Original Noisy Sentence
            </h4>
            <div style={{ fontSize: '1.25rem', fontWeight: '500', padding: '16px', background: 'rgba(0,0,0,0.2)', borderRadius: 'var(--radius-md)', lineHeight: '1.6' }}>
              {currentSentence?.text || 'N/A'}
            </div>
          </div>

          {/* Noise category toggles */}
          <h4 style={{ color: 'var(--text-secondary)', marginBottom: '16px', textTransform: 'uppercase', fontSize: '0.8rem', letterSpacing: '0.05em' }}>
            Noise Categories Present
          </h4>
          <div className="toggle-grid">
            {labelDictionary.map((label) => (
              <div
                key={label.id}
                className={`toggle-item ${labels[label.id] ? 'active' : ''}`}
                onClick={() => handleToggle(label.id)}
              >
                <div style={{ fontWeight: '500', fontSize: '0.95rem' }}>{label.id}</div>
                <div className="toggle-switch" />
              </div>
            ))}
          </div>

          {/* Navigation */}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '32px' }}>
            <button className="btn btn-secondary" onClick={() => navigate(-1)} disabled={currentIndex === 0}>
              <ChevronLeft size={18} /> Previous
            </button>
            <button className="btn btn-primary" onClick={() => navigate(1)} disabled={currentIndex === sentences.length - 1}>
              Next <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* Label Dictionary Sidebar */}
      <div className="sidebar glass-panel">
        <h3 style={{ marginBottom: '16px', borderBottom: '1px solid var(--panel-border)', paddingBottom: '12px' }}>
          Label Dictionary
        </h3>
        {labelDictionary.map((label, idx) => (
          <div key={idx} style={{ marginBottom: '16px', paddingBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <div style={{ fontSize: '1rem', color: 'var(--accent-primary)', marginBottom: '4px', fontWeight: '600' }}>
              {label.id}
            </div>
            <div style={{ fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '4px' }}>
              <strong>{label.name}</strong>
            </div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              {label.definition}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
