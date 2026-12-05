import { createContext, useContext, useEffect, useState } from 'react';
import { apiUrl } from '../lib/api.js';

const AuthContext = createContext(null);
async function parseResponse(response, fallback) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || fallback);
  return data;
}
function readable(error, fallback) {
  if (error instanceof TypeError) return 'PingSpace could not reach the server. Check your connection and try again.';
  return error?.message || fallback;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [token, setToken] = useState(() => localStorage.getItem('token'));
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
    try {
      const data = await parseResponse(await fetch(apiUrl(`/api/auth/${path}`), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }), 'Unable to sign in.');
      localStorage.setItem('token', data.token); setToken(data.token); setUser(data.user); return data.user;
    } catch (error) { throw new Error(readable(error, 'Unable to sign in.')); }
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
