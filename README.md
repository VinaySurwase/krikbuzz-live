# Krikbuzz Live

A real-time cricket match centre with AI. Live demo: https://krikbuzz-live-uqfs.onrender.com/

## Features
- Sign up and log in, with `fan` and `admin` roles enforced on the server
- Ball-by-ball feed and scoreboard from an always-running demo match (`demo`)
- WebSocket fan-out with replay of missed balls on reconnect
- Over-by-over predictions and a live leaderboard (10 points for the right range, 3 for the next one)
- Fan chat with a rate limit (5 messages per 10 seconds) and moderation
- AI commentary, "Ask the match" (text and voice) and innings summaries
- Offline scorecard (PWA)

## Stack
React + Vite, Node + Express, `ws`, Postgres (Neon), Gemini with Groq as fallback, hosted on Render.

## Run locally
```bash
cd server
npm install
cp .env.example .env      # fill in DATABASE_URL, JWT_SECRET and the API keys
node src/migrate.js
npm run dev

# second terminal
cd web
npm install
npm run dev
```

## Design notes
**Never lose a ball.** Each ball gets an increasing `seq` and is stored before it is broadcast. A reconnecting client sends `since=<seq>`. The hub queues new balls, replays the missed ones from a memory buffer (or Postgres), then flushes the queue, skipping duplicates.

**Grounded answers.** Fixed SQL queries calculate the facts. The LLM only words them, and replies containing numbers that are not in the facts are replaced by a template. Questions the data cannot answer are refused.

**Commentary never blocks the feed.** Every ball ships with a template line. AI lines are generated in batches of five and patched in afterwards, only while fans are connected and quota remains.

**One simulator.** A database lease lets only one instance generate balls; others copy them.

## Tests
```bash
cd server
npm test
node scripts/check-roles.js <url>
node scripts/check-ai.js <url>
node scripts/loadtest.js <url>
```
On the live deployment, a 50-client load test showed no missing, duplicated or out-of-order balls, with a worst fan-out spread of 236 ms.

## Known limits and scaling
- The hub caps connections at 1,500 per instance.
- There is no Redis pub/sub. To scale out, balls, chat and leaderboard events would be published to all instances through it.
- Rate limits, LLM quota counters and the latest innings summary are held in memory and reset on restart.
- Free-tier LLM quotas mean some balls keep their template line.

## Test logins
| Role | Email | Password |
|---|---|---|
| Fan | tester@krikbuzz.test | 12345678 |
| Admin | admin@krikbuzz.test | 12345678 |

## Feature status
| Requirement | Status |
|---|---|
| Auth and roles, live feed, realtime replay | Done |
| Predictions and leaderboard | Done |
| Fan chat with rate limit and moderation | Done |
| Ask the match | Done |
| AI commentary | Partial: every ball has a line; AI-written lines need connected fans and free LLM quota, otherwise a template line is shown |
| AI innings summary (G2) | Done |
| Offline scorecard (PWA), voice Ask | Done (voice needs browser speech recognition) |
| Redis scale-out (G1), push notifications | Not built |

See [ARCHITECTURE.md](ARCHITECTURE.md) for the diagram, data model and trade-offs.

## AI usage log
I used AI tools, mainly Claude, throughout this project:
- Planning the stack and the build order.
- Writing and debugging code, including batched commentary, the innings summary, voice input, the PWA, the UI redesign and the contract test.
- Drafting the README and ARCHITECTURE.md.

I checked changes with unit tests, lint, the role, AI and load-test scripts, and manual testing in the browser.
