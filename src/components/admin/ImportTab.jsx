import React, { useState, useRef, useEffect } from "react";
import Papa from "papaparse";
import { Upload, FileText, CheckCircle, AlertCircle } from "lucide-react";
import {
  importSentenceRows,
  getDatasetCounts,
  createAssignments,
} from "../../lib/supabaseData";
import { toTaskDatasetCounts } from "../../lib/taskDatasetCounts";

export default function ImportTab() {
  const [allRows, setAllRows] = useState(null); // unfiltered rows (after header skip)
  const [parsedData, setParsedData] = useState(null); // filtered (blank sentences removed)
  const [headers, setHeaders] = useState([]);
  const [filename, setFilename] = useState("");
  const [sentenceCol, setSentenceCol] = useState("");

  // Reliability-specific state
  const [allRowsRel, setAllRowsRel] = useState(null);
  const [parsedRel, setParsedRel] = useState(null);
  const [headersRel, setHeadersRel] = useState([]);
  const [filenameRel, setFilenameRel] = useState("");
  const [sentenceColRel, setSentenceColRel] = useState("");
  const [importType, setImportType] = useState("normalization"); // 'normalization' | 'reliability'
  const [progress, setProgress] = useState(null); // { done, total }
  const [status, setStatus] = useState("idle"); // 'idle' | 'loading' | 'importing' | 'done' | 'error'
  const [errorMsg, setErrorMsg] = useState("");
  const [rowStats, setRowStats] = useState({
    normalization: { total: 0, valid: 0, skipped: 0 },
    reliability: { total: 0, valid: 0, skipped: 0 },
  });
  const [skippedRows, setSkippedRows] = useState({
    normalization: [],
    reliability: [],
  });
  const [datasetCounts, setDatasetCounts] = useState({
    total: 0,
    reliability: 0,
  });
  const fileRef = useRef(null);

  useEffect(() => {
    refreshCounts();
  }, []);

  const refreshCounts = async () => {
    try {
      const counts = await getDatasetCounts();
      setDatasetCounts(counts);
    } catch (err) {
      console.error("Failed to refresh dataset counts", err);
    }
  };

  const taskCounts = toTaskDatasetCounts(datasetCounts);

  // Generic CSV parsing that supports detection; mode: 'normal'|'reliability'
  const handleFileChange = (e, mode = "normal") => {
    const file = e.target.files[0];
    if (!file) return;
    setStatus("loading");
    if (mode === "reliability") setFilenameRel(file.name);
    else setFilename(file.name);

    Papa.parse(file, {
      header: false,
      skipEmptyLines: false,
      complete: (results) => {
        const rawData = results.data;

        const SENTENCE_KEYS = [
          "raw_noisy_sentence",
          "noisy_sentence",
          "sentence",
        ];
        let headerRowIndex = 0;
        for (let i = 0; i < Math.min(20, rawData.length); i++) {
          const row = rawData[i];
          if (
            row.some(
              (cell) =>
                typeof cell === "string" &&
                SENTENCE_KEYS.some((key) => cell.trim().toLowerCase() === key),
            )
          ) {
            headerRowIndex = i;
            break;
          }
        }

        const headers = rawData[headerRowIndex].map((h) =>
          typeof h === "string" ? h.trim() : String(h),
        );

        const all = [];
        for (let i = headerRowIndex + 1; i < rawData.length; i++) {
          const row = rawData[i];
          const obj = {};
          headers.forEach((header, idx) => {
            if (header) obj[header] = row[idx] !== undefined ? row[idx] : "";
          });
          all.push(obj);
        }

        const auto = headers.find((h) =>
          SENTENCE_KEYS.includes(h.trim().toLowerCase()),
        );
        const detectedCol = auto || headers[1] || headers[0] || "";

        const filteredRows = [];
        const invalidRows = [];
        all.forEach((row, index) => {
          const val = row[detectedCol];
          const hasText = val && String(val).trim().length > 0;
          if (hasText) {
            filteredRows.push(row);
          } else {
            const rawRow = rawData[headerRowIndex + 1 + index] || [];
            const candidateId =
              row.Sentence_ID ||
              row.SentenceId ||
              row.sentence_id ||
              row.sentenceid ||
              row.Raw_ID ||
              row.RawId ||
              row.raw_id ||
              row.Reliability_ID ||
              row.reliability_id ||
              row.reliabilityid ||
              rawRow[0] ||
              "";
            invalidRows.push({
              lineNumber: headerRowIndex + 2 + index,
              id: candidateId ? String(candidateId).trim() : "-",
              text: "empty sentence",
            });
          }
        });

        const stats = {
          total: all.length,
          valid: filteredRows.length,
          skipped: invalidRows.length,
        };

        if (mode === "reliability") {
          setHeadersRel(headers.filter(Boolean));
          setAllRowsRel(all);
          setParsedRel(filteredRows);
          setSentenceColRel(detectedCol);
          setRowStats((prev) => ({ ...prev, reliability: stats }));
          setSkippedRows((prev) => ({ ...prev, reliability: invalidRows }));
        } else {
          setHeaders(headers.filter(Boolean));
          setAllRows(all);
          setParsedData(filteredRows);
          setSentenceCol(detectedCol);
          setRowStats((prev) => ({ ...prev, normalization: stats }));
          setSkippedRows((prev) => ({ ...prev, normalization: invalidRows }));
        }

        setStatus("idle");
      },
      error: (err) => {
        setErrorMsg("CSV parse error: " + err.message);
        setStatus("error");
      },
    });
  };

  // mode: 'normalization' or 'reliability'
  const handleImport = async (mode = "normalization") => {
    const rows = mode === "reliability" ? parsedRel : parsedData;
    const col = mode === "reliability" ? sentenceColRel : sentenceCol;
    if (!rows || !col) return;
    setImportType(mode);
    setStatus("importing");
    setProgress({ done: 0, total: rows.length });

    try {
      // Build sentence rows directly from the already-parsed (quote-aware)
      // data — no re-serialization, so embedded commas/newlines survive.
      //
      // For reliability rows, Sentence_ID points back to the matching row
      // from the normalization import (they're the same sentence), so we
      // keep that as the id rather than inventing a separate one — that's
      // what makes reliability a subset of the main set instead of its own
      // pool.
      const sentenceRows = rows.map((row, index) => {
        const text = (row[col] || "").toString().replace(/\r?\n/g, " ").trim();
        const rawId =
          row.Sentence_ID ||
          row.SentenceId ||
          row.sentence_id ||
          row.sentenceid ||
          row.Raw_ID ||
          row.RawId ||
          row.raw_id ||
          row.Reliability_ID ||
          row.reliability_id ||
          row.reliabilityid ||
          "";
        const generatedId = `${Date.now()}_${index}_${Math.random().toString(36).slice(2)}`;
        return {
          id: rawId ? String(rawId).trim() : generatedId,
          noisy_text: text,
        };
      });

      const result = await importSentenceRows(sentenceRows, {
        inReliability: mode === "reliability",
      });

      setProgress({ done: result.imported, total: rows.length });
      await createAssignments();
      setStatus("done");
      refreshCounts();
    } catch (err) {
      console.error(err);
      setErrorMsg("Import failed: " + err.message);
      setStatus("error");
    }
  };

  const reset = () => {
    setAllRows(null);
    setParsedData(null);
    setHeaders([]);
    setFilename("");
    setSentenceCol("");
    setAllRowsRel(null);
    setParsedRel(null);
    setHeadersRel([]);
    setFilenameRel("");
    setSentenceColRel("");
    setProgress(null);
    setStatus("idle");
    setErrorMsg("");
    setRowStats({
      normalization: { total: 0, valid: 0, skipped: 0 },
      reliability: { total: 0, valid: 0, skipped: 0 },
    });
    setSkippedRows({
      normalization: [],
      reliability: [],
    });
    if (fileRef.current) fileRef.current.value = "";
    document.getElementById("reliability-file-input")?.value &&
      (document.getElementById("reliability-file-input").value = "");
  };

  const previewRows = parsedData || parsedRel || [];
  const previewCol = parsedData ? sentenceCol : sentenceColRel;

  return (
    <div className="admin-tab-content">
      <h2 className="admin-tab-title text-gradient">Import Sentences</h2>
      <p className="admin-tab-desc">
        Upload a CSV file to load sentences into Supabase. Import normalization
        data or reliability sentences separately.
      </p>

      <div className="admin-card" style={{ marginTop: 8 }}>
        <div className="admin-step-label">Current dataset</div>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <div>
            <strong>{taskCounts.normalization.toLocaleString()}</strong> normalization
            sentences
          </div>
          <div style={{ color: "var(--warning)" }}>
            <strong>{taskCounts.reliability.toLocaleString()}</strong> reliability
            sentences
          </div>
          <button className="btn btn-secondary" onClick={refreshCounts}>
            Refresh
          </button>
        </div>
      </div>

      {/* Step 1 - Upload */}
      <div className="admin-card">
        <div className="admin-step-label">Step 1 - Upload CSV</div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <div>
            <input
              type="file"
              accept=".csv"
              ref={fileRef}
              onChange={(e) => handleFileChange(e, "normal")}
              style={{ display: "none" }}
            />
            <button
              className="btn btn-secondary"
              onClick={() => fileRef.current?.click()}
            >
              <Upload size={16} />{" "}
              {filename || "Choose normalization CSV (15k)"}
            </button>
          </div>

          <div>
            <input
              type="file"
              accept=".csv"
              ref={null}
              onChange={(e) => handleFileChange(e, "reliability")}
              style={{ display: "none" }}
              id="reliability-file-input"
            />
            <button
              className="btn btn-secondary"
              onClick={() =>
                document.getElementById("reliability-file-input")?.click()
              }
            >
              <Upload size={16} />{" "}
              {filenameRel || "Choose reliability CSV (3k)"}
            </button>
          </div>
        </div>
        {filename && (
          <span
            style={{
              marginLeft: "12px",
              color: "var(--text-secondary)",
              fontSize: "0.9rem",
            }}
          >
            <FileText
              size={14}
              style={{
                display: "inline",
                verticalAlign: "middle",
                marginRight: "4px",
              }}
            />
            {rowStats.normalization.valid.toLocaleString()} valid rows out of{" "}
            {rowStats.normalization.total.toLocaleString()} detected
            {rowStats.normalization.skipped > 0 && (
              <span
                style={{
                  marginLeft: "6px",
                  color: "var(--warning)",
                  fontSize: "0.82rem",
                }}
              >
                ({rowStats.normalization.skipped.toLocaleString()} blank or
                empty rows skipped)
              </span>
            )}
          </span>
        )}
        {filenameRel && (
          <span
            style={{
              marginLeft: "12px",
              color: "var(--text-secondary)",
              fontSize: "0.9rem",
            }}
          >
            <FileText
              size={14}
              style={{
                display: "inline",
                verticalAlign: "middle",
                marginRight: "4px",
              }}
            />
            {rowStats.reliability.valid.toLocaleString()} reliability rows out
            of {rowStats.reliability.total.toLocaleString()} detected
            {rowStats.reliability.skipped > 0 && (
              <span
                style={{
                  marginLeft: "6px",
                  color: "var(--warning)",
                  fontSize: "0.82rem",
                }}
              >
                ({rowStats.reliability.skipped.toLocaleString()} blank or empty
                rows skipped)
              </span>
            )}
          </span>
        )}
      </div>

      {(parsedData || parsedRel) && (
        <>
          {/* Step 2 - Configure */}
          <div className="admin-card">
            <div className="admin-step-label">Step 2 - Configure Import</div>
            <div className="admin-form-row">
              <div className="admin-form-group">
                <label className="admin-label">Sentence Column</label>
                <select
                  className="input-field"
                  value={sentenceCol}
                  onChange={(e) => {
                    const col = e.target.value;
                    setSentenceCol(col);
                    // Re-filter based on new column
                    if (allRows) {
                      const filtered = allRows.filter((row) => {
                        const val = row[col];
                        return val && String(val).trim().length > 0;
                      });
                      setParsedData(filtered);
                    }
                  }}
                >
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
              <div className="admin-form-group">
                <label className="admin-label">Import Mode</label>
                <select
                  className="input-field"
                  value={importType}
                  onChange={(e) => setImportType(e.target.value)}
                >
                  <option value="normalization">Normalization</option>
                  <option value="reliability">Reliability</option>
                </select>
              </div>
            </div>

            {rowStats.normalization.skipped > 0 && (
              <div
                className="admin-error-msg"
                style={{ marginTop: "12px", fontSize: "0.9rem" }}
              >
                The file contains{" "}
                {rowStats.normalization.total.toLocaleString()} rows, but{" "}
                {rowStats.normalization.skipped.toLocaleString()} were blank or
                empty and were skipped. The importer will only load the{" "}
                {rowStats.normalization.valid.toLocaleString()} valid rows.
              </div>
            )}
            {rowStats.reliability.skipped > 0 && (
              <div
                className="admin-error-msg"
                style={{ marginTop: "12px", fontSize: "0.9rem" }}
              >
                The reliability file contains{" "}
                {rowStats.reliability.total.toLocaleString()} rows, but{" "}
                {rowStats.reliability.skipped.toLocaleString()} were blank or
                empty and were skipped. The importer will only load the{" "}
                {rowStats.reliability.valid.toLocaleString()} valid rows.
              </div>
            )}

            {rowStats.normalization.skipped > 0 && (
              <div style={{ marginTop: "16px" }}>
                <div
                  className="admin-step-label"
                  style={{ marginBottom: "8px" }}
                >
                  Invalid rows (first 20)
                </div>
                <div
                  className="admin-preview"
                  style={{ maxHeight: "220px", overflowY: "auto" }}
                >
                  {skippedRows.normalization.slice(0, 20).map((row, i) => (
                    <div
                      key={`${row.lineNumber}-${i}`}
                      className="admin-preview-row"
                      style={{ fontSize: "0.86rem" }}
                    >
                      <span className="admin-preview-idx">
                        L{row.lineNumber}
                      </span>
                      <span
                        style={{ minWidth: "120px", color: "var(--accent)" }}
                      >
                        ID: {row.id}
                      </span>
                      <span>{row.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Preview */}
            <div style={{ marginTop: "16px" }}>
              <div className="admin-step-label" style={{ marginBottom: "8px" }}>
                Preview (first 3 rows)
              </div>
              <div className="admin-preview">
                {previewRows.slice(0, 3).map((row, i) => (
                  <div key={i} className="admin-preview-row">
                    <span className="admin-preview-idx">{i + 1}</span>
                    <span>
                      {row[previewCol] || (
                        <em style={{ color: "var(--text-secondary)" }}>
                          empty
                        </em>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Step 3 - Import */}
          <div className="admin-card">
            <div className="admin-step-label">Step 3 - Write to Database</div>
            {status === "importing" && progress && (
              <div style={{ marginBottom: "16px" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "6px",
                    fontSize: "0.9rem",
                    color: "var(--text-secondary)",
                  }}
                >
                  <span>Importing...</span>
                  <span>
                    {progress.done.toLocaleString()} /{" "}
                    {progress.total.toLocaleString()}
                  </span>
                </div>
                <div className="progress-bar-track">
                  <div
                    className="progress-bar-fill"
                    style={{
                      width: `${(progress.done / progress.total) * 100}%`,
                    }}
                  />
                </div>
              </div>
            )}
            {status === "done" && (
              <div className="admin-success-msg">
                <CheckCircle size={18} /> Successfully imported{" "}
                {(progress?.done || 0).toLocaleString()} sentences
                {importType === "normalization"
                  ? " as normalization data"
                  : " as reliability sentences"}
                .
                <button
                  className="btn btn-secondary"
                  style={{
                    marginLeft: "16px",
                    padding: "6px 12px",
                    fontSize: "0.85rem",
                  }}
                  onClick={reset}
                >
                  Import Another
                </button>
              </div>
            )}
            {status === "error" && (
              <div className="admin-error-msg">
                <AlertCircle size={18} /> {errorMsg}
              </div>
            )}
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              {parsedData && (
                <button
                  className="btn btn-primary"
                  onClick={() => handleImport("normalization")}
                  disabled={status === "importing" || !sentenceCol}
                >
                  {status === "importing" ? (
                    <>
                      <span className="spinner-sm" style={{ marginRight: 8 }} />
                      Importing...{" "}
                      {progress
                        ? `${progress.done.toLocaleString()} / ${progress.total.toLocaleString()}`
                        : ""}
                    </>
                  ) : (
                    <>
                      <Upload size={16} /> Import{" "}
                      {parsedData.length.toLocaleString()} Valid Normalization Sentences
                    </>
                  )}
                </button>
              )}

              {parsedRel && (
                <button
                  className="btn btn-warning"
                  onClick={() => handleImport("reliability")}
                  disabled={status === "importing" || !sentenceColRel}
                >
                  {status === "importing" ? (
                    <>
                      <span className="spinner-sm" style={{ marginRight: 8 }} />
                      Importing...{" "}
                      {progress
                        ? `${progress.done.toLocaleString()} / ${progress.total.toLocaleString()}`
                        : ""}
                    </>
                  ) : (
                    <>
                      <Upload size={16} /> Import{" "}
                      {parsedRel.length.toLocaleString()} Valid Reliability
                      Sentences
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}


