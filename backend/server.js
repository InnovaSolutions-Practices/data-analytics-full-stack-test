import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import { supabase, isSupabaseConfigured } from './supabaseClient.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();
const PORT = process.env.PORT || 5000;
const BUCKET_NAME = process.env.SUPABASE_BUCKET || 'files';
const WORKER_URL = (process.env.WORKER_URL || 'http://localhost:8000').replace(/\/+$/, '');
const VALID_STATUSES = ['Pending', 'Running', 'Completed'];
const PUBLIC_DIR = path.join(__dirname, 'public');
const hasBuiltFrontend = fs.existsSync(path.join(PUBLIC_DIR, 'index.html'));

// Middleware
app.use(cors());
app.use(express.json());
if (hasBuiltFrontend) {
  app.use(express.static(PUBLIC_DIR));
}

// In-memory fallback caches (keeps UI functional if Supabase tables are not created yet)
let memoryFiles = [];
let memoryUsers = [];
const memoryFileBuffers = new Map();

// Multer in-memory storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB
});

/**
 * Helper: upsert or update a record in memoryFiles
 */
function upsertMemoryFile(record) {
  const idx = memoryFiles.findIndex((item) => item.id === record.id);
  if (idx >= 0) {
    memoryFiles[idx] = { ...memoryFiles[idx], ...record };
    return memoryFiles[idx];
  }
  memoryFiles.unshift(record);
  return record;
}

/**
 * Helper: normalize file record fields for consistent responses
 */
function normalizeFileRecord(record) {
  return {
    id: record.id,
    file_name: record.file_name,
    storage_path: record.storage_path || null,
    file_url: record.file_url || null,
    mime_type: record.mime_type || 'application/octet-stream',
    size_bytes: record.size_bytes ?? 0,
    description: record.description || '',
    process_status: record.process_status || 'Pending',
    uploaded_by: record.uploaded_by || '',
    created_at: record.created_at,
    updated_at: record.updated_at || record.created_at,
  };
}

/**
 * Helper: insert a file record into Supabase with graceful fallback for older schemas
 */
async function insertFileToSupabase(newRecord) {
  let schemaUpgradeNeeded = false;
  try {
    const { data, error } = await supabase
      .from('files')
      .insert([newRecord])
      .select()
      .single();

    if (!error && data) {
      return { savedToSupabase: true, record: normalizeFileRecord(data), schemaUpgradeNeeded };
    }

    // Fallback: if extended columns (description, process_status, uploaded_by, updated_at) don't exist yet
    if (error?.message && /column/i.test(error.message)) {
      schemaUpgradeNeeded = true;
      const baseRecord = {
        id: newRecord.id,
        file_name: newRecord.file_name,
        storage_path: newRecord.storage_path,
        file_url: newRecord.file_url,
        mime_type: newRecord.mime_type,
        size_bytes: newRecord.size_bytes,
        created_at: newRecord.created_at,
      };
      const { data: baseData, error: baseError } = await supabase
        .from('files')
        .insert([baseRecord])
        .select()
        .single();

      if (!baseError && baseData) {
        return {
          savedToSupabase: true,
          record: normalizeFileRecord({ ...newRecord, ...baseData }),
          schemaUpgradeNeeded,
        };
      }
    }

    console.warn('Supabase DB insert note:', error?.message);
    return { savedToSupabase: false, record: newRecord, schemaUpgradeNeeded, error: error?.message };
  } catch (err) {
    console.warn('Supabase DB insert error:', err.message);
    return { savedToSupabase: false, record: newRecord, schemaUpgradeNeeded, error: err.message };
  }
}

/**
 * Helper: upload a Multer file buffer to Supabase Storage and return storage metadata
 */
async function uploadFileToStorage(file) {
  const timestamp = Date.now();
  const sanitizedFileName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
  const storagePath = `${timestamp}_${sanitizedFileName}`;
  let publicUrl = '';

  try {
    const { data: storageData, error: storageErr } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(storagePath, file.buffer, {
        contentType: file.mimetype,
        upsert: false,
      });

    if (!storageErr && storageData) {
      const { data: urlData } = supabase.storage
        .from(BUCKET_NAME)
        .getPublicUrl(storagePath);
      publicUrl = urlData?.publicUrl || '';
    }
  } catch (e) {
    console.warn('Storage bucket note:', e.message);
  }

  return {
    storagePath,
    publicUrl,
    mimeType: file.mimetype || 'application/octet-stream',
    sizeBytes: file.size,
  };
}

