import { useEffect, useRef, useState } from 'react';
import { api, setToken } from './api.js';

export default function AuthDialog({ open, onClose, onDone }) {
  const ref = useRef(null);
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [show, setShow] = useState(false);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';

  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const r = await api(`/auth/${mode}`, { method: 'POST', body: signup ? f : { email: f.email, password: f.password } });
      setToken(r.token); setF({ name: '', email: '', password: '' }); setShow(false); onDone(r.user);
    } catch (e2) { setErr(e2.message); }
    finally { setBusy(false); }
  };

  return (
    <dialog ref={ref} className="auth" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-labelledby="auth-title">
      <form onSubmit={submit}>
        <button type="button" className="close" onClick={onClose} aria-label="Close">×</button>
        <h2 id="auth-title">{signup ? 'Join the crowd' : 'Welcome back'}</h2>
        <p className="mut">{signup ? 'Predict every over and chat with fans.' : 'Sign in to predict and chat.'}</p>
        <div className="switch">
          {[['login', 'Sign in'], ['signup', 'Create account']].map(([k, text]) => (
            <button type="button" key={k} aria-pressed={mode === k} onClick={() => { setMode(k); setErr(null); }}>{text}</button>
          ))}
        </div>
        {signup && <label>Name<input value={f.name} onChange={set('name')} required maxLength={50} autoComplete="name" /></label>}
        <label>Email<input type="email" value={f.email} onChange={set('email')} required autoComplete="email" placeholder="you@example.com" /></label>
        <label>Password<input type={show ? 'text' : 'password'} value={f.password} onChange={set('password')} required minLength={signup ? 8 : 1} autoComplete={signup ? 'new-password' : 'current-password'} placeholder={signup ? 'At least 8 characters' : ''} /></label>
        <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password</label>
        {err && <p role="alert" className="err">{err}</p>}
        <button className="btn primary wide" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}</button>
      </form>
    </dialog>
  );
}
