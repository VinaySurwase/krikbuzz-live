// Usage: node scripts/contract.js <base url>
import WebSocket from 'ws';

const B = process.argv[2] || 'http://localhost:3000';
let failed = 0;
const check = (name, ok) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); };
const call = async (path, body) => {
  const res = await fetch(B + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  return { status: res.status, data: await res.json().catch(() => ({})) };
};

check('health', (await call('/api/health')).data.status === 'ok');
const creds = { email: `c${Date.now()}@test.com`, password: 'password123' };
const signup = await call('/api/auth/signup', { ...creds, name: 'Contract' });
check('signup returns token and user', !!signup.data.token && !!signup.data.user);
check('login returns token', !!(await call('/api/auth/login', creds)).data.token);
check('matches list', (await call('/api/matches')).status === 200);
const { balls = [] } = (await call('/api/matches/demo/balls?since=0')).data;
check('balls have increasing seq', balls.length > 0 && balls.every((b, i) => i === 0 || b.seq > balls[i - 1].seq));
check('leaderboard', (await call('/api/matches/demo/leaderboard')).status === 200);
check('prediction needs auth', (await call('/api/matches/demo/predictions', { innings: 1, over: 1, bucket: '0-5' })).status === 401);

const since = balls.at(-1)?.seq ?? 0;
const first = await new Promise((resolve) => {
  const ws = new WebSocket(`${B.replace(/^http/, 'ws')}/ws?matchId=demo&since=${since}`);
  const done = (v) => { ws.terminate(); resolve(v); };
  setTimeout(() => done(null), 15_000);
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.type === 'ball') done(m); });
  ws.on('error', () => done(null));
});
check('websocket sends the next ball after since', first?.seq > since);

console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
process.exit(failed ? 1 : 0);