/**
 * Helper: update a file record in Supabase
 */
async function updateFileInSupabase(id, updates) {
  let savedToSupabase = false;
  let schemaUpgradeNeeded = false;
  let dbRecord = null;
  let dbErrorMsg = null;

  try {
    const { data, error } = await supabase
      .from('files')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (!error && data) {
      savedToSupabase = true;
      dbRecord = normalizeFileRecord(data);
    } else if (error?.message && /column/i.test(error.message)) {
      schemaUpgradeNeeded = true;
      // Retry with base columns if extended columns haven't been added yet
      const baseUpdates = {};
      for (const key of ['file_name', 'storage_path', 'file_url', 'mime_type', 'size_bytes']) {
        if (updates[key] !== undefined) baseUpdates[key] = updates[key];
      }
      if (Object.keys(baseUpdates).length > 0) {
        const { data: baseData, error: baseError } = await supabase
          .from('files')
          .update(baseUpdates)
          .eq('id', id)
          .select()
          .single();
        if (!baseError && baseData) {
          savedToSupabase = true;
          dbRecord = normalizeFileRecord({ ...baseData, ...updates });
        } else {
          dbErrorMsg = baseError?.message;
        }
      }
    } else {
      dbErrorMsg = error?.message;
    }
  } catch (err) {
    dbErrorMsg = err.message;
  }

  return { savedToSupabase, schemaUpgradeNeeded, dbRecord, error: dbErrorMsg };
}

/**
 * AUTHENTICATION: Login & store login details in Supabase
 */
app.post('/api/auth/login', async (req, res) => {
  try {
    const email = (req.body?.email || '').trim().toLowerCase();
    const password = (req.body?.password || '').trim();

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    let authUser = { email };
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (!error && data?.user) {
        authUser = data.user;
      }
    } catch {
      // Allow local/demo credentials while still recording login in Supabase user_logins
    }

    const now = new Date().toISOString();
    const loginEntry = {
      id: crypto.randomUUID(),
      email,
      last_login_at: now,
      created_at: now,
    };

    let savedToSupabase = false;
    try {
      const { data: existing } = await supabase
        .from('user_logins')
        .select('*')
        .eq('email', email)
        .limit(1)
        .maybeSingle();

      if (existing) {
        const { data: updated, error: updateErr } = await supabase
          .from('user_logins')
          .update({ last_login_at: now })
          .eq('id', existing.id)
          .select()
          .single();
        if (!updateErr && updated) {
          savedToSupabase = true;
          Object.assign(loginEntry, updated);
        }
      } else {
        const { data: inserted, error: insertErr } = await supabase
          .from('user_logins')
          .insert([loginEntry])
          .select()
          .single();
        if (!insertErr && inserted) {
          savedToSupabase = true;
          Object.assign(loginEntry, inserted);
        }
      }
    } catch (err) {
      console.warn('Supabase user_logins note:', err.message);
    }

    const memIdx = memoryUsers.findIndex((u) => u.email === email);
    if (memIdx >= 0) {
      memoryUsers[memIdx] = { ...memoryUsers[memIdx], last_login_at: now };
    } else {
      memoryUsers.unshift(loginEntry);
    }

    return res.status(200).json({
      success: true,
      message: savedToSupabase
        ? 'Logged in and stored details in Supabase'
        : 'Logged in successfully',
      savedToSupabase,
      user: { id: authUser.id || loginEntry.id, email },
      loginRecord: loginEntry,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/users - Fetch stored login records from Supabase
 */
app.get('/api/users', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('user_logins')
      .select('*')
      .order('last_login_at', { ascending: false });

    if (!error) {
      return res.status(200).json({
        success: true,
        source: 'supabase',
        count: data ? data.length : 0,
        users: data || [],
      });
    }

    return res.status(200).json({
      success: true,
      source: 'local_fallback',
      supabaseNotice: error.message,
      count: memoryUsers.length,
      users: memoryUsers,
    });
  } catch (err) {
    return res.status(200).json({
      success: true,
      source: 'local_fallback',
      count: memoryUsers.length,
      users: memoryUsers,
    });
  }
});

/**
 * GET /api/files - Fetch file & process records from Supabase database
 */
app.get('/api/files', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('files')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error) {
      const normalized = (data || []).map(normalizeFileRecord);
      return res.status(200).json({
        success: true,
        source: 'supabase',
        count: normalized.length,
        files: normalized,
      });
    }

    console.warn(`Supabase notice: ${error.message} (Using local cache so UI remains functional)`);
    return res.status(200).json({
      success: true,
      source: 'local_fallback',
      supabaseNotice: error.message,
      count: memoryFiles.length,
      files: memoryFiles,
    });
  } catch (err) {
    console.error('Unexpected error in GET /api/files:', err);
    return res.status(200).json({
      success: true,
      source: 'local_fallback',
      count: memoryFiles.length,
      files: memoryFiles,
    });
  }
});

