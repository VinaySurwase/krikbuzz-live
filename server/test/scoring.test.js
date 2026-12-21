import { describe, it, expect } from 'vitest';
import { applyBall, isLegal, oversText, runRate, overOf } from '../src/cricket/scoring.js';

const run = (balls) => balls.reduce(applyBall, { runs: 0, wickets: 0, legalBalls: 0 });
const b = (o = {}) => ({ runsBat: 0, extraType: null, extraRuns: 0, wicket: false, ...o });

describe('scoring', () => {
  it('wide and no-ball are not legal; byes are', () => {
    expect(isLegal(b({ extraType: 'wide', extraRuns: 1 }))).toBe(false);
    expect(isLegal(b({ extraType: 'noball', extraRuns: 1 }))).toBe(false);
    expect(isLegal(b({ extraType: 'bye', extraRuns: 1 }))).toBe(true);
  });
  it('1, 4, wide, no-ball, 0 is 7 runs and 0.3 overs (not 0.5)', () => {
    const s = run([b({ runsBat: 1 }), b({ runsBat: 4 }), b({ extraType: 'wide', extraRuns: 1 }), b({ extraType: 'noball', extraRuns: 1 }), b()]);
    expect(s.runs).toBe(7);
    expect(oversText(s.legalBalls)).toBe('0.3');
  });
  it('no-ball with runs off the bat counts all runs', () => {
    expect(run([b({ extraType: 'noball', extraRuns: 1, runsBat: 4 })]).runs).toBe(5);
  });
  it('over completes on 6 legal balls', () => {
    const s = run(Array.from({ length: 6 }, () => b()));
    expect(oversText(s.legalBalls)).toBe('1.0');
    expect(overOf(s.legalBalls)).toBe(1);
  });
  it('run rate uses legal balls', () => {
    expect(runRate(12, 12)).toBe(6);
    expect(runRate(0, 0)).toBe(0);
    expect(runRate(7, 3)).toBe(14);
  });
  it('counts wickets', () => {
    expect(run([b({ wicket: true }), b({ wicket: true })]).wickets).toBe(2);
  });
});