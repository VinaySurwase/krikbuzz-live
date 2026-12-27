import { query } from './db.js';
import { bus } from './bus.js';
import * as hub from './hub.js';
import { bucketOf, pointsFor } from './cricket/predict.js';

export async function leaderboard(matchId, limit = 50) {
  const { rows } = await query(
    `select u.id::int as "userId", u.name, coalesce(sum(p.points), 0)::int as points,
            count(p.points)::int as scored, (count(*) filter (where p.points = 10))::int as correct
       from predictions p join users u on u.id = p.user_id
      where p.match_id = $1 group by u.id, u.name
      order by points desc, correct desc, u.name asc limit $2`,
    [matchId, limit],
  );
  let prev = null; let rank = 0;
  return rows.map((r, i) => { if (r.points !== prev) { rank = i + 1; prev = r.points; } return { rank, ...r }; });
}

export async function scoreOver({ matchId, game, innings, over }) {
  const { rows: [t] } = await query(
    'select coalesce(sum(runs_total), 0)::int as runs from balls where match_id = $1 and game = $2 and innings = $3 and over_no = $4',
    [matchId, game, innings, over],
  );
  const actual = bucketOf(t.runs);
  const { rows } = await query(
    'select id, bucket from predictions where match_id = $1 and game = $2 and innings = $3 and over_no = $4 and points is null',
    [matchId, game, innings, over],
  );
  if (rows.length) {
    await query(
      `update predictions p set points = v.points, scored_at = now()
         from unnest($1::bigint[], $2::int[]) as v(id, points) where p.id = v.id and p.points is null`,
      [rows.map((r) => r.id), rows.map((r) => pointsFor(r.bucket, actual))],
    );
  }
  hub.broadcast(matchId, { type: 'over_complete', game, innings, over, runs: t.runs, bucket: actual, scored: rows.length });
  if (rows.length) hub.broadcast(matchId, { type: 'leaderboard', top: await leaderboard(matchId, 50) });
}

// An over is complete when its 6th legal ball is stored. Scoring never blocks the next ball.
export function startScoring() {
  bus.on('ball', (m) => {
    if ((m.legal && m.score.legalBalls % 6 === 0) || m.score.inningsOver) {
      scoreOver({ matchId: m.matchId, game: m.game, innings: m.innings, over: m.over })
        .catch((e) => console.error('scoring failed:', e.message));
    }
  });
}