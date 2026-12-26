export default function Board({ m, user }) {
  if (!m.board) return <div className="card skel" aria-busy="true">Loading leaderboard…</div>;
  if (m.board.length === 0) return <p className="mut">No scored predictions yet. Pick a range in the Predict tab and check back after the over.</p>;
  return (
    <>
      <h2>Leaderboard</h2>
      <p className="mut">10 points for the right range, 3 for the next one. Updates after every over.</p>
      <ol className="board">
        {m.board.map((r) => (
          <li key={r.userId} className={user?.id === r.userId ? 'me' : ''}>
            <span className="rank">{r.rank}</span>
            <span className="nm">{r.name}</span>
            <span className="pts">{r.points} pts</span>
          </li>
        ))}
      </ol>
    </>
  );
}
