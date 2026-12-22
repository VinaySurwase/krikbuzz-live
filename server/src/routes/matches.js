import { Router } from 'express';
import { query } from '../db.js';
import { toBall } from '../cricket/mapper.js';
import * as sim from '../runner.js';
import { requireAuth, requireRole } from '../auth.js';

const r = Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

r.get('/', wrap(async (_req, res) => {
  const { rows } = await query(
    `select m.id, m.title, m.status, m.team_a, m.team_b,
       (select score from balls b where b.match_id = m.id order by seq desc limit 1) as score,
       (select max(seq) from balls b where b.match_id = m.id) as latest_seq
     from matches m order by m.created_at`,
  );
  res.json({
    matches: rows.map((m) => ({
      id: m.id, title: m.title, status: m.status, teams: [m.team_a, m.team_b],
      score: m.score, latestSeq: m.latest_seq == null ? 0 : Number(m.latest_seq),
    })),
  });
}));

r.get('/:id', wrap(async (req, res) => {
  const m = await query('select id, title, status from matches where id = $1', [req.params.id]);
  if (!m.rows[0]) return res.status(404).json({ error: 'match_not_found' });
  const { rows } = await query('select * from balls where match_id = $1 order by seq desc limit 12', [req.params.id]);
  const balls = rows.reverse().map(toBall);
  const last = balls[balls.length - 1];
  res.json({ match: m.rows[0], score: last ? last.score : null, latestSeq: last ? last.seq : 0, balls });
}));

// Every ball after `since`, in order. Without `since`, the last 30 (for first paint).
r.get('/:id/balls', wrap(async (req, res) => {
  const m = await query('select 1 from matches where id = $1', [req.params.id]);
  if (!m.rows[0]) return res.status(404).json({ error: 'match_not_found' });
  if (req.query.since === undefined) {
    const { rows } = await query('select * from balls where match_id = $1 order by seq desc limit 30', [req.params.id]);
    return res.json({ balls: rows.reverse().map(toBall) });
  }
  const since = Number(req.query.since);
  if (!Number.isInteger(since) || since < 0) return res.status(400).json({ error: 'since must be a non-negative integer' });
  const { rows } = await query('select * from balls where match_id = $1 and seq > $2 order by seq asc limit 5000', [req.params.id, since]);
  res.json({ balls: rows.map(toBall) });
}));

// Admin only: start | stop | reset | speed (with speedMs).
r.post('/:id/simulate', requireAuth, requireRole('admin'), wrap(async (req, res) => {
  if (req.params.id !== 'demo') return res.status(404).json({ error: 'match_not_found' });
  const { action = 'start', speedMs } = req.body ?? {};
  if (action === 'start') sim.start();
  else if (action === 'stop') sim.stop();
  else if (action === 'reset') sim.reset();
  else if (action === 'speed') sim.setSpeed(speedMs);
  else return res.status(400).json({ error: 'invalid_action', message: 'action must be start, stop, reset or speed.' });
  res.json({ ok: true, ...sim.status() });
}));

export default r;