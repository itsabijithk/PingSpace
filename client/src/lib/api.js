const configuredApiUrl = import.meta.env.VITE_API_URL?.trim() || '';

export const API_BASE_URL = configuredApiUrl.replace(/\/+$/, '');

export function apiUrl(path) {
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL?.trim() || API_BASE_URL || undefined;
