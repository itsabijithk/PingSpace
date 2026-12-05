import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, FileText, MoreHorizontal, Phone, Paperclip, MessageCircle, Send, Smile, Trash2, Video, X, Ban, Eraser } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiUrl } from '../lib/api.js';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_FILES = '.jpg,.jpeg,.png,.webp,.pdf,.doc,.docx';
const acceptedExtensions = new Set(ACCEPTED_FILES.split(','));

function avatar(user, size = '') { return <img className={`avatar ${size}`} src={user?.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user?.name || 'P')}`} alt=""/>; }
function formatSize(size) { return size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / (1024 * 1024)).toFixed(1)} MB`; }

function Attachment({ messageId, attachment, token }) {
  const [imageUrl, setImageUrl] = useState('');
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const isImage = attachment.mimeType?.startsWith('image/');
  const endpoint = apiUrl(`/api/messages/${messageId}/attachments/${attachment._id}`);

  useEffect(() => {
    if (!isImage) return undefined;
    let objectUrl;
    let cancelled = false;
    fetch(endpoint, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.message || 'Could not load image attachment.'); }
        return response.blob();
      })
      .then((blob) => { if (!cancelled) { objectUrl = URL.createObjectURL(blob); setImageUrl(objectUrl); } })
      .catch((e) => { if (!cancelled) setError(e.message || 'Could not load image attachment.'); });
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [endpoint, isImage, token]);

  async function download() {
    setDownloading(true); setError('');
    try {
      const response = await fetch(endpoint, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.message || 'Could not download this attachment.'); }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a'); link.href = url; link.download = attachment.originalName; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    } catch (e) { setError(e.message || 'Could not download this attachment.'); }
    finally { setDownloading(false); }
  }

  return <div className="attachment-card">
    {isImage ? imageUrl ? <img className="attachment-preview" src={imageUrl} alt={attachment.originalName}/> : <div className="attachment-preview-placeholder">{error || 'Loading image…'}</div> : <div className="attachment-document-icon"><FileText size={20}/></div>}
    <div className="attachment-info"><b title={attachment.originalName}>{attachment.originalName}</b><small>{formatSize(attachment.size)}</small></div>
    <button className="icon-btn attachment-download" type="button" onClick={download} disabled={downloading} aria-label={`Download ${attachment.originalName}`} title="Download attachment"><Download size={16}/></button>
    {error && !isImage && <small className="attachment-error">{error}</small>}
  </div>;
}

