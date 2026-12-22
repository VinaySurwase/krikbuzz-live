// Usage: node scripts/loadtest.js <wsBase> <clients> <seconds>
// e.g.   node scripts/loadtest.js wss://krikbuzz-live-uqfs.onrender.com 50 45
import WebSocket from 'ws';

const BASE = process.argv[2] || 'ws://localhost:3000';
const N = Number(process.argv[3] || 50);
const SECS = Number(process.argv[4] || 40);
const pct = (a, p) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : 0);

const bySeq = new Map();
const lat = [];
const stat = { gaps: 0, dups: 0, order: 0, replayed: 0, errors: 0 };
const clients = Array.from({ length: N }, () => ({ ws: null, last: 0, first: 0, got: 0 }));

function open(c) {
  const ws = new WebSocket(`${BASE}/ws?matchId=demo${c.last ? `&since=${c.last}` : ''}`);
  c.ws = ws;
  ws.on('error', () => stat.errors++);
  ws.on('message', (raw) => {
    const t = Date.now();
    const m = JSON.parse(raw);
    if (m.type !== 'ball') return;
    if (c.last) {
      if (m.seq === c.last) stat.dups++;
      else if (m.seq < c.last) stat.order++;
      else if (m.seq > c.last + 1) stat.gaps++;
    }
    if (m.seq <= c.last) return;
    if (!c.first) c.first = m.seq;
    c.last = m.seq; c.got++;
    if (m.replay) { stat.replayed++; return; }
    lat.push(t - m.sentAt);                       // includes clock skew when the server is remote
    const e = bySeq.get(m.seq) || { min: t, max: t, n: 0 };
    e.min = Math.min(e.min, t); e.max = Math.max(e.max, t); e.n++;
    bySeq.set(m.seq, e);
  });
}

clients.forEach((c, i) => setTimeout(() => open(c), i * 10));

// Reconnect test: drop half the clients, bring them back 6 s later with their last seq.
setTimeout(() => clients.slice(0, Math.floor(N / 2)).forEach((c) => c.ws.terminate()), SECS * 350);
setTimeout(() => clients.slice(0, Math.floor(N / 2)).forEach(open), SECS * 350 + 6000);

setTimeout(() => {
  clients.forEach((c) => c.ws.terminate());
  const spread = [...bySeq.values()].filter((e) => e.n > 1).map((e) => e.max - e.min);
  const missing = clients.reduce((s, c) => s + (c.last ? c.last - c.first + 1 - c.got : 0), 0);
  console.log(`clients ${N} | balls seen ${bySeq.size} | replayed after reconnect ${stat.replayed}`);
  console.log(`fan-out spread (last client minus first) ms: p50 ${pct(spread, 0.5)} p95 ${pct(spread, 0.95)} max ${Math.max(0, ...spread)}`);
  console.log(`sentAt latency ms (clock-skew sensitive): p50 ${pct(lat, 0.5)} p95 ${pct(lat, 0.95)} max ${Math.max(0, ...lat)}`);
  console.log(`missing ${missing} | gaps ${stat.gaps} | dups ${stat.dups} | out-of-order ${stat.order} | socket errors ${stat.errors}`);
  const ok = missing === 0 && !stat.gaps && !stat.dups && !stat.order && pct(spread, 0.95) < 1000;
  console.log(ok ? 'PASS' : 'FAIL');
  process.exit(ok ? 0 : 1);
}, SECS * 1000);