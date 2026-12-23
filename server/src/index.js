import { config } from './config.js';
import { migrate } from './migrate.js';
import { createApp } from './app.js';
import { seedAdmin } from './auth.js';
import { startScoring } from './predictions.js';
import * as hub from './hub.js';
import * as sim from './runner.js';
import { startCommentary } from './commentary.js';

if ((config.jwtSecret || '').length < 16) throw new Error('JWT_SECRET must be set to 16+ characters');

await migrate();
await sim.init();
await hub.init();
await seedAdmin();

const server = createApp().listen(config.port, () => console.log(`Krikbuzz Live on :${config.port}`));
hub.attach(server);
startScoring();
startCommentary();
if (config.simEnabled) sim.start();

process.on('unhandledRejection', (e) => console.error('unhandledRejection', e));
process.on('SIGTERM', async () => {
  sim.stop();
  await sim.release().catch(() => {});   // hand over immediately on deploy
  server.close(() => process.exit(0));
});