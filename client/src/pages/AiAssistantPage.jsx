import { useEffect, useRef, useState } from 'react';
import { apiUrl } from '../lib/api.js';
import { ArrowLeft, Plus, Sparkles } from 'lucide-react';
import AiMessageList from '../components/AiMessageList.jsx';
import AiComposer from '../components/AiComposer.jsx';
import '../ai.css';

const suggestions = ['Help me plan my week', 'Explain a difficult topic simply', 'Draft a thoughtful message'];
function readableError(error, fallback) {
  if (error instanceof TypeError && /fetch/i.test(error.message)) return 'PingSpace could not reach the server. Check that the backend is running and try again.';
  return error?.message || fallback;
}

export default function AiAssistantPage({ conversation, onNewConversation, onConversationUpdated, onBack, token, user, aiError }) {
  const [messages, setMessages] = useState([]);
  const [value, setValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);
  const requestId = useRef(0);
  const pendingMessage = useRef(null);
  const currentConversationId = useRef(conversation?. _id);
  currentConversationId.current = conversation?._id;
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };

  useEffect(() => {
    const id = ++requestId.current;
    const pending = pendingMessage.current;
    setMessages(pending && (!pending.conversationId || pending.conversationId === conversation?._id) ? [pending.message] : []);
    setError('');
    if (!conversation) { setLoading(false); return undefined; }
    let active = true;
    setLoading(true);
    fetch(apiUrl('/api/ai/conversations/' + conversation._id + '/messages'), { headers: { Authorization: 'Bearer ' + token } })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || 'Could not load this conversation. Please try again.');
        const inFlight = pendingMessage.current;
        const history = data.messages || [];
        if (inFlight?.conversationId === conversation._id && !history.some((item) => item._id === inFlight.message._id)) history.push(inFlight.message);
        if (active && requestId.current === id) setMessages(history);
      })
      .catch((err) => { if (active && requestId.current === id) setError(readableError(err, 'Could not load this conversation.')); })
      .finally(() => { if (active && requestId.current === id) setLoading(false); });
    return () => { active = false; requestId.current += 1; };
  }, [conversation?._id, token]);

  async function send(text = value) {
    const prompt = text.trim();
    if (!prompt || sending) return;
    const temporaryId = 'pending-' + Date.now();
    const optimistic = { _id: temporaryId, role: 'user', content: prompt, createdAt: new Date().toISOString() };
    pendingMessage.current = { message: optimistic, conversationId: conversation?._id || null };
    setMessages((current) => [...current, optimistic]);
    setValue('');
    setError('');
    setSending(true);
    try {
      let target = conversation;
      if (!target) target = await onNewConversation();
      pendingMessage.current = { message: optimistic, conversationId: target._id };
      currentConversationId.current = target._id;
      const response = await fetch(apiUrl('/api/ai/conversations/' + target._id + '/messages'), {
        method: 'POST', headers, body: JSON.stringify({ text: prompt }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'PingSpace AI could not respond. Please try again.');
      if (currentConversationId.current === target._id) {
        requestId.current += 1;
        pendingMessage.current = null;
        setMessages((current) => [...current.filter((item) => item._id !== temporaryId), data.userMessage, data.assistantMessage]);
      }
      onConversationUpdated(data.conversation);
    } catch (err) {
      pendingMessage.current = null;
      setMessages((current) => current.filter((item) => item._id !== temporaryId));
      setValue(prompt);
      setError(readableError(err, 'PingSpace AI could not respond. Please try again.'));
    } finally { setSending(false); }
  }

  async function startNewConversation() {
    setError('');
    try { await onNewConversation(); }
    catch (err) { setError(readableError(err, 'Could not create a new conversation. Please try again.')); }
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(); }
  }

  return <section className="ai-page">
    <header className="ai-topbar">
      <button className="icon-btn ai-back" aria-label="Back to conversations" onClick={onBack}><ArrowLeft size={19} /></button>
      <div className="ai-brand"><span><Sparkles size={18} /></span><div><b>PingSpace AI</b><small>Your personal assistant</small></div></div>
      <button className="ai-new-top" onClick={startNewConversation} disabled={sending}><Plus size={17} /><span>New chat</span></button>
    </header>
    {(error || aiError) && <div className="ai-error" role="alert">{error || aiError}</div>}
    {!messages.length && !loading && !sending ? <div className="ai-welcome">
      <div className="ai-welcome-icon"><Sparkles size={27} /></div>
      <h1>{conversation ? conversation.title : 'What can I help with?'}</h1>
      <p>Ask a question, get ideas, or work through something step by step.</p>
      <div className="ai-suggestions">{suggestions.map((item) => <button key={item} onClick={() => send(item)}>{item}</button>)}</div>
    </div> : <AiMessageList messages={messages} user={user} loading={loading} sending={sending} bottomRef={bottomRef} />}
    <div className="ai-input-area">
      <AiComposer value={value} onChange={setValue} onSend={() => send()} sending={sending} onKeyDown={handleKeyDown} />
      <small className="ai-disclaimer">AI can make mistakes. Check important information.</small>
    </div>
  </section>;
}
