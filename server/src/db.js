import './config.js'; // loads .env before the pool reads it
import pg from 'pg';

const url = process.env.DATABASE_URL || '';
export const pool = new pg.Pool({
  connectionString: url,
  max: 5,
  idleTimeoutMillis: 30000,
  ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false },
});
export const query = (text, params) => pool.query(text, params);