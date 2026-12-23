const DAILY_CAP = Number(process.env.LLM_DAILY_CAP || 10000);
const state = { groq: { until: 0, ok: 0, fail: 0 }, gemini: { until: 0, ok: 0, fail: 0 } };
let day = '';
let used = 0;

const httpErr = (r) => Object.assign(new Error(`HTTP ${r.status}`), { status: r.status, retryAfter: Number(r.headers.get('retry-after')) || undefined });

async function groq({ system, user, json, maxTokens, signal }) {
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST', signal,
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || 'llama-3.1-8b-instant', temperature: 0.3, max_tokens: maxTokens,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  if (!r.ok) throw httpErr(r);
  return (await r.json()).choices?.[0]?.message?.content ?? '';
}

async function gemini({ system, user, json, maxTokens, signal }) {
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', signal,
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: {
        temperature: 0.3, maxOutputTokens: maxTokens,
        ...(json ? { responseMimeType: 'application/json' } : {}),
        ...(model.includes('2.5') ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      },
    }),
  });
  if (!r.ok) throw httpErr(r);
  return (await r.json()).candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
}

const providers = [
  { name: 'groq', has: () => !!process.env.GROQ_API_KEY, call: groq },
  { name: 'gemini', has: () => !!process.env.GEMINI_API_KEY, call: gemini },
];

function underCap() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; used = 0; }
  return used < DAILY_CAP;
}

export const enabled = () => underCap() && providers.some((p) => p.has() && Date.now() >= state[p.name].until);

// Tries Groq, then Gemini. A failing provider is skipped for a while (30 s on 429, 15 s otherwise).
export async function complete({ system, user, json = false, maxTokens = 80, timeoutMs = 4000 }) {
  if (!underCap()) throw new Error('llm_daily_cap');
  let lastErr = new Error('llm_unavailable');
  for (const p of providers) {
    const s = state[p.name];
    if (!p.has() || Date.now() < s.until) continue;
    try {
      const text = await p.call({ system, user, json, maxTokens, signal: AbortSignal.timeout(timeoutMs) });
      if (!text) throw new Error('empty response');
      s.ok++; used++;
      return { text, provider: p.name };
    } catch (e) {
      s.fail++; s.lastError = e.message;
      s.until = Date.now() + (e.status === 429 ? (e.retryAfter ?? 30) * 1000 : 15_000);
      lastErr = e;
    }
  }
  throw lastErr;
}

export const status = () => ({
  usedToday: used, dailyCap: DAILY_CAP,
  providers: providers.map((p) => ({ name: p.name, configured: p.has(), ok: state[p.name].ok, fail: state[p.name].fail, coolingDown: Date.now() < state[p.name].until, lastError: state[p.name].lastError ?? null })),
});