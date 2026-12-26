import { useEffect, useState } from 'react';
import { api } from './api.js';

const BUCKETS = ['0-5', '6-10', '11+'];

export default function Predict({ m, user, onSignIn }) {
  const { openOver, score, overDone } = m;
  const [fetched, setMine] = useState([]);
  const mine = user ? fetched : [];   // hide picks after sign-out
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const loadMine = () => api('/matches/demo/predictions/me').then((r) => setMine(r.predictions)).catch(() => {});
  useEffect(() => {
    if (user) api('/matches/demo/predictions/me').then((r) => setMine(r.predictions)).catch(() => {});
  }, [user, overDone]);

  const existing = openOver && score && mine.find((p) => p.game === score.game && p.innings === openOver.innings && p.over === openOver.over);

  const submit = async (bucket) => {
    setBusy(true); setMsg(null);
    try {
      await api('/matches/demo/predictions', { method: 'POST', body: { ...openOver, bucket } });
      setMsg({ ok: true, text: `Locked in ${bucket} runs for over ${openOver.over + 1}.` });
      loadMine();
    } catch (e) { setMsg({ ok: false, text: e.message }); }
    finally { setBusy(false); }
  };

  return (
    <>
      <section className="card" aria-label="Prediction">
        <h2>Next over: how many runs?</h2>
        {!openOver && <p className="mut">No over left to predict in this innings. Predictions reopen in the next innings.</p>}
        {openOver && existing && <p>Your pick for over {openOver.over + 1}: <b>{existing.bucket}</b> (locked)</p>}
        {openOver && !existing && !user && <button className="btn primary" onClick={onSignIn}>Sign in to predict</button>}
        {openOver && !existing && user && (
          <>
            <p className="mut">Over {openOver.over + 1} · 10 pts for the right range, 3 for the next one.</p>
            <div className="buckets" role="group" aria-label="Runs in the next over">
              {BUCKETS.map((b) => <button key={b} className="btn" disabled={busy} onClick={() => submit(b)}>{b}</button>)}
            </div>
          </>
        )}
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? 'ok' : 'err'}>{msg.text}</p>}
      </section>

      {overDone && <p className="mut" role="status">Over {overDone.over + 1} just ended: {overDone.runs} runs ({overDone.bucket}).</p>}

      <h2>My predictions</h2>
      {!user ? <p className="mut">Sign in to see your predictions.</p>
        : mine.length === 0 ? <p className="mut">No predictions yet. Pick a range above.</p>
        : <ul className="plain">{mine.map((p, i) => (
            <li key={i}>
              <span>Over {p.over + 1} · <b>{p.bucket}</b> runs</span>
              <span className={`pts-tag${p.points > 0 ? ' won' : ''}`}>{p.points == null ? 'Pending' : `+${p.points} pts`}</span>
            </li>
          ))}</ul>}
    </>
  );
}
