// Sliding-window limiter, in memory. Fine for one instance; use Redis if scaling out.
const buckets = new Map();

export function hit(key, limit, windowMs) {
  const now = Date.now();
  const recent = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) { buckets.set(key, recent); return false; }
  recent.push(now);
  buckets.set(key, recent);
  return true;
}

setInterval(() => {
  const cutoff = Date.now() - 10 * 60_000;
  for (const [k, v] of buckets) if (!v.length || v.at(-1) < cutoff) buckets.delete(k);
}, 60_000).unref();