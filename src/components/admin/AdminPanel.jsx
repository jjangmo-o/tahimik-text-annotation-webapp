import React, { useState } from 'react';
import ImportTab from './ImportTab';
import AssignTab from './AssignTab';
import ProgressTab from './ProgressTab';
import ExportTab from './ExportTab';
import { Upload, Users, BarChart2, Download } from 'lucide-react';

const TABS = [
  { id: 'import',   label: 'Import Sentences', icon: Upload },
  { id: 'assign',   label: 'Assign Batches',   icon: Users },
  { id: 'progress', label: 'Progress',          icon: BarChart2 },
  { id: 'export',   label: 'Export Data',       icon: Download },
];

export default function AdminPanel({ user }) {
  const [activeTab, setActiveTab] = useState('import');

  return (
    <div className="admin-container">
      {/* Sidebar */}
      <aside className="admin-sidebar glass-panel">
        <div className="admin-sidebar-header">
          <div className="admin-badge">ADMIN</div>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            {user?.displayName}
          </div>
        </div>
        <nav className="admin-nav">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`admin-nav-item ${activeTab === id ? 'active' : ''}`}
              onClick={() => setActiveTab(id)}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="admin-main">
        {activeTab === 'import'   && <ImportTab />}
        {activeTab === 'assign'   && <AssignTab />}
        {activeTab === 'progress' && <ProgressTab />}
        {activeTab === 'export'   && <ExportTab />}
      </main>
    </div>
  );
}
