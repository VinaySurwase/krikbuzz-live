import { describe, it, expect } from 'vitest';
import { build } from '../src/summary.js';

describe('innings summary', () => {
  it('has a headline and exactly three highlights from the facts', () => {
    const s = build({ score: { battingTeam: 'A', runs: 90, wickets: 3, overs: '10.0' }, batter: { name: 'B', runs: 40, balls: 20 }, bowler: { name: 'C', wickets: 2, runs: 15 }, over: { number: 4, runs: 18 } });
    expect(s.headline).toContain('90/3');
    expect(s.highlights).toHaveLength(3);
  });
});
