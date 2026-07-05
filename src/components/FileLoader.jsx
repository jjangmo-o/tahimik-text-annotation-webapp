import React, { useRef } from 'react';
import Papa from 'papaparse';
import { Upload } from 'lucide-react';

export default function FileLoader({ onDataLoaded }) {
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.name.endsWith('.csv')) {
      Papa.parse(file, {
        header: false,
        skipEmptyLines: true,
        complete: (results) => {
          const rawData = results.data;
          
          // Look for the actual header row (scanning first 20 rows)
          let headerRowIndex = 0;
          for (let i = 0; i < Math.min(20, rawData.length); i++) {
            const row = rawData[i];
            if (row.some(cell => typeof cell === 'string' && cell.toLowerCase().includes('noisy_sentence'))) {
              headerRowIndex = i;
              break;
            }
          }
          
          // Extract headers and trim them
          const headers = rawData[headerRowIndex].map(h => typeof h === 'string' ? h.trim() : h);
          const parsedData = [];
          
          // Map data to objects using the found headers
          for (let i = headerRowIndex + 1; i < rawData.length; i++) {
            const row = rawData[i];
            const obj = {};
            headers.forEach((header, index) => {
              // Only add if there's a header name
              if (header) {
                obj[header] = row[index] !== undefined ? row[index] : '';
              }
            });
            parsedData.push(obj);
          }
          
          onDataLoaded(parsedData, file.name);
        },
        error: (err) => {
          alert('Error parsing CSV: ' + err.message);
        }
      });
    } else if (file.name.endsWith('.json')) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const json = JSON.parse(e.target.result);
          onDataLoaded(Array.isArray(json) ? json : [json], file.name);
        } catch (err) {
          alert('Error parsing JSON: ' + err.message);
        }
      };
      reader.readAsText(file);
    } else {
      alert('Please upload a CSV or JSON file.');
    }
  };

  return (
    <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', marginTop: '20vh', maxWidth: '600px', margin: '20vh auto' }}>
      <Upload size={48} color="var(--accent-primary)" style={{ marginBottom: '16px' }} />
      <h2>Load Dataset</h2>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
        Upload a CSV or JSON file to begin annotation. The file should contain sentences to process.
      </p>
      
      <input
        type="file"
        accept=".csv,.json"
        ref={fileInputRef}
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />
      <button className="btn btn-primary" onClick={() => fileInputRef.current.click()}>
        Select File
      </button>
    </div>
  );
}
