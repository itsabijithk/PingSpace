import { useState } from 'react';
import { MessageCircle, ArrowUpRight, Eye, EyeOff, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function AuthPage() {
  const { login, register, authError } = useAuth();
  const [mode, setMode] = useState('login');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await (mode === 'login'
        ? login({ identifier: form.email, password: form.password })
        : register({ name: form.name, email: form.email, phone: form.phone, password: form.password }));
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
        <label>{mode === 'login' ? 'Email or phone number' : 'Email address'}<input required type={mode === 'login' ? 'text' : 'email'} autoComplete={mode === 'login' ? 'username' : 'email'} placeholder={mode === 'login' ? 'you@example.com or +919876543210' : 'you@example.com'} value={form.email} onChange={event => setForm({ ...form, email: event.target.value })}/></label>
        <label>Password<div className="password-wrap"><input required minLength="8" type={show ? 'text' : 'password'} placeholder="At least 8 characters" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={event => setForm({ ...form, password: event.target.value })}/><button type="button" className="reveal" onClick={() => setShow(!show)}>{show ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></label>
        {authError && <div className="form-error" role="alert">{authError}</div>}{error && <div className="form-error" role="alert">{error}</div>}
        <button disabled={busy} className="primary-btn">{busy ? 'One sec…' : mode === 'login' ? 'Sign in' : 'Create account'}<ArrowUpRight size={17}/></button>
      </form>
      <div className="auth-switch">{mode === 'login' ? 'New around here?' : 'Already have an account?'} <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></div>
      <div className="auth-privacy">By continuing, you agree to keep it kind and keep it real.</div>
    </div></section>
  </main>;
}
