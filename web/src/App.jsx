import { useEffect, useState } from 'react';

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch('/api/matches/demo');
        if (!r.ok) throw new Error(`Server responded ${r.status}`);
        const j = await r.json();
        if (alive) { setData(j); setError(null); }
      } catch (e) { if (alive) setError(e.message); }
    };
    load();
    const t = setInterval(load, 2000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  const s = data?.score;
  return (
    <main>
      <h1><span className="dot" aria-hidden="true" /> Krikbuzz Live</h1>
      {error && <p role="alert" className="err">Can't reach the match right now ({error}). Retrying…</p>}
      {!data && !error && <p>Loading match…</p>}
      {data && !s && <p>Waiting for the first ball…</p>}
      {s && (
        <section aria-label="Scoreboard" className="card">
          <p className="team">{s.battingTeam}</p>
          <p className="score" aria-live="polite">{s.runs}/{s.wickets} <small>({s.overs} ov)</small></p>
          <p>Run rate {s.runRate.toFixed(2)}{s.target ? ` · Target ${s.target}` : ''}</p>
          {s.result && <p className="result">{s.result}</p>}
        </section>
      )}
      {data?.balls?.length > 0 && (
        <section aria-label="Ball by ball">
          <h2>Ball by ball</h2>
          <ol className="balls">
            {[...data.balls].reverse().map((b) => (
              <li key={b.seq}><b>{b.wicket ? 'W' : b.runs}</b> {b.commentary}</li>
            ))}
          </ol>
        </section>
      )}
    </main>
  );
}