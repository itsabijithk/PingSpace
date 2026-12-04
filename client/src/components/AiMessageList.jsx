import { useEffect } from 'react';
import { Sparkles, UserRound } from 'lucide-react';

export default function AiMessageList({ messages, user, loading, sending, bottomRef }) {
  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [messages, sending, bottomRef]);

  if (loading) return <div className="ai-message-scroll"><div className="ai-loading" role="status">Loading conversation...</div></div>;

  return <div className="ai-message-scroll" aria-live="polite">
    {messages.map((message) => <article key={message._id} className={'ai-message-row ' + (message.role === 'user' ? 'user' : 'assistant')}>
      <div className="ai-message-avatar">{message.role === 'assistant' ? <Sparkles size={16} /> : <UserRound size={16} />}</div>
      <div className="ai-message-body">
        <strong>{message.role === 'assistant' ? 'PingSpace AI' : (user?.name || 'You')}</strong>
        <p>{message.content}</p>
      </div>
    </article>)}
    {sending && <article className="ai-message-row assistant" role="status" aria-label="PingSpace AI is thinking">
      <div className="ai-message-avatar"><Sparkles size={16} /></div>
      <div className="ai-message-body"><strong>PingSpace AI</strong><p className="ai-thinking"><i></i><i></i><i></i></p></div>
    </article>}
    <div ref={bottomRef} />
  </div>;
}
