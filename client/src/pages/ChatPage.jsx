import { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext.jsx';
import Sidebar from '../components/Sidebar.jsx';
import Conversation from '../components/Conversation.jsx';

export default function ChatPage({ theme, setTheme }) {
  const { token, user } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [online, setOnline] = useState([]);
  const [typing, setTyping] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(true);
  const socket = useRef(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }), [token]);

  async function loadConversations() {
    const response = await fetch('/api/conversations', { headers });
    if (!response.ok) return;
    const data = await response.json();
    setConversations(data.conversations);
    if (!activeRef.current && data.conversations[0]) setActive(data.conversations[0]);
  }

  useEffect(() => {
    loadConversations();
    socket.current = io('/', { auth: { token } });
    socket.current.on('presence:update', setOnline);
    socket.current.on('message:new', (message) => {
      const conversationId = typeof message.conversation === 'string' ? message.conversation : message.conversation?._id;
      if (conversationId === activeRef.current?._id) setMessages((current) => current.some((item) => item._id === message._id) ? current : [...current, message]);
      loadConversations();
    });
    socket.current.on('message:deleted', ({ id, conversationId }) => {
      if (conversationId === activeRef.current?._id) setMessages((current) => current.filter((message) => message._id !== id));
      loadConversations();
    });
    socket.current.on('message:reaction', (message) => {
      if (message.conversation === activeRef.current?._id) setMessages((current) => current.map((item) => item._id === message._id ? message : item));
    });
    socket.current.on('typing:update', (data) => {
      if (data.conversationId === activeRef.current?._id && data.userId !== user._id) setTyping(data.active);
    });
    return () => socket.current?.disconnect();
  }, [token]);

  useEffect(() => {
    if (!active) return;
    setTyping(false);
    socket.current?.emit('conversation:join', active._id);
    fetch(`/api/messages/${active._id}`, { headers }).then((response) => response.ok ? response.json() : { messages: [] }).then((data) => setMessages(data.messages));
  }, [active?._id, headers]);

  async function send(text) {
    const response = await fetch('/api/messages', { method: 'POST', headers, body: JSON.stringify({ conversationId: active._id, text }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Message could not be sent');
    setMessages((current) => current.some((message) => message._id === data.message._id) ? current : [...current, data.message]);
    loadConversations();
  }

  async function createConversation(payload) {
    const response = await fetch('/api/conversations', { method: 'POST', headers, body: JSON.stringify(payload) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Could not create conversation');
    await loadConversations();
    setActive(data.conversation);
    setMobileOpen(false);
  }

  async function removeMessage(id) {
    const response = await fetch(`/api/messages/${id}`, { method: 'DELETE', headers });
    if (response.ok) setMessages((current) => current.filter((message) => message._id !== id));
  }

  async function react(id, emoji) {
    const response = await fetch(`/api/messages/${id}/reactions`, { method: 'POST', headers, body: JSON.stringify({ emoji }) });
    const data = await response.json();
    if (response.ok) setMessages((current) => current.map((message) => message._id === id ? data.message : message));
  }

  function type(isTyping) {
    const conversationId = activeRef.current?._id;
    if (isTyping) socket.current?.emit('typing:start', { conversationId });
    else socket.current?.emit('typing:stop', { conversationId });
  }

  return <main className="app-shell"><Sidebar conversations={conversations} active={active} setActive={(conversation) => { setActive(conversation); setMobileOpen(false); }} online={online} onCreate={createConversation} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} theme={theme} setTheme={setTheme} /><Conversation conversation={active} messages={messages} onSend={send} onDelete={removeMessage} onReact={react} typing={typing} online={online} onTyping={type} onBack={() => setMobileOpen(true)} /></main>;
}
