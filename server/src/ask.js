import { query } from './db.js';
import * as llm from './llm.js';
import { verifyNumbers } from './ai/verify.js';
import { oversText, runRate } from './cricket/scoring.js';

export const REFUSAL = "I can only answer from the recorded ball data of the current match: scores, wickets, boundaries, bowlers, overs and players. I don't have that information.";
const FUTURE = /\b(will|going to|predict|who wins|who will|should|all[- ]time|world cup|ipl|career|history|opinion)\b/i;
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const round2 = (x) => Math.round(x * 100) / 100;

// Each tool runs fixed SQL and returns facts plus a deterministic sentence. The LLM never computes anything.
async function latestScore(m) {
  const { rows } = await query('select score from balls where match_id = $1 order by seq desc limit 1', [m]);
  return rows[0]?.score ?? null;
}

const TOOLS = {
  async scoreboard({ matchId }) {
    const s = await latestScore(matchId);
    if (!s) return null;
    return {
      facts: { team: s.battingTeam, innings: s.innings, runs: s.runs, wickets: s.wickets, overs: s.overs, runRate: s.runRate, target: s.target },
      text: `${s.battingTeam} are ${s.runs}/${s.wickets} after ${s.overs} overs (run rate ${s.runRate.toFixed(2)})${s.target ? `, chasing ${s.target}` : ''}.`,
    };
  },

  async required_rate({ matchId }) {
    const s = await latestScore(matchId);
    if (!s) return null;
    if (!s.target) return { facts: { chase: false }, text: 'There is no required rate yet because the first innings is still in progress.' };
    const need = s.target - s.runs;
    const left = s.oversLimit * 6 - s.legalBalls;
    if (need <= 0 || left <= 0) return { facts: { target: s.target, runs: s.runs }, text: `The chase is over: ${s.battingTeam} finished on ${s.runs} against a target of ${s.target}.` };
    const rrr = round2(need / (left / 6));
    return { facts: { target: s.target, runs: s.runs, need, ballsLeft: left, requiredRate: rrr }, text: `${s.battingTeam} need ${need} from ${left} balls, a required rate of ${rrr.toFixed(2)}.` };
  },

  async top_scorer({ matchId, game }) {
    const { rows } = await query(
      `select batter, score->>'battingTeam' as team, sum(runs_bat)::int as runs,
              (count(*) filter (where extra_type is distinct from 'wide'))::int as balls
         from balls where match_id = $1 and game = $2 group by 1, 2 order by runs desc, balls asc limit 3`, [matchId, game]);
    if (!rows.length || rows[0].runs === 0) return null;
    const [a, b] = rows;
    const tie = b && b.runs === a.runs ? ` (level with ${b.batter} on ${b.runs})` : '';
    return { facts: { top: rows }, text: `${a.batter} (${a.team}) leads the match with ${a.runs} off ${a.balls} balls${tie}.` };
  },

  async best_economy({ matchId, game }) {
    const rows = await bowlers(matchId, game);
    const eligible = rows.filter((b) => b.legal >= 6).map((b) => ({ bowler: b.bowler, overs: oversText(b.legal), runs: b.runs, wickets: b.wickets, economy: round2(b.runs / (b.legal / 6)) }))
      .sort((x, y) => x.economy - y.economy).slice(0, 3);
    if (!eligible.length) return { facts: { none: true }, text: 'No bowler has completed an over yet.' };
    const t = eligible[0];
    return { facts: { best: eligible }, text: `${t.bowler} has the best economy: ${t.economy.toFixed(2)} (${t.runs} runs in ${t.overs} overs, ${t.wickets} wickets).` };
  },

  async top_wicket_taker({ matchId, game }) {
    const rows = (await bowlers(matchId, game)).sort((x, y) => y.wickets - x.wickets || x.runs - y.runs).slice(0, 3)
      .map((b) => ({ bowler: b.bowler, wickets: b.wickets, runs: b.runs, overs: oversText(b.legal) }));
    if (!rows.length || rows[0].wickets === 0) return { facts: { none: true }, text: 'No bowler has taken a wicket yet.' };
    return { facts: { top: rows }, text: `${rows[0].bowler} has the most wickets: ${rows[0].wickets} for ${rows[0].runs} in ${rows[0].overs} overs.` };
  },

  async boundaries({ matchId, game }) {
    const { rows } = await query(
      `select score->>'battingTeam' as team, (count(*) filter (where runs_bat = 4))::int as fours, (count(*) filter (where runs_bat = 6))::int as sixes
         from balls where match_id = $1 and game = $2 group by 1 order by 1`, [matchId, game]);
    if (!rows.length) return null;
    const fours = rows.reduce((s, r) => s + r.fours, 0);
    const sixes = rows.reduce((s, r) => s + r.sixes, 0);
    return { facts: { fours, sixes, byTeam: rows }, text: `There have been ${fours} fours and ${sixes} sixes off the bat so far in this match.` };
  },

  async last_overs({ matchId, game, n = 1 }) {
    const s = await latestScore(matchId);
    if (!s) return null;
    const { rows } = await query(
      `select over_no, sum(runs_total)::int as runs, (count(*) filter (where wicket))::int as wickets
         from balls where match_id = $1 and game = $2 and innings = $3 group by over_no
         having count(*) filter (where legal) = 6 order by over_no desc limit $4`, [matchId, game, s.innings, n]);
    if (!rows.length) return { facts: { none: true }, text: 'No over has been completed in this innings yet.' };
    const runs = rows.reduce((t, r) => t + r.runs, 0);
    const wickets = rows.reduce((t, r) => t + r.wickets, 0);
    const perOver = rows.map((r) => ({ over: r.over_no + 1, runs: r.runs, wickets: r.wickets }));
    return { facts: { overs: rows.length, runs, wickets, perOver }, text: rows.length === 1
      ? `In the last completed over (over ${perOver[0].over}) there were ${runs} runs and ${wickets} wickets.`
      : `In the last ${rows.length} completed overs there were ${runs} runs and ${wickets} wickets.` };
  },

  async player({ matchId, game, name }) {
    const bat = await query(
      `select sum(runs_bat)::int as runs, (count(*) filter (where extra_type is distinct from 'wide'))::int as balls,
              (count(*) filter (where runs_bat = 4))::int as fours, (count(*) filter (where runs_bat = 6))::int as sixes
         from balls where match_id = $1 and game = $2 and batter = $3`, [matchId, game, name]);
    const bowl = (await bowlers(matchId, game)).find((b) => b.bowler === name);
    const facts = { player: name, batting: bat.rows[0].balls ? bat.rows[0] : null, bowling: bowl ? { overs: oversText(bowl.legal), runs: bowl.runs, wickets: bowl.wickets } : null };
    const parts = [];
    if (facts.batting) parts.push(`${facts.batting.runs} off ${facts.batting.balls} balls (${facts.batting.fours} fours, ${facts.batting.sixes} sixes)`);
    if (facts.bowling) parts.push(`bowling ${facts.bowling.wickets} wickets for ${facts.bowling.runs} in ${facts.bowling.overs} overs`);
    return parts.length ? { facts, text: `${name}: ${parts.join('; ')}.` } : null;
  },
};

