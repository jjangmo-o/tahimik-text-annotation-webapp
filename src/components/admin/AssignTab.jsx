import React, { useState, useEffect } from 'react';
import {
  collection, query, where, getDocs, doc, updateDoc
} from 'firebase/firestore';
import { db } from '../../firebase/config';
import { Users, CheckCircle } from 'lucide-react';

export default function AssignTab() {
  const [annotators, setAnnotators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState({}); // { uid: true }
  const [saved, setSaved] = useState({});   // { uid: true }

  const loadAnnotators = async () => {
    setLoading(true);
    const q = query(collection(db, 'users'), where('role', '==', 'annotator'));
    const snap = await getDocs(q);
    setAnnotators(snap.docs.map(d => ({ uid: d.id, ...d.data() })));
    setLoading(false);
  };

  useEffect(() => { loadAnnotators(); }, []);

  const handleAssign = async (uid, field, value) => {
    setSaving(prev => ({ ...prev, [uid]: true }));
    setSaved(prev => ({ ...prev, [uid]: false }));
    try {
      await updateDoc(doc(db, 'users', uid), { [field]: value });
      setAnnotators(prev =>
        prev.map(a => a.uid === uid ? { ...a, [field]: value } : a)
      );
      setSaved(prev => ({ ...prev, [uid]: true }));
      setTimeout(() => setSaved(prev => ({ ...prev, [uid]: false })), 2000);
    } catch (err) {
      console.error(err);
    }
    setSaving(prev => ({ ...prev, [uid]: false }));
  };

  return (
    <div className="admin-tab-content">
      <h2 className="admin-tab-title text-gradient">Assign Batches</h2>
      <p className="admin-tab-desc">
        Assign each annotator their normalization sentence batch. Annotators appear here
        automatically after their first login.
      </p>

      {loading ? (
        <div className="admin-loading">
          <span className="spinner-sm" /> Loading annotators…
        </div>
      ) : annotators.length === 0 ? (
        <div className="admin-empty">
          <Users size={40} style={{ opacity: 0.3, marginBottom: '12px' }} />
          <p>No annotators have signed in yet.</p>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Share the app URL and ask them to log in with their Google account.
          </p>
        </div>
      ) : (
        <div className="admin-annotator-list">
          {annotators.map(annotator => (
            <div key={annotator.uid} className="admin-card admin-annotator-row">
              <div className="admin-annotator-info">
                {annotator.photoURL && (
                  <img src={annotator.photoURL} alt="" className="admin-avatar" />
                )}
                <div>
                  <div style={{ fontWeight: '600' }}>{annotator.name}</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{annotator.email}</div>
                </div>
              </div>

              <div className="admin-annotator-controls">
                <div className="admin-form-group">
                  <label className="admin-label">Normalization Batch</label>
                  <select
                    className="input-field"
                    value={annotator.normalizationBatch || ''}
                    onChange={e => handleAssign(annotator.uid, 'normalizationBatch', e.target.value || null)}
                    disabled={saving[annotator.uid]}
                  >
                    <option value="">— Not assigned —</option>
                    <option value="A">Batch A</option>
                    <option value="B">Batch B</option>
                    <option value="C">Batch C</option>
                  </select>
                </div>

                {saved[annotator.uid] && (
                  <span className="admin-saved-badge">
                    <CheckCircle size={14} /> Saved
                  </span>
                )}
                {saving[annotator.uid] && (
                  <span className="spinner-sm" style={{ marginLeft: '8px' }} />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <button
        className="btn btn-secondary"
        style={{ marginTop: '16px' }}
        onClick={loadAnnotators}
      >
        Refresh List
      </button>
    </div>
  );
}
