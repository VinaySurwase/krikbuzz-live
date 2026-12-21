// DB row -> the ball message used by REST and (from Day 2) WebSocket.
export const toBall = (r) => ({
  type: 'ball',
  seq: Number(r.seq),            // pg returns bigint as string
  matchId: r.match_id,
  game: r.game, innings: r.innings, over: r.over_no, ball: r.ball_no, legal: r.legal,
  batter: r.batter, bowler: r.bowler,
  runsBat: r.runs_bat, extraType: r.extra_type, extraRuns: r.extra_runs, runs: r.runs_total,
  wicket: r.wicket, dismissal: r.dismissal,
  score: r.score,
  commentary: r.commentary, commentarySource: r.commentary_source,
  ts: r.created_at,
});