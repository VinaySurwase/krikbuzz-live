import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import matches from './routes/matches.js';
import authRoutes from './routes/auth.js';
import predictionRoutes from './routes/predictions.js';
import chatRoutes from './routes/chat.js';
import askRoutes from './routes/ask.js';
import * as llm from './llm.js';
import * as hub from './hub.js';
import * as sim from './runner.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Render is behind a proxy; needed for the real client IP
  app.use(helmet({
    contentSecurityPolicy: { directives: { ...helmet.contentSecurityPolicy.getDefaultDirectives(), 'connect-src': ["'self'", 'ws:', 'wss:'] } },
  }));
  app.use(cors());
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.get('/api/status', (_req, res) => {
    const { remaining, providers } = llm.status();
    res.json({
      sim: sim.status(),
      hub: hub.stats(),
      llm: { remaining, providers: providers.map(({ name, configured, usedToday, dailyCap, coolingDown }) => ({ name, configured, usedToday, dailyCap, coolingDown })) },
    });
  });
  app.use('/api/auth', authRoutes);
  app.use('/api/matches', matches);
  app.use('/api/matches', predictionRoutes);
  app.use('/api/matches', chatRoutes);
  app.use('/api/matches', askRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }));

  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.use((req, res, next) =>
      req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/ws')
        ? res.sendFile(path.join(dist, 'index.html'))
        : next());
  }

  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid_json', message: 'Request body is not valid JSON.' });
    console.error(err);
    res.status(500).json({ error: 'internal_error' });
  });
  return app;
}