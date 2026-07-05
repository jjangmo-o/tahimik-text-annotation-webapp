import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  collection, query, where, getDocs,
  doc, setDoc, serverTimestamp
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { normalizationRules } from '../data/rules';
import { ChevronLeft, ChevronRight, Save, CheckCircle, Clock, AlertCircle } from 'lucide-react';

const DEBOUNCE_MS = 2000;

function SaveStatusBadge({ status }) {
  if (status === 'saved')   return <span className="save-badge saved"><CheckCircle size={13} /> All saved</span>;
  if (status === 'saving')  return <span className="save-badge saving"><span className="spinner-xs" /> Saving…</span>;
  if (status === 'unsaved') return <span className="save-badge unsaved"><Clock size={13} /> Unsaved changes</span>;
  if (status === 'error')   return <span className="save-badge error"><AlertCircle size={13} /> Save failed</span>;
  return null;
}

export default function NormalizationTask({ user, userProfile }) {
  const [sentences, setSentences] = useState([]);
  const [annotations, setAnnotations] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saveStatus, setSaveStatus] = useState('saved');
  const debounceRef = useRef(null);
  const currentIdRef = useRef(null);

  // ── Load sentences + existing annotations ──────────────────────────────────
  useEffect(() => {
    if (!userProfile?.normalizationBatch) return;

    const loadData = async () => {
      setLoading(true);
      setLoadError('');
      try {
        // No orderBy — sort client-side to avoid needing a composite index
        const sentQ = query(
          collection(db, 'sentences'),
          where('batch', '==', userProfile.normalizationBatch)
        );
        const sentSnap = await getDocs(sentQ);
        const sentList = sentSnap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.originalIndex ?? 0) - (b.originalIndex ?? 0));

        const annSnap = await getDocs(
          collection(db, 'normalization', user.uid, 'annotations')
        );
        const annMap = {};
        annSnap.docs.forEach(d => { annMap[d.id] = d.data(); });

        setSentences(sentList);
        setAnnotations(annMap);
      } catch (err) {
        console.error('Failed to load sentences:', err);
        setLoadError(err.message || 'Failed to load sentences. Check Firestore rules and indexes.');
      }
      setLoading(false);
    };

    loadData();
  }, [user.uid, userProfile?.normalizationBatch]);

  // ── Sync textarea when navigating ─────────────────────────────────────────
  useEffect(() => {
    if (sentences.length === 0) return;
    const s = sentences[currentIndex];
    if (s) {
      currentIdRef.current = s.id;
      setInputValue(annotations[s.id]?.normalizedText || '');
    }
  }, [currentIndex, sentences]); // intentionally not including annotations

  // ── Save to Firestore ──────────────────────────────────────────────────────
  const saveAnnotation = useCallback(async (sentenceId, text) => {
    if (!sentenceId) return;
    setSaveStatus('saving');
    try {
      const annData = {
        sentenceId,
        normalizedText: text,
        status: text.trim() ? 'done' : 'pending',
        lastModified: serverTimestamp(),
        savedAt: serverTimestamp(),
      };
      await setDoc(
        doc(db, 'normalization', user.uid, 'annotations', sentenceId),
        annData,
        { merge: true }
      );
      setAnnotations(prev => ({ ...prev, [sentenceId]: annData }));
      setSaveStatus('saved');
    } catch (err) {
      console.error('Save failed', err);
      setSaveStatus('error');
    }
  }, [user.uid]);

  // ── Auto-save debounce ─────────────────────────────────────────────────────
  const handleChange = (value) => {
    setInputValue(value);
    setSaveStatus('unsaved');
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      saveAnnotation(currentIdRef.current, value);
    }, DEBOUNCE_MS);
  };

  const handleManualSave = () => {
    clearTimeout(debounceRef.current);
    saveAnnotation(currentIdRef.current, inputValue);
  };

  // ── Navigation ─────────────────────────────────────────────────────────────
  const navigate = (dir) => {
    clearTimeout(debounceRef.current);
    if (saveStatus === 'unsaved') {
      saveAnnotation(currentIdRef.current, inputValue);
    }
    setCurrentIndex(prev => Math.max(0, Math.min(sentences.length - 1, prev + dir)));
  };

  // ── Stats ──────────────────────────────────────────────────────────────────
  const doneCount = Object.values(annotations).filter(a => a.status === 'done').length;

  const getActionBadge = (action) => {
    if (action === 'FIX')         return <span className="badge badge-fix">{action}</span>;
    if (action === 'KEEP')        return <span className="badge badge-keep">{action}</span>;
    if (action === 'STANDARDIZE') return <span className="badge badge-standardize">{action}</span>;
    return <span className="badge badge-review">{action}</span>;
  };

  // ── Empty / loading states ─────────────────────────────────────────────────
  if (!userProfile?.normalizationBatch) {
    return (
      <div className="task-waiting">
        <Clock size={48} style={{ opacity: 0.3, marginBottom: '16px' }} />
        <h3>Waiting for batch assignment</h3>
        <p>The admin will assign your normalization batch soon. Check back later.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="task-waiting">
        <span className="spinner-lg" />
        <p style={{ marginTop: '16px', color: 'var(--text-secondary)' }}>
          Loading your sentences…
        </p>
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
        <p>No sentences in Batch {userProfile.normalizationBatch} yet. Ask the admin to import them.</p>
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
              <h2 className="text-gradient">Normalization Task</h2>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                Batch {userProfile.normalizationBatch} &nbsp;·&nbsp;
                {doneCount.toLocaleString()} / {sentences.length.toLocaleString()} done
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
            {annotations[currentSentence?.id]?.status === 'done' && (
              <span style={{ color: 'var(--success)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <CheckCircle size={13} /> Done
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

          {/* Normalized output */}
          <div>
            <h4 style={{ color: 'var(--text-secondary)', marginBottom: '8px', textTransform: 'uppercase', fontSize: '0.8rem', letterSpacing: '0.05em' }}>
              Normalized Output
            </h4>
            <textarea
              className="input-field"
              rows={4}
              value={inputValue}
              onChange={(e) => handleChange(e.target.value)}
              placeholder="Type the normalized/cleaned sentence here…"
              style={{ resize: 'vertical' }}
            />
          </div>

          {/* Navigation */}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '24px' }}>
            <button className="btn btn-secondary" onClick={() => navigate(-1)} disabled={currentIndex === 0}>
              <ChevronLeft size={18} /> Previous
            </button>
            <button className="btn btn-primary" onClick={() => navigate(1)} disabled={currentIndex === sentences.length - 1}>
              Next <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* Sidebar */}
      <div className="sidebar glass-panel">
        <h3 style={{ marginBottom: '16px', borderBottom: '1px solid var(--panel-border)', paddingBottom: '12px' }}>
          Normalization Rules
        </h3>
        {normalizationRules.map((rule, idx) => (
          <div key={idx} style={{ marginBottom: '16px', paddingBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
              <strong>{rule.id}</strong>
              {getActionBadge(rule.action)}
            </div>
            <div style={{ fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '4px' }}>
              <strong>{rule.name}</strong>
            </div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
              <em>When to apply:</em> {rule.condition}
            </div>
            <div style={{ fontSize: '0.85rem', color: 'var(--warning)' }}>
              <em>Exception:</em> {rule.exception}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
