import { query } from './db.js';
import { bus } from './bus.js';
import { config } from './config.js';
import { newGame, nextBall, mulberry32, templateLine } from './cricket/engine.js';
import { toBall } from './cricket/mapper.js';

const MATCH_ID = 'demo';
let seq = 0;
let sim = null;
let running = false;
let timer = null;
let intervalMs = config.simIntervalMs;

export async function init() {
  await query(
    `insert into matches (id, title, team_a, team_b) values ($1,$2,$3,$4) on conflict (id) do nothing`,
    [MATCH_ID, 'Mumbai Mavericks vs Chennai Chargers (Demo T10)', 'Mumbai Mavericks', 'Chennai Chargers'],
  );
  await resync();
}

// Rebuild state from the last stored ball, so a restart continues the match and seq never goes backwards.
async function resync() {
  const { rows } = await query('select seq, sim from balls where match_id = $1 order by seq desc limit 1', [MATCH_ID]);
  if (rows[0]) { seq = Number(rows[0].seq); sim = rows[0].sim; } else { seq = 0; sim = newGame(1); }
}

export async function step() {
  const s = seq + 1;
  const { ball, score, nextSim } = nextBall(sim, mulberry32(Math.imul(s, 2654435761) >>> 0));
  const commentary = templateLine(ball);
  // Rule: persist first, broadcast second. A fan must never see a ball that cannot be replayed.
  const { rows } = await query(
    `insert into balls (match_id, seq, game, innings, over_no, ball_no, legal, batter, bowler, runs_bat,
       extra_type, extra_runs, runs_total, wicket, dismissal, score, sim, commentary)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) returning *`,
    [MATCH_ID, s, ball.game, ball.innings, ball.over, ball.ballNo, ball.legal, ball.batter, ball.bowler, ball.runsBat,
      ball.extraType, ball.extraRuns, ball.runs, ball.wicket, ball.dismissal, score, nextSim, commentary],
  );
  seq = s;
  sim = nextSim;
  const msg = { ...toBall(rows[0]), sentAt: Date.now() };
  bus.emit('ball', msg);
  if (score.result) {
    // Keep only the last 3 games so the free DB stays small.
    await query('delete from balls where match_id = $1 and game <= $2', [MATCH_ID, ball.game - 2]);
  }
  return msg;
}

function loop() {
  timer = setTimeout(async () => {
    try { await step(); } catch (e) {
      console.error('simulator step failed:', e.message);
      try { await resync(); } catch { /* retry next tick */ }
    }
    if (running) loop();
  }, intervalMs);
}

export function start() { if (!running) { running = true; loop(); } }
export function stop() { running = false; clearTimeout(timer); }
export function reset() { sim = newGame(sim.game + 1); } // seq is never reset
export function setSpeed(ms) { intervalMs = Math.max(500, Math.min(Number(ms) || intervalMs, 2800)); }
export const status = () => ({ running, intervalMs, seq, game: sim?.game });