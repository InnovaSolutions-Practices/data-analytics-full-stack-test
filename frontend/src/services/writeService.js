
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export async function uploadFile(file) {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_URL}/write/files/upload`, {
    method: 'POST',
    body: formData
  });

  if (!response.ok) {
    throw new Error('Failed to upload file');
  }

  return response.json();
}

export async function replaceFile(id, file) {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(
    `${API_URL}/write/files/replace/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: formData
    }
  );

  if (!response.ok) {
    throw new Error('Failed to replace file');
  }

  return response.json();
}

export async function deleteFile(id) {
  const response = await fetch(
    `${API_URL}/write/files/delete/${encodeURIComponent(id)}`,
    {
      method: 'DELETE'
    }
  );

  if (!response.ok) {
    throw new Error('Failed to delete file');
  }

  return response.json();
}
