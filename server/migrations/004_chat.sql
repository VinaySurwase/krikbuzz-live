create table if not exists chat_messages (
  id bigserial primary key,
  match_id text not null references matches(id),
  user_id int not null references users(id),
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists chat_match_id on chat_messages (match_id, id desc);