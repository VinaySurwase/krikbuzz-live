import { WebSocketServer } from 'ws';
import { query } from './db.js';
import { bus } from './bus.js';
import { toBall } from './cricket/mapper.js';

const RING = 400;          // recent balls kept in memory per match
const MAX_CONN = 1500;     // per instance, protects the 512 MB free box
const rooms = new Map();   // matchId -> Set<ws>
const rings = new Map();   // matchId -> contiguous, ascending balls
let conns = 0;

export async function init() {
  const { rows: ms } = await query('select id from matches');
  for (const m of ms) {
    const { rows } = await query('select * from balls where match_id = $1 order by seq desc limit $2', [m.id, RING]);
    rings.set(m.id, rows.reverse().map(toBall));
    rooms.set(m.id, new Set());
  }
  setInterval(heartbeat, 25_000).unref();
  bus.on('ball', onBall);
}

export async function getLatestBall(matchId) {
  const ring = rings.get(matchId);
  if (ring?.length) return ring.at(-1);
  const { rows } = await query('select * from balls where match_id = $1 order by seq desc limit 1', [matchId]);
  return rows[0] ? toBall(rows[0]) : null;
}

export const stats = () => ({ connections: conns, rooms: [...rooms].map(([id, s]) => ({ id, fans: s.size })) });

export function broadcast(matchId, obj) {          // non-ball events (leaderboard, over summary, chat)
  const room = rooms.get(matchId);
  if (!room) return;
  const payload = JSON.stringify(obj);
  for (const ws of room) if (ws.ready) send(ws, payload);
}

function send(ws, payload) {
  if (ws.readyState !== 1) return;
  if (ws.bufferedAmount > 1_000_000) return ws.terminate();   // slow consumer: drop it, it will reconnect and replay
  ws.send(payload);
}

function deliver(ws, seq, payload) {
  if (seq <= ws.lastSeq) return;                              // dedupe by seq
  ws.lastSeq = seq;
  send(ws, payload);
}

function onBall(msg) {
  const ring = rings.get(msg.matchId);
  if (!ring) return;
  ring.push(msg);                                             // ring first, then fan-out
  if (ring.length > RING) ring.shift();
  const payload = JSON.stringify(msg);                        // serialise once for every fan
  for (const ws of rooms.get(msg.matchId)) {
    if (ws.ready) deliver(ws, msg.seq, payload);
    else ws.queue.push(msg);                                  // still replaying: hold live balls
  }
}

async function ballsAfter(matchId, since) {
  const ring = rings.get(matchId) ?? [];
  if (ring.length && since >= ring[0].seq - 1) {
    return { balls: ring.filter((b) => b.seq > since), gap: false, latest: ring.at(-1).seq };
  }
  const { rows } = await query('select * from balls where match_id = $1 and seq > $2 order by seq asc limit 2000', [matchId, since]);
  const balls = rows.map(toBall);
  const { rows: [m] } = await query('select coalesce(max(seq), 0)::bigint as latest from balls where match_id = $1', [matchId]);
  return { balls, gap: since > 0 && balls.length > 0 && balls[0].seq > since + 1, latest: Number(m.latest) };
}

async function onConnection(ws, matchId, since) {
  conns++;
  const room = rooms.get(matchId);
  ws.isAlive = true;
  ws.queue = [];
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('error', () => {});
  ws.on('close', () => { conns--; room.delete(ws); });
  ws.on('message', (d) => {
    try { const m = JSON.parse(d); if (m.type === 'ping') ws.send(JSON.stringify({ type: 'pong', t: m.t, serverTime: Date.now() })); } catch { /* ignore */ }
  });

  if (since === null) {                                       // no `since`: live only, no replay
    ws.lastSeq = rings.get(matchId).at(-1)?.seq ?? 0;
    ws.ready = true;
    room.add(ws);
    return ws.send(JSON.stringify({ type: 'hello', matchId, latestSeq: ws.lastSeq, since: null, serverTime: Date.now() }));
  }

  // Reconnect: join first so live balls queue up, then replay, then flush the queue.
  ws.ready = false;
  ws.lastSeq = since;
  room.add(ws);
  try {
    const { balls, gap, latest } = await ballsAfter(matchId, since);
    if (ws.readyState !== 1) return;
    ws.lastSeq = Math.min(since, latest);                     // a client "ahead" of the server must not block live balls
    ws.send(JSON.stringify({ type: 'hello', matchId, latestSeq: latest, since, serverTime: Date.now() }));
    if (gap) ws.send(JSON.stringify({ type: 'gap', since, oldestSeq: balls[0].seq }));
    for (const b of balls) { ws.lastSeq = b.seq; ws.send(JSON.stringify({ ...b, replay: true })); }
    for (const b of ws.queue) deliver(ws, b.seq, JSON.stringify(b));   // dedupes anything replay already sent
    ws.queue = [];
    ws.ready = true;
  } catch (e) {
    console.error('ws replay failed:', e.message);
    ws.close(1011);
  }
}

function heartbeat() {
  for (const room of rooms.values()) {
    for (const ws of room) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      ws.ping();
    }
  }
}

export function attach(server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false });
  server.on('upgrade', (req, socket, head) => {
    const reject = (status) => { socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`); socket.destroy(); };
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { return reject('400 Bad Request'); }
    if (url.pathname !== '/ws') return socket.destroy();
    const matchId = url.searchParams.get('matchId') || 'demo';
    const raw = url.searchParams.get('since');
    const since = raw === null || raw === '' ? null : Number(raw);
    if (since !== null && (!Number.isInteger(since) || since < 0)) return reject('400 Bad Request');
    if (!rooms.has(matchId)) return reject('404 Not Found');
    if (conns >= MAX_CONN) return reject('503 Service Unavailable');
    wss.handleUpgrade(req, socket, head, (ws) => onConnection(ws, matchId, since));
  });
}

export const fanCount = (matchId) => rooms.get(matchId)?.size ?? 0;
export function patchBall(matchId, seq, patch) {          // keeps the replay buffer in step with the DB
  const b = rings.get(matchId)?.findLast((x) => x.seq === seq);
  if (b) Object.assign(b, patch);
}