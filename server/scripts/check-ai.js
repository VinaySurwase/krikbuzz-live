import 'dotenv/config';
import WebSocket from 'ws';

const B = process.argv[2] || 'http://localhost:3000';
const wsBase = B.replace(/^http/, 'ws');
const sawAiP = new Promise((resolve) => {          // listen for the whole run, not only at the end
  const ws = new WebSocket(`${wsBase}/ws?matchId=demo`);
  const done = (v) => { ws.terminate(); resolve(v); };
  setTimeout(() => done(false), 90_000);
  ws.on('message', (raw) => { const m = JSON.parse(raw); if (m.type === 'commentary' && m.source === 'ai') done(m.text); });
  ws.on('error', () => done(false));
});
const call = async (path, { method = 'GET', token, body } = {}) => {
  const res = await fetch(B + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};
let failed = 0;
const check = (name, ok, info = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };
const user = async () => (await call('/api/auth/signup', { method: 'POST', body: { email: `u${Date.now()}${Math.random().toString(36).slice(2, 6)}@test.com`, password: 'password123', name: 'Chat Tester' } })).data.token;
const chat = (token, text) => call('/api/matches/demo/chat', { method: 'POST', token, body: { text } });
const ask = (question) => call('/api/matches/demo/ask', { method: 'POST', body: { question } });

const t1 = await user();
check('chat without token -> 401', (await call('/api/matches/demo/chat', { method: 'POST', body: { text: 'hi' } })).status === 401);
check('normal message -> 201', (await chat(t1, 'What a shot!')).status === 201);
check('banter -> 201', (await chat(t1, 'worst bowling ever, umpire needs glasses')).status === 201);
check('insult -> 422', (await chat(t1, 'you are a worthless idiot')).status === 422);
check('threat -> 422', (await chat(t1, 'I will kill you')).status === 422);

const t2 = await user();
const codes = [];
for (let i = 0; i < 7; i++) codes.push((await chat(t2, `nice over number ${i}`)).status);
check('rate limit: first 5 pass, then 429', codes.slice(0, 5).every((c) => c === 201) && codes.slice(5).every((c) => c === 429), `[${codes}]`);

const top = await ask('Who is the top scorer?');
check('ask top scorer is grounded', top.data.tool === 'top_scorer' && top.data.answer?.length > 0, `-> ${top.data.answer} [${top.data.source}]`);
const rate = await ask('Which bowler has the best economy?');
check('ask economy is grounded', rate.data.tool === 'best_economy', `-> ${rate.data.answer} [${rate.data.source}]`);
check('refuses the future', (await ask('Who will win the match?')).data.source === 'refusal');
check('refuses an unknown player', (await ask('How many runs did Tendulkar score?')).data.source === 'refusal');
check('refuses off-topic', (await ask('What is the capital of France?')).data.source === 'refusal');

// AI commentary: needs at least one fan connected and a working key.
const sawAi = await sawAiP;
check('AI commentary arrives (within 90 s)', !!sawAi, sawAi ? `-> ${sawAi}` : '(see /api/status for provider state)');

console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
process.exit(failed ? 1 : 0);