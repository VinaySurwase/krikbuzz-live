import { query } from './db.js';
import { bus } from './bus.js';
import * as hub from './hub.js';
import * as llm from './llm.js';
import { verifyNumbers } from './ai/verify.js';

const latest = new Map();   // matchId -> most recent innings summary
export const getSummary = (matchId) => latest.get(matchId) ?? null;

// Deterministic version: always correct, used on its own if the LLM is unavailable.
export function build({ score, batter, bowler, over }) {
  return {
    headline: `${score.battingTeam} finished on ${score.runs}/${score.wickets} after ${score.overs} overs.`,
    highlights: [
      `${batter.name} top scored with ${batter.runs} off ${batter.balls} balls.`,
      `${bowler.name} led the bowling, taking ${bowler.wickets} for ${bowler.runs}.`,
      `Over ${over.number} was the biggest, bringing ${over.runs} runs.`,
    ],
  };
}

async function factsFor(m) {
  const args = [m.matchId, m.game, m.innings];
  const where = 'from balls where match_id = $1 and game = $2 and innings = $3';
  const [bat, bowl, over] = await Promise.all([
    query(`select batter as name, sum(runs_bat)::int as runs, (count(*) filter (where extra_type is distinct from 'wide'))::int as balls
             ${where} group by batter order by runs desc, balls asc limit 1`, args),
    query(`select bowler as name, (count(*) filter (where wicket and dismissal <> 'run out'))::int as wickets,
                  sum(runs_bat + case when extra_type in ('wide','noball') then extra_runs else 0 end)::int as runs
             ${where} group by bowler order by wickets desc, runs asc limit 1`, args),
    query(`select over_no + 1 as number, sum(runs_total)::int as runs ${where} group by over_no order by runs desc, over_no asc limit 1`, args),
  ]);
  const { battingTeam, runs, wickets, overs } = m.score;
  return { score: { battingTeam, runs, wickets, overs }, batter: bat.rows[0], bowler: bowl.rows[0], over: over.rows[0] };
}

function publish(m, body, source) {
  const summary = { game: m.game, innings: m.innings, source, ...body };
  latest.set(m.matchId, summary);
  hub.broadcast(m.matchId, { type: 'summary', summary });
}

const SYSTEM = `You write a cricket innings summary using ONLY the JSON facts. Never calculate or invent numbers.
Reply with JSON only: {"headline":"one sentence","highlights":["sentence","sentence","sentence"]}.`;

async function summarise(m) {
  const facts = await factsFor(m);
  publish(m, build(facts), 'template');
  if (process.env.AI_COMMENTARY === 'off' || hub.fanCount(m.matchId) === 0 || !llm.enabled() || llm.remaining() < 0.2) return;
  const { text } = await llm.complete({ system: SYSTEM, user: JSON.stringify(facts), json: true, maxTokens: 250, timeoutMs: 8000 });
  const out = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] ?? '{}');
  if (typeof out.headline !== 'string' || !Array.isArray(out.highlights) || out.highlights.length !== 3) return;
  if (!verifyNumbers([out.headline, ...out.highlights].join(' '), facts).ok) return;
  publish(m, { headline: out.headline, highlights: out.highlights.map(String) }, 'ai');
}

export function startSummary() {
  bus.on('ball', (m) => {
    if (m.score.inningsOver) summarise(m).catch((e) => console.warn('summary skipped:', e.message));
  });
}