async function bowlers(matchId, game) {
  const { rows } = await query(
    `select bowler, (count(*) filter (where legal))::int as legal,
            sum(runs_bat + case when extra_type in ('wide','noball') then extra_runs else 0 end)::int as runs,
            (count(*) filter (where wicket and dismissal <> 'run out'))::int as wickets
       from balls where match_id = $1 and game = $2 group by bowler`, [matchId, game]);
  return rows;
}

// Intent routing: free regex rules first, an LLM classifier only for what they miss.
export function routeIntent(q) {
  const s = q.toLowerCase();
  if (FUTURE.test(s)) return { refuse: true };
  if (/required (run )?rate|\brrr\b|runs needed|need(s)? (how many|to win)/.test(s)) return { tool: 'required_rate' };
  if (/economy|economical/.test(s)) return { tool: 'best_economy' };
  if (/most wickets|top wicket|wicket[- ]?taker|best bowler|leading wicket/.test(s)) return { tool: 'top_wicket_taker' };
  if (/top scor|highest scor|most runs|leading (run|bat)|best bat/.test(s)) return { tool: 'top_scorer' };
  if (/boundar|\bfours?\b|\bsixes\b|\bsix(es)?\b/.test(s)) return { tool: 'boundaries' };
  const last = s.match(/(last|previous|recent)\s*(\d+|one|two|three|four|five|six)?\s*overs?/);
  if (last) return { tool: 'last_overs', args: { n: Math.min(Number(last[2]) || WORDS[last[2]] || 1, 6) } };
  if (/what('| i)?s the score|current score|scoreboard|match status|run rate|wickets? (down|fallen|so far)|how many wickets|how are they doing/.test(s)) return { tool: 'scoreboard' };
  return { tool: null };
}

async function players(matchId, game) {
  const { rows } = await query('select distinct batter as n from balls where match_id = $1 and game = $2 union select distinct bowler from balls where match_id = $1 and game = $2', [matchId, game]);
  return rows.map((r) => r.n).filter(Boolean);
}

async function classify(question, names) {
  if (!llm.enabled()) return null;
  try {
    const { text } = await llm.complete({
      system: `Pick the tool that answers a question about a live cricket match. Tools: scoreboard, required_rate, top_scorer, best_economy, top_wicket_taker, boundaries, last_overs, none.
Players in this match: ${names.join(', ')}. Reply "none" if the question is about a player or team not in this match, the future, opinions, or another match. Reply JSON only: {"tool":"<name>"}.`,
      user: JSON.stringify({ question }), json: true, maxTokens: 20, timeoutMs: 2500,
    });
    const t = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] ?? '{}').tool;
    return t && t !== 'none' && TOOLS[t] && t !== 'player' ? t : null;
  } catch { return null; }
}

