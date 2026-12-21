import { config } from './config.js';
import { migrate } from './migrate.js';
import { createApp } from './app.js';
import * as sim from './runner.js';

await migrate();
await sim.init();

const server = createApp().listen(config.port, () => console.log(`Krikbuzz Live on :${config.port}`));
if (config.simEnabled) sim.start();

process.on('unhandledRejection', (e) => console.error('unhandledRejection', e));
process.on('SIGTERM', () => { sim.stop(); server.close(() => process.exit(0)); });