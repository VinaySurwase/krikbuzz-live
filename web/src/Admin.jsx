import { useState } from 'react';
import { api } from './api.js';

const SPEEDS = [['Slow', 2800], ['Normal', 2500], ['Fast', 1000]];

// Shown to admins only. The server checks the role again on every request.
export default function Admin() {
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState(null);

  const send = async (body, done) => {
    setBusy(true); setMsg(null); setConfirm(false);
    try {
      await api('/matches/demo/simulate', { method: 'POST', body });
      setMsg({ ok: true, text: done });
    } catch (e) { setMsg({ ok: false, text: e.message }); }
    finally { setBusy(false); }
  };

  return (
    <section className="card admin" aria-label="Admin controls">
      <p className="eyebrow">Admin controls</p>
      <div className="admin-row" role="group" aria-label="Simulator speed">
        {SPEEDS.map(([name, speedMs]) => (
          <button key={name} className="btn" disabled={busy} onClick={() => send({ action: 'speed', speedMs }, `Speed set to ${name.toLowerCase()}.`)}>{name}</button>
        ))}
        {confirm
          ? <button className="btn danger" disabled={busy} onClick={() => send({ action: 'reset' }, 'A new match starts with the next ball.')}>Confirm new match</button>
          : <button className="btn" disabled={busy} onClick={() => setConfirm(true)}>New match</button>}
      </div>
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? 'ok' : 'err'}>{msg.text}</p>}
    </section>
  );
}
