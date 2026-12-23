const NUM = /\d+(?:\.\d+)?/g;
const norm = (s) => String(Number(s));
export const numbersIn = (text) => (String(text).match(NUM) || []).map(norm);

// Every number in the AI's text must already appear in the facts we gave it.
export function verifyNumbers(text, facts) {
  const allowed = new Set(numbersIn(JSON.stringify(facts)));
  const bad = numbersIn(text).filter((n) => !allowed.has(n));
  return { ok: bad.length === 0, bad };
}