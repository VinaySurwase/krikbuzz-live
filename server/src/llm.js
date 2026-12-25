const caps = { groq: Number(process.env.GROQ_DAILY_CAP || 90), gemini: Number(process.env.GEMINI_DAILY_CAP || 200) };
const state = { groq: { until: 0, ok: 0, fail: 0, used: 0 }, gemini: { until: 0, ok: 0, fail: 0, used: 0 } };
let day = '';

async function httpErr(r) {
  const body = (await r.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160);
  return Object.assign(new Error(`HTTP ${r.status} ${body}`), { status: r.status, retryAfter: Number(r.headers.get('retry-after')) || undefined });
}

async function groq({ system, user, json, maxTokens, signal }) {
  const model = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
  const reasoning = model.includes('gpt-oss');
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST', signal,
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model, temperature: 0.3, max_tokens: reasoning ? maxTokens + 300 : maxTokens,
      ...(reasoning ? { reasoning_effort: 'low' } : {}),
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  if (!r.ok) throw await httpErr(r);
  return (await r.json()).choices?.[0]?.message?.content ?? '';
}

async function gemini({ system, user, json, maxTokens, signal }) {
  const model = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', signal,
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: {
        temperature: 0.3, maxOutputTokens: maxTokens + 256,
        ...(json ? { responseMimeType: 'application/json' } : {}),
        ...(model.includes('2.5') ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      },
    }),
  });
  if (!r.ok) throw await httpErr(r);
  return (await r.json()).candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
}

const ALL = {
  groq: { name: 'groq', has: () => !!process.env.GROQ_API_KEY, call: groq },
  gemini: { name: 'gemini', has: () => !!process.env.GEMINI_API_KEY, call: gemini },
};
const providers = (process.env.LLM_ORDER || 'gemini,groq').split(',').map((n) => ALL[n.trim()]).filter(Boolean);

function rollDay() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; for (const s of Object.values(state)) s.used = 0; }
}
const usable = (p) => p.has() && Date.now() >= state[p.name].until && state[p.name].used < caps[p.name];

export const enabled = () => { rollDay(); return providers.some(usable); };

// Fraction of today's quota still unused, across configured providers (1 = untouched, 0 = gone).
export function remaining() {
  rollDay();
  const on = providers.filter((p) => p.has());
  const total = on.reduce((s, p) => s + caps[p.name], 0);
  return total ? 1 - on.reduce((s, p) => s + state[p.name].used, 0) / total : 0;
}

// Tries providers in order. A failing one is skipped for a while (30 s on 429, 15 s otherwise).
export async function complete({ system, user, json = false, maxTokens = 80, timeoutMs = 5000 }) {
  rollDay();
  const errs = [];
  let status;
  for (const p of providers) {
    if (!usable(p)) continue;
    const s = state[p.name];
    try {
      const text = await p.call({ system, user, json, maxTokens, signal: AbortSignal.timeout(timeoutMs) });
      if (!text) throw new Error('empty response');
      s.ok++; s.used++;
      return { text, provider: p.name };
    } catch (e) {
      s.fail++; s.lastError = e.message;
      if (e.status === 429) s.used++;
      s.until = Date.now() + (e.status === 429 ? (e.retryAfter ?? 30) * 1000 : 15_000);
      errs.push(`${p.name}: ${e.message}`);
      status = e.status;
    }
  }
  throw Object.assign(new Error(errs.join(' | ') || 'llm_unavailable'), { status });
}

export const status = () => ({
  remaining: Number(remaining().toFixed(2)),
  providers: providers.map((p) => ({ name: p.name, configured: p.has(), ok: state[p.name].ok, fail: state[p.name].fail, usedToday: state[p.name].used, dailyCap: caps[p.name], coolingDown: Date.now() < state[p.name].until, lastError: state[p.name].lastError ?? null })),
});