/**
 * POST /api/upload - Upload file & details to Supabase
 */
app.post('/api/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file selected' });
    }

    const file = req.file;
    const description = (req.body?.description || '').trim();
    const uploadedBy = (req.body?.uploaded_by || '').trim();
    const requestedStatus = (req.body?.process_status || 'Pending').trim();
    const processStatus = VALID_STATUSES.includes(requestedStatus) ? requestedStatus : 'Pending';

    // Upload to Supabase Storage Bucket if available
    const { storagePath, publicUrl, mimeType, sizeBytes } = await uploadFileToStorage(file);

    const now = new Date().toISOString();
    const newRecord = normalizeFileRecord({
      id: crypto.randomUUID(),
      file_name: file.originalname,
      storage_path: storagePath,
      file_url: publicUrl || null,
      mime_type: mimeType,
      size_bytes: sizeBytes,
      description,
      process_status: processStatus,
      uploaded_by: uploadedBy,
      created_at: now,
      updated_at: now,
    });

    const { savedToSupabase, record, schemaUpgradeNeeded, error: insertError } = await insertFileToSupabase(newRecord);
    upsertMemoryFile(record);
    memoryFileBuffers.set(record.id, {
      buffer: file.buffer,
      fileName: file.originalname,
      mimeType,
    });

    // Optional: auto-run backend process immediately on upload and update Supabase
    const autoRun = req.body?.auto_run === 'true' || req.body?.auto_run === true;
    let finalRecord = record;
    let finalSaved = savedToSupabase;
    let finalSchemaUpgrade = schemaUpgradeNeeded;

    if (autoRun) {
      const runResult = await runProcessOnRecord(record);
      finalRecord = runResult.updatedRecord;
      finalSaved = runResult.savedToSupabase || finalSaved;
      finalSchemaUpgrade = runResult.schemaUpgradeNeeded || finalSchemaUpgrade;
    }

    return res.status(201).json({
      success: true,
      message: finalSaved
        ? autoRun
          ? 'File uploaded, processed, and updated in Supabase database'
          : 'File and details saved to Supabase database successfully'
        : 'File recorded in local fallback cache (run schema.sql in Supabase to persist)',
      savedToSupabase: finalSaved,
      schemaUpgradeNeeded: finalSchemaUpgrade,
      supabaseNotice: insertError || null,
      file: finalRecord,
    });
  } catch (err) {
    console.error('Upload error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * PUT /api/files/:id - Update file or record details in Supabase
 */
app.put('/api/files/:id', upload.single('file'), async (req, res) => {
  try {
    const { id } = req.params;
    const { file_name, description, process_status } = req.body || {};

    if (!id) {
      return res.status(400).json({ success: false, message: 'Record ID is required' });
    }

    const updates = {
      updated_at: new Date().toISOString(),
    };

    if (typeof file_name === 'string' && file_name.trim()) {
      updates.file_name = file_name.trim();
    }
    if (typeof description === 'string') {
      updates.description = description.trim();
    }
    if (typeof process_status === 'string' && VALID_STATUSES.includes(process_status.trim())) {
      updates.process_status = process_status.trim();
    }

    if (req.file) {
      // Remove previous file object from Supabase Storage if present
      try {
        let oldStoragePath = memoryFiles.find((f) => f.id === id)?.storage_path || null;
        if (!oldStoragePath) {
          const { data: existing } = await supabase
            .from('files')
            .select('storage_path')
            .eq('id', id)
            .maybeSingle();
          oldStoragePath = existing?.storage_path || null;
        }
        if (oldStoragePath) {
          await supabase.storage.from(BUCKET_NAME).remove([oldStoragePath]);
        }
      } catch (e) {
        console.warn('Old storage cleanup note:', e.message);
      }

      const { storagePath, publicUrl, mimeType, sizeBytes } = await uploadFileToStorage(req.file);
      updates.storage_path = storagePath;
      updates.file_url = publicUrl || null;
      updates.mime_type = mimeType;
      updates.size_bytes = sizeBytes;
      if (updates.description === undefined) {
        updates.description = '';
      }
      if (!updates.file_name) {
        updates.file_name = req.file.originalname;
      }
      memoryFileBuffers.set(id, {
        buffer: req.file.buffer,
        fileName: updates.file_name,
        mimeType,
      });
    }

    const { savedToSupabase, schemaUpgradeNeeded, dbRecord, error } = await updateFileInSupabase(id, updates);

    // Update memory cache so UI stays in sync
    const memIndex = memoryFiles.findIndex((f) => f.id === id);
    let updatedRecord = dbRecord;
    if (memIndex >= 0) {
      memoryFiles[memIndex] = normalizeFileRecord({ ...memoryFiles[memIndex], ...updates, ...(dbRecord || {}) });
      updatedRecord = memoryFiles[memIndex];
    } else if (dbRecord) {
      upsertMemoryFile(dbRecord);
    }

    if (!updatedRecord) {
      return res.status(404).json({
        success: false,
        message: error || 'Record not found in Supabase or local cache',
      });
    }

    return res.status(200).json({
      success: true,
      message: savedToSupabase
        ? req.file
          ? 'File replaced and updated in Supabase successfully'
          : 'Record updated in Supabase successfully'
        : 'Record updated in local cache',
      savedToSupabase,
      schemaUpgradeNeeded,
      file: updatedRecord,
    });
  } catch (err) {
    console.error('Update error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * Helper: call Python FastAPI analytics worker to inspect file contents
 */
async function analyzeWithWorker(existing) {
  try {
    let buffer = memoryFileBuffers.get(existing.id)?.buffer || null;

    if (!buffer && existing.storage_path && isSupabaseConfigured) {
      const { data: downloaded, error: dlError } = await supabase.storage
        .from(BUCKET_NAME)
        .download(existing.storage_path);
      if (!dlError && downloaded) {
        buffer = Buffer.from(await downloaded.arrayBuffer());
      }
    }

    if (!buffer) {
      return { workerUsed: false, summary: null, analytics: null };
    }

    const formData = new FormData();
    const blob = new Blob([buffer], { type: existing.mime_type || 'application/octet-stream' });
    formData.append('file', blob, existing.file_name || 'file');
    formData.append('file_name', existing.file_name || 'file');
    formData.append('mime_type', existing.mime_type || 'application/octet-stream');

    const response = await fetch(`${WORKER_URL}/analyze`, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      return { workerUsed: false, summary: null, analytics: null };
    }

    const payload = await response.json();
    return {
      workerUsed: Boolean(payload?.success),
      summary: payload?.summary || null,
      analytics: payload?.analytics || null,
    };
  } catch (err) {
    console.warn('Analytics worker note:', err.message);
    return { workerUsed: false, summary: null, analytics: null };
  }
}

/**
 * Helper: run backend + analytics worker process on a single record and update Supabase
 */
async function runProcessOnRecord(existing) {
  await updateFileInSupabase(existing.id, {
    process_status: 'Running',
    updated_at: new Date().toISOString(),
  });

  const { workerUsed, summary, analytics } = await analyzeWithWorker(existing);
  const completedAt = new Date().toISOString();
  const processNote = summary
    || existing.description
    || `Processed by backend service at ${new Date(completedAt).toLocaleTimeString()}`;

  const finalUpdates = {
    process_status: 'Completed',
    description: processNote,
    updated_at: completedAt,
  };

  const { savedToSupabase, schemaUpgradeNeeded, dbRecord } = await updateFileInSupabase(existing.id, finalUpdates);

  const updatedRecord = normalizeFileRecord({
    ...existing,
    ...finalUpdates,
    ...(dbRecord || {}),
  });
  upsertMemoryFile(updatedRecord);

  return { updatedRecord, savedToSupabase, schemaUpgradeNeeded, workerUsed, analytics };
}

/**
 * POST /api/files/run-all - Run backend service on all Pending/Running records
 */
app.post('/api/files/run-all', async (req, res) => {
  try {
    let records = [...memoryFiles];
    try {
      const { data, error } = await supabase.from('files').select('*');
      if (!error && Array.isArray(data)) {
        records = data.map(normalizeFileRecord);
      }
    } catch {
      // Use memoryFiles fallback
    }

    const pending = records.filter((r) => r.process_status !== 'Completed');
    let savedToSupabaseCount = 0;

    for (const item of pending) {
      const result = await runProcessOnRecord(item);
      if (result.savedToSupabase) savedToSupabaseCount++;
    }

    return res.status(200).json({
      success: true,
      processedCount: pending.length,
      savedToSupabaseCount,
      message: pending.length > 0
        ? `Ran backend process on ${pending.length} record(s) and updated database`
        : 'All records are already Completed',
    });
  } catch (err) {
    console.error('Run-all process error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/files/:id/run - Run backend service process and update status in Supabase
 */
app.post('/api/files/:id/run', async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ success: false, message: 'Record ID is required' });
    }

    let existing = memoryFiles.find((f) => f.id === id) || null;
    try {
      const { data } = await supabase.from('files').select('*').eq('id', id).maybeSingle();
      if (data) {
        existing = normalizeFileRecord(data);
      }
    } catch {
      // Ignore and use memory record if present
    }

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Record not found' });
    }

    const { updatedRecord, savedToSupabase, schemaUpgradeNeeded, workerUsed, analytics } = await runProcessOnRecord(existing);

    return res.status(200).json({
      success: true,
      message: savedToSupabase
        ? `Process completed and updated in Supabase for "${updatedRecord.file_name}"`
        : `Process completed for "${updatedRecord.file_name}" (local cache)`,
      savedToSupabase,
      schemaUpgradeNeeded,
      workerUsed,
      analytics,
      file: updatedRecord,
    });
  } catch (err) {
    console.error('Run process error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * DELETE /api/files/:id - Delete record from Supabase
 */
app.delete('/api/files/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ success: false, message: 'Record ID is required' });
    }

    let deletedFromSupabase = false;
    try {
      const { data: existing } = await supabase
        .from('files')
        .select('storage_path')
        .eq('id', id)
        .maybeSingle();

      if (existing?.storage_path) {
        await supabase.storage.from(BUCKET_NAME).remove([existing.storage_path]);
      }

      const { error } = await supabase.from('files').delete().eq('id', id);
      if (!error) {
        deletedFromSupabase = true;
      }
    } catch (err) {
      console.warn('Supabase delete note:', err.message);
    }

    memoryFiles = memoryFiles.filter((f) => f.id !== id);
    memoryFileBuffers.delete(id);

    return res.status(200).json({
      success: true,
      deletedFromSupabase,
      message: deletedFromSupabase
        ? 'Record deleted from Supabase successfully'
        : 'Record removed from local cache',
    });
  } catch (err) {
    console.error('Delete error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Root & Health checks
app.get('/api/health', async (req, res) => {
  let supabaseConnected = false;
  let supabaseNotice = null;

  if (isSupabaseConfigured) {
    try {
      const { error } = await supabase
        .from('files')
        .select('id', { count: 'exact', head: true });
      if (!error) {
        supabaseConnected = true;
      } else {
        supabaseNotice = error.message;
      }
    } catch (err) {
      supabaseNotice = err.message;
    }
  } else {
    supabaseNotice = 'Supabase credentials are not configured';
  }

  let workerConnected = false;
  try {
    const workerRes = await fetch(`${WORKER_URL}/health`, {
      signal: AbortSignal.timeout(2000),
    });
    if (workerRes.ok) {
      const workerData = await workerRes.json();
      workerConnected = workerData?.status === 'online';
    }
  } catch {
    workerConnected = false;
  }

  res.json({
    status: 'online',
    supabaseConfigured: isSupabaseConfigured,
    supabaseConnected,
    supabaseNotice,
    workerConnected,
  });
});

app.get('/', (req, res) => {
  if (hasBuiltFrontend) {
    return res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  }
  return res.json({
    status: 'online',
    endpoints: {
      health: 'GET /api/health',
      login: 'POST /api/auth/login',
      users: 'GET /api/users',
      listFiles: 'GET /api/files',
      uploadFile: 'POST /api/upload',
      updateFile: 'PUT /api/files/:id',
      runProcess: 'POST /api/files/:id/run',
      deleteFile: 'DELETE /api/files/:id',
    },
  });
});

// JSON 404 fallback for unknown /api routes
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
});

// SPA fallback when serving built frontend
if (hasBuiltFrontend) {
  app.get('*', (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server listening at http://0.0.0.0:${PORT}`);
  console.log(`📡 GET files endpoint: http://localhost:${PORT}/api/files`);
});
