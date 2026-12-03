
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export async function fetchFiles() {
  const response = await fetch(`${API_URL}/read/files`);

  if (!response.ok) {
    throw new Error('Failed to fetch files');
  }

  const data = await response.json();

  return Array.isArray(data) ? data : data.files || [];
}

export function getViewUrl(id) {
  return `${API_URL}/read/files/view/${encodeURIComponent(id)}`;
}

export async function fetchFileText(id) {
  const response = await fetch(getViewUrl(id));

  if (!response.ok) {
    throw new Error('Failed to view file');
  }

  return response.text();
}

export function getDownloadUrl(id) {
  return `${API_URL}/read/files/download/${encodeURIComponent(id)}`;
}
