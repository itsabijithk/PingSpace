import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, FileText, Mic, MoreHorizontal, Pause, Phone, Paperclip, Play, MessageCircle, Send, Smile, Square, Trash2, Video, X, Ban, Eraser } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiUrl } from '../lib/api.js';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_VOICE_SECONDS = 300;
const ACCEPTED_FILES = '.jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.mp3,.wav,.ogg,.m4a,.webm';
const acceptedExtensions = new Set([...ACCEPTED_FILES.split(','), '.mp4']);
const VOICE_WAVE_BARS = [35, 65, 48, 85, 58, 92, 42, 76, 60, 88, 52, 70, 44, 80, 56, 68, 40, 74, 54, 62];

function avatar(user, size = '') { return <img className={`avatar ${size}`} src={user?.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user?.name || 'P')}`} alt=""/>; }
function formatSize(size) { return size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / (1024 * 1024)).toFixed(1)} MB`; }
function formatDuration(seconds) {
  const safe = Number.isFinite(seconds) && seconds >= 0 ? Math.floor(seconds) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
function pickAudioFormat() {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    { mimeType: 'audio/webm;codecs=opus', ext: 'webm' },
    { mimeType: 'audio/webm', ext: 'webm' },
    { mimeType: 'audio/ogg;codecs=opus', ext: 'ogg' },
    { mimeType: 'audio/ogg', ext: 'ogg' },
    { mimeType: 'audio/mp4', ext: 'm4a' }
  ];
  for (const candidate of candidates) {
    if (typeof MediaRecorder.isTypeSupported !== 'function' || MediaRecorder.isTypeSupported(candidate.mimeType)) return candidate;
  }
  return { mimeType: '', ext: 'webm' };
}
function extensionForMime(mimeType, fallback = 'webm') {
  const lower = String(mimeType || '').toLowerCase();
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a';
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('webm')) return 'webm';
  return fallback;
}

function VoiceAttachment({ messageId, attachment, token }) {
  const [audioUrl, setAudioUrl] = useState('');
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(() => Number(attachment.duration) || 0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const audioRef = useRef(null);
  const endpoint = apiUrl(`/api/messages/${messageId}/attachments/${attachment._id}`);

  useEffect(() => {
    let objectUrl;
    let cancelled = false;
    setError('');
    fetch(endpoint, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.message || 'Could not load voice message.'); }
        return response.blob();
      })
      .then((blob) => {
        if (!cancelled) {
          objectUrl = URL.createObjectURL(blob);
          setAudioUrl(objectUrl);
        }
      })
      .catch((e) => { if (!cancelled) setError(e.message || 'Could not load voice message.'); });
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [endpoint, token]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = playbackRate;
  }, [playbackRate, audioUrl]);

  function togglePlay() {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    if (playing) { audio.pause(); setPlaying(false); return; }
    audio.play().then(() => setPlaying(true)).catch(() => setError('Could not play voice message.'));
  }

  function seek(event) {
    const nextTime = Number(event.target.value);
    if (audioRef.current) audioRef.current.currentTime = nextTime;
    setCurrentTime(nextTime);
  }

  function cycleSpeed() {
    setPlaybackRate((rate) => (rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1));
  }

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return <div className="voice-card" role="group" aria-label="Voice message">
    {audioUrl && <audio
      ref={audioRef}
      src={audioUrl}
      preload="metadata"
      onLoadedMetadata={(e) => {
        const d = e.currentTarget.duration;
        if (Number.isFinite(d) && d > 0) setDuration(d);
      }}
      onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
      onEnded={() => { setPlaying(false); setCurrentTime(0); }}
      onPause={() => setPlaying(false)}
      onPlay={() => setPlaying(true)}
    />}
    <button type="button" className="voice-play-btn" onClick={togglePlay} disabled={!audioUrl || Boolean(error)} aria-label={playing ? 'Pause voice message' : 'Play voice message'}>
      {playing ? <Pause size={15}/> : <Play size={15}/>}
    </button>
    <div className="voice-body">
      <div className="voice-wave-wrap">
        <div className="voice-bars" aria-hidden="true">
          {VOICE_WAVE_BARS.map((height, idx) => {
            const active = ((idx + 1) / VOICE_WAVE_BARS.length) * 100 <= progress;
            return <span key={idx} className={active ? 'active' : ''} style={{ height: `${height}%` }}/>;
          })}
        </div>
        <input className="voice-scrubber" type="range" min={0} max={duration || 1} step="0.1" value={Math.min(currentTime, duration || 1)} onChange={seek} disabled={!audioUrl || !duration} aria-label="Seek voice message"/>
      </div>
      <div className="voice-meta">
        <small>{error ? error : !audioUrl ? 'Loading audio…' : formatDuration(playing || currentTime > 0 ? currentTime : duration)}</small>
        <button type="button" className="voice-speed-btn" onClick={cycleSpeed} title="Playback speed">{playbackRate}x</button>
      </div>
    </div>
  </div>;
}

