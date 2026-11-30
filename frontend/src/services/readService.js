const API_URL = import.meta.env.VITE_API_URL || 'https://rapidinsightcontainerapp.wonderfulmeadow-381e668b.eastus.azurecontainerapps.io';

/**
 * Fetch the list of uploaded file records from the backend READ service.
 */
export async function fetchFiles() {
  const response = await fetch(`${API_URL}/files`);
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail || 'Failed to load files');
  }
  const data = await response.json();
  return data.files || [];
}

/**
 * Build the URL to view a file inline by its database ID.
 */
export function getViewUrl(id) {
  return `${API_URL}/files/view/${encodeURIComponent(id)}`;
}

/**
 * Fetch text content of a file for inline preview.
 */
export async function fetchFileText(id) {
  const response = await fetch(getViewUrl(id));
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail || 'Failed to load file content');
  }
  return response.text();
}

/**
 * Build the URL to download a file as an attachment by its database ID.
 */
export function getDownloadUrl(id) {
  return `${API_URL}/files/download/${encodeURIComponent(id)}`;
}
