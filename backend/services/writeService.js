
import { getSupabaseClient, getStorageBucket } from './supabaseClient.js';

/**
 * Upload a file to Supabase Storage and save its metadata in the files table.
 */
export async function uploadFile(filename, buffer, contentType) {
  const bucket = await getStorageBucket();
  const storagePath = `${Date.now()}_${filename}`;
  const mimeType = contentType || 'application/octet-stream';

  const { error: storageError } = await bucket.upload(
    storagePath,
    buffer,
    {
      contentType: mimeType,
      upsert: true,
    }
  );

  if (storageError) {
    throw new Error(storageError.message);
  }

  const client = getSupabaseClient();

  const { data, error: dbError } = await client
    .from('files')
    .insert({
      file_name: filename,
      storage_path: storagePath,
      mime_type: mimeType,
      size_bytes: buffer.length,
    })
    .select()
    .single();

  if (dbError) {
    await bucket.remove([storagePath]).catch(() => {});
    throw new Error(dbError.message);
  }

  return {
    file: data,
    message: 'File uploaded successfully',
  };
}

/**
 * Replace an existing file in Supabase Storage and update its DB record.
 */
export async function replaceFile(id, newFilename, buffer, contentType) {
  const client = getSupabaseClient();

  const { data: existing, error: findError } = await client
    .from('files')
    .select('id, storage_path')
    .eq('id', id)
    .maybeSingle();

  if (findError) {
    throw new Error(findError.message);
  }

  if (!existing) {
    const error = new Error('File not found');
    error.statusCode = 404;
    throw error;
  }

  const bucket = await getStorageBucket();
  const mimeType = contentType || 'application/octet-stream';

  const { error: storageError } = await bucket.upload(
    existing.storage_path,
    buffer,
    {
      contentType: mimeType,
      upsert: true,
    }
  );

  if (storageError) {
    throw new Error(storageError.message);
  }

  const { data: updated, error: dbError } = await client
    .from('files')
    .update({
      file_name: newFilename,
      mime_type: mimeType,
      size_bytes: buffer.length,
    })
    .eq('id', id)
    .select()
    .single();

  if (dbError) {
    throw new Error(dbError.message);
  }

  return {
    file: updated,
    message: 'File replaced successfully',
  };
}

/**
 * Delete a file from Supabase Storage and remove its database record.
 */
export async function deleteFile(id) {
  const client = getSupabaseClient();

  const { data: existing, error: findError } = await client
    .from('files')
    .select('id, storage_path, file_name')
    .eq('id', id)
    .maybeSingle();

  if (findError) {
    throw new Error(findError.message);
  }

  if (!existing) {
    const error = new Error('File not found');
    error.statusCode = 404;
    throw error;
  }

  const bucket = await getStorageBucket();

  const { error: storageError } = await bucket.remove([
    existing.storage_path,
  ]);

  if (storageError) {
    throw new Error(storageError.message);
  }

  const { error: dbError } = await client
    .from('files')
    .delete()
    .eq('id', id);

  if (dbError) {
    throw new Error(dbError.message);
  }

  return {
    id,
    file_name: existing.file_name,
    message: 'File deleted successfully',
  };
}