const PHRASE = `You answer a cricket fan's question using ONLY the JSON facts provided. Use only numbers that appear in the facts and never calculate new ones.
Answer in one or two friendly sentences. If the facts do not answer the question, say you don't have that data.`;

export async function answerQuestion(matchId, question) {
  const refusal = { answer: REFUSAL, source: 'refusal', tool: null, data: null };
  const { rows: [g] } = await query('select game from balls where match_id = $1 order by seq desc limit 1', [matchId]);
  if (!g) return refusal;
  const ctx = { matchId, game: g.game };

  let intent = routeIntent(question);
  if (intent.refuse) return refusal;
  if (!intent.tool) {
    const names = await players(matchId, ctx.game);
    const hit = names.find((n) => question.toLowerCase().includes(n.split(' ').pop().toLowerCase()) && n.split(' ').pop().length > 2);
    if (hit) intent = { tool: 'player', args: { name: hit } };
    else { const t = await classify(question, names); if (!t) return refusal; intent = { tool: t }; }
  }

  const result = await TOOLS[intent.tool]({ ...ctx, ...intent.args });
  if (!result) return refusal;
  const base = { tool: intent.tool, data: result.facts };

  if (llm.enabled()) {
    try {
      const { text, provider } = await llm.complete({ system: PHRASE, user: JSON.stringify({ question, facts: result.facts }), maxTokens: 120, timeoutMs: 4000 });
      const answer = text.replace(/\*\*/g, '').trim();
      if (answer && verifyNumbers(answer, result.facts).ok) return { ...base, answer, source: 'ai', provider };
    } catch { /* fall back to the deterministic sentence */ }
  }
  return { ...base, answer: result.text, source: 'template' };   // always correct, even without the LLM
}