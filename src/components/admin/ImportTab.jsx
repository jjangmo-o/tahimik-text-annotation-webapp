import React, { useState, useRef } from 'react';
import Papa from 'papaparse';
import { collection, writeBatch, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { Upload, FileText, CheckCircle, AlertCircle } from 'lucide-react';

const BATCH_SIZE = 400; // Firestore max is 500; use 400 for safety

export default function ImportTab() {
  const [allRows, setAllRows] = useState(null);     // unfiltered rows (after header skip)
  const [parsedData, setParsedData] = useState(null); // filtered (blank sentences removed)
  const [headers, setHeaders] = useState([]);
  const [filename, setFilename] = useState('');
  const [sentenceCol, setSentenceCol] = useState('');
  const [importType, setImportType] = useState('normalization'); // 'normalization' | 'reliability'
  const [batchLabel, setBatchLabel] = useState('A');
  const [progress, setProgress] = useState(null); // { done, total }
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'importing' | 'done' | 'error'
  const [errorMsg, setErrorMsg] = useState('');
  const fileRef = useRef(null);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setStatus('loading');
    setFilename(file.name);

    // Use header:false so we can manually find the real header row
    Papa.parse(file, {
      header: false,
      skipEmptyLines: false, // keep empty lines so row indices are correct
      complete: (results) => {
        const rawData = results.data;

        // ── Step 1: Find the real header row ────────────────────────────────
        // Scan first 20 rows for a row that contains a 'noisy_sentence' cell
        const SENTENCE_KEYS = ['raw_noisy_sentence', 'noisy_sentence', 'sentence'];
        let headerRowIndex = 0;
        for (let i = 0; i < Math.min(20, rawData.length); i++) {
          const row = rawData[i];
          if (row.some(cell =>
            typeof cell === 'string' &&
            SENTENCE_KEYS.some(key => cell.trim().toLowerCase() === key)
          )) {
            headerRowIndex = i;
            break;
          }
        }

        // ── Step 2: Build header list ────────────────────────────────────────
        const headers = rawData[headerRowIndex].map(h =>
          typeof h === 'string' ? h.trim() : String(h)
        );

        // ── Step 3: Parse data rows into objects ─────────────────────────────
        const allRows = [];
        for (let i = headerRowIndex + 1; i < rawData.length; i++) {
          const row = rawData[i];
          const obj = {};
          headers.forEach((header, idx) => {
            if (header) obj[header] = row[idx] !== undefined ? row[idx] : '';
          });
          allRows.push(obj);
        }

        // ── Step 4: Auto-detect sentence column ──────────────────────────────
        const auto = headers.find(h =>
          SENTENCE_KEYS.includes(h.trim().toLowerCase())
        );
        const detectedCol = auto || headers[1] || headers[0] || '';

        // ── Step 5: Filter out rows with blank/missing sentence values ────────
        const filteredRows = allRows.filter(row => {
          const val = row[detectedCol];
          return val && String(val).trim().length > 0;
        });

        setHeaders(headers.filter(Boolean));
        setAllRows(allRows);
        setParsedData(filteredRows);
        setSentenceCol(detectedCol);
        setStatus('idle');
      },
      error: (err) => {
        setErrorMsg('CSV parse error: ' + err.message);
        setStatus('error');
      },
    });
  };

  const handleImport = async () => {
    if (!parsedData || !sentenceCol) return;
    setStatus('importing');
    setProgress({ done: 0, total: parsedData.length });

    try {
      let committed = 0;
      for (let i = 0; i < parsedData.length; i += BATCH_SIZE) {
        const chunk = parsedData.slice(i, i + BATCH_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((row, chunkIdx) => {
          const text = row[sentenceCol];
          if (!text || !text.toString().trim()) return;
          const globalIdx = i + chunkIdx;
          let docId;
          if (importType === 'reliability') {
            docId = `rel_${String(globalIdx).padStart(5, '0')}`;
          } else {
            docId = `${batchLabel}_${String(globalIdx).padStart(5, '0')}`;
          }
          const ref = doc(collection(db, 'sentences'), docId);
          const data = {
            text: text.toString().trim(),
            originalIndex: globalIdx,
            isReliability: importType === 'reliability',
            createdAt: serverTimestamp(),
          };
          if (importType === 'normalization') data.batch = batchLabel;
          batch.set(ref, data);
        });
        await batch.commit();
        committed += chunk.length;
        setProgress({ done: committed, total: parsedData.length });
      }
      setStatus('done');
    } catch (err) {
      console.error(err);
      setErrorMsg('Import failed: ' + err.message);
      setStatus('error');
    }
  };

  const reset = () => {
    setAllRows(null);
    setParsedData(null);
    setHeaders([]);
    setFilename('');
    setSentenceCol('');
    setProgress(null);
    setStatus('idle');
    setErrorMsg('');
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="admin-tab-content">
      <h2 className="admin-tab-title text-gradient">Import Sentences</h2>
      <p className="admin-tab-desc">
        Upload a CSV file to load sentences into Firestore. Import normalization batches (A / B / C)
        or reliability sentences separately.
      </p>

      {/* Step 1 — Upload */}
      <div className="admin-card">
        <div className="admin-step-label">Step 1 — Upload CSV</div>
        <input type="file" accept=".csv" ref={fileRef} onChange={handleFileChange} style={{ display: 'none' }} />
        <button className="btn btn-secondary" onClick={() => fileRef.current?.click()}>
          <Upload size={16} /> {filename || 'Choose CSV file'}
        </button>
        {filename && (
          <span style={{ marginLeft: '12px', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            <FileText size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
            {parsedData?.length.toLocaleString()} valid rows
            {allRows && allRows.length !== parsedData?.length && (
              <span style={{ marginLeft: '6px', color: 'var(--warning)', fontSize: '0.82rem' }}>
                ({(allRows.length - (parsedData?.length || 0)).toLocaleString()} blank rows removed)
              </span>
            )}
          </span>
        )}
      </div>

      {parsedData && (
        <>
          {/* Step 2 — Configure */}
          <div className="admin-card">
            <div className="admin-step-label">Step 2 — Configure Import</div>
            <div className="admin-form-row">
              <div className="admin-form-group">
                <label className="admin-label">Sentence Column</label>
                <select className="input-field" value={sentenceCol} onChange={e => {
                  const col = e.target.value;
                  setSentenceCol(col);
                  // Re-filter based on new column
                  if (allRows) {
                    const filtered = allRows.filter(row => {
                      const val = row[col];
                      return val && String(val).trim().length > 0;
                    });
                    setParsedData(filtered);
                  }
                }}>
                  {headers.map(h => <option key={h} value={h}>{h}</option>)}
                </select>
              </div>
              <div className="admin-form-group">
                <label className="admin-label">Import Type</label>
                <select className="input-field" value={importType} onChange={e => setImportType(e.target.value)}>
                  <option value="normalization">Normalization Batch</option>
                  <option value="reliability">Reliability Sentences</option>
                </select>
              </div>
              {importType === 'normalization' && (
                <div className="admin-form-group">
                  <label className="admin-label">Batch</label>
                  <select className="input-field" value={batchLabel} onChange={e => setBatchLabel(e.target.value)}>
                    <option value="A">Batch A</option>
                    <option value="B">Batch B</option>
                    <option value="C">Batch C</option>
                  </select>
                </div>
              )}
            </div>

            {/* Preview */}
            <div style={{ marginTop: '16px' }}>
              <div className="admin-step-label" style={{ marginBottom: '8px' }}>Preview (first 3 rows)</div>
              <div className="admin-preview">
                {parsedData.slice(0, 3).map((row, i) => (
                  <div key={i} className="admin-preview-row">
                    <span className="admin-preview-idx">{i + 1}</span>
                    <span>{row[sentenceCol] || <em style={{ color: 'var(--text-secondary)' }}>empty</em>}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Step 3 — Import */}
          <div className="admin-card">
            <div className="admin-step-label">Step 3 — Write to Database</div>
            {status === 'importing' && progress && (
              <div style={{ marginBottom: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  <span>Importing…</span>
                  <span>{progress.done.toLocaleString()} / {progress.total.toLocaleString()}</span>
                </div>
                <div className="progress-bar-track">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${(progress.done / progress.total) * 100}%` }}
                  />
                </div>
              </div>
            )}
            {status === 'done' && (
              <div className="admin-success-msg">
                <CheckCircle size={18} /> Successfully imported {parsedData.length.toLocaleString()} sentences
                {importType === 'normalization' ? ` into Batch ${batchLabel}` : ' as Reliability sentences'}.
                <button className="btn btn-secondary" style={{ marginLeft: '16px', padding: '6px 12px', fontSize: '0.85rem' }} onClick={reset}>
                  Import Another
                </button>
              </div>
            )}
            {status === 'error' && (
              <div className="admin-error-msg"><AlertCircle size={18} /> {errorMsg}</div>
            )}
            {(status === 'idle' || status === 'error') && (
              <button
                className="btn btn-primary"
                onClick={handleImport}
                disabled={!sentenceCol}
              >
                <Upload size={16} />
                Import {parsedData.length.toLocaleString()} Sentences
                {importType === 'normalization' ? ` → Batch ${batchLabel}` : ' → Reliability'}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
