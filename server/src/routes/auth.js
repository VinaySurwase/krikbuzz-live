import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { hashPassword, verifyPassword } from '../password.js';
import { requireAuth, signToken } from '../auth.js';
import { hit } from '../ratelimit.js';
import { wrap } from '../util.js';

const r = Router();
const email = z.string().trim().toLowerCase().email().max(254);
const signupBody = z.object({ email, password: z.string().min(8).max(128), name: z.string().trim().min(1).max(50) });
const loginBody = z.object({ email, password: z.string().min(1).max(128) });
// zod strips unknown keys, so a client can never send "role" and have it used.

const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role });

r.post('/signup', wrap(async (req, res) => {
  const p = signupBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'invalid_body', message: 'Enter a name, a valid email and a password of 8+ characters.' });
  try {
    const { rows } = await query(
      'insert into users (email, name, password_hash) values ($1, $2, $3) returning id, email, name, role',
      [p.data.email, p.data.name, await hashPassword(p.data.password)],
    );
    res.status(201).json({ token: signToken(rows[0]), user: publicUser(rows[0]) });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'email_taken', message: 'That email is already registered.' });
    throw e;
  }
}));

r.post('/login', wrap(async (req, res) => {
  const p = loginBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'invalid_body', message: 'Enter your email and password.' });
  if (!hit(`login:${req.ip}:${p.data.email}`, 30, 60_000)) {
    return res.status(429).json({ error: 'too_many_attempts', message: 'Too many attempts. Try again in a minute.' });
  }
  const { rows } = await query('select id, email, name, role, password_hash from users where email = $1', [p.data.email]);
  const u = rows[0];
  if (!u || !(await verifyPassword(p.data.password, u.password_hash))) {
    return res.status(401).json({ error: 'invalid_credentials', message: 'Wrong email or password.' });
  }
  res.json({ token: signToken(u), user: publicUser(u) });
}));

r.get('/me', requireAuth, wrap(async (req, res) => {
  const { rows } = await query('select id, email, name, role from users where id = $1', [req.user.id]);
  if (!rows[0]) return res.status(401).json({ error: 'invalid_token', message: 'Account not found.' });
  res.json({ user: publicUser(rows[0]) });
}));

export default r;