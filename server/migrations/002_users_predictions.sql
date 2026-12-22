create table if not exists users (
  id serial primary key,
  email text not null unique,
  name text not null,
  password_hash text not null,
  role text not null default 'fan' check (role in ('fan', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists predictions (
  id bigserial primary key,
  user_id int not null references users(id),
  match_id text not null references matches(id),
  game int not null,
  innings int not null,
  over_no int not null,
  bucket text not null check (bucket in ('0-5', '6-10', '11+')),
  points int,                       -- null until the over is scored
  scored_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, match_id, game, innings, over_no)   -- one prediction per fan per over
);
create index if not exists predictions_over on predictions (match_id, game, innings, over_no);
create index if not exists predictions_user on predictions (user_id, match_id);