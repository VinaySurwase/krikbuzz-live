import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';

export default function Chat({ m, user, onSignIn }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const end = useRef(null);
  const stick = useRef(true);                          // false once the fan scrolls up to read
  useEffect(() => {
    const list = end.current?.parentElement;
    if (list && stick.current) list.scrollTop = list.scrollHeight;
  }, [m.chat.length]);

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true); setErr(null); stick.current = true;
    try { await api('/matches/demo/chat', { method: 'POST', body: { text } }); setText(''); }
    catch (e2) { setErr(e2.message); }
    finally { setBusy(false); }
  };

  return (
    <>
      <h2>Fan chat</h2>
      {m.chat.length === 0
        ? <p className="mut">No messages yet. Say something about the match.</p>
        : <ul className="chat" role="log" aria-live="polite" aria-label="Fan chat messages"
            onScroll={(e) => { const l = e.currentTarget; stick.current = l.scrollHeight - l.scrollTop - l.clientHeight < 60; }}>
            {m.chat.map((c) => <li key={c.id} className={user?.id === c.userId ? 'me' : ''}><i aria-hidden="true">{c.name[0].toUpperCase()}</i><div><b>{c.name}</b>{c.text}</div></li>)}
            <li ref={end} aria-hidden="true" />
          </ul>}
      {!user
        ? <button className="btn primary" onClick={onSignIn}>Sign in to chat</button>
        : <form className="composer" onSubmit={send}>
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="Message the fans…" aria-label="Chat message" />
            <button className="btn primary" disabled={busy || !text.trim()}>Send</button>
          </form>}
      {err && <p role="alert" className="err">{err}</p>}
    </>
  );
}