function Attachment({ messageId, attachment, token }) {
  const [imageUrl, setImageUrl] = useState('');
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const isAudio = attachment.mimeType?.startsWith('audio/');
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

  if (isAudio) return <VoiceAttachment messageId={messageId} attachment={attachment} token={token}/>;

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
  const [recordingState, setRecordingState] = useState('idle');
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedVoice, setRecordedVoice] = useState(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordTimerRef = useRef(null);
  const recordStartRef = useRef(0);
  const sendAfterStopRef = useRef(false);
  const discardOnStopRef = useRef(false);
  const recordedUrlRef = useRef('');

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, typing]);
  useEffect(() => () => {
    clearTimeout(typingTimer.current);
    clearInterval(recordTimerRef.current);
    discardOnStopRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try { mediaRecorderRef.current.stop(); } catch { /* ignore */ }
    }
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    if (recordedUrlRef.current) URL.revokeObjectURL(recordedUrlRef.current);
  }, []);
  useEffect(() => { if (!selectedFile || !selectedFile.type.startsWith('image/')) { setSelectedPreview(''); return undefined; } const url = URL.createObjectURL(selectedFile); setSelectedPreview(url); return () => URL.revokeObjectURL(url); }, [selectedFile]);

  if (!conversation) return <section className="conversation empty-conversation"><div className="empty-art"><div className="empty-orbit orbit-one"/><div className="empty-orbit orbit-two"/><span className="brand-mark">p</span><div className="empty-spark">✦</div></div><h2>Make room for a good chat.</h2><p>Your people are one message away. Pick a conversation or start a new one.</p></section>;
  const other = conversation.isGroup ? null : (conversation.participants || []).find((p) => p._id !== user._id); const title = conversation.isGroup ? conversation.name : other?.name || 'Conversation'; const isOnline = other && online.includes(other._id);

  function chooseFile(event) {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    const ext = `.${file.name.split('.').pop().toLowerCase()}`;
    if (!acceptedExtensions.has(ext)) { setLocalError('Choose a JPG, JPEG, PNG, WEBP, PDF, DOC, DOCX, MP3, WAV, OGG, M4A or WEBM file.'); return; }
    if (file.size > MAX_FILE_SIZE) { setLocalError('File is larger than the 10 MB limit.'); return; }
    setLocalError(''); setUploadError(''); setSelectedFile(file);
  }

  function clearRecordedVoice() {
    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = '';
    }
    setRecordedVoice(null);
    setRecordingState('idle');
    setRecordSeconds(0);
  }

  async function sendVoiceFile(file, duration) {
    setSending(true); setLocalError(''); setUploadError('');
    try {
      await onUpload(file, '', duration);
      clearRecordedVoice();
    } catch (err) {
      setLocalError(err.message || 'Voice message could not be sent.');
    } finally {
      setSending(false);
    }
  }

  async function startRecording() {
    if (sending || isBlocked || recordingState !== 'idle' || selectedFile) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setLocalError('Voice recording is not supported in this browser.');
      return;
    }
    setLocalError(''); setUploadError(''); onTyping(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const format = pickAudioFormat();
      const recorder = format?.mimeType ? new MediaRecorder(stream, { mimeType: format.mimeType }) : new MediaRecorder(stream);
      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      sendAfterStopRef.current = false;
      discardOnStopRef.current = false;
      recordStartRef.current = Date.now();
      setRecordSeconds(0);
      setRecordingState('recording');

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        clearInterval(recordTimerRef.current);
        stream.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;

        if (discardOnStopRef.current) {
          discardOnStopRef.current = false;
          audioChunksRef.current = [];
          clearRecordedVoice();
          return;
        }

        const elapsed = Math.max(1, Math.round(((Date.now() - recordStartRef.current) / 1000) * 10) / 10);
        const rawMime = recorder.mimeType || format?.mimeType || 'audio/webm';
        const baseMime = rawMime.split(';')[0].trim();
        const ext = extensionForMime(baseMime, format?.ext || 'webm');
        const blob = new Blob(audioChunksRef.current, { type: baseMime });
        audioChunksRef.current = [];

        if (!blob.size) {
          setLocalError('No audio was captured. Try recording again.');
          clearRecordedVoice();
          return;
        }
        if (blob.size > MAX_FILE_SIZE) {
          setLocalError('Voice message exceeds the 10 MB limit.');
          clearRecordedVoice();
          return;
        }

        const file = new File([blob], `voice-${Date.now()}.${ext}`, { type: baseMime });
        if (sendAfterStopRef.current) {
          sendAfterStopRef.current = false;
          setRecordingState('idle');
          setRecordSeconds(0);
          await sendVoiceFile(file, elapsed);
          return;
        }

        const url = URL.createObjectURL(blob);
        if (recordedUrlRef.current) URL.revokeObjectURL(recordedUrlRef.current);
        recordedUrlRef.current = url;
        setRecordedVoice({ file, url, duration: elapsed });
        setRecordingState('recorded');
      };

      recorder.start(250);
      recordTimerRef.current = setInterval(() => {
        const secs = Math.floor((Date.now() - recordStartRef.current) / 1000);
        setRecordSeconds(secs);
        if (secs >= MAX_VOICE_SECONDS && recorder.state === 'recording') {
          recorder.stop();
        }
      }, 250);
    } catch (err) {
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
      setRecordingState('idle');
      const denied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
      setLocalError(denied ? 'Microphone access was denied. Allow microphone permission to send voice messages.' : 'Could not access your microphone.');
    }
  }

  function stopRecording(andSend = false) {
    sendAfterStopRef.current = andSend;
    discardOnStopRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }

  function cancelRecording() {
    sendAfterStopRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      discardOnStopRef.current = true;
      mediaRecorderRef.current.stop();
    } else {
      clearRecordedVoice();
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (sending) return;
    if (recordingState === 'recording') { stopRecording(true); return; }
    if (recordingState === 'recorded' && recordedVoice) { await sendVoiceFile(recordedVoice.file, recordedVoice.duration); return; }
    const value = text.trim(); if (!value && !selectedFile) return;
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
    <div className="message-scroll">{error && <div className="inline-error" role="alert">{error}</div>}{loading ? <div className="conversation-status" role="status">Loading messages…</div> : !messages.length ? <div className="conversation-status">{error ? 'Try selecting this conversation again.' : 'No messages yet. Start the conversation below.'}</div> : <div className="day-divider"><span>YOUR CONVERSATION</span></div>}{messages.map((m, i) => {
      const mine = m.sender?._id === user._id;
      const prev = messages[i - 1];
      const grouped = prev?.sender?._id === m.sender?._id;
      const tools = <div className="message-tools"><button title="React with heart" onClick={() => onReact(m._id, '❤️')}><Smile size={15}/></button>{mine && <button title="Delete message" onClick={() => onDelete(m._id)}><Trash2 size={14}/></button>}</div>;
      return <div key={m._id} className={`message-row ${mine ? 'mine' : ''} ${grouped ? 'grouped' : ''}`}>
        {!mine && !grouped && avatar(m.sender, 'message-avatar')}
        <div className="message-content">
          {!mine && !grouped && <div className="sender-name">{m.sender?.name}</div>}
          {m.text && <div className="bubble-line"><div className="bubble">{m.text}</div>{tools}</div>}
          {m.attachments?.length > 0 && (m.text
            ? m.attachments.map((attachment) => <Attachment key={attachment._id} messageId={m._id} attachment={attachment} token={token}/>)
            : <div className="bubble-line"><div className="attachment-stack">{m.attachments.map((attachment) => <Attachment key={attachment._id} messageId={m._id} attachment={attachment} token={token}/>)}</div>{tools}</div>)}
          {m.reactions?.length > 0 && <div className="reactions">{m.reactions.map((r, j) => <button key={j} onClick={() => onReact(m._id, r.emoji)}>{r.emoji} {r.users.length}</button>)}</div>}
          <time className="message-time">{new Date(m.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>
        </div>
      </div>;
    })}{typing && <div className="typing-indicator">{avatar(other, 'message-avatar')}<span><i/><i/><i/></span><small>{other?.name || 'Someone'} is typing</small></div>}<div ref={bottom}/></div>
    <form className="composer attachment-composer" onSubmit={submit}>
      {selectedFile && <div className="selected-attachment">{selectedPreview ? <img src={selectedPreview} alt="Selected attachment preview"/> : <FileText size={17}/>}<span><b>{selectedFile.name}</b><small>{formatSize(selectedFile.size)}</small></span><button type="button" className="icon-btn" aria-label="Remove attachment" onClick={() => { setSelectedFile(null); setLocalError(''); }}><X size={16}/></button></div>}
      {(localError || uploadError) && <div className="upload-error" role="alert">{localError || uploadError}</div>}
      {(selectedFile || recordingState === 'recorded') && sending && <div className="upload-progress" role="status"><span style={{ width: `${uploadProgress}%` }}/><small>{uploadProgress}%</small></div>}
      {recordingState === 'recording' ? (
        <div className="composer-row voice-recording-row" role="status" aria-label="Recording voice message">
          <button type="button" className="icon-btn voice-discard-btn" onClick={cancelRecording} title="Discard recording" aria-label="Discard recording"><Trash2 size={17}/></button>
          <div className="voice-recording-pill">
            <span className="voice-rec-dot" aria-hidden="true"/>
            <b>Recording</b>
            <time>{formatDuration(recordSeconds)}</time>
            <span className="voice-live-bars" aria-hidden="true"><i/><i/><i/><i/><i/></span>
          </div>
          <button type="button" className="icon-btn voice-stop-btn" onClick={() => stopRecording(false)} title="Stop and preview" aria-label="Stop and preview"><Square size={15}/></button>
          <button type="submit" className="send-btn" title="Send voice message" aria-label="Send voice message"><Send size={17}/></button>
        </div>
      ) : recordingState === 'recorded' && recordedVoice ? (
        <div className="composer-row voice-preview-row">
          <button type="button" className="icon-btn voice-discard-btn" onClick={cancelRecording} disabled={sending} title="Discard voice message" aria-label="Discard voice message"><Trash2 size={17}/></button>
          <div className="voice-preview-wrap">
            <audio controls src={recordedVoice.url} className="voice-preview-audio"/>
            <small>{formatDuration(recordedVoice.duration)}</small>
          </div>
          <button type="submit" className="send-btn" disabled={sending} title="Send voice message" aria-label="Send voice message">{sending ? <span className="send-spinner"/> : <Send size={17}/>}</button>
        </div>
      ) : (
        <div className="composer-row"><input ref={fileInput} className="hidden-file-input" type="file" accept={ACCEPTED_FILES} onChange={chooseFile} aria-label="Choose an attachment"/><button type="button" className="icon-btn attach-btn" title="Attach a file (max 10 MB)" aria-label="Attach a file" disabled={sending || isBlocked} onClick={() => fileInput.current?.click()}><Paperclip size={19}/></button><input ref={input} value={text} onChange={change} maxLength="4000" disabled={isBlocked} placeholder={isBlocked ? 'Unblock this person to send messages' : `Message ${conversation.isGroup ? 'the group' : title}...`} aria-label="Message"/><span className="char-count">{text.length > 3500 ? `${text.length}/4000` : ''}</span><button type="button" className="icon-btn mic-btn" title="Record voice message" aria-label="Record voice message" disabled={sending || isBlocked || Boolean(selectedFile)} onClick={startRecording}><Mic size={18}/></button><button type="submit" className="send-btn" disabled={sending || isBlocked || (!text.trim() && !selectedFile)} title={selectedFile ? 'Send attachment' : 'Send message'}>{sending ? <span className="send-spinner"/> : <Send size={17}/>}</button></div>
      )}
    </form></section>;
}
