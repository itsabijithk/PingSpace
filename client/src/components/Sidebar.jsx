import { useMemo, useState } from 'react';
import { Search, Plus, Sun, Moon, LogOut, MessageCircle, Users, X, Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

function avatar(person, size = '') {
  const fallback = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(person?.name || 'P')}`;
  return <img className={`avatar ${size}`} src={person?.avatar || fallback} alt="" />;
}

export default function Sidebar({ conversations, active, setActive, online, onCreate, mobileOpen, setMobileOpen, theme, setTheme }) {
  const { user, logout } = useAuth();
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [modal, setModal] = useState(false);
  const [mode, setMode] = useState('direct');
  const [query, setQuery] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupIds, setGroupIds] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const filtered = useMemo(() => conversations.filter((c) => {
    const other = c.isGroup ? c.name : c.participants.find((p) => p._id !== user._id)?.name;
    return (other || '').toLowerCase().includes(search.toLowerCase());
  }), [conversations, search, user._id]);

  async function searchUsers(value) {
    setQuery(value);
    setError('');
    if (value.trim().length < 2) { setResults([]); return; }
    try {
      const response = await fetch(`/api/users?search=${encodeURIComponent(value)}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Could not search people');
      setResults(data.users || []);
    } catch (err) { setError(err.message); }
  }

  function openModal() {
    setMode('direct'); setQuery(''); setResults([]); setGroupName(''); setGroupIds([]); setError(''); setModal(true);
  }

  async function start(person) {
    setBusy(true); setError('');
    try { await onCreate({ participantId: person._id }); setModal(false); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function toggleGroupMember(person) {
    setGroupIds((ids) => ids.includes(person._id) ? ids.filter((id) => id !== person._id) : [...ids, person._id]);
  }

  async function createGroup(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await onCreate({ name: groupName, participantIds: groupIds });
      setModal(false); setGroupIds([]); setGroupName('');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <>
    <aside className={`sidebar ${mobileOpen ? 'sidebar-visible' : 'sidebar-hidden'}`}>
      <div className="side-top"><a className="logo" href="#"><span className="brand-mark">p</span> ping<span>space</span></a><button className="mobile-close icon-btn" aria-label="Close conversations" onClick={() => setMobileOpen(false)}><X /></button></div>
      <div className="side-label-row"><span>YOUR SPACE</span><button className="icon-btn add-btn" title="New conversation" aria-label="New conversation" onClick={openModal}><Plus size={18} /></button></div>
      <div className="search-box"><Search size={16} /><input aria-label="Search conversations" placeholder="Search chats..." value={search} onChange={(e) => setSearch(e.target.value)} />{search && <button aria-label="Clear search" onClick={() => setSearch('')}><X size={14} /></button>}</div>
      <div className="conversation-list"><div className="list-label">MESSAGES <span>{filtered.length}</span></div>
        {filtered.map((conversation) => {
          const other = conversation.isGroup ? null : conversation.participants.find((p) => p._id !== user._id);
          const title = conversation.isGroup ? conversation.name : other?.name || 'Conversation';
          const isOnline = other && online.includes(other._id);
          return <button key={conversation._id} className={`chat-item ${active?._id === conversation._id ? 'selected' : ''}`} onClick={() => setActive(conversation)}>
            {conversation.isGroup ? <div className="group-avatar"><Users size={18} /></div> : <div className="avatar-wrap">{avatar(other)}{isOnline && <i className="online-dot" />}</div>}
            <span className="chat-copy"><b>{title}</b><small>{conversation.lastMessage?.text || 'Start a conversation'}</small></span>
            <time>{conversation.lastMessage?.createdAt ? new Date(conversation.lastMessage.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''}</time>
          </button>;
        })}
        {!filtered.length && <div className="empty-list">{search ? 'No conversations match that search.' : 'Your conversations will show up here.'}</div>}
      </div>
      <div className="sidebar-bottom"><div className="profile-row">{avatar(user)}<span><b>{user.name}</b><small><i className="online-dot" /> Active now</small></span>
        <button className="icon-btn theme-btn" title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} aria-label="Toggle theme" onClick={() => { const next = theme === 'dark' ? 'light' : 'dark'; localStorage.setItem('theme', next); setTheme(next); }}>{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</button>
        <button className="icon-btn" title="Sign out" aria-label="Sign out" onClick={logout}><LogOut size={17} /></button>
      </div><div className="side-foot"><span>made for your people</span><MessageCircle size={13} /></div></div>
    </aside>
    {modal && <div className="modal-backdrop" onClick={() => setModal(false)}><div className="new-chat-modal" role="dialog" aria-modal="true" aria-labelledby="new-chat-title" onClick={(event) => event.stopPropagation()}>
      <div className="modal-head"><div><span className="eyebrow">LET'S GET TALKING</span><h3 id="new-chat-title">New conversation</h3></div><button className="icon-btn" aria-label="Close dialog" onClick={() => setModal(false)}><X /></button></div>
      <div className="modal-tabs"><button className={mode === 'direct' ? 'active' : ''} onClick={() => { setMode('direct'); setError(''); }}>Direct message</button><button className={mode === 'group' ? 'active' : ''} onClick={() => { setMode('group'); setError(''); }}>Group chat</button></div>
      <div className="search-box"><Search size={16} /><input autoFocus placeholder="Find someone by name or email..." value={query} onChange={(event) => searchUsers(event.target.value)} /></div>
      {mode === 'group' && <form className="group-create" onSubmit={createGroup}><label>Group name<input required minLength="2" maxLength="60" placeholder="e.g. the good ones" value={groupName} onChange={(event) => setGroupName(event.target.value)} /></label><div className="group-hint">Choose at least one person to add to your group.</div></form>}
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="user-results">{results.map((person) => {
        const selected = groupIds.includes(person._id);
        return <button key={person._id} onClick={() => mode === 'direct' ? start(person) : toggleGroupMember(person)} aria-pressed={mode === 'group' ? selected : undefined}>
          {avatar(person)}<span><b>{person.name}</b><small>{person.email}</small></span>{mode === 'group' ? (selected ? <Check size={17} /> : <Plus size={17} />) : <Plus size={17} />}
        </button>;
      })}{query.length >= 2 && results.length === 0 && !error && <div className="empty-list">No people found. Try another name or email.</div>}{query.length < 2 && <div className="group-hint">Search by name or email to find people on PingSpace.</div>}</div>
      {mode === 'group' && <button className="primary-btn" disabled={busy || !groupName.trim() || groupIds.length === 0} onClick={createGroup}>{busy ? 'Creating…' : `Create group · ${groupIds.length} selected`}</button>}
    </div></div>}
  </>;
}
