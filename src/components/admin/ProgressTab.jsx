import React, { useState, useEffect } from 'react';
import {
  collection, query, where, getDocs
} from 'firebase/firestore';
import { db } from '../../firebase/config';
import { RefreshCw } from 'lucide-react';

export default function ProgressTab() {
  const [data, setData] = useState([]);
  const [sentenceCounts, setSentenceCounts] = useState({ A: 0, B: 0, C: 0, reliability: 0 });
  const [loading, setLoading] = useState(true);

  const loadProgress = async () => {
    setLoading(true);
    try {
      // Load all annotators
      const annotatorsSnap = await getDocs(
        query(collection(db, 'users'), where('role', '==', 'annotator'))
      );
      const annotators = annotatorsSnap.docs.map(d => ({ uid: d.id, ...d.data() }));

      // Load sentence counts per batch
      const batchCounts = { A: 0, B: 0, C: 0 };
      for (const b of ['A', 'B', 'C']) {
        const snap = await getDocs(
          query(collection(db, 'sentences'), where('batch', '==', b))
        );
        batchCounts[b] = snap.size;
      }
      const relSnap = await getDocs(
        query(collection(db, 'sentences'), where('isReliability', '==', true))
      );
      setSentenceCounts({ ...batchCounts, reliability: relSnap.size });

      // Load annotation counts per annotator
      const rows = await Promise.all(annotators.map(async (annotator) => {
        const normSnap = await getDocs(
          collection(db, 'normalization', annotator.uid, 'annotations')
        );
        const relAnnotSnap = await getDocs(
          collection(db, 'reliability', annotator.uid, 'annotations')
        );
        return {
          ...annotator,
          normCount: normSnap.size,
          relCount: relAnnotSnap.size,
        };
      }));

      setData(rows);
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  useEffect(() => { loadProgress(); }, []);

  const pct = (count, total) => total > 0 ? Math.round((count / total) * 100) : 0;

  return (
    <div className="admin-tab-content">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
        <div>
          <h2 className="admin-tab-title text-gradient">Progress Dashboard</h2>
          <p className="admin-tab-desc">Live annotation progress per annotator.</p>
        </div>
        <button className="btn btn-secondary" onClick={loadProgress} disabled={loading}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {loading ? (
        <div className="admin-loading"><span className="spinner-sm" /> Loading…</div>
      ) : data.length === 0 ? (
        <div className="admin-empty"><p>No annotators found.</p></div>
      ) : (
        <div className="admin-progress-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Annotator</th>
                <th>Batch</th>
                <th>Normalization</th>
                <th>Reliability</th>
              </tr>
            </thead>
            <tbody>
              {data.map(row => {
                const normTotal = sentenceCounts[row.normalizationBatch] || 0;
                const relTotal = sentenceCounts.reliability;
                return (
                  <tr key={row.uid}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        {row.photoURL && <img src={row.photoURL} alt="" className="admin-avatar" />}
                        <div>
                          <div style={{ fontWeight: '500' }}>{row.name}</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{row.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      {row.normalizationBatch
                        ? <span className="admin-batch-badge">Batch {row.normalizationBatch}</span>
                        : <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Not assigned</span>}
                    </td>
                    <td>
                      <div style={{ minWidth: '160px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '4px' }}>
                          <span>{row.normCount.toLocaleString()} / {normTotal.toLocaleString()}</span>
                          <span style={{ color: 'var(--accent-primary)' }}>{pct(row.normCount, normTotal)}%</span>
                        </div>
                        <div className="progress-bar-track">
                          <div className="progress-bar-fill" style={{ width: `${pct(row.normCount, normTotal)}%` }} />
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style={{ minWidth: '160px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '4px' }}>
                          <span>{row.relCount.toLocaleString()} / {relTotal.toLocaleString()}</span>
                          <span style={{ color: 'var(--accent-primary)' }}>{pct(row.relCount, relTotal)}%</span>
                        </div>
                        <div className="progress-bar-track">
                          <div className="progress-bar-fill" style={{ width: `${pct(row.relCount, relTotal)}%` }} />
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
