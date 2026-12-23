import { describe, it, expect } from 'vitest';
import { localCheck } from '../src/moderation.js';
import { verifyNumbers } from '../src/ai/verify.js';
import { routeIntent } from '../src/ask.js';

describe('moderation', () => {
  it('blocks abuse, obfuscation and threats', () => {
    for (const t of ['you are an idiot', 'fuuuuck this umpire', 'f u c k', 'f*ck you', 'I will kill you', 'kys', 'tu chutiya hai']) expect(localCheck(t), t).toBe(true);
  });
  it('allows normal banter and avoids false positives', () => {
    for (const t of ['What a six!', 'worst bowling ever, the umpire needs glasses', 'class act, pass the ball', 'a bit chatty today', 'run him out']) expect(localCheck(t), t).toBe(false);
  });
});

describe('number verifier', () => {
  const facts = { runs: 45, overs: '4.3', runRate: 9.8 };
  it('accepts numbers that are in the facts', () => expect(verifyNumbers('45 runs in 4.3 overs, rate 9.80', facts).ok).toBe(true));
  it('rejects an invented number', () => {
    const v = verifyNumbers('They have 46 runs', facts);
    expect(v.ok).toBe(false);
    expect(v.bad).toEqual(['46']);
  });
});

describe('intent routing', () => {
  it('routes known questions to tools', () => {
    expect(routeIntent('Who is the top scorer?').tool).toBe('top_scorer');
    expect(routeIntent('Which bowler has the best economy?').tool).toBe('best_economy');
    expect(routeIntent("What's the required run rate?").tool).toBe('required_rate');
    expect(routeIntent('runs in the last 3 overs').args.n).toBe(3);
  });
  it('refuses the future and leaves unknown questions unrouted', () => {
    expect(routeIntent('Who will win the match?').refuse).toBe(true);
    expect(routeIntent('Tell me a joke').tool).toBe(null);
  });
});