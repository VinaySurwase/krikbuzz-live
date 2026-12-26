import { useEffect, useState } from 'react';
import { api, getToken, setToken } from './api.js';
import { useMatch } from './useMatch.js';
import Live from './Live.jsx';
import Predict from './Predict.jsx';
import Board from './Board.jsx';
import AuthDialog from './AuthDialog.jsx';
import Chat from './Chat.jsx';
import Ask from './Ask.jsx';
import Admin from './Admin.jsx';
import Icon from './Icon.jsx';

const TABS = [['live', 'Live'], ['predict', 'Predict'], ['board', 'Board'], ['chat', 'Chat'], ['ask', 'Ask']];

export default function App() {
  const m = useMatch('demo');
  const [tab, setTab] = useState('live');
  const [user, setUser] = useState(null);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    if (getToken()) api('/auth/me').then((r) => setUser(r.user)).catch(() => setToken(null));
  }, []);

  const pill = m.conn === 'live' ? `LIVE${m.latency != null ? ` · ${m.latency} ms` : ''}` : m.conn === 'reconnecting' ? 'Reconnecting…' : 'Connecting…';

  return (
    <>
      <header className="top">
        <h1><span className="live-dot" aria-hidden="true" /> Krikbuzz Live</h1>
        <span className={`pill ${m.conn === 'live' ? 'live' : 'warn'}`} >{pill}</span>
        <span className="sr-only" role="status">{m.conn === 'live' ? 'Connected' : 'Reconnecting'}</span>
        {user
          ? <>
              <button className="avatar" popoverTarget="account" aria-label={`Account menu for ${user.name}`}>{user.name[0].toUpperCase()}</button>
              <div id="account" popover="auto" className="account">
                <b>{user.name}</b>
                {user.email && <p className="mut">{user.email}</p>}
                {user.role && <span className="role">{user.role}</span>}
                <button className="btn wide" onClick={() => { setToken(null); setUser(null); }}><Icon name="power" /> Sign out</button>
              </div>
            </>
          : <button className="btn" onClick={() => setAuthOpen(true)}>Sign in</button>}
      </header>

      <main>
        {m.error && <p role="alert" className="err">Can't reach the match right now ({m.error}). Retrying…</p>}
        {m.conn !== 'live' && m.score && <p className="mut" role="status">Not connected: showing the last saved score.</p>}
        {tab === 'live' && user?.role === 'admin' && <Admin />}
        {tab === 'live' && <Live m={m} />}
        {tab === 'predict' && <Predict m={m} user={user} onSignIn={() => setAuthOpen(true)} />}
        {tab === 'board' && <Board m={m} user={user} />}
        {tab === 'chat' && <Chat m={m} user={user} onSignIn={() => setAuthOpen(true)} />}
        {tab === 'ask' && <Ask />}
      </main>

      <nav className="nav" aria-label="Sections">
        {TABS.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} aria-current={tab === k ? 'page' : undefined}><Icon name={k} />{label}</button>
        ))}
      </nav>

      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} onDone={(u) => { setUser(u); setAuthOpen(false); }} />
    </>
  );
}
