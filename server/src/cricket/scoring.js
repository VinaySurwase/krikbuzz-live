export const BALLS_PER_OVER = 6;

// Wides and no-balls are not legal deliveries.
export const isLegal = (b) => b.extraType !== 'wide' && b.extraType !== 'noball';
export const ballRuns = (b) => (b.runsBat || 0) + (b.extraRuns || 0);
export const overOf = (legalBalls) => Math.floor(legalBalls / BALLS_PER_OVER);
export const oversText = (legalBalls) => `${overOf(legalBalls)}.${legalBalls % BALLS_PER_OVER}`;

export function runRate(runs, legalBalls) {
  if (legalBalls === 0) return 0;
  return Math.round((runs / (legalBalls / BALLS_PER_OVER)) * 100) / 100;
}

// Returns a new state; any extra fields on `state` are preserved.
export function applyBall(state, ball) {
  return {
    ...state,
    runs: state.runs + ballRuns(ball),
    wickets: state.wickets + (ball.wicket ? 1 : 0),
    legalBalls: state.legalBalls + (isLegal(ball) ? 1 : 0),
  };
}