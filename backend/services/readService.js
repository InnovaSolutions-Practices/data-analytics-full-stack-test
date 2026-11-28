import { getSupabaseClient, getStorageBucket } from './supabaseClient.js';

const MIME_TYPES = {
  '.txt': 'text/plain',
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.csv': 'text/csv',
};

function guessMimeType(filename) {
  const dotIndex = filename.lastIndexOf('.');
  if (dotIndex === -1) return 'application/octet-stream';
  const ext = filename.slice(dotIndex).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

/**
 * Retrieve all file records from the Supabase 'files' database table.
 */
export async function listFiles() {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('files')
    .select('id, file_name, storage_path, mime_type, size_bytes, created_at')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data || [];
}

/**
 * Look up a file by database ID, then download its bytes from Supabase Storage.
 */
export async function getFileContent(id) {
  const client = getSupabaseClient();
  const { data: record, error: dbError } = await client
    .from('files')
    .select('id, file_name, storage_path, mime_type')
    .eq('id', id)
    .single();

  if (dbError || !record) {
    throw new Error(dbError?.message || 'File record not found');
  }

  const bucket = await getStorageBucket();
  let { data: fileBlob, error: storageError } = await bucket.download(
    record.storage_path
  );
  if (storageError && record.file_name && record.file_name !== record.storage_path) {
    const fallback = await bucket.download(record.file_name);
    if (!fallback.error) {
      fileBlob = fallback.data;
      storageError = null;
    }
  }
  if (storageError) throw new Error(storageError.message);

  const arrayBuffer = await fileBlob.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const mimeType =
    record.mime_type || fileBlob.type || guessMimeType(record.file_name);

  return {
    buffer,
    mimeType,
    fileName: record.file_name,
  };
}
