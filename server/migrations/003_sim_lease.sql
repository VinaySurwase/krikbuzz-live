create table if not exists sim_lease (
  match_id text primary key references matches(id),
  holder text not null,
  expires_at timestamptz not null
);