export default function Conversation({ conversation, messages, onSend, onUpload, onDelete, onReact, typing, online, onTyping, onBack, onCall, loading, error, uploadProgress, uploadError, setUploadError, onClearChat, onToggleBlock, isBlocked }) {
  const { user, token } = useAuth();
  const [text, setText] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [localError, setLocalError] = useState('');
  const [sending, setSending] = useState(false);
  const bottom = useRef(null); const input = useRef(null); const fileInput = useRef(null); const typingTimer = useRef(null);
  const [selectedPreview, setSelectedPreview] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, typing]);
  useEffect(() => () => { clearTimeout(typingTimer.current); }, []);
  useEffect(() => { if (!selectedFile || !selectedFile.type.startsWith('image/')) { setSelectedPreview(''); return undefined; } const url = URL.createObjectURL(selectedFile); setSelectedPreview(url); return () => URL.revokeObjectURL(url); }, [selectedFile]);

  if (!conversation) return <section className="conversation empty-conversation"><div className="empty-art"><div className="empty-orbit orbit-one"/><div className="empty-orbit orbit-two"/><span className="brand-mark">p</span><div className="empty-spark">✦</div></div><h2>Make room for a good chat.</h2><p>Your people are one message away. Pick a conversation or start a new one.</p></section>;
  const other = conversation.isGroup ? null : (conversation.participants || []).find((p) => p._id !== user._id); const title = conversation.isGroup ? conversation.name : other?.name || 'Conversation'; const isOnline = other && online.includes(other._id);

  function chooseFile(event) {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    const ext = `.${file.name.split('.').pop().toLowerCase()}`;
    if (!acceptedExtensions.has(ext)) { setLocalError('Choose a JPG, JPEG, PNG, WEBP, PDF, DOC or DOCX file.'); return; }
    if (file.size > MAX_FILE_SIZE) { setLocalError('File is larger than the 10 MB limit.'); return; }
    setLocalError(''); setUploadError(''); setSelectedFile(file);
  }
  async function submit(event) {
    event.preventDefault(); const value = text.trim(); if ((!value && !selectedFile) || sending) return;
    setSending(true); setLocalError(''); setUploadError(''); onTyping(false);
    try {
      if (selectedFile) { await onUpload(selectedFile, value); setSelectedFile(null); }
      else { await onSend(value); }
      setText('');
    } catch (error) { setLocalError(error.message || 'Message could not be sent.'); }
    finally { setSending(false); input.current?.focus(); }
  }
  function change(event) { setText(event.target.value); onTyping(true); clearTimeout(typingTimer.current); typingTimer.current = setTimeout(() => onTyping(false), 1200); }

  return <section className="conversation"><header className="chat-header"><button className="icon-btn back-btn" onClick={onBack}><ArrowLeft/></button><div className="header-avatar">{conversation.isGroup ? <div className="group-avatar"><MessageCircle size={18}/></div> : avatar(other)}{isOnline && <i className="online-dot"/>}</div><div className="header-person"><b>{title}</b><small>{conversation.isGroup ? `${conversation.participants?.length || 0} members` : isOnline ? 'online now' : 'offline'}</small></div><div className="header-actions"><button title="Start an audio call" aria-label="Start an audio call" className="icon-btn" onClick={() => onCall?.('audio')} disabled={conversation.isGroup || !other || isBlocked}><Phone size={18}/></button><button title="Start a video call" aria-label="Start a video call" className="icon-btn" onClick={() => onCall?.('video')} disabled={conversation.isGroup || !other || isBlocked}><Video size={18}/></button><div className="conversation-menu-wrap"><button className="icon-btn" aria-label="More conversation options" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}><MoreHorizontal size={20}/></button>{menuOpen && <div className="conversation-menu" role="menu"><button role="menuitem" onClick={async () => { setMenuOpen(false); setActionError(''); try { await onClearChat?.(); } catch (e) { setActionError(e.message || 'Could not clear chat.'); } }}><Eraser size={16}/>Clear chat for me</button>{!conversation.isGroup && <button role="menuitem" className="danger-action" onClick={async () => { setMenuOpen(false); setActionError(''); try { await onToggleBlock?.(); } catch (e) { setActionError(e.message || 'Could not update block settings.'); } }}><Ban size={16}/>{isBlocked ? 'Unblock user' : 'Block user'}</button>}</div>}</div></div></header>
    {actionError && <div className="inline-error" role="alert">{actionError}</div>}{isBlocked && <div className="blocked-banner" role="status">You blocked {title}. You can unblock them from conversation options.</div>}
    <div className="message-scroll">{error && <div className="inline-error" role="alert">{error}</div>}{loading ? <div className="conversation-status" role="status">Loading messages…</div> : !messages.length ? <div className="conversation-status">{error ? 'Try selecting this conversation again.' : 'No messages yet. Start the conversation below.'}</div> : <div className="day-divider"><span>YOUR CONVERSATION</span></div>}{messages.map((m, i) => { const mine = m.sender?._id === user._id; const prev = messages[i - 1]; const grouped = prev?.sender?._id === m.sender?._id; return <div key={m._id} className={`message-row ${mine ? 'mine' : ''} ${grouped ? 'grouped' : ''}`}>{!mine && !grouped && avatar(m.sender, 'message-avatar')}<div className="message-content">{!mine && !grouped && <div className="sender-name">{m.sender?.name}</div>}{m.text && <div className="bubble-line"><div className="bubble">{m.text}</div><div className="message-tools"><button title="React with heart" onClick={() => onReact(m._id, '❤️')}><Smile size={15}/></button>{mine && <button title="Delete message" onClick={() => onDelete(m._id)}><Trash2 size={14}/></button>}</div></div>}{m.attachments?.map((attachment) => <Attachment key={attachment._id} messageId={m._id} attachment={attachment} token={token}/>)}{m.reactions?.length > 0 && <div className="reactions">{m.reactions.map((r, j) => <button key={j} onClick={() => onReact(m._id, r.emoji)}>{r.emoji} {r.users.length}</button>)}</div>}<time className="message-time">{new Date(m.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time></div></div>; })}{typing && <div className="typing-indicator">{avatar(other, 'message-avatar')}<span><i/><i/><i/></span><small>{other?.name || 'Someone'} is typing</small></div>}<div ref={bottom}/></div>
    <form className="composer attachment-composer" onSubmit={submit}>
      {selectedFile && <div className="selected-attachment">{selectedPreview ? <img src={selectedPreview} alt="Selected attachment preview"/> : <FileText size={17}/>}<span><b>{selectedFile.name}</b><small>{formatSize(selectedFile.size)}</small></span><button type="button" className="icon-btn" aria-label="Remove attachment" onClick={() => { setSelectedFile(null); setLocalError(''); }}><X size={16}/></button></div>}
      {(localError || uploadError) && <div className="upload-error" role="alert">{localError || uploadError}</div>}
      {selectedFile && sending && <div className="upload-progress" role="status"><span style={{ width: `${uploadProgress}%` }}/><small>{uploadProgress}%</small></div>}
      <div className="composer-row"><input ref={fileInput} className="hidden-file-input" type="file" accept={ACCEPTED_FILES} onChange={chooseFile} aria-label="Choose an attachment"/><button type="button" className="icon-btn attach-btn" title="Attach a file (max 10 MB)" aria-label="Attach a file" disabled={sending || isBlocked} onClick={() => fileInput.current?.click()}><Paperclip size={19}/></button><input ref={input} value={text} onChange={change} maxLength="4000" disabled={isBlocked} placeholder={isBlocked ? 'Unblock this person to send messages' : `Message ${conversation.isGroup ? 'the group' : title}...`} aria-label="Message"/><span className="char-count">{text.length > 3500 ? `${text.length}/4000` : ''}</span><button type="submit" className="send-btn" disabled={sending || isBlocked || (!text.trim() && !selectedFile)} title={selectedFile ? 'Send attachment' : 'Send message'}>{sending ? <span className="send-spinner"/> : <Send size={17}/>}</button></div>
    </form></section>;
}
