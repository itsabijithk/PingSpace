import { createContext, useContext, useEffect, useState } from 'react';
import { API_BASE_URL, apiUrl } from '../lib/api.js';

const AuthContext = createContext(null);
async function parseResponse(response, fallback) {
  const isJson = response.headers.get('content-type')?.toLowerCase().includes('application/json');
  const data = isJson ? await response.json().catch(() => ({})) : {};
  if (!response.ok) {
    if (!isJson) {
      if (import.meta.env.PROD && !API_BASE_URL) {
        throw new Error('Backend API URL is not configured. Set VITE_API_URL in your hosting environment to your PingSpace server URL and redeploy.');
      }
      if (response.status >= 502 && response.status <= 504) {
        throw new Error('The backend server is waking up or temporarily unavailable. Wait a few seconds and try again.');
      }
      if (response.status === 404 || response.status === 405) {
        throw new Error(`Could not reach the PingSpace API (${response.status}). Check VITE_API_URL and verify your backend is running.`);
      }
    }
    throw new Error(data.message || fallback);
  }
  if (!isJson) {
    if (import.meta.env.PROD && !API_BASE_URL) {
      throw new Error('Backend API URL is not configured. Set VITE_API_URL in your hosting environment to your PingSpace server URL and redeploy.');
    }
    throw new Error(fallback);
  }
  return data;
}
function readable(error, fallback) {
  if (error instanceof TypeError) return 'PingSpace could not reach the server. Check your connection, VITE_API_URL, and backend CORS (CLIENT_URL).';
  return error?.message || fallback;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [token, setToken] = useState(() => {
    const saved = localStorage.getItem('token');
    return saved && saved !== 'undefined' && saved !== 'null' ? saved : null;
  });
  useEffect(() => {
    if (!token) { setUser(null); setLoading(false); setAuthError(''); return undefined; }
    const controller = new AbortController(); setLoading(true);
    fetch(apiUrl('/api/auth/me'), { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401) { localStorage.removeItem('token'); setToken(null); throw new Error('Your session expired. Please sign in again.'); }
        return parseResponse(response, 'Could not restore your session.');
      })
      .then((data) => { setUser(data.user); setAuthError(''); })
      .catch((error) => { if (error.name !== 'AbortError') { setUser(null); setAuthError(readable(error, 'Could not restore your session.')); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [token]);
  async function authenticate(path, payload) {
    setAuthError('');
    const fallback = path === 'register' ? 'Unable to create account.' : 'Unable to sign in.';
    try {
      const data = await parseResponse(await fetch(apiUrl(`/api/auth/${path}`), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }), fallback);
      if (!data?.token || !data?.user) throw new Error('Server returned an incomplete authentication response. Check VITE_API_URL.');
      localStorage.setItem('token', data.token); setToken(data.token); setUser(data.user); return data.user;
    } catch (error) { throw new Error(readable(error, fallback)); }
  }
  function logout() { localStorage.removeItem('token'); setToken(null); setUser(null); setAuthError(''); }
  async function updateUser(payload) {
    const data = await parseResponse(await fetch(apiUrl('/api/users/profile'), { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(payload) }), 'Could not update your profile.');
    setUser(data.user);
  }
  async function setBlockedUser(userId, blocked) {
    const response = await fetch(apiUrl(`/api/users/${userId}/block`), { method: blocked ? 'PATCH' : 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    await parseResponse(response, blocked ? 'Could not block this person.' : 'Could not unblock this person.');
    setUser((current) => ({ ...current, blockedUsers: blocked ? [...new Set([...(current.blockedUsers || []).map(String), String(userId)])] : (current.blockedUsers || []).filter((id) => String(id) !== String(userId)) }));
  }
  return <AuthContext.Provider value={{ user, token, loading, authError, login: (payload) => authenticate('login', payload), register: (payload) => authenticate('register', payload), logout, updateUser, setBlockedUser }}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
