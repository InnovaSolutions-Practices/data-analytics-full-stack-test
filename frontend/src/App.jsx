import { useEffect, useRef, useState } from 'react';
import {
  fetchFiles,
  fetchFileText,
  getViewUrl,
} from './services/readService';
import { deleteFile, replaceFile, uploadFile } from './services/writeService';
import './App.css';

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, index)).toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleString();
}

function shortId(id) {
  if (!id) return '-';
  return `${id.slice(0, 8)}...`;
}

function isCsvFile(mimeType, fileName) {
  return mimeType === 'text/csv' || /\.csv$/i.test(fileName || '');
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  const nonEmpty = rows.filter((r) => r.some((c) => c.trim() !== ''));
  if (nonEmpty.length === 0) return { headers: [], data: [] };
  return { headers: nonEmpty[0], data: nonEmpty.slice(1) };
}

function isTextLike(mimeType, fileName) {
  if (!mimeType && !fileName) return false;
  if (
    mimeType?.startsWith('text/') ||
    mimeType === 'application/json' ||
    mimeType === 'application/javascript' ||
    mimeType === 'application/xml'
  ) {
    return true;
  }
  return /\.(txt|csv|json|md|log|xml|html|css|js)$/i.test(fileName || '');
}

export default function App() {
  const [files, setFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [viewingFile, setViewingFile] = useState(null);
  const [viewText, setViewText] = useState('');
  const [viewLoading, setViewLoading] = useState(false);
  const [viewError, setViewError] = useState('');

  const uploadInputRef = useRef(null);
  const replaceInputRef = useRef(null);
  const [replaceTarget, setReplaceTarget] = useState(null);

  async function loadFiles() {
  setLoading(true);
  setError('');

  try {
    const result = await fetchFiles();

     console.log('fetchFiles result:', result);
  console.log('Is array:', Array.isArray(result));


    const list = Array.isArray(result)
      ? result
      : result?.files;

    setFiles(Array.isArray(list) ? list : []);
  } catch (err) {
    setError(err.message);
  } finally {
    setLoading(false);
  }
}

  useEffect(() => {
    loadFiles();
  }, []);

  async function handleUpload(e) {
    e.preventDefault();
    if (!selectedFile) return;

    setBusy(true);
    setError('');
    setMessage('');
    try {
      await uploadFile(selectedFile);
      setMessage(`Uploaded "${selectedFile.name}"`);
      setSelectedFile(null);
      if (uploadInputRef.current) uploadInputRef.current.value = '';
      await loadFiles();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleView(file) {
    setViewingFile(file);
    setViewText('');
    setViewError('');
    setError('');

    if (isTextLike(file.mime_type, file.file_name)) {
      setViewLoading(true);
      try {
        const text = await fetchFileText(file.id);
        setViewText(text);
      } catch (err) {
        setViewError(err.message);
      } finally {
        setViewLoading(false);
      }
    }
  }

  function triggerReplace(file) {
    setReplaceTarget(file);
    if (replaceInputRef.current) {
      replaceInputRef.current.value = '';
      replaceInputRef.current.click();
    }
  }

  async function handleReplaceChange(e) {
    const newFile = e.target.files?.[0];
    if (!newFile || !replaceTarget) return;

    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await replaceFile(replaceTarget.id, newFile);
      setMessage(`Replaced "${replaceTarget.file_name}" with "${newFile.name}"`);
      if (viewingFile?.id === replaceTarget.id && res.file) {
        await handleView(res.file);
      }
      await loadFiles();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      setReplaceTarget(null);
    }
  }

  async function handleDelete(file) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await deleteFile(file.id);
      setMessage(`Deleted "${file.file_name}"`);
      if (viewingFile?.id === file.id) {
        setViewingFile(null);
        setViewText('');
      }
      await loadFiles();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <main className="container">
        <section className="card">
          <h1 className="card-title">Upload File</h1>
          <form onSubmit={handleUpload} className="upload-form">
            <label className="dropzone">
              <input
                ref={uploadInputRef}
                type="file"
                className="file-input-hidden"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                disabled={busy}
              />
              {selectedFile ? (
                <span className="dropzone-selected">
                  {selectedFile.name} ({formatBytes(selectedFile.size)})
                </span>
              ) : (
                <span className="dropzone-placeholder">
                  Click to choose a file to upload
                </span>
              )}
            </label>
            <button
              type="submit"
              className="upload-btn"
              disabled={!selectedFile || busy}
            >
              {busy ? 'Uploading...' : 'Upload File to Database'}
            </button>
          </form>
        </section>

        {message && <p className="status success">{message}</p>}
        {error && <p className="status error">{error}</p>}

        <section className="card">
          <div className="table-header">
            <div>
              <h2 className="card-title">Files in Database</h2>
              <p className="card-subtitle">
                Stored in Supabase Storage &amp; Database
              </p>
            </div>
          </div>

          {loading ? (
            <p className="muted">Loading files...</p>
          ) : files.length === 0 ? (
            <p className="muted">No files uploaded yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="file-table">
                <thead>
                  <tr>
                    <th className="col-id">DATABASE ID</th>
                    <th className="col-name">FILE NAME</th>
                    <th className="col-size">SIZE</th>
                    <th className="col-mime">MIME TYPE</th>
                    <th className="col-date">UPLOADED DATE</th>
                    <th className="col-action">ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {files.map((file) => (
                    <tr
                      key={file.id}
                      className={viewingFile?.id === file.id ? 'active-row' : ''}
                    >
                      <td>
                        <span className="uuid-pill" title={file.id}>
                          {shortId(file.id)}
                        </span>
                      </td>
                      <td className="file-name-cell">{file.file_name}</td>
                      <td className="size-cell">{formatBytes(file.size_bytes)}</td>
                      <td>
                        <span className="mime-pill">
                          {file.mime_type || 'application/octet-stream'}
                        </span>
                      </td>
                      <td className="date-cell">{formatDate(file.created_at)}</td>
                      <td>
                        <div className="file-actions">
                          <button
                            type="button"
                            className="action-btn btn-view"
                            onClick={() => handleView(file)}
                            disabled={busy}
                          >
                            View
                          </button>
                          <button
                            type="button"
                            className="action-btn btn-replace"
                            onClick={() => triggerReplace(file)}
                            disabled={busy}
                          >
                            Update/Replace
                          </button>
                          <button
                            type="button"
                            className="action-btn btn-delete"
                            onClick={() => handleDelete(file)}
                            disabled={busy}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="table-footer">
            <span>{files.length} records in database</span>
          </div>
        </section>

        {viewingFile && (
          <div
            className="modal-backdrop"
            onClick={() => {
              setViewingFile(null);
              setViewText('');
              setViewError('');
            }}
          >
            <section
              className="card modal-box"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="viewer-header">
                <div>
                  <h2 className="card-title">{viewingFile.file_name}</h2>
                </div>
                <button
                  type="button"
                  className="action-btn btn-close"
                  onClick={() => {
                    setViewingFile(null);
                    setViewText('');
                    setViewError('');
                  }}
                >
                  Close
                </button>
              </div>

              <div className="viewer-content">
                {viewingFile.mime_type?.startsWith('image/') ? (
                  <img
                    src={getViewUrl(viewingFile.id)}
                    alt={viewingFile.file_name}
                    className="viewer-image"
                  />
                ) : viewingFile.mime_type === 'application/pdf' ? (
                  <iframe
                    src={getViewUrl(viewingFile.id)}
                    title={viewingFile.file_name}
                    className="viewer-frame"
                  />
                ) : isTextLike(viewingFile.mime_type, viewingFile.file_name) ? (
                  viewLoading ? (
                    <p className="muted">Loading file content...</p>
                  ) : viewError ? (
                    <p className="muted">{viewError}</p>
                  ) : isCsvFile(viewingFile.mime_type, viewingFile.file_name) ? (
                    (() => {
                      const { headers, data } = parseCsv(viewText);
                      if (headers.length === 0) {
                        return <p className="muted">This CSV file is empty.</p>;
                      }
                      return (
                        <div className="csv-wrap">
                          <table className="csv-table">
                            <thead>
                              <tr>
                                {headers.map((header, idx) => (
                                  <th key={idx}>{header}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {data.map((row, rIdx) => (
                                <tr key={rIdx}>
                                  {headers.map((_, cIdx) => (
                                    <td key={cIdx}>{row[cIdx] ?? ''}</td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()
                  ) : (
                    <pre className="viewer-text">{viewText}</pre>
                  )
                ) : (
                  <p className="muted">
                    Inline preview is not available for this file type. Use Download to open it.
                  </p>
                )}
              </div>
            </section>
          </div>
        )}

        <input
          ref={replaceInputRef}
          type="file"
          style={{ display: 'none' }}
          onChange={handleReplaceChange}
        />
      </main>
    </div>
  );
}
