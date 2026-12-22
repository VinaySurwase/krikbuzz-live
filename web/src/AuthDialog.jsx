import { useEffect, useRef, useState } from 'react';
import { api, setToken } from './api.js';

export default function AuthDialog({ open, onClose, onDone }) {
  const ref = useRef(null);
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const r = await api(`/auth/${mode}`, { method: 'POST', body: mode === 'login' ? { email: f.email, password: f.password } : f });
      setToken(r.token); setF({ name: '', email: '', password: '' }); onDone(r.user);
    } catch (e2) { setErr(e2.message); }
    finally { setBusy(false); }
  };

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="auth-title">
      <form onSubmit={submit}>
        <h2 id="auth-title">{mode === 'login' ? 'Sign in' : 'Create account'}</h2>
        {mode === 'signup' && <label>Name<input value={f.name} onChange={set('name')} required maxLength={50} autoComplete="name" /></label>}
        <label>Email<input type="email" value={f.email} onChange={set('email')} required autoComplete="email" /></label>
        <label>Password<input type="password" value={f.password} onChange={set('password')} required minLength={mode === 'signup' ? 8 : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
        {err && <p role="alert" className="err">{err}</p>}
        <div className="row">
          <button className="btn primary" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Sign up'}</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
        </div>
        <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setErr(null); }}>
          {mode === 'login' ? 'New here? Create an account' : 'Have an account? Sign in'}
        </button>
      </form>
    </dialog>
  );
}