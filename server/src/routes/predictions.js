import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth } from '../auth.js';
import { matchExists, wrap } from '../util.js';
import * as hub from '../hub.js';
import { BUCKETS, isOpen } from '../cricket/predict.js';
import { leaderboard } from '../predictions.js';

const r = Router();
const body = z.object({ innings: z.number().int().min(1).max(2), over: z.number().int().min(0).max(9), bucket: z.enum(BUCKETS) });
const locked = (res) => res.status(409).json({ error: 'prediction_locked', message: 'That over has already started, so predictions are locked.' });

r.post('/:id/predictions', requireAuth, wrap(async (req, res) => {
  const p = body.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'invalid_body', message: 'Send innings (1-2), over (0-9) and bucket ("0-5", "6-10" or "11+").' });
  const { id } = req.params;
  if (!(await matchExists(id))) return res.status(404).json({ error: 'match_not_found' });

  const last = await hub.getLatestBall(id);
  if (!isOpen(last, p.data)) return locked(res);
  const game = last ? last.game : 1;

  let rowId;
  try {
    const { rows } = await query(
      'insert into predictions (user_id, match_id, game, innings, over_no, bucket) values ($1,$2,$3,$4,$5,$6) returning id',
      [req.user.id, id, game, p.data.innings, p.data.over, p.data.bucket],
    );
    rowId = rows[0].id;
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'duplicate_prediction', message: 'You already predicted that over.' });
    throw e;
  }
  // Check, insert, re-check: the over may have started while the insert was in flight.
  if (!isOpen(await hub.getLatestBall(id), p.data)) {
    await query('delete from predictions where id = $1', [rowId]);
    return locked(res);
  }
  res.status(201).json({ prediction: { id: Number(rowId), game, ...p.data } });
}));

r.get('/:id/predictions/me', requireAuth, wrap(async (req, res) => {
  const { rows } = await query(
    'select game, innings, over_no as over, bucket, points from predictions where user_id = $1 and match_id = $2 order by id desc limit 20',
    [req.user.id, req.params.id],
  );
  res.json({ predictions: rows });
}));

r.get('/:id/leaderboard', wrap(async (req, res) => {
  if (!(await matchExists(req.params.id))) return res.status(404).json({ error: 'match_not_found' });
  res.json({ leaderboard: await leaderboard(req.params.id, 50) });
}));

export default r;