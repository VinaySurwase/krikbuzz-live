import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { query } from './db.js';
import { hashPassword } from './password.js';

export const signToken = (u) =>
  jwt.sign({ role: u.role, name: u.name }, config.jwtSecret, { subject: String(u.id), expiresIn: '7d', algorithm: 'HS256' });

function readUser(req) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  const p = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  return { id: Number(p.sub), role: p.role, name: p.name };
}

export function requireAuth(req, res, next) {
  if (!(req.headers.authorization || '').startsWith('Bearer ')) {
    return res.status(401).json({ error: 'unauthorized', message: 'Sign in required.' });
  }
  try { req.user = readUser(req); next(); }
  catch { res.status(401).json({ error: 'invalid_token', message: 'Session expired. Please sign in again.' }); }
}

export const requireRole = (role) => (req, res, next) =>
  req.user?.role === role ? next() : res.status(403).json({ error: 'forbidden', message: 'This action is for admins only.' });

// Env is the source of truth for the admin account: create it, or reset role and password on every boot.
export async function seedAdmin() {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: pw } = process.env;
  if (!email || !pw) return console.warn('ADMIN_EMAIL / ADMIN_PASSWORD not set: no admin seeded');
  await query(
    `insert into users (email, name, password_hash, role) values ($1, 'Admin', $2, 'admin')
     on conflict (email) do update set role = 'admin', password_hash = excluded.password_hash`,
    [email.toLowerCase(), await hashPassword(pw)],
  );
}

// For read-only routes that work for anyone but know who is asking when a valid token is sent.
export function optionalAuth(req, _res, next) {
  try { req.user = readUser(req) ?? undefined; } catch { /* anonymous */ }
  next();
}