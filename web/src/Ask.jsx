import { useState } from 'react';
import { api } from './api.js';

const IDEAS = ['Who is the top scorer?', 'Which bowler has the best economy?', "What's the required run rate?", 'How many runs in the last 2 overs?'];

export default function Ask() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  const go = async (question) => {
    if (question.trim().length < 3) return;
    setBusy(true); setErr(null); setRes(null);
    try { setRes(await api('/matches/demo/ask', { method: 'POST', body: { question } })); }
    catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const [listening, setListening] = useState(false);
  const listen = () => {
    const rec = new Speech();
    rec.lang = 'en-IN';
    rec.onresult = (e) => { const said = e.results[0][0].transcript; setQ(said); go(said); };
    rec.onerror = () => setErr("Couldn't hear that. Check microphone permission and try again.");
    rec.onend = () => setListening(false);
    setErr(null); setListening(true); rec.start();
  };

  return (
    <>
      <h2>Ask the match</h2>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); go(q); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} placeholder="Ask about this match…" aria-label="Your question" />
        {Speech && <button type="button" className="btn" onClick={listen} disabled={listening || busy} aria-label="Ask by voice">{listening ? '…' : '🎤'}</button>}
        <button className="btn primary" disabled={busy}>{busy ? '…' : 'Ask'}</button>
      </form>
      <div className="ideas">{IDEAS.map((i) => <button key={i} className="btn" onClick={() => { setQ(i); go(i); }}>{i}</button>)}</div>
      {err && <p role="alert" className="err">{err}</p>}
      {res && (
        <section className="card" aria-live="polite">
          <p>{res.answer}</p>
          {res.source === 'refusal'
            ? <p className="mut">Only answered from recorded match data.</p>
            : <details><summary>Why this answer?</summary>
                <p className="mut">Source: {res.source === 'ai' ? `AI wording (${res.provider}), numbers checked against the data` : 'data only'} · query: {res.tool}</p>
                <pre>{JSON.stringify(res.data, null, 2)}</pre>
              </details>}
        </section>
      )}
    </>
  );
}