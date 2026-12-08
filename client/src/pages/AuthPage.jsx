import { useEffect, useRef, useState } from 'react';
import { MessageCircle, ArrowUpRight, Eye, EyeOff, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiUrl } from '../lib/api.js';

const LOCAL_PART_PATTERN = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i;
const DOMAIN_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
const TLD_PATTERN = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/i;

function isValidEmail(value) {
  const email = String(value || '').trim();
  if (!email || email.length > 254) return false;
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!LOCAL_PART_PATTERN.test(local)) return false;
  if (!domain || domain.length < 3 || domain.length > 253 || domain.includes('..')) return false;
  const labels = domain.split('.');
  if (labels.length < 2) return false;
  if (labels.some((label) => !DOMAIN_LABEL_PATTERN.test(label))) return false;
  return TLD_PATTERN.test(labels[labels.length - 1]);
}

export default function AuthPage() {
  const { login, register, authError } = useAuth();
  const [mode, setMode] = useState('login');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [emailStatus, setEmailStatus] = useState({ state: 'idle', message: '', checkedEmail: '' });
  const checkTimer = useRef(null);
  const checkController = useRef(null);

  useEffect(() => () => {
    clearTimeout(checkTimer.current);
    checkController.current?.abort();
  }, []);

  async function checkRegistrationEmail(rawEmail) {
    const email = String(rawEmail || '').trim().toLowerCase();
    checkController.current?.abort();
    if (!email) {
      setEmailStatus({ state: 'idle', message: '', checkedEmail: '' });
      return { valid: false, available: false };
    }
    if (!isValidEmail(email)) {
      const result = { state: 'invalid', message: 'Enter a valid email address', checkedEmail: email };
      setEmailStatus(result);
      return { valid: false, available: false, message: result.message };
    }
    const controller = new AbortController();
    checkController.current = controller;
    setEmailStatus({ state: 'checking', message: 'Checking email availability…', checkedEmail: email });
    try {
      const response = await fetch(apiUrl(`/api/auth/check-email?email=${encodeURIComponent(email)}`), { signal: controller.signal });
      const isJson = response.headers.get('content-type')?.toLowerCase().includes('application/json');
      const data = isJson ? await response.json().catch(() => ({})) : {};
      if (controller.signal.aborted) return null;
      if (!response.ok || !isJson) {
        setEmailStatus({ state: 'idle', message: '', checkedEmail: email });
        return null;
      }
      if (!data.valid) {
        const message = data.message || 'Enter a valid email address';
        setEmailStatus({ state: 'invalid', message, checkedEmail: email });
        return { valid: false, available: false, message };
      }
      if (!data.available) {
        const message = data.message || 'This email is already registered';
        setEmailStatus({ state: 'taken', message, checkedEmail: email });
        return { valid: true, available: false, message };
      }
      setEmailStatus({ state: 'available', message: 'Email is available', checkedEmail: email });
      return { valid: true, available: true };
    } catch (err) {
      if (err.name !== 'AbortError') setEmailStatus({ state: 'idle', message: '', checkedEmail: '' });
      return null;
    }
  }

  function handleEmailChange(value) {
    setForm({ ...form, email: value });
    setError('');
    if (mode !== 'register') return;
    clearTimeout(checkTimer.current);
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) {
      checkController.current?.abort();
      setEmailStatus({ state: 'idle', message: '', checkedEmail: '' });
      return;
    }
    if (!isValidEmail(trimmed)) {
      checkController.current?.abort();
      setEmailStatus({ state: 'typing', message: '', checkedEmail: '' });
      checkTimer.current = setTimeout(() => {
        setEmailStatus({ state: 'invalid', message: 'Enter a valid email address', checkedEmail: trimmed });
      }, 450);
      return;
    }
    setEmailStatus({ state: 'checking', message: 'Checking email availability…', checkedEmail: trimmed });
    checkTimer.current = setTimeout(() => {
      checkRegistrationEmail(trimmed);
    }, 350);
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (mode === 'register') {
      clearTimeout(checkTimer.current);
      const trimmedEmail = form.email.trim().toLowerCase();
      if (!isValidEmail(trimmedEmail)) {
        const message = 'Enter a valid email address';
        setEmailStatus({ state: 'invalid', message, checkedEmail: trimmedEmail });
        setError(message);
        return;
      }
      if (emailStatus.checkedEmail === trimmedEmail && emailStatus.state === 'taken') {
        setError(emailStatus.message || 'This email is already registered');
        return;
      }
      if (emailStatus.checkedEmail !== trimmedEmail || emailStatus.state !== 'available') {
        setBusy(true);
        const result = await checkRegistrationEmail(trimmedEmail);
        if (result && (!result.valid || !result.available)) {
          setError(result.message || 'Enter a valid, unregistered email address');
          setBusy(false);
          return;
        }
      }
    }
    setBusy(true);
    try {
      await (mode === 'login'
        ? login({ identifier: form.email, password: form.password })
        : register({ name: form.name, email: form.email.trim().toLowerCase(), phone: form.phone, password: form.password }));
    } catch (submitError) { setError(submitError.message); }
    finally { setBusy(false); }
  }

  return <main className="auth-shell">
    <section className="auth-left">
      <a className="logo" href="#"><span className="brand-mark">p</span> ping<span>space</span></a>
      <div className="auth-copy">
        <div className="eyebrow"><Sparkles size={14}/> YOUR PEOPLE, IN YOUR POCKET</div>
        <h1>Find your<br/><em>frequency.</em></h1>
        <p>A little closer, wherever you are. The good conversations live here.</p>
        <div className="floating-note"><div className="tiny-avatars"><img src="https://i.pravatar.cc/80?img=47"/><img src="https://i.pravatar.cc/80?img=12"/><img src="https://i.pravatar.cc/80?img=32"/></div><span><b>your people are here</b><small>and the vibe is immaculate ✨</small></span><MessageCircle size={20}/></div>
      </div>
      <div className="auth-footer">© 2025 PingSpace · Stay close.</div>
    </section>
    <section className="auth-right"><div className="auth-card">
      <div className="mobile-logo logo"><span className="brand-mark">p</span> ping<span>space</span></div>
      <div className="auth-heading"><span className="status-dot"/> A space for your conversations</div>
      <h2>{mode === 'login' ? 'Welcome back' : 'Make yourself at home'}</h2>
      <p className="subheading">{mode === 'login' ? 'Pick up right where you left off.' : 'Your people are just one message away.'}</p>
      <form onSubmit={submit}>
        {mode === 'register' && <>
          <label>Your name<input required minLength="2" maxLength="40" placeholder="What should we call you?" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })}/></label>
          <label>Phone number <span className="auth-optional">(optional)</span><input type="tel" autoComplete="tel" placeholder="+919876543210" value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })}/></label>
        </>}
        <label>{mode === 'login' ? 'Email or phone number' : 'Email address'}<input required type={mode === 'login' ? 'text' : 'email'} autoComplete={mode === 'login' ? 'username' : 'email'} placeholder={mode === 'login' ? 'you@example.com or +919876543210' : 'you@example.com'} value={form.email} onChange={event => handleEmailChange(event.target.value)} onBlur={() => { if (mode === 'register' && form.email.trim()) { clearTimeout(checkTimer.current); checkRegistrationEmail(form.email); } }} aria-invalid={mode === 'register' && (emailStatus.state === 'invalid' || emailStatus.state === 'taken') ? 'true' : undefined}/>
          {mode === 'register' && emailStatus.message && <span className={`field-status field-status-${emailStatus.state}`} role={emailStatus.state === 'invalid' || emailStatus.state === 'taken' ? 'alert' : 'status'}>{emailStatus.message}</span>}
        </label>
        <label>Password<div className="password-wrap"><input required minLength="8" type={show ? 'text' : 'password'} placeholder="At least 8 characters" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={event => setForm({ ...form, password: event.target.value })}/><button type="button" className="reveal" onClick={() => setShow(!show)}>{show ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></label>
        {authError && <div className="form-error" role="alert">{authError}</div>}{error && <div className="form-error" role="alert">{error}</div>}
        <button disabled={busy} className="primary-btn">{busy ? 'One sec…' : mode === 'login' ? 'Sign in' : 'Create account'}<ArrowUpRight size={17}/></button>
      </form>
      <div className="auth-switch">{mode === 'login' ? 'New around here?' : 'Already have an account?'} <button onClick={() => { clearTimeout(checkTimer.current); checkController.current?.abort(); setMode(mode === 'login' ? 'register' : 'login'); setError(''); setEmailStatus({ state: 'idle', message: '', checkedEmail: '' }); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></div>
      <div className="auth-privacy">By continuing, you agree to keep it kind and keep it real.</div>
    </div></section>
  </main>;
}
