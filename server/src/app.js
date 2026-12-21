import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import matches from './routes/matches.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/api/matches', matches);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }));

  // Serve the built React app from the same origin (no CORS, one URL).
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.use((req, res, next) =>
      req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/ws')
        ? res.sendFile(path.join(dist, 'index.html'))
        : next());
  }

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'internal_error' });
  });
  return app;
}