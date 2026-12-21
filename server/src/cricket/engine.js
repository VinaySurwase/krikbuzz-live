import { applyBall, ballRuns, isLegal, overOf, oversText, runRate } from './scoring.js';

export const OVERS_PER_SIDE = 10;
export const TEAMS = {
  'Mumbai Mavericks': ['R. Verma', 'K. Nair', 'S. Iyer', 'A. Menon', 'D. Kulkarni', 'P. Joshi', 'M. Rao', 'T. Singh', 'V. Das', 'H. Patil', 'N. Gill'],
  'Chennai Chargers': ['L. Reddy', 'B. Khan', 'J. Bose', 'C. Pillai', 'G. Shetty', 'F. Ansari', 'O. Mehta', 'E. Thakur', 'I. Naidu', 'U. Ghosh', 'Y. Kapoor'],
};
const NAMES = Object.keys(TEAMS);
const BOWLER_OFFSET = 6; // players 6..10 bowl, two overs each

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rng, table) => {
  let r = rng() * table.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of table) if ((r -= w) < 0) return v;
  return table[0][0];
};

const OUTCOMES = [['dot', 34], ['1', 28], ['2', 9], ['3', 1], ['4', 12], ['6', 6], ['W', 6], ['bye', 2], ['legbye', 2], ['wide', 4], ['noball', 2]];
const DISMISSALS = ['bowled', 'caught', 'lbw', 'run out', 'stumped'];

function rollOutcome(rng) {
  const o = pick(rng, OUTCOMES);
  const base = { runsBat: 0, extraType: null, extraRuns: 0, wicket: false, dismissal: null };
  if (o === 'dot') return base;
  if (['1', '2', '3', '4', '6'].includes(o)) return { ...base, runsBat: Number(o) };
  if (o === 'W') return { ...base, wicket: true, dismissal: DISMISSALS[Math.floor(rng() * DISMISSALS.length)] };
  if (o === 'bye' || o === 'legbye') return { ...base, extraType: o, extraRuns: 1 };
  if (o === 'wide') return { ...base, extraType: 'wide', extraRuns: 1 };
  return { ...base, extraType: 'noball', extraRuns: 1, runsBat: pick(rng, [[0, 40], [1, 30], [4, 20], [6, 10]]) };
}

function startInnings(game, innings, battingTeam, bowlingTeam, target) {
  return { game, innings, battingTeam, bowlingTeam, target, runs: 0, wickets: 0, legalBalls: 0, striker: 0, nonStriker: 1, next: 2 };
}

export function newGame(game) {
  const bat = NAMES[game % 2];
  const bowl = NAMES[(game + 1) % 2];
  return startInnings(game, 1, bat, bowl, null);
}

export function nextBall(sim, rng) {
  const bat = TEAMS[sim.battingTeam];
  const bowl = TEAMS[sim.bowlingTeam];
  const legalBefore = sim.legalBalls;
  const over = overOf(legalBefore);
  const ball = {
    game: sim.game, innings: sim.innings, over,
    batter: bat[sim.striker], bowler: bowl[BOWLER_OFFSET + (over % 5)],
    ...rollOutcome(rng),
  };
  ball.legal = isLegal(ball);
  ball.runs = ballRuns(ball);
  ball.ballNo = ball.legal ? (legalBefore % 6) + 1 : legalBefore % 6;

  const s = applyBall(sim, ball);

  // Strike rotation: runs the batters ran, wicket replacement, then end-of-over swap.
  let { striker, nonStriker, next } = sim;
  const ran = ball.runsBat + (ball.extraType === 'bye' || ball.extraType === 'legbye' ? ball.extraRuns : 0);
  if (ran % 2 === 1) [striker, nonStriker] = [nonStriker, striker];
  if (ball.wicket) striker = next++;
  if (ball.legal && s.legalBalls % 6 === 0) [striker, nonStriker] = [nonStriker, striker];

  const done = s.legalBalls >= OVERS_PER_SIDE * 6 || s.wickets >= 10 || (sim.target != null && s.runs >= sim.target);
  const score = {
    game: sim.game, innings: sim.innings, battingTeam: sim.battingTeam, bowlingTeam: sim.bowlingTeam,
    runs: s.runs, wickets: s.wickets, legalBalls: s.legalBalls,
    overs: oversText(s.legalBalls), runRate: runRate(s.runs, s.legalBalls),
    target: sim.target, oversLimit: OVERS_PER_SIDE, inningsOver: done,
  };

  let nextSim = { ...s, striker, nonStriker, next };
  if (done) {
    if (sim.innings === 1) {
      nextSim = startInnings(sim.game, 2, sim.bowlingTeam, sim.battingTeam, s.runs + 1);
    } else {
      if (s.runs >= sim.target) score.result = `${sim.battingTeam} won by ${10 - s.wickets} wickets`;
      else if (s.runs === sim.target - 1) score.result = 'Match tied';
      else score.result = `${sim.bowlingTeam} won by ${sim.target - 1 - s.runs} runs`;
      nextSim = newGame(sim.game + 1);
    }
  }
  return { ball, score, nextSim };
}

// Instant line used for every ball; the LLM may replace it later (Day 3).
export function templateLine(b) {
  let t;
  if (b.wicket) t = `OUT! ${b.dismissal}. ${b.batter} has to go.`;
  else if (b.extraType === 'wide') t = 'Wide called, one extra.';
  else if (b.extraType === 'noball') t = b.runsBat ? `No-ball, and ${b.runsBat} off the bat.` : 'No-ball called, one extra.';
  else if (b.extraType === 'bye' || b.extraType === 'legbye') t = `${b.extraRuns} ${b.extraType === 'bye' ? 'bye' : 'leg bye'}.`;
  else if (b.runsBat === 6) t = 'SIX!';
  else if (b.runsBat === 4) t = 'FOUR!';
  else if (b.runsBat === 0) t = 'Dot ball.';
  else t = `${b.runsBat} run${b.runsBat > 1 ? 's' : ''}.`;
  return `${b.over}.${b.ballNo} ${b.bowler} to ${b.batter}: ${t}`;
}