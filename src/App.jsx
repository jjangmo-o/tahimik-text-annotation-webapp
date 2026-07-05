import React, { useState } from 'react';
import './index.css';
import { signOut } from 'firebase/auth';
import { auth } from './firebase/config';
import { useAuth } from './hooks/useAuth';
import LoginPage from './components/LoginPage';
import AdminPanel from './components/admin/AdminPanel';
import NormalizationTask from './components/NormalizationTask';
import ReliabilityLabelingTask from './components/ReliabilityLabelingTask';
import { PenTool, CheckSquare, LogOut } from 'lucide-react';

function LoadingScreen() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', flexDirection: 'column', gap: '16px' }}>
      <span className="spinner-lg" />
      <p style={{ color: 'var(--text-secondary)' }}>Loading…</p>
    </div>
  );
}

function AnnotatorLayout({ user, userProfile }) {
  const [mode, setMode] = useState('normalization');

  const handleSignOut = () => signOut(auth);

  return (
    <div className="app-container">
      <nav className="navbar">
        {/* Brand */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-hover))',
            padding: '8px 12px',
            borderRadius: '8px',
            color: 'white',
            fontWeight: 'bold',
            letterSpacing: '1px',
            fontSize: '0.9rem',
          }}>
            TAHIMIK
          </div>
          <span style={{ fontWeight: '600', color: 'var(--text-secondary)' }}>Annotator</span>
        </div>

        {/* Tab navigation */}
        <div className="nav-links">
          <button
            className={`nav-link ${mode === 'normalization' ? 'active' : ''}`}
            onClick={() => setMode('normalization')}
          >
            <PenTool size={16} style={{ display: 'inline', marginRight: '6px', verticalAlign: 'text-bottom' }} />
            Normalization Task
          </button>
          <button
            className={`nav-link ${mode === 'reliability' ? 'active' : ''}`}
            onClick={() => setMode('reliability')}
          >
            <CheckSquare size={16} style={{ display: 'inline', marginRight: '6px', verticalAlign: 'text-bottom' }} />
            Reliability Labeling
          </button>
        </div>

        {/* User info + sign out */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {user.photoURL && (
            <img src={user.photoURL} alt="" style={{ width: '32px', height: '32px', borderRadius: '50%', border: '2px solid var(--panel-border)' }} />
          )}
          <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{user.displayName}</span>
          <button className="btn btn-secondary" style={{ padding: '7px 14px', fontSize: '0.85rem' }} onClick={handleSignOut}>
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </nav>

      {mode === 'normalization'
        ? <NormalizationTask user={user} userProfile={userProfile} />
        : <ReliabilityLabelingTask user={user} userProfile={userProfile} />
      }
    </div>
  );
}

function AdminLayout({ user }) {
  const handleSignOut = () => signOut(auth);

  return (
    <div className="app-container">
      <nav className="navbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-hover))',
            padding: '8px 12px',
            borderRadius: '8px',
            color: 'white',
            fontWeight: 'bold',
            letterSpacing: '1px',
            fontSize: '0.9rem',
          }}>
            TAHIMIK
          </div>
          <span style={{ fontWeight: '600', color: 'var(--text-secondary)' }}>Admin Panel</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {user.photoURL && (
            <img src={user.photoURL} alt="" style={{ width: '32px', height: '32px', borderRadius: '50%', border: '2px solid var(--panel-border)' }} />
          )}
          <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{user.displayName}</span>
          <button className="btn btn-secondary" style={{ padding: '7px 14px', fontSize: '0.85rem' }} onClick={handleSignOut}>
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </nav>
      <AdminPanel user={user} />
    </div>
  );
}

function App() {
  const { user, userProfile, loading } = useAuth();

  if (loading) return <LoadingScreen />;
  if (!user)   return <LoginPage />;
  if (!userProfile) return <LoadingScreen />;

  if (userProfile.role === 'admin') return <AdminLayout user={user} />;
  return <AnnotatorLayout user={user} userProfile={userProfile} />;
}

export default App;
