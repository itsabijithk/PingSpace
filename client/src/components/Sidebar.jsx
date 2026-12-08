import { useMemo, useState } from 'react';
import { Search, Plus, Palette, LogOut, MessageCircle, Users, X, Check, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiUrl } from '../lib/api.js';
import AiConversationList from './AiConversationList.jsx';
function avatar(p) { const url = p?.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(p?.name || 'P')}`; return <img className="avatar" src={url} alt="" />; }

export default function Sidebar({ conversations, active, setActive, online, onCreate, mobileOpen, setMobileOpen, theme, setTheme, activeView, onSelectView, aiConversations, activeAIConversation, onSelectAI, onNewAIConversation }) {
  const { user, logout } = useAuth();
  const [search, setSearch] = useState(''), [results, setResults] = useState([]), [modal, setModal] = useState(false);
  const [mode, setMode] = useState('direct'), [query, setQuery] = useState(''), [groupName, setGroupName] = useState('');
  const [themeSettings, setThemeSettings] = useState(false);
  const [groupIds, setGroupIds] = useState([]), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const filtered = useMemo(() => conversations.filter((c) => {
    const other = c.isGroup ? c.name : c.participants.find((p) => p._id !== user._id)?.name;
    return (other || '').toLowerCase().includes(search.toLowerCase());
  }), [conversations, search, user._id]);
  async function searchUsers(value) {
    setQuery(value); setError('');
    if (value.trim().length < 2) { setResults([]); return; }
    try {
      const r = await fetch(apiUrl(`/api/users?search=${encodeURIComponent(value)}`), { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
      const d = await r.json(); if (!r.ok) throw new Error(d.message || 'Could not search people'); setResults(d.users || []);
    } catch (e) { setError(e.message); }
  }
  function openModal() { setMode('direct'); setQuery(''); setResults([]); setGroupName(''); setGroupIds([]); setError(''); setModal(true); }
  async function start(person) {
    setBusy(true); setError('');
    try { await onCreate({ participantId: person._id }); setModal(false); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  function toggle(person) { setGroupIds((ids) => ids.includes(person._id) ? ids.filter((id) => id !== person._id) : [...ids, person._id]); }
  async function createGroup(event) {
    event.preventDefault(); setBusy(true); setError('');
    try { await onCreate({ name: groupName, participantIds: groupIds }); setModal(false); setGroupIds([]); setGroupName(''); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return <>
    <aside className={`sidebar ${mobileOpen ? 'sidebar-visible' : 'sidebar-hidden'}`}>
      <div className="side-top"><a className="logo" href="#"><span className="brand-mark">p</span> ping<span>space</span></a><button className="mobile-close icon-btn" aria-label="Close conversations" onClick={() => setMobileOpen(false)}><X /></button></div>
      <div className="side-label-row"><span>YOUR SPACE</span><button className="icon-btn add-btn" title="New conversation" aria-label="New conversation" onClick={openModal}><Plus size={18} /></button></div>
      <button className={`ai-nav-item ${activeView === 'ai' ? 'selected' : ''}`} onClick={() => onSelectView('ai')}><Sparkles size={18} /><span>PingSpace AI</span><small>AI</small></button>
      <button className={`messages-nav-item ${activeView === 'messages' ? 'selected' : ''}`} onClick={() => onSelectView('messages')}><MessageCircle size={17}/><span>Messages</span></button>
      {activeView === 'ai' ? <AiConversationList conversations={aiConversations} activeId={activeAIConversation?._id} onSelect={onSelectAI} onNew={onNewAIConversation} /> : <>
        <div className="search-box"><Search size={16} /><input aria-label="Search conversations" placeholder="Search chats..." value={search} onChange={(e) => setSearch(e.target.value)} />{search && <button aria-label="Clear search" onClick={() => setSearch('')}><X size={14} /></button>}</div>
        <div className="conversation-list"><div className="list-label">MESSAGES <span>{filtered.length}</span></div>
          {filtered.map((c) => {
            const other = c.isGroup ? null : c.participants.find((p) => p._id !== user._id);
            const title = c.isGroup ? c.name : other?.name || 'Conversation';
            const isOnline = other && online.includes(other._id);
            const lastAttachment = c.lastMessage?.attachments?.[0];
            const lastPreview = c.lastMessage?.text || (lastAttachment ? (lastAttachment.mimeType?.startsWith('audio/') ? 'Voice message' : 'Attachment') : 'Start a conversation');
            return <button key={c._id} className={`chat-item ${activeView === 'messages' && active?._id === c._id ? 'selected' : ''}`} onClick={() => setActive(c)}>
              {c.isGroup ? <div className="group-avatar"><Users size={18} /></div> : <div className="avatar-wrap">{avatar(other)}{isOnline && <i className="online-dot" />}</div>}
              <span className="chat-copy"><b>{title}</b><small>{lastPreview}</small></span>
              <time>{c.lastMessage?.createdAt ? new Date(c.lastMessage.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''}</time>
            </button>;
          })}
          {!filtered.length && <div className="empty-list">{search ? 'No conversations match that search.' : 'Your conversations will show up here.'}</div>}
        </div>
      </>}
      <div className="sidebar-bottom"><div className="profile-row">{avatar(user)}<span><b>{user.name}</b><small><i className="online-dot" /> Active now</small></span>
        <button className="icon-btn theme-btn" title="Theme settings" aria-label="Theme settings" onClick={() => setThemeSettings(true)}><Palette size={17}/></button>
        <button className="icon-btn" title="Sign out" aria-label="Sign out" onClick={logout}><LogOut size={17} /></button>
      </div><div className="side-foot"><span>made for your people</span><MessageCircle size={13} /></div></div>
    </aside>
    {modal && <div className="modal-backdrop" onClick={() => setModal(false)}><div className="new-chat-modal" role="dialog" aria-modal="true" aria-labelledby="new-chat-title" onClick={(e) => e.stopPropagation()}>
      <div className="modal-head"><div><span className="eyebrow">LET'S GET TALKING</span><h3 id="new-chat-title">New conversation</h3></div><button className="icon-btn" aria-label="Close dialog" onClick={() => setModal(false)}><X /></button></div>
      <div className="modal-tabs"><button className={mode === 'direct' ? 'active' : ''} onClick={() => { setMode('direct'); setError(''); }}>Direct message</button><button className={mode === 'group' ? 'active' : ''} onClick={() => { setMode('group'); setError(''); }}>Group chat</button></div>
      <div className="search-box"><Search size={16} /><input autoFocus placeholder="Find someone by name or email..." value={query} onChange={(e) => searchUsers(e.target.value)} /></div>
      {mode === 'group' && <form className="group-create" onSubmit={createGroup}><label>Group name<input required minLength="2" maxLength="60" placeholder="e.g. the good ones" value={groupName} onChange={(e) => setGroupName(e.target.value)} /></label><div className="group-hint" role="status">{groupIds.length ? `${groupIds.length} ${groupIds.length === 1 ? 'person' : 'people'} selected. You can add up to 49.` : 'Search for someone above, then select at least one person to enable group creation.'}</div></form>}
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="user-results">{results.map((p) => <button type="button" key={p._id} onClick={() => mode === 'direct' ? start(p) : toggle(p)} aria-pressed={mode === 'group' ? groupIds.includes(p._id) : undefined}>
        {avatar(p)}<span><b>{p.name}</b><small>{p.email}</small></span>{mode === 'group' && groupIds.includes(p._id) ? <Check size={17} /> : <Plus size={17} />}
      </button>)}{query.length >= 2 && !results.length && !error && <div className="empty-list">No people found. Try another name or email.</div>}{query.length < 2 && <div className="group-hint">Search by name or email to find people on PingSpace.</div>}</div>
      {mode === 'group' && <button type="button" className="primary-btn group-submit" aria-disabled={busy || !groupName.trim() || !groupIds.length} disabled={busy || !groupName.trim() || !groupIds.length} onClick={createGroup}>{busy ? 'Creating group…' : !groupIds.length ? 'Select someone first' : `Create group with ${groupIds.length}`}</button>}
    </div></div>}
    {themeSettings && <div className="modal-backdrop" onClick={() => setThemeSettings(false)}><section className="theme-modal" role="dialog" aria-modal="true" aria-labelledby="theme-settings-title" onClick={(event) => event.stopPropagation()}>
      <div className="modal-head"><div><span className="eyebrow">MAKE IT YOURS</span><h3 id="theme-settings-title">Theme settings</h3></div><button className="icon-btn" aria-label="Close theme settings" onClick={() => setThemeSettings(false)}><X/></button></div>
      <p className="theme-description">Preview a look and apply it instantly. Your choice is saved on this device.</p>
      <div className="theme-options">{[
        ['neon-dark','Neon Dark','#101014','#a3e635'],['midnight-blue','Midnight Blue','#0b1228','#52a8ff'],['minimal-light','Minimal Light','#f6f7f8','#77ad51'],['glassmorphism','Glassmorphism','#17142d','#56e6df']
      ].map(([id,label,background,accent]) => <button key={id} className={`theme-option ${theme===id?'active':''}`} aria-pressed={theme===id} onClick={() => setTheme(id)}><span className="theme-swatch" style={{'--swatch-bg':background,'--swatch-accent':accent}}><i/><i/><i/></span><b>{label}</b><small>{theme===id?'Current theme':'Click to preview'}</small></button>)}</div>
    </section></div>}
  </>;
}
