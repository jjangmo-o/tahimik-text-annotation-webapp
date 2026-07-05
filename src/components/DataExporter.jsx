import React from 'react';
import Papa from 'papaparse';
import { Download } from 'lucide-react';

export default function DataExporter({ data, filename, mode }) {
  const handleExport = (format) => {
    if (!data || data.length === 0) {
      alert('No data to export.');
      return;
    }

    let content = '';
    let mimeType = '';
    let extension = '';

    if (format === 'csv') {
      content = Papa.unparse(data);
      mimeType = 'text/csv;charset=utf-8;';
      extension = 'csv';
    } else if (format === 'json') {
      content = JSON.stringify(data, null, 2);
      mimeType = 'application/json;charset=utf-8;';
      extension = 'json';
    }

    const blob = new Blob([content], { type: mimeType });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `${filename.replace(/\.[^/.]+$/, "")}_${mode}_annotated.${extension}`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div style={{ display: 'flex', gap: '8px' }}>
      <button className="btn btn-secondary" onClick={() => handleExport('csv')} title="Export as CSV">
        <Download size={16} /> CSV
      </button>
      <button className="btn btn-secondary" onClick={() => handleExport('json')} title="Export as JSON">
        <Download size={16} /> JSON
      </button>
    </div>
  );
}
