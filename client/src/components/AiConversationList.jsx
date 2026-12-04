import { useState } from 'react';
import { MessageSquare, Plus } from 'lucide-react';

export default function AiConversationList({ conversations, activeId, onSelect, onNew, error }) {
  const [actionError, setActionError] = useState('');
  async function createNew() {
    setActionError('');
    try { await onNew(); }
    catch (err) { setActionError(err.message || 'Could not create an AI conversation. Please try again.'); }
  }
  function select(conversation) { setActionError(''); onSelect(conversation); }
  const visibleError = actionError || error;

  return <section className="ai-history" aria-label="AI conversations">
    <div className="ai-history-heading"><span>AI CHATS</span><button className="icon-btn" aria-label="New AI conversation" title="New chat" onClick={createNew}><Plus size={16} /></button></div>
    {visibleError && <p className="ai-history-error" role="alert">{visibleError}</p>}
    {conversations.map((conversation) => <button key={conversation._id} className={'ai-history-item ' + (activeId === conversation._id ? 'selected' : '')} onClick={() => select(conversation)}>
      <MessageSquare size={15} />
      <span><b>{conversation.title}</b><small>{conversation.preview || 'New conversation'}</small></span>
    </button>)}
    {!conversations.length && !visibleError && <p className="ai-history-empty">Your AI conversations will appear here.</p>}
  </section>;
}
