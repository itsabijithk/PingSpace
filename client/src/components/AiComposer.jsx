import { ArrowUp, Paperclip } from 'lucide-react';

export default function AiComposer({ value, onChange, onSend, sending, onKeyDown }) {
  function submit(event) {
    event.preventDefault();
    onSend();
  }

  return <form className="ai-composer" onSubmit={submit}>
    <textarea
      aria-label="Message PingSpace AI"
      placeholder="Message PingSpace AI..."
      value={value}
      maxLength={4000}
      rows={1}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={onKeyDown}
      disabled={sending}
    />
    <div className="ai-composer-footer">
      <span><Paperclip size={14} /> Your chats are private to your account</span>
      <div><small>{value.length}/4000</small><button className="ai-send" type="submit" aria-label="Send message" disabled={sending || !value.trim()}><ArrowUp size={18} /></button></div>
    </div>
  </form>;
}
