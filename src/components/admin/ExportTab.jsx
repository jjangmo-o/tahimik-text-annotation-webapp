import React, { useState } from 'react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { Download } from 'lucide-react';

function toCsv(rows, cols) {
  const escape = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = cols.join(',');
  const body = rows.map(r => cols.map(c => escape(r[c])).join(',')).join('\n');
  return header + '\n' + body;
}

function downloadCsv(content, filename) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ExportTab() {
  const [loading, setLoading] = useState({ normalization: false, reliability: false });
  const [error, setError] = useState('');

  const exportNormalization = async () => {
    setLoading(l => ({ ...l, normalization: true }));
    setError('');
    try {
      const annotatorsSnap = await getDocs(
        query(collection(db, 'users'), where('role', '==', 'annotator'))
      );
      const annotators = annotatorsSnap.docs.map(d => ({ uid: d.id, ...d.data() }));

      const rows = [];
      for (const ann of annotators) {
        const annotationsSnap = await getDocs(
          collection(db, 'normalization', ann.uid, 'annotations')
        );
        annotationsSnap.docs.forEach(d => {
          const data = d.data();
          rows.push({
            annotator_id: ann.uid,
            annotator_email: ann.email,
            annotator_name: ann.name,
            sentence_id: data.sentenceId || d.id,
            normalized_text: data.normalizedText || '',
            status: data.status || '',
            saved_at: data.savedAt?.toDate?.()?.toISOString() || '',
          });
        });
      }

      const cols = ['annotator_id', 'annotator_email', 'annotator_name', 'sentence_id', 'normalized_text', 'status', 'saved_at'];
      downloadCsv(toCsv(rows, cols), 'tahimik_normalization_annotations.csv');
    } catch (err) {
      setError('Export failed: ' + err.message);
    }
    setLoading(l => ({ ...l, normalization: false }));
  };

  const exportReliability = async () => {
    setLoading(l => ({ ...l, reliability: true }));
    setError('');
    try {
      const annotatorsSnap = await getDocs(
        query(collection(db, 'users'), where('role', '==', 'annotator'))
      );
      const annotators = annotatorsSnap.docs.map(d => ({ uid: d.id, ...d.data() }));

      // Collect all sentence IDs across annotators
      const allRows = {};
      for (const ann of annotators) {
        const annotationsSnap = await getDocs(
          collection(db, 'reliability', ann.uid, 'annotations')
        );
        annotationsSnap.docs.forEach(d => {
          const data = d.data();
          const sid = data.sentenceId || d.id;
          if (!allRows[sid]) allRows[sid] = { sentence_id: sid };
          // Per annotator columns
          const labelCols = ['ABBR', 'ELONG', 'CAPS', 'PUNC', 'ORTHO', 'EMOJI', 'CS', 'MORPH', 'SLANG'];
          labelCols.forEach(label => {
            allRows[sid][`${ann.email}_${label}`] = data[label] ?? '';
          });
        });
      }

      // Build flat rows for Krippendorff's alpha
      // Format: annotator_id, sentence_id, ABBR, ELONG, CAPS, PUNC, ORTHO, EMOJI, CS, MORPH, SLANG
      const flatRows = [];
      for (const ann of annotators) {
        const annotationsSnap = await getDocs(
          collection(db, 'reliability', ann.uid, 'annotations')
        );
        annotationsSnap.docs.forEach(d => {
          const data = d.data();
          flatRows.push({
            annotator_id: ann.uid,
            annotator_email: ann.email,
            sentence_id: data.sentenceId || d.id,
            ABBR: data.ABBR ?? '',
            ELONG: data.ELONG ?? '',
            CAPS: data.CAPS ?? '',
            PUNC: data.PUNC ?? '',
            ORTHO: data.ORTHO ?? '',
            EMOJI: data.EMOJI ?? '',
            CS: data.CS ?? '',
            MORPH: data.MORPH ?? '',
            SLANG: data.SLANG ?? '',
            saved_at: data.savedAt?.toDate?.()?.toISOString() || '',
          });
        });
      }

      const cols = ['annotator_id', 'annotator_email', 'sentence_id',
        'ABBR', 'ELONG', 'CAPS', 'PUNC', 'ORTHO', 'EMOJI', 'CS', 'MORPH', 'SLANG', 'saved_at'];
      downloadCsv(toCsv(flatRows, cols), 'tahimik_reliability_annotations.csv');
    } catch (err) {
      setError('Export failed: ' + err.message);
    }
    setLoading(l => ({ ...l, reliability: false }));
  };

  return (
    <div className="admin-tab-content">
      <h2 className="admin-tab-title text-gradient">Export Data</h2>
      <p className="admin-tab-desc">
        Download all annotation data. The reliability CSV is ready for Krippendorff's alpha computation.
      </p>

      {error && <div className="admin-error-msg" style={{ marginBottom: '16px' }}>{error}</div>}

      <div className="admin-export-grid">
        {/* Normalization Export */}
        <div className="admin-card">
          <h3 style={{ marginBottom: '8px' }}>Normalization Annotations</h3>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
            One row per annotator per sentence. Includes the normalized text they wrote.
          </p>
          <div className="admin-export-columns">
            <span className="admin-col-badge">annotator_id</span>
            <span className="admin-col-badge">annotator_email</span>
            <span className="admin-col-badge">sentence_id</span>
            <span className="admin-col-badge">normalized_text</span>
            <span className="admin-col-badge">status</span>
          </div>
          <button
            className="btn btn-primary"
            style={{ marginTop: '20px' }}
            onClick={exportNormalization}
            disabled={loading.normalization}
          >
            {loading.normalization ? <span className="spinner-sm" /> : <Download size={16} />}
            Download Normalization CSV
          </button>
        </div>

        {/* Reliability Export */}
        <div className="admin-card">
          <h3 style={{ marginBottom: '8px' }}>Reliability Annotations</h3>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
            One row per annotator per sentence. Each noise label (0/1) is its own column —
            ready for Krippendorff's alpha.
          </p>
          <div className="admin-export-columns">
            <span className="admin-col-badge">annotator_id</span>
            <span className="admin-col-badge">sentence_id</span>
            <span className="admin-col-badge accent">ABBR</span>
            <span className="admin-col-badge accent">ELONG</span>
            <span className="admin-col-badge accent">CAPS</span>
            <span className="admin-col-badge accent">PUNC</span>
            <span className="admin-col-badge accent">ORTHO</span>
            <span className="admin-col-badge accent">EMOJI</span>
            <span className="admin-col-badge accent">CS</span>
            <span className="admin-col-badge accent">MORPH</span>
            <span className="admin-col-badge accent">SLANG</span>
          </div>
          <button
            className="btn btn-primary"
            style={{ marginTop: '20px' }}
            onClick={exportReliability}
            disabled={loading.reliability}
          >
            {loading.reliability ? <span className="spinner-sm" /> : <Download size={16} />}
            Download Reliability CSV
          </button>
        </div>
      </div>

      <div className="admin-card" style={{ marginTop: '24px', background: 'rgba(59,130,246,0.05)', borderColor: 'rgba(59,130,246,0.2)' }}>
        <h4 style={{ marginBottom: '8px', color: 'var(--accent-primary)' }}>
          Using the Reliability CSV with Krippendorff's Alpha
        </h4>
        <pre style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', overflowX: 'auto', lineHeight: '1.6' }}>{`import pandas as pd
import krippendorff

df = pd.read_csv('tahimik_reliability_annotations.csv')
labels = ['ABBR', 'ELONG', 'CAPS', 'PUNC', 'ORTHO', 'EMOJI', 'CS', 'MORPH', 'SLANG']

for label in labels:
    pivot = df.pivot(index='sentence_id', columns='annotator_email', values=label)
    alpha = krippendorff.alpha(pivot.values.T, level_of_measurement='nominal')
    print(f"{label}: α = {alpha:.4f}")`}
        </pre>
      </div>
    </div>
  );
}
