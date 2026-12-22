import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT || 3000),
  simEnabled: process.env.SIM_ENABLED !== 'false',
  // The brief requires at least one ball every 3 s, so cap the interval below that.
  simIntervalMs: Math.min(Number(process.env.SIM_INTERVAL_MS || 2000), 2800),
  jwtSecret: process.env.JWT_SECRET,
};