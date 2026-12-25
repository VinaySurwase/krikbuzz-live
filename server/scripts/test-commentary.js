import { SYSTEM, BANNED, factsOf } from '../src/commentary.js';
import * as llm from '../src/llm.js';
import { verifyNumbers } from '../src/ai/verify.js';

const ball = { over: 1, ball: 4, bowler: 'E. Thakur', batter: 'R. Verma', runsBat: 6, extraType: null, extraRuns: 0, wicket: false, dismissal: null, score: { runs: 24, wickets: 0, overs: '1.4' } };
const facts = factsOf(ball);
try {
  const { text, provider } = await llm.complete({ system: SYSTEM, user: JSON.stringify(facts), maxTokens: 60, timeoutMs: 6000 });
  const line = text.split('\n')[0].replace(/^["'\s]+|["'\s]+$/g, '').slice(0, 180);
  console.log('provider:', provider);
  console.log('raw text:', JSON.stringify(text));
  console.log('line    :', line);
  console.log('banned word hit:', BANNED.test(line));
  console.log('numbers verify :', JSON.stringify(verifyNumbers(line, facts)));
} catch (e) {
  console.log('ERR', e.status, e.message);
}
process.exit(0);