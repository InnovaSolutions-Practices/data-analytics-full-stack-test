const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

// Page Views
const loginPage = document.getElementById('loginPage');
const uploadPage = document.getElementById('uploadPage');

// Login Elements
const loginForm = document.getElementById('loginForm');
const loginEmail = document.getElementById('loginEmail');
const loginPassword = document.getElementById('loginPassword');
const loginBtn = document.getElementById('loginBtn');
const loginSpinner = document.getElementById('loginSpinner');
const loginAlert = document.getElementById('loginAlert');
const fillDemoBtn = document.getElementById('fillDemoBtn');

// Dashboard Elements
const userEmailDisplay = document.getElementById('userEmailDisplay');
const logoutBtn = document.getElementById('logoutBtn');
const backendStatus = document.getElementById('backendStatus');
const statusText = document.getElementById('statusText');

// Upload Elements
const fileInput = document.getElementById('fileInput');
const dropZone = document.getElementById('dropZone');
const selectedFileInfo = document.getElementById('selectedFileInfo');
const selectedFileName = document.getElementById('selectedFileName');
const selectedFileSize = document.getElementById('selectedFileSize');
const clearFileBtn = document.getElementById('clearFileBtn');
const autoRunOnUpload = document.getElementById('autoRunOnUpload');
const uploadForm = document.getElementById('uploadForm');
const uploadBtn = document.getElementById('uploadBtn');
const uploadSpinner = document.getElementById('uploadSpinner');
const uploadAlert = document.getElementById('uploadAlert');

// Table & Supabase Notice Elements
const runAllBtn = document.getElementById('runAllBtn');
const showFilesBtn = document.getElementById('showFilesBtn');
const filesTableBody = document.getElementById('filesTableBody');
const recordCountText = document.getElementById('recordCountText');
const syncSourceText = document.getElementById('syncSourceText');
const supabaseNotice = document.getElementById('supabaseNotice');
const supabaseNoticeText = document.getElementById('supabaseNoticeText');
const viewSqlBtn = document.getElementById('viewSqlBtn');
const sqlSnippetBox = document.getElementById('sqlSnippetBox');
const copySqlBtn = document.getElementById('copySqlBtn');
const sqlSnippetCode = document.getElementById('sqlSnippetCode');
const tableAlert = document.getElementById('tableAlert');

// Edit Modal Elements
const editModal = document.getElementById('editModal');
const editForm = document.getElementById('editForm');
const editRecordId = document.getElementById('editRecordId');
const editFileInput = document.getElementById('editFileInput');
const editFileName = document.getElementById('editFileName');
const editStatus = document.getElementById('editStatus');
const closeModalBtn = document.getElementById('closeModalBtn');
const cancelEditBtn = document.getElementById('cancelEditBtn');
const saveEditBtn = document.getElementById('saveEditBtn');
const editSpinner = document.getElementById('editSpinner');

let currentFiles = [];
let currentUserEmail = '';

// ========================================================
// PAGE NAVIGATION & AUTHENTICATION
// ========================================================

function navigateTo(pageName) {
  if (pageName === 'upload') {
    loginPage.classList.add('hidden');
    uploadPage.classList.remove('hidden');
    checkBackendStatus();
    fetchFiles();
  } else {
    uploadPage.classList.add('hidden');
    loginPage.classList.remove('hidden');
  }
}

function checkAuthState() {
  const savedUser = localStorage.getItem('portal_user');
  if (savedUser) {
    try {
      const user = JSON.parse(savedUser);
      currentUserEmail = user.email || 'User';
      userEmailDisplay.textContent = currentUserEmail;
      navigateTo('upload');
    } catch {
      navigateTo('login');
    }
  } else {
    navigateTo('login');
  }
}

fillDemoBtn.addEventListener('click', () => {
  loginEmail.value = 'admin@example.com';
  loginPassword.value = 'password123';
});

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = loginEmail.value.trim();
  const password = loginPassword.value.trim();

  if (!email || !password) {
    showAlert(loginAlert, 'Please enter both email and password.', 'error');
    return;
  }

  try {
    loginBtn.disabled = true;
    loginSpinner.classList.remove('hidden');
    loginAlert.classList.add('hidden');

    const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    const data = await parseJsonResponse(res);
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Login failed');
    }

    currentUserEmail = data.user?.email || email;
    localStorage.setItem('portal_user', JSON.stringify({ email: currentUserEmail }));
    userEmailDisplay.textContent = currentUserEmail;
    navigateTo('upload');
  } catch (err) {
    console.error('Login error:', err);
    showAlert(loginAlert, `Login error: ${err.message}`, 'error');
  } finally {
    loginBtn.disabled = false;
    loginSpinner.classList.add('hidden');
  }
});

