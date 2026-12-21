import 'dotenv/config';

const prompt = 'Reply with one short sentence: say hello to a cricket fan.';

const g = await fetch('https://api.groq.com/openai/v1/chat/completions', {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ model: 'llama-3.1-8b-instant', messages: [{ role: 'user', content: prompt }], max_tokens: 40 }),
});
console.log('GROQ', g.status, (await g.json()).choices?.[0]?.message?.content);
for (const h of ['x-ratelimit-limit-requests', 'x-ratelimit-remaining-requests', 'x-ratelimit-limit-tokens']) console.log(h, g.headers.get(h));

const m = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
  method: 'POST',
  headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
  body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
});
const j = await m.json();
console.log('GEMINI', m.status, j.candidates?.[0]?.content?.parts?.[0]?.text ?? JSON.stringify(j).slice(0, 200));