const API_URL = import.meta.env.VITE_API_URL || 'https://rapidinsightcontainerapp.wonderfulmeadow-381e668b.eastus.azurecontainerapps.io';

/**
 * Upload a new file via the backend WRITE service.
 */
export async function uploadFile(file) {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_URL}/files/upload`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail || 'Failed to upload file');
  }
  return response.json();
}

/**
 * Replace an existing file by its database ID via the backend WRITE service.
 */
export async function replaceFile(id, file) {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(
    `${API_URL}/files/replace/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: formData,
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail || 'Failed to replace file');
  }
  return response.json();
}

/**
 * Delete a file by its database ID via the backend WRITE service.
 */
export async function deleteFile(id) {
  const response = await fetch(
    `${API_URL}/files/delete/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail || 'Failed to delete file');
  }
  return response.json();
}
