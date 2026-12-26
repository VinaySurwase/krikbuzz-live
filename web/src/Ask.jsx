import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import Icon from './Icon.jsx';

const IDEAS = ['Who is the top scorer?', 'Which bowler has the best economy?', "What's the required run rate?", 'How many runs in the last 2 overs?'];
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;

export default function Ask() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [listening, setListening] = useState(false);
  const rec = useRef(null);
  useEffect(() => () => rec.current?.abort(), []);   // stop the mic when leaving the tab

  const go = async (question) => {
    if (question.trim().length < 3) return;
    setBusy(true); setErr(null); setRes(null);
    try { setRes(await api('/matches/demo/ask', { method: 'POST', body: { question } })); }
    catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const listen = () => {
    if (listening) return rec.current?.abort();
    const r = new Speech();
    rec.current = r;
    r.lang = 'en-IN';
    r.interimResults = true;                          // show words while the fan is speaking
    r.onresult = (e) => {
      const said = Array.from(e.results, (x) => x[0].transcript).join('');
      setQ(said);
      if (e.results[e.results.length - 1].isFinal) go(said);
    };
    r.onerror = (e) => { if (e.error !== 'aborted') setErr("Couldn't hear that. Check microphone permission and try again."); };
    r.onend = () => setListening(false);
    setErr(null); setRes(null); setQ(''); setListening(true); r.start();
  };

  return (
    <>
      <h2>Ask the match</h2>
      <p className="mut">Answers come only from recorded match data.</p>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); go(q); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} placeholder={listening ? 'Listening…' : 'Ask about this match…'} aria-label="Your question" />
        {Speech && <button type="button" className={`btn mic${listening ? ' on' : ''}`} onClick={listen} disabled={busy} aria-pressed={listening} aria-label={listening ? 'Stop listening' : 'Ask by voice'}><Icon name="mic" /></button>}
        <button className="btn primary" disabled={busy}>{busy ? '…' : 'Ask'}</button>
      </form>
      {listening && (
        <div className="card listening" role="status">
          <span className="wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>
          <span>Listening… speak now, or tap the mic to stop.</span>
        </div>
      )}
      {busy && <div className="card skel" role="status">Checking the match data…</div>}
      {err && <p role="alert" className="err">{err}</p>}
      {res && (
        <section className="card answer" aria-live="polite">
          <p>{res.answer}</p>
          {res.source === 'refusal'
            ? <p className="mut">Only answered from recorded match data.</p>
            : <details><summary>Why this answer?</summary>
                <p className="mut">Source: {res.source === 'ai' ? `AI wording (${res.provider}), numbers checked against the data` : 'data only'} · query: {res.tool}</p>
                <pre>{JSON.stringify(res.data, null, 2)}</pre>
              </details>}
        </section>
      )}
      <h2>Try asking</h2>
      <div className="ideas">{IDEAS.map((i) => <button key={i} className="btn" disabled={busy} onClick={() => { setQ(i); go(i); }}>{i}</button>)}</div>
    </>
  );
}
