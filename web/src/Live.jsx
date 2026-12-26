const label = (b) =>
  b.wicket ? 'W' : b.extraType === 'wide' ? 'Wd' : b.extraType === 'noball' ? `Nb${b.runsBat ? `+${b.runsBat}` : ''}`
  : b.extraType === 'bye' ? 'B' : b.extraType === 'legbye' ? 'Lb' : String(b.runs);
const kind = (b) => (b.wicket ? 'wk' : b.extraType ? 'ex' : b.runsBat === 6 ? 'six' : b.runsBat === 4 ? 'four' : b.runs === 0 ? 'zero' : '');

export default function Live({ m }) {
  const { score: s, balls, caught, dropConnection, error } = m;
  if (!s) return error ? null : <div className="card skel" aria-busy="true">Loading match…</div>;

  const need = s.target ? s.target - s.runs : null;
  const left = s.oversLimit * 6 - s.legalBalls;
  const lastBall = balls.at(-1);
  const thisOver = lastBall ? balls.filter((b) => b.game === lastBall.game && b.innings === lastBall.innings && b.over === lastBall.over) : [];

  return (
    <>
      <section className="card" aria-label="Scoreboard">
        <p className="mut">{s.battingTeam} · Innings {s.innings}</p>
        <p className="score">{s.runs}/{s.wickets} <small>({s.overs} ov)</small></p>
        <p>Run rate {s.runRate.toFixed(2)}</p>
        {need > 0 && left > 0 && <p className="chase">Need {need} from {left} balls · RRR {(need / (left / 6)).toFixed(2)}</p>}
        {s.result && <p className="result">{s.result}</p>}
      </section>

      {m.summary && (
        <section className="card" aria-label="Innings summary" aria-live="polite">
          <h2>Innings {m.summary.innings} summary {m.summary.source === 'ai' && <span className="tag">AI</span>}</h2>
          <p>{m.summary.headline}</p>
          <ul>{m.summary.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
        </section>
      )}

      {caught > 0 && <p className="ok" role="status">Caught up {caught} ball{caught > 1 ? 's' : ''} you missed.</p>}

      <h2>This over</h2>
      {thisOver.length === 0
        ? <p className="mut">Waiting for the next delivery…</p>
        : <ol className="over" aria-label="This over">{thisOver.map((b) => <li key={b.seq} className={`chip ${kind(b)}`}>{label(b)}</li>)}</ol>}

      <h2>Ball by ball</h2>
      {balls.length === 0
        ? <p className="mut">No balls yet.</p>
        : <ol className="feed">{[...balls].reverse().slice(0, 30).map((b) => (
            <li key={b.seq}><span className={`chip ${kind(b)}`} aria-hidden="true">{label(b)}</span> {b.commentary}{b.commentarySource === 'ai' && <span className="tag" title="Written by AI from the ball data">AI</span>}</li>
          ))}</ol>}

      <button className="btn" onClick={() => dropConnection(8000)}>Simulate network drop (8 s)</button>
    </>
  );
}