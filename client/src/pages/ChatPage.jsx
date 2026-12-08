import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext.jsx';
import Sidebar from '../components/Sidebar.jsx';
import Conversation from '../components/Conversation.jsx';
import AiAssistantPage from './AiAssistantPage.jsx';
import CallManager from '../components/CallManager.jsx';
import { apiUrl, SOCKET_URL } from '../lib/api.js';

const validId = (id) => /^[a-f\d]{24}$/i.test(String(id || ''));
async function readResponse(response, fallback) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || fallback);
  return data;
}

export default function ChatPage({ theme, setTheme }) {
  const { token, user, setBlockedUser } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messagesFor, setMessagesFor] = useState(null);
  const [messageLoading, setMessageLoading] = useState(false);
  const [messageError, setMessageError] = useState('');
  const [listError, setListError] = useState('');
  const [online, setOnline] = useState([]);
  const [typing, setTyping] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(true);
  const [activeView, setActiveView] = useState(() => localStorage.getItem('activeView') === 'ai' ? 'ai' : 'messages');
  const [aiConversations, setAIConversations] = useState([]);
  const [activeAI, setActiveAI] = useState(null);
  const [aiError, setAiError] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [socketClient, setSocketClient] = useState(null);
  const socket = useRef(null);
  const activeRef = useRef(active);
  const clearedAtByConversation = useRef({});
  const messageRequest = useRef(0);
  activeRef.current = active;
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }), [token]);

  useEffect(() => { localStorage.setItem('activeView', activeView); }, [activeView]);

  const loadConversations = useCallback(async () => {
    try {
      const data = await readResponse(await fetch(apiUrl('/api/conversations'), { headers }), 'Could not load conversations.');
      const list = Array.isArray(data.conversations) ? data.conversations : [];
      setConversations(list); setListError('');
      if (!activeRef.current) {
        const savedId = localStorage.getItem('activeConversationId');
        const next = list.find((conversation) => conversation._id === savedId) || list[0] || null;
        if (next) localStorage.setItem('activeConversationId', next._id);
        activeRef.current = next; setActive(next);
      } else if (!list.some((conversation) => conversation._id === activeRef.current?._id)) {
        const next = list[0] || null; activeRef.current = next; setActive(next);
      }
      return list;
    } catch (error) { setListError(error.message || 'Could not load conversations.'); return []; }
  }, [headers]);

  const loadAI = useCallback(async () => {
    try {
      const data = await readResponse(await fetch(apiUrl('/api/ai/conversations'), { headers }), 'Could not load AI conversations.');
      const list = data.conversations || [];
      setAIConversations(list); setAiError('');
      setActiveAI((current) => current || list.find((conversation) => conversation._id === localStorage.getItem('activeAIConversationId')) || null);
    } catch (error) { setAiError(error instanceof TypeError ? 'Could not reach PingSpace. Check that the backend is running.' : error.message || 'Could not load AI conversations.'); }
  }, [headers]);

  useEffect(() => {
    loadConversations(); loadAI();
    const client = io(SOCKET_URL, { auth: { token }, reconnection: true, reconnectionAttempts: 8, timeout: 10000 });
    socket.current = client; setSocketClient(client);
    client.on('connect_error', () => setListError('Live connection is unavailable. Messages can still be loaded; reconnecting…'));
    client.on('connect', () => setListError(''));
    client.on('presence:update', setOnline);
    client.on('message:new', (message) => {
      const conversationId = typeof message.conversation === 'string' ? message.conversation : message.conversation?._id;
      if (conversationId === activeRef.current?._id && (!clearedAtByConversation.current[conversationId] || new Date(message.createdAt) > new Date(clearedAtByConversation.current[conversationId]))) setMessages((old) => old.some((item) => item._id === message._id) ? old : [...old, message]);
      loadConversations();
    });
    client.on('message:deleted', ({ id, conversationId }) => {
      if (conversationId === activeRef.current?._id) setMessages((old) => old.filter((item) => item._id !== id));
      loadConversations();
    });
    client.on('message:reaction', (message) => {
      const conversationId = typeof message.conversation === 'string' ? message.conversation : message.conversation?._id;
      if (conversationId === activeRef.current?._id) setMessages((old) => old.map((item) => item._id === message._id ? message : item));
    });
    client.on('typing:update', (data) => { if (data.conversationId === activeRef.current?._id && data.userId !== user._id) setTyping(data.active); });
    return () => { client.disconnect(); if (socket.current === client) socket.current = null; setSocketClient(null); };
  }, [token, user._id, loadConversations, loadAI]);

  useEffect(() => {
    const id = active?._id;
    if (!id) { setMessages([]); setMessagesFor(null); setMessageError(''); setMessageLoading(false); return; }
    if (!validId(id)) { setMessages([]); setMessagesFor(null); setMessageError('This conversation has an invalid ID. Choose another conversation.'); setMessageLoading(false); return; }
    const requestId = ++messageRequest.current;
    let cancelled = false;
    setMessages([]); setMessagesFor(null); setMessageError(''); setMessageLoading(true); setTyping(false);
    socket.current?.emit('conversation:join', id);
    fetch(apiUrl(`/api/messages/${id}`), { headers })
      .then((response) => readResponse(response, 'Could not load messages for this conversation.'))
      .then((data) => { if (!cancelled && messageRequest.current === requestId) { if (data.clearedAt) clearedAtByConversation.current[id] = data.clearedAt; else delete clearedAtByConversation.current[id]; const history = Array.isArray(data.messages) ? data.messages : []; setMessages((old) => { const merged = [...history]; for (const message of old) if ((!data.clearedAt || new Date(message.createdAt) > new Date(data.clearedAt)) && !merged.some((item) => item._id === message._id)) merged.push(message); return merged.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)); }); setMessagesFor(id); } })
      .catch((error) => { if (!cancelled && messageRequest.current === requestId) setMessageError(error instanceof TypeError ? 'PingSpace could not reach the server. Check your connection and try again.' : error.message || 'Could not load messages.'); })
      .finally(() => { if (!cancelled && messageRequest.current === requestId) setMessageLoading(false); });
    return () => { cancelled = true; };
  }, [active?._id, headers]);

  function selectConversation(conversation) {
    if (!conversation || !validId(conversation._id)) { setMessageError('This conversation could not be opened. Please choose another.'); return; }
    activeRef.current = conversation; setActive(conversation); setMessageError(''); setActiveView('messages'); setMobileOpen(false);
    localStorage.setItem('activeConversationId', conversation._id);
  }
  async function send(text) {
    if (!active?._id) throw new Error('Choose a conversation before sending a message.');
    const data = await readResponse(await fetch(apiUrl('/api/messages'), { method: 'POST', headers, body: JSON.stringify({ conversationId: active._id, text }) }), 'Message could not be sent.');
    setMessages((old) => old.some((message) => message._id === data.message._id) ? old : [...old, data.message]); loadConversations();
  }
  function upload(file, text = '', duration = undefined) {
    if (!active?._id) return Promise.reject(new Error('Choose a conversation before uploading a file.'));
    return new Promise((resolve, reject) => {
      const data = new FormData(); data.append('file', file); if (text) data.append('text', text); if (duration !== undefined && duration !== null) data.append('duration', String(duration));
      setUploadProgress(0); setUploadError('');
      const request = new XMLHttpRequest(); request.open('POST', apiUrl(`/api/messages/${active._id}/attachments`)); request.setRequestHeader('Authorization', `Bearer ${token}`);
      request.upload.onprogress = (event) => { if (event.lengthComputable) setUploadProgress(Math.round((event.loaded / event.total) * 100)); };
      request.onerror = () => { const message = 'Upload failed. Check your connection and try again.'; setUploadError(message); reject(new Error(message)); };
      request.onload = () => {
        let result = {}; try { result = JSON.parse(request.responseText || '{}'); } catch { /* keep the user-facing fallback */ }
        if (request.status < 200 || request.status >= 300) { const message = result.message || 'File upload failed. Please try again.'; setUploadError(message); reject(new Error(message)); return; }
        setMessages((old) => old.some((item) => item._id === result.message._id) ? old : [...old, result.message]); loadConversations(); setUploadProgress(100); resolve(result.message);
      };
      request.send(data);
    });
  }
  async function createConversation(payload) {
    const data = await readResponse(await fetch(apiUrl('/api/conversations'), { method: 'POST', headers, body: JSON.stringify(payload) }), 'Could not create a conversation.');
    await loadConversations(); selectConversation(data.conversation);
  }
  async function createAIConversation() {
    const data = await readResponse(await fetch(apiUrl('/api/ai/conversations'), { method: 'POST', headers, body: '{}' }), 'Could not create a PingSpace AI conversation.');
    setAIConversations((old) => [data.conversation, ...old.filter((item) => item._id !== data.conversation._id)]);
    localStorage.setItem('activeAIConversationId', data.conversation._id);
    setActiveAI(data.conversation); setActiveView('ai'); setMobileOpen(false); return data.conversation;
  }
  function updateAIConversation(conversation) { setAIConversations((old) => [conversation, ...old.filter((item) => item._id !== conversation._id)].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))); setActiveAI(conversation); localStorage.setItem('activeAIConversationId', conversation._id); }
  async function removeMessage(id) {
    try { await readResponse(await fetch(apiUrl(`/api/messages/${id}`), { method: 'DELETE', headers }), 'Could not delete this message.'); setMessages((old) => old.filter((item) => item._id !== id)); }
    catch (error) { setMessageError(error.message); }
  }
  async function react(id, emoji) {
    try { const data = await readResponse(await fetch(apiUrl(`/api/messages/${id}/reactions`), { method: 'POST', headers, body: JSON.stringify({ emoji }) }), 'Could not update the reaction.'); setMessages((old) => old.map((item) => item._id === id ? data.message : item)); }
    catch (error) { setMessageError(error.message); }
  }
  async function clearChatForMe() {
    const data = await readResponse(await fetch(apiUrl(`/api/conversations/${active._id}/clear`), { method: 'POST', headers }), 'Could not clear this chat.');
    clearedAtByConversation.current[active._id] = data.clearedAt;
    setMessages([]); await loadConversations();
  }
  async function toggleBlock() {
    if (!active || active.isGroup) return;
    const other = active.participants?.find((person) => String(person._id) !== String(user._id));
    if (!other) throw new Error('Could not find this conversation participant.');
    await setBlockedUser(other._id, !isBlocked);
  }
  const activeOther = active?.participants?.find((person) => String(person._id) !== String(user._id));
  const isBlocked = Boolean(activeOther && (user.blockedUsers || []).some((id) => String(id) === String(activeOther._id)));
  function type(isTyping) { const id = activeRef.current?._id; if (id) socket.current?.emit(isTyping ? 'typing:start' : 'typing:stop', { conversationId: id }); }

  return <main className="app-shell">
    <Sidebar conversations={conversations} active={active} setActive={selectConversation} online={online} onCreate={createConversation} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} theme={theme} setTheme={setTheme} activeView={activeView} onSelectView={(view) => { setActiveView(view); setMobileOpen(false); }} aiConversations={aiConversations} activeAIConversation={activeAI} onSelectAI={(conversation) => { setActiveAI(conversation); localStorage.setItem('activeAIConversationId', conversation._id); setActiveView('ai'); setMobileOpen(false); }} onNewAIConversation={createAIConversation}/>
    <div className="chat-main">
      {listError && <div className="chat-state-banner" role="alert"><span>{listError}</span><button onClick={() => { loadConversations(); loadAI(); }}>Retry</button></div>}
      {activeView === 'ai' ? <AiAssistantPage conversation={activeAI} onNewConversation={createAIConversation} onConversationUpdated={updateAIConversation} onBack={() => setMobileOpen(true)} token={token} user={user} aiError={aiError}/> : <Conversation key={active?._id || 'empty'} conversation={active} messages={messagesFor === active?._id ? messages : []} loading={messageLoading} error={messageError} onSend={send} onUpload={upload} uploadProgress={uploadProgress} uploadError={uploadError} setUploadError={setUploadError} onDelete={removeMessage} onReact={react} typing={typing} online={online} onTyping={type} onBack={() => setMobileOpen(true)} onClearChat={clearChatForMe} onToggleBlock={toggleBlock} isBlocked={isBlocked} onCall={(callType) => window.dispatchEvent(new CustomEvent('pingspace:start-call', { detail: { callType, conversation: active } }))}/>}
    </div>
    {socketClient && <CallManager socket={socketClient} token={token} user={user}/>}
  </main>;
}
