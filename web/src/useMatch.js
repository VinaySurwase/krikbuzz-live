import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

const nextOpenOver = (s) => {
  if (!s || s.inningsOver) return null;
  const over = Math.floor(s.legalBalls / 6) + 1;
  return over <= s.oversLimit - 1 ? { innings: s.innings, over } : null;
};

export function useMatch(matchId = 'demo') {
  const [score, setScore] = useState(null);
  const [balls, setBalls] = useState([]);
  const [conn, setConn] = useState('connecting'); // connecting | live | reconnecting
  const [error, setError] = useState(null);
  const [latency, setLatency] = useState(null);
  const [caught, setCaught] = useState(0);
  const [overDone, setOverDone] = useState(null);
  const [board, setBoard] = useState(null);
  const [chat, setChat] = useState([]);
  const [summary, setSummary] = useState(null);
  const last = useRef(0);
  const ws = useRef(null);
  const timer = useRef(null);
  const attempt = useRef(0);
  const paused = useRef(false);
  const stopped = useRef(false);
  const replayed = useRef(0);
  const connectRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const [m, b, c] = await Promise.all([api(`/matches/${matchId}`), api(`/matches/${matchId}/leaderboard`), api(`/matches/${matchId}/chat`)]);
      setScore(m.score); setBalls(m.balls); setBoard(b.leaderboard); setChat(c.messages); setError(null);
      last.current = m.latestSeq;
      api(`/matches/${matchId}/summary`).then((r) => setSummary(r.summary)).catch(() => {});
    } catch (e) { setError(e.message); }
  }, [matchId]);

  const onMsg = useCallback((m) => {
    if (m.type === 'hello') {
      replayed.current = 0; setConn('live'); setError(null);
      if (m.since !== null && m.since > m.latestSeq) load();     // we are ahead of the server: resync
    } else if (m.type === 'gap') {
      load();                                                     // we missed more than the server keeps: resync
    } else if (m.type === 'ball') {
      if (m.seq <= last.current) return;
      last.current = m.seq;
      setScore(m.score);
      setBalls((b) => [...b.slice(-59), m]);
      if (m.replay) { replayed.current += 1; return; }
      if (m.sentAt) setLatency(Math.max(0, Date.now() - m.sentAt));
      if (replayed.current) {
        const n = replayed.current; replayed.current = 0;
        setCaught(n); setTimeout(() => setCaught(0), 6000);
      }
    } else if (m.type === 'summary') setSummary(m.summary);
    else if (m.type === 'leaderboard') setBoard(m.top);
    else if (m.type === 'over_complete') setOverDone(m);
    else if (m.type === 'commentary') setBalls((b) => b.map((x) => (x.seq === m.seq ? { ...x, commentary: m.text, commentarySource: m.source } : x)));
    else if (m.type === 'chat') setChat((c) => (c.some((x) => x.id === m.message.id) ? c : [...c.slice(-99), m.message]));
  }, [load]);

  const connect = useCallback(() => {
    clearTimeout(timer.current);
    ws.current?.close();
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const sock = new WebSocket(`${proto}://${location.host}/ws?matchId=${matchId}&since=${last.current}`);
    ws.current = sock;
    sock.onopen = () => { attempt.current = 0; };
    sock.onmessage = (ev) => onMsg(JSON.parse(ev.data));
    sock.onclose = () => {
      if (stopped.current || paused.current || ws.current !== sock) return;
      setConn('reconnecting');
      timer.current = setTimeout(() => connectRef.current(), Math.min(500 * 2 ** attempt.current++, 8000));
    };
  }, [matchId, onMsg]);

  useEffect(() => { connectRef.current = connect; }, [connect]);

  useEffect(() => {
    stopped.current = false;
    let alive = true;
    // load() only sets state after its requests resolve
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().then(() => { if (alive) connect(); });
    const wake = () => {
      const dead = !ws.current || ws.current.readyState > 1;
      if (document.visibilityState === 'visible' && dead && !paused.current) { attempt.current = 0; connect(); }
    };
    window.addEventListener('online', wake);
    document.addEventListener('visibilitychange', wake);
    return () => {
      alive = false; stopped.current = true;
      clearTimeout(timer.current); ws.current?.close();
      window.removeEventListener('online', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [load, connect]);

  // Demo button: kill the socket for `ms`, then reconnect with the last seq.
  const dropConnection = useCallback((ms = 8000) => {
    paused.current = true; clearTimeout(timer.current);
    ws.current?.close(); setConn('reconnecting');
    setTimeout(() => { paused.current = false; attempt.current = 0; connect(); }, ms);
  }, [connect]);

  return { summary, score, balls, conn, error, latency, caught, overDone, board, chat, openOver: nextOpenOver(score), dropConnection };
}