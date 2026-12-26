import { query } from './db.js';
import { bus } from './bus.js';
import { startSummary } from './summary.js';
import * as hub from './hub.js';
import * as llm from './llm.js';
import { verifyNumbers } from './ai/verify.js';
import { hit } from './ratelimit.js';

const MAX_QUEUE = 4;                // never build a backlog: drop the oldest
const PER_MINUTE = 8;              // small free quotas: keep most of it for chat moderation and Ask
const queue = [];
let busy = false;
let lastLog = 0;

export const SYSTEM = `You are a cricket commentator. Write ONE short commentary line (max 20 words) about the single delivery described in the JSON.
Use ONLY the facts in the JSON. Do not invent players, numbers, records, milestones or statistics.
Never say which over it is, and never use words like first, second, third or last. Do not mention any number that is not in the JSON.
Say "four" or "six" only if runsOffBat is 4 or 6. Mention a wicket only if wicket is true.
Return only the line, with no quotes.`;

export const BANNED = /\b(century|fifty|hat-?trick|record|milestone|career|ever|best|worst|first|second|third|fourth|fifth|opening|final|last)\b/i;

// The line must agree with the ball: no boundary, wicket or extra that the data doesn't contain.
function consistent(line, m) {
  if (/\bsix(es)?\b/i.test(line) && m.runsBat !== 6) return false;
  if (/\bfours?\b/i.test(line) && m.runsBat !== 4) return false;
  if (/\b(wicket|bowled|caught|lbw|stumped|dismiss\w*)\b/i.test(line) && !m.wicket) return false;
  if (/\bwide\b/i.test(line) && m.extraType !== 'wide') return false;
  if (/\bno-?ball\b/i.test(line) && m.extraType !== 'noball') return false;
  return true;
}

export const factsOf = (m) => ({
  over: `${m.over}.${m.ball}`, bowler: m.bowler, batter: m.batter, runsOffBat: m.runsBat,
  extra: m.extraType, extraRuns: m.extraRuns, wicket: m.wicket, dismissal: m.dismissal,
  score: `${m.score.runs}/${m.score.wickets}`, overs: m.score.overs,
});

const BATCH = 10;
const clean = (t) => t.replace(/^["'\s]+|["'\s]+$/g, '').slice(0, 180);

async function run(batch) {
  const system = `${SYSTEM}\nYou will get a JSON array of deliveries. Apply these rules to each one separately. Return exactly one output line per delivery, formatted id|commentary.`;
  const user = JSON.stringify(batch.map((m, i) => ({ id: i + 1, ...factsOf(m) })));
  const { text, provider } = await llm.complete({ system, user, maxTokens: 700, timeoutMs: 8000 });
  let kept = 0;
  for (const row of text.split('\n')) {
    const found = row.match(/^\s*(\d+)\s*\|\s*(.+)$/);
    const m = found && batch[Number(found[1]) - 1];
    if (!m) continue;
    const line = clean(found[2]);
    if (!line || BANNED.test(line) || !consistent(line, m) || !verifyNumbers(line, factsOf(m)).ok) continue;
    const full = `${m.over}.${m.ball} ${line}`;
    await query('update balls set commentary = $1, commentary_source = $2 where match_id = $3 and seq = $4', [full, 'ai', m.matchId, m.seq]);
    hub.patchBall(m.matchId, m.seq, { commentary: full, commentarySource: 'ai' });
    hub.broadcast(m.matchId, { type: 'commentary', seq: m.seq, text: full, source: 'ai', provider });
    kept++;
  }
  console.log(`commentary: ${kept}/${batch.length} via ${provider}`);
}

async function pump() {
  if (busy) return;
  busy = true;
  try {
    while (queue.length) {
      try { await run(queue.shift()); }
      catch (e) { if (Date.now() - lastLog > 60_000) { lastLog = Date.now(); console.warn('commentary skipped:', e.message); } }
    }
  } finally { busy = false; }
}

export function startCommentary() {
  startSummary();
  if (process.env.AI_COMMENTARY === 'off') return;
  const pending = new Map();
  bus.on('ball', (m) => {
    if (hub.fanCount(m.matchId) === 0 || !llm.enabled() || llm.remaining() < 0.4) return;
    const batch = pending.get(m.matchId) ?? [];
    batch.push(m);
    pending.set(m.matchId, batch);
    if (batch.length < BATCH) return;
    pending.delete(m.matchId);
    if (!hit('llm:commentary', PER_MINUTE, 60_000)) return;
    queue.push(batch);
    if (queue.length > MAX_QUEUE) queue.shift();
    pump();
  });
}
