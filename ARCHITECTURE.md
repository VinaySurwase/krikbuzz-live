# Architecture

## Diagram
```mermaid
flowchart TB
  subgraph Client
    W[React web app and PWA]
  end
  subgraph Server["Node server"]
    API[REST API: auth, predictions, chat, ask]
    HUB[WebSocket hub and replay buffer]
    SIM[Ball simulator]
    BUS([Event bus])
    SCORE[Prediction scoring]
    AI[Commentary and summary]
    LLM[LLM layer with quota guard]
  end
  DB[(Postgres)]
  EXT[Gemini, then Groq]

  SIM -->|1. store ball| DB
  SIM -->|2. publish| BUS
  BUS -->|3. new ball| HUB
  HUB -->|4. fan-out| W
  BUS --> SCORE
  BUS --> AI
  SCORE --> DB
  SCORE -->|leaderboard| HUB
  AI -->|commentary and summary| HUB
  AI --> DB
  AI --> LLM
  W -->|HTTPS| API
  API --> DB
  API -->|chat messages| HUB
  API -->|moderation and answers| LLM
  LLM --> EXT
  HUB -.->|older replay| DB
```

## Reconnect sequence
```mermaid
sequenceDiagram
  participant F as Fan
  participant H as Hub
  participant D as Postgres
  F->>H: connect with since=120
  Note over H: join room, queue new balls
  H->>D: read balls after 120 (only if not in buffer)
  D-->>H: missed balls
  H-->>F: hello, then replay in seq order
  H-->>F: queued live balls, duplicates skipped
```

## Ball flow
1. The instance holding the simulator lease generates a ball and stores it with the next `seq`.
2. Only after the insert does it publish the ball to the bus.
3. The hub adds it to an in-memory buffer (last 400) and sends it to every connected fan.
4. AI commentary is added later and broadcast as a separate `commentary` event.

## Reconnect
The client sends `since=<seq>`. The hub joins it to the room first, queues live balls, replays missed balls from the buffer or Postgres, then flushes the queue. Duplicates are dropped by `seq`.

## Trade-offs
| Choice | Why | Cost |
|---|---|---|
| Native `ws`, one instance | Simple and fast | Capped at 1,500 connections; no Redis pub/sub |
| Store before broadcast | Every ball a fan sees can be replayed | A database write sits in the live path |
| Template line first, AI later | The feed never waits on an LLM | Some balls keep the template |
| Batched commentary calls | Fits free daily quotas | AI lines arrive late |
| SQL facts, LLM wording | Limits invented numbers | Only supported question types are answered |
| Number check on AI text | Rejects numbers missing from the facts | Does not prove each number is attributed correctly |
| Rate limits and summary in memory | No extra service | Reset on restart, not shared across instances |

## At 100,000 fans
The per-instance connection cap breaks first. Scaling needs many hub instances, Redis pub/sub for balls, chat and leaderboard events, shared rate limits, a load balancer and a single simulator.

## Data model
```sql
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

create table if not exists sim_lease (
  match_id text primary key references matches(id),
  holder text not null,
  expires_at timestamptz not null
);

create table if not exists chat_messages (
  id bigserial primary key,
  match_id text not null references matches(id),
  user_id int not null references users(id),
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists chat_match_id on chat_messages (match_id, id desc);
```
