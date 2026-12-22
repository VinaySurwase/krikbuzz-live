import { query } from './db.js';

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export const matchExists = async (id) => (await query('select 1 from matches where id = $1', [id])).rowCount > 0;