logoutBtn.addEventListener('click', () => {
  localStorage.removeItem('portal_user');
  currentUserEmail = '';
  resetFileInput();
  navigateTo('login');
});

// ========================================================
// UTILITIES
// ========================================================

function formatBytes(bytes, decimals = 2) {
  if (!bytes || bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

function showAlert(el, message, type = 'success', autoHideMs = 6000) {
  el.textContent = message;
  el.className = `alert-box ${type}`;
  el.classList.remove('hidden');

  if (autoHideMs > 0) {
    setTimeout(() => {
      el.classList.add('hidden');
    }, autoHideMs);
  }
}

async function parseJsonResponse(res) {
  const contentType = res.headers.get('content-type') || '';
  const text = await res.text();
  if (!contentType.includes('application/json')) {
    if (res.status === 404) {
      throw new Error('Backend endpoint not found (404). Please restart or rebuild the backend container.');
    }
    throw new Error(`Backend returned non-JSON response (${res.status}). Make sure the latest backend is running.`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON response from backend (${res.status}).`);
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text ?? '';
  return div.innerHTML;
}

function getStatusBadgeHtml(status) {
  const normalized = status || 'Pending';
  if (normalized === 'Completed') {
    return `<span class="status-badge status-completed">✓ Completed</span>`;
  }
  if (normalized === 'Running') {
    return `<span class="status-badge status-running">⏳ Running</span>`;
  }
  return `<span class="status-badge status-pending">• Pending</span>`;
}

async function checkBackendStatus() {
  try {
    const res = await fetch(`${API_BASE_URL}/api/health`);
    const data = await parseJsonResponse(res);
    if (res.ok && data.status === 'online') {
      if (data.supabaseConnected && data.workerConnected) {
        statusText.textContent = 'Backend, Worker & Supabase Online';
        backendStatus.querySelector('.pulse-dot').style.background = '#10b981';
      } else if (data.supabaseConnected) {
        statusText.textContent = 'Backend & Supabase Online (Worker Offline)';
        backendStatus.querySelector('.pulse-dot').style.background = '#f59e0b';
      } else {
        statusText.textContent = 'Backend Online (SQL Setup Pending)';
        backendStatus.querySelector('.pulse-dot').style.background = '#f59e0b';
      }
    } else {
      throw new Error('Not OK');
    }
  } catch {
    statusText.textContent = 'Backend Offline';
    backendStatus.querySelector('.pulse-dot').style.background = '#ef4444';
  }
}

// ========================================================
// FILE SELECTION & UPLOADING
// ========================================================

function handleFileSelection(file) {
  if (!file) return;
  selectedFileName.textContent = file.name;
  selectedFileSize.textContent = formatBytes(file.size);
  selectedFileInfo.classList.remove('hidden');
  uploadBtn.disabled = false;
}

function resetFileInput() {
  fileInput.value = '';
  selectedFileInfo.classList.add('hidden');
  uploadBtn.disabled = true;
}

clearFileBtn.addEventListener('click', resetFileInput);

fileInput.addEventListener('change', (e) => {
  if (e.target.files && e.target.files[0]) {
    handleFileSelection(e.target.files[0]);
  }
});

['dragenter', 'dragover'].forEach((eventName) => {
  dropZone.addEventListener(eventName, (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
  });
});

['dragleave', 'drop'].forEach((eventName) => {
  dropZone.addEventListener(eventName, (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
  });
});

dropZone.addEventListener('drop', (e) => {
  if (e.dataTransfer.files && e.dataTransfer.files[0]) {
    fileInput.files = e.dataTransfer.files;
    handleFileSelection(e.dataTransfer.files[0]);
  }
});

uploadForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const file = fileInput.files[0];
  if (!file) {
    showAlert(uploadAlert, 'Please choose a file to upload.', 'error');
    return;
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('uploaded_by', currentUserEmail);
  formData.append('auto_run', autoRunOnUpload?.checked ? 'true' : 'false');

  try {
    uploadBtn.disabled = true;
    uploadSpinner.classList.remove('hidden');

    const res = await fetch(`${API_BASE_URL}/api/upload`, {
      method: 'POST',
      body: formData,
    });

    const data = await parseJsonResponse(res);
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'File upload failed');
    }

    if (data.schemaUpgradeNeeded) {
      supabaseNoticeText.innerHTML =
        '<strong>Supabase Upgrade Note:</strong> New columns (<code>description</code>, <code>process_status</code>, <code>uploaded_by</code>) are not in your Supabase table yet. Run the SQL script to save all fields permanently.';
      supabaseNotice.classList.remove('hidden');
    }

    showAlert(uploadAlert, `🎉 ${data.message}`, 'success');
    resetFileInput();
    await fetchFiles();
  } catch (err) {
    console.error('Upload error:', err);
    showAlert(uploadAlert, `Upload error: ${err.message}`, 'error');
    uploadBtn.disabled = !fileInput.files || !fileInput.files[0];
  } finally {
    uploadSpinner.classList.add('hidden');
  }
});

// ========================================================
// DATABASE TABLE: FETCH, RUN PROCESS, UPDATE & DELETE
// ========================================================

async function fetchFiles() {
  try {
    filesTableBody.innerHTML = `
      <tr>
        <td colspan="6" class="table-empty-state">
          <div class="spinner" style="border-top-color: var(--primary); border-color: rgba(79,70,229,0.2); width: 28px; height: 28px;"></div>
          <div style="margin-top: 10px;">Fetching records from backend via GET /api/files...</div>
        </td>
      </tr>
    `;

    const response = await fetch(`${API_BASE_URL}/api/files`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    const result = await parseJsonResponse(response);
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'Failed to fetch files');
    }

    if (result.source === 'local_fallback') {
      const detail = result.supabaseNotice ? ` (${escapeHtml(result.supabaseNotice)})` : '';
      supabaseNoticeText.innerHTML =
        `<strong>Supabase Setup Note:</strong> Table <code>public.files</code> is not ready yet in Supabase${detail}. Records are currently displayed from local cache. Run the SQL script in your Supabase SQL Editor.`;
      supabaseNotice.classList.remove('hidden');
      syncSourceText.textContent = '⚠️ Local cache mode (Run SQL in Supabase)';
    } else {
      supabaseNotice.classList.add('hidden');
      syncSourceText.textContent = '⚡ Live synced with Supabase Database';
    }

    currentFiles = result.files || [];
    renderTable(currentFiles);
  } catch (err) {
    console.error('GET /api/files failed:', err);
    filesTableBody.innerHTML = `
      <tr>
        <td colspan="6" class="table-empty-state" style="color: var(--danger);">
          ⚠️ Failed to fetch files: ${escapeHtml(err.message)}
        </td>
      </tr>
    `;
    recordCountText.textContent = 'Error loading records';
  }
}

function renderTable(files) {
  recordCountText.textContent = `${files.length} record${files.length === 1 ? '' : 's'} in database`;

  if (!files || files.length === 0) {
    filesTableBody.innerHTML = `
      <tr>
        <td colspan="6" class="table-empty-state">
          <div class="empty-icon">📂</div>
          <div>No records found. Upload a file above to store details in Supabase!</div>
        </td>
      </tr>
    `;
    return;
  }

  filesTableBody.innerHTML = '';
  files.forEach((file) => {
    const tr = document.createElement('tr');
    const updatedDate = file.updated_at || file.created_at
      ? new Date(file.updated_at || file.created_at).toLocaleString()
      : 'N/A';

    const openLink = file.file_url
      ? `<a href="${escapeHtml(file.file_url)}" target="_blank" rel="noopener noreferrer" class="btn-action btn-open-file">Open ↗</a>`
      : '';

    tr.innerHTML = `
      <td><span class="uuid-badge" title="${escapeHtml(file.id)}">${file.id ? escapeHtml(file.id.substring(0, 8)) + '...' : '-'}</span></td>
      <td>
        <div class="file-cell">
          <span>📄</span>
          <div class="file-cell-meta">
            <span class="file-cell-name">${escapeHtml(file.file_name)}</span>
            ${file.description ? `<span class="file-cell-desc">${escapeHtml(file.description)}</span>` : ''}
            ${file.uploaded_by ? `<span class="file-cell-user">By: ${escapeHtml(file.uploaded_by)}</span>` : ''}
          </div>
        </div>
      </td>
      <td><strong>${formatBytes(file.size_bytes)}</strong></td>
      <td>${getStatusBadgeHtml(file.process_status)}</td>
      <td>${escapeHtml(updatedDate)}</td>
      <td>
        <div class="action-group">
          <button type="button" class="btn-action btn-run" data-action="run" data-id="${escapeHtml(file.id)}">▶ Run</button>
          <button type="button" class="btn-action btn-edit" data-action="edit" data-id="${escapeHtml(file.id)}">✎ Update</button>
          ${openLink}
          <button type="button" class="btn-action btn-delete" data-action="delete" data-id="${escapeHtml(file.id)}">🗑</button>
        </div>
      </td>
    `;
    filesTableBody.appendChild(tr);
  });
}

// Event delegation for Run, Edit, and Delete buttons
filesTableBody.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;

  const action = btn.dataset.action;
  const id = btn.dataset.id;
  const record = currentFiles.find((f) => f.id === id);

  if (action === 'run') {
    await handleRunProcess(id, btn);
  } else if (action === 'edit' && record) {
    openEditModal(record);
  } else if (action === 'delete') {
    await handleDeleteRecord(id, btn);
  }
});

async function handleRunProcess(id, btn) {
  try {
    btn.disabled = true;
    btn.textContent = 'Running...';

    const res = await fetch(`${API_BASE_URL}/api/files/${encodeURIComponent(id)}/run`, {
      method: 'POST',
    });
    const data = await parseJsonResponse(res);

    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Process run failed');
    }

    showAlert(tableAlert, `⚡ ${data.message}`, 'success');
    await fetchFiles();
  } catch (err) {
    showAlert(tableAlert, `Run error: ${err.message}`, 'error');
    btn.disabled = false;
    btn.textContent = '▶ Run';
  }
}

async function handleDeleteRecord(id, btn) {
  try {
    btn.disabled = true;
    const res = await fetch(`${API_BASE_URL}/api/files/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const data = await parseJsonResponse(res);

    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Delete failed');
    }

    showAlert(tableAlert, `🗑️ ${data.message}`, 'success');
    await fetchFiles();
  } catch (err) {
    showAlert(tableAlert, `Delete error: ${err.message}`, 'error');
    btn.disabled = false;
  }
}

// ========================================================
// EDIT / UPDATE MODAL
// ========================================================

function openEditModal(record) {
  editRecordId.value = record.id;
  editFileInput.value = '';
  editFileName.value = record.file_name || '';
  editStatus.value = record.process_status || 'Pending';
  editModal.classList.remove('hidden');
}

editFileInput.addEventListener('change', (e) => {
  if (e.target.files && e.target.files[0]) {
    editFileName.value = e.target.files[0].name;
  }
});

function closeEditModal() {
  editFileInput.value = '';
  editModal.classList.add('hidden');
}

closeModalBtn.addEventListener('click', closeEditModal);
cancelEditBtn.addEventListener('click', closeEditModal);
editModal.addEventListener('click', (e) => {
  if (e.target === editModal) closeEditModal();
});

editForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = editRecordId.value;
  if (!id) return;

  try {
    saveEditBtn.disabled = true;
    editSpinner.classList.remove('hidden');

    const formData = new FormData();
    formData.append('file_name', editFileName.value.trim());
    formData.append('process_status', editStatus.value);
    if (editFileInput.files && editFileInput.files[0]) {
      formData.append('file', editFileInput.files[0]);
    }

    const res = await fetch(`${API_BASE_URL}/api/files/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: formData,
    });

    const data = await parseJsonResponse(res);
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Update failed');
    }

    closeEditModal();
    showAlert(tableAlert, `✅ ${data.message}`, 'success');
    await fetchFiles();
  } catch (err) {
    showAlert(tableAlert, `Update error: ${err.message}`, 'error');
  } finally {
    saveEditBtn.disabled = false;
    editSpinner.classList.add('hidden');
  }
});

// Run All Pending Button
runAllBtn.addEventListener('click', async () => {
  try {
    runAllBtn.disabled = true;
    runAllBtn.textContent = 'Running...';

    const res = await fetch(`${API_BASE_URL}/api/files/run-all`, {
      method: 'POST',
    });
    const data = await parseJsonResponse(res);
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Batch run failed');
    }

    showAlert(tableAlert, `⚡ ${data.message}`, 'success');
    await fetchFiles();
  } catch (err) {
    showAlert(tableAlert, `Run All error: ${err.message}`, 'error');
  } finally {
    runAllBtn.disabled = false;
    runAllBtn.innerHTML = '<span>▶ Run All Pending</span>';
  }
});

// Show Files Button & SQL Toggle
showFilesBtn.addEventListener('click', () => {
  checkBackendStatus();
  fetchFiles();
});

viewSqlBtn.addEventListener('click', () => {
  sqlSnippetBox.classList.toggle('hidden');
  viewSqlBtn.textContent = sqlSnippetBox.classList.contains('hidden') ? 'Show SQL Code' : 'Hide SQL Code';
});

copySqlBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(sqlSnippetCode.textContent);
    copySqlBtn.textContent = 'Copied!';
    setTimeout(() => {
      copySqlBtn.textContent = 'Copy SQL';
    }, 2000);
  } catch {
    copySqlBtn.textContent = 'Copy manually';
  }
});

// Initialize on page load
window.addEventListener('DOMContentLoaded', () => {
  checkAuthState();
});
