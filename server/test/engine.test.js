import { it, expect } from 'vitest';
import { newGame, nextBall, mulberry32 } from '../src/cricket/engine.js';

it('scoreboard stays consistent with the balls across many games', () => {
  let sim = newGame(1);
  const tot = {}; const first = {}; let results = 0;
  for (let i = 1; i <= 3000; i++) {
    const { ball, score, nextSim } = nextBall(sim, mulberry32(i));
    const t = (tot[`${ball.game}-${ball.innings}`] ??= { runs: 0, wk: 0, legal: 0 });
    t.runs += ball.runs; t.wk += ball.wicket ? 1 : 0; t.legal += ball.legal ? 1 : 0;
    expect(score.runs).toBe(t.runs);
    expect(score.wickets).toBe(t.wk);
    expect(score.legalBalls).toBe(t.legal);
    expect(t.legal).toBeLessThanOrEqual(60);
    expect(t.wk).toBeLessThanOrEqual(10);
    if (score.inningsOver && ball.innings === 1) first[ball.game] = score.runs;
    if (ball.innings === 2) expect(score.target).toBe(first[ball.game] + 1);
    if (score.result) results++;
    sim = nextSim;
  }
  expect(results).toBeGreaterThan(3);
});