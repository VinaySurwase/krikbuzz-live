import { query } from './db.js';
import { bus } from './bus.js';
import * as hub from './hub.js';
import * as llm from './llm.js';
import { verifyNumbers } from './ai/verify.js';
import { hit } from './ratelimit.js';

const MAX_QUEUE = 4;                // never build a backlog: drop the oldest
const PER_MINUTE = 24;              // keeps free-tier quota for chat moderation and Ask
const queue = [];
let busy = false;
let lastLog = 0;

const SYSTEM = `You are a cricket commentator. Write ONE short commentary line (max 20 words) about the single delivery described in the JSON.
Use ONLY the facts in the JSON. Do not invent players, numbers, records, milestones or statistics. Do not mention any number that is not in the JSON.
Return only the line, with no quotes.`;

const BANNED = /\b(century|fifty|hat-?trick|record|milestone|career|ever|best|worst|first time)\b/i;

const factsOf = (m) => ({
  over: `${m.over}.${m.ball}`, bowler: m.bowler, batter: m.batter, runsOffBat: m.runsBat,
  extra: m.extraType, extraRuns: m.extraRuns, wicket: m.wicket, dismissal: m.dismissal,
  score: `${m.score.runs}/${m.score.wickets}`, overs: m.score.overs,
});

async function one(m) {
  const facts = factsOf(m);
  const { text, provider } = await llm.complete({ system: SYSTEM, user: JSON.stringify(facts), maxTokens: 60, timeoutMs: 4000 });
  const line = text.split('\n')[0].replace(/^["'\s]+|["'\s]+$/g, '').slice(0, 180);
  if (!line || BANNED.test(line) || !verifyNumbers(line, facts).ok) return;      // keep the template line
  const full = `${m.over}.${m.ball} ${line}`;
  await query('update balls set commentary = $1, commentary_source = $2 where match_id = $3 and seq = $4', [full, 'ai', m.matchId, m.seq]);
  hub.patchBall(m.matchId, m.seq, { commentary: full, commentarySource: 'ai' });
  hub.broadcast(m.matchId, { type: 'commentary', seq: m.seq, text: full, source: 'ai', provider });
}

async function pump() {
  if (busy) return;
  busy = true;
  try {
    while (queue.length) {
      try { await one(queue.shift()); }
      catch (e) { if (Date.now() - lastLog > 60_000) { lastLog = Date.now(); console.warn('commentary skipped:', e.message); } }
    }
  } finally { busy = false; }
}

export function startCommentary() {
  bus.on('ball', (m) => {
    // Only spend quota while someone is watching, and stay under our per-minute budget.
    if (hub.fanCount(m.matchId) === 0 || !llm.enabled() || !hit('llm:commentary', PER_MINUTE, 60_000)) return;
    queue.push(m);
    if (queue.length > MAX_QUEUE) queue.shift();
    pump();
  });
}