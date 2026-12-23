import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth } from '../auth.js';
import { hit } from '../ratelimit.js';
import { matchExists, wrap } from '../util.js';
import { moderate } from '../moderation.js';
import * as hub from '../hub.js';

const r = Router();
const body = z.object({ text: z.string().trim().min(1).max(300) });

r.get('/:id/chat', wrap(async (req, res) => {
  if (!(await matchExists(req.params.id))) return res.status(404).json({ error: 'match_not_found' });
  const { rows } = await query(
    `select c.id, c.user_id, u.name, c.text, c.created_at from chat_messages c join users u on u.id = c.user_id
      where c.match_id = $1 order by c.id desc limit 50`, [req.params.id]);
  res.json({ messages: rows.reverse().map((m) => ({ id: Number(m.id), userId: m.user_id, name: m.name, text: m.text, ts: m.created_at })) });
}));

// Check order: auth -> valid body -> rate limit -> moderation -> store -> broadcast.
r.post('/:id/chat', requireAuth, wrap(async (req, res) => {
  const p = body.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'invalid_body', message: 'Write a message of 1 to 300 characters.' });
  const { id } = req.params;
  if (!(await matchExists(id))) return res.status(404).json({ error: 'match_not_found' });
  if (!hit(`chat:${req.user.id}`, 5, 10_000)) {
    return res.status(429).json({ error: 'rate_limited', message: 'Slow down: 5 messages per 10 seconds.', retryAfterSeconds: 10 });
  }
  const verdict = await moderate(p.data.text);
  if (verdict.blocked) return res.status(422).json({ error: 'message_blocked', message: 'Message blocked: please keep the chat respectful.', moderatedBy: verdict.by });
  const { rows } = await query('insert into chat_messages (match_id, user_id, text) values ($1,$2,$3) returning id, text, created_at', [id, req.user.id, p.data.text]);
  const message = { id: Number(rows[0].id), userId: req.user.id, name: req.user.name, text: rows[0].text, ts: rows[0].created_at };
  hub.broadcast(id, { type: 'chat', message });
  res.status(201).json({ message });
}));

export default r;