import { createContext, useContext, useEffect, useState } from 'react';
const AuthContext = createContext(null);
export function AuthProvider({ children }) { const [user, setUser] = useState(null); const [loading, setLoading] = useState(true); const [token, setToken] = useState(localStorage.getItem('token'));
 useEffect(() => { if (!token) { setLoading(false); return; } fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } }).then(async r => { if (!r.ok) throw new Error('Session expired'); return r.json(); }).then(d => setUser(d.user)).catch(() => { localStorage.removeItem('token'); setToken(null); }).finally(() => setLoading(false)); }, [token]);
 async function authenticate(path, payload) { const r = await fetch(`/api/auth/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); const data = await r.json(); if (!r.ok) throw new Error(data.message || 'Unable to sign in'); localStorage.setItem('token', data.token); setToken(data.token); setUser(data.user); return data.user; }
 function logout() { localStorage.removeItem('token'); setToken(null); setUser(null); }
 async function updateUser(payload) { const r = await fetch('/api/users/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(payload) }); const data = await r.json(); if (!r.ok) throw new Error(data.message); setUser(data.user); }
 return <AuthContext.Provider value={{ user, token, loading, login: p => authenticate('login', p), register: p => authenticate('register', p), logout, updateUser }}>{children}</AuthContext.Provider>; }
export const useAuth = () => useContext(AuthContext);
