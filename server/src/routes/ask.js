import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth } from '../auth.js';
import { hit } from '../ratelimit.js';
import { matchExists, wrap } from '../util.js';
import { answerQuestion } from '../ask.js';
import { getSummary } from '../summary.js';

const r = Router();
const body = z.object({ question: z.string().trim().min(3).max(300) });

r.post('/:id/ask', optionalAuth, wrap(async (req, res) => {
  const p = body.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'invalid_body', message: 'Ask a question of 3 to 300 characters.' });
  if (!(await matchExists(req.params.id))) return res.status(404).json({ error: 'match_not_found' });
  if (!hit(`ask:${req.user?.id ?? req.ip}`, 10, 60_000)) return res.status(429).json({ error: 'rate_limited', message: 'Too many questions. Try again in a minute.' });
  res.json(await answerQuestion(req.params.id, p.data.question));
}));

r.get('/:id/summary', (req, res) => res.json({ summary: getSummary(req.params.id) }));

export default r;