const label = (b) =>
  b.wicket ? 'W' : b.extraType === 'wide' ? 'Wd' : b.extraType === 'noball' ? `Nb${b.runsBat ? `+${b.runsBat}` : ''}`
  : b.extraType === 'bye' ? 'B' : b.extraType === 'legbye' ? 'Lb' : String(b.runs);
const kind = (b) => (b.wicket ? 'wk' : b.extraType ? 'ex' : b.runsBat === 6 ? 'six' : b.runsBat === 4 ? 'four' : b.runs === 0 ? 'zero' : '');
const overKey = (b) => `${b.game}-${b.innings}-${b.over}`;

// Newest over first, newest ball first inside each over.
function byOver(balls) {
  const groups = new Map();
  for (const b of [...balls].reverse()) {
    if (!groups.has(overKey(b))) groups.set(overKey(b), []);
    groups.get(overKey(b)).push(b);
  }
  return [...groups];
}

export default function Live({ m }) {
  const { score: s, balls, caught, dropConnection, error, summary } = m;
  if (!s) return error ? null : <div className="card skel tall" aria-busy="true">Loading match…</div>;

  const need = s.target ? s.target - s.runs : null;
  const left = s.oversLimit * 6 - s.legalBalls;
  const last = balls.at(-1);
  const thisOver = last ? balls.filter((b) => overKey(b) === overKey(last)) : [];
  const done = Math.min(100, Math.round(100 * (s.target ? s.runs / s.target : s.legalBalls / (s.oversLimit * 6))));

  return (
    <div className="live-grid">
      <div className="side">
        <section className="card hero" aria-label="Scoreboard">
          <p className="eyebrow">Demo T{s.oversLimit} · Mumbai Mavericks vs Chennai Chargers</p>
          <div className="team">
            <span className="badge" aria-hidden="true">{s.battingTeam.split(' ').map((w) => w[0]).join('')}</span>
            <div><b>{s.battingTeam}</b><p className="mut">Innings {s.innings}</p></div>
          </div>
          <p className="score">{s.runs}/{s.wickets} <small>{s.overs} ov</small></p>
          <div className="stats">
            <span>Run rate <b>{s.runRate.toFixed(2)}</b></span>
            {s.target && <span>Target <b>{s.target}</b></span>}
            {need > 0 && left > 0 && <span>Required <b>{(need / (left / 6)).toFixed(2)}</b></span>}
          </div>
          <div className="bar" role="progressbar" aria-label={s.target ? 'Chase progress' : 'Innings progress'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={done}><i style={{ width: `${done}%` }} /></div>
          {need > 0 && left > 0 && <p className="chase">Need {need} from {left} balls</p>}
          {s.result && <p className="result">{s.result}</p>}
          {last && <div className="crease"><span><small>Last ball faced by</small>{last.batter}</span><span><small>Bowler</small>{last.bowler}</span></div>}
          {thisOver.length > 0 && <ol className="over" aria-label="This over">{thisOver.map((b) => <li key={b.seq} className={`chip ${kind(b)}`}>{label(b)}</li>)}</ol>}
        </section>

        {caught > 0 && <p className="ok" role="status">Caught up {caught} ball{caught > 1 ? 's' : ''} you missed.</p>}

        {summary && (
          <section className="card" aria-label="Innings summary" aria-live="polite">
            <p className="eyebrow">Last completed: innings {summary.innings} {summary.source === 'ai' && <span className="tag">AI</span>}</p>
            <p><b>{summary.headline}</b></p>
            <ul className="highlights">{summary.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
          </section>
        )}
      </div>

      <div>
        <h2>Ball by ball</h2>
        {balls.length === 0 && <p className="mut">No balls yet.</p>}
        {byOver(balls.slice(-36)).map(([key, list]) => (
          <section key={key} className="over-block" aria-label={`Over ${list[0].over + 1}`}>
            <h3>
              <span>Over {list[0].over + 1}</span>
              {list.at(-1).ball === 1 && <span>{list.reduce((t, b) => t + b.runs, 0)} runs</span>}
            </h3>
            <ol className="feed">{list.map((b) => (
              <li key={b.seq} className={kind(b)}>
                <span className={`chip ${kind(b)}`} aria-hidden="true">{label(b)}</span>
                <span><small className="ball-no">{b.over}.{b.ball}</small>{b.commentary.replace(/^\d+\.\d+\s+/, '')}{b.commentarySource === 'ai' && <span className="tag" title="Written by AI from the ball data">AI</span>}</span>
              </li>
            ))}</ol>
          </section>
        ))}
        <button className="btn ghost" onClick={() => dropConnection(8000)}>Test reconnect: go offline for 8 s</button>
      </div>
    </div>
  );
}
