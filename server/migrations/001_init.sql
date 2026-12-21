create table if not exists matches (
  id text primary key,
  title text not null,
  team_a text,
  team_b text,
  status text not null default 'live',
  created_at timestamptz not null default now()
);

create table if not exists balls (
  id bigserial primary key,
  match_id text not null references matches(id),
  seq bigint not null,
  game int not null,
  innings int not null,
  over_no int not null,          -- 0-based
  ball_no int not null,          -- legal balls bowled in this over, after this delivery
  legal boolean not null,
  batter text,
  bowler text,
  runs_bat int not null default 0,
  extra_type text,               -- wide | noball | bye | legbye
  extra_runs int not null default 0,
  runs_total int not null,
  wicket boolean not null default false,
  dismissal text,
  score jsonb not null,          -- public scoreboard snapshot after this ball
  sim jsonb not null,            -- internal simulator state, used to recover after a restart
  commentary text,
  commentary_source text not null default 'template',
  created_at timestamptz not null default now(),
  unique (match_id, seq)
);
create index if not exists balls_match_game on balls (match_id, game);
create index if not exists balls_match_over on balls (match_id, game, innings, over_no);