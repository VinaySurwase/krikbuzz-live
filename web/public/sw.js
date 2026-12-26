const CACHE = 'kb-v1';
const PUBLIC_API = /^\/api\/matches\/demo(\/leaderboard|\/chat)?$/;   // never cache per-user data

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch('/');
    const html = await page.clone().text();
    await cache.put('/', page);
    await cache.addAll([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function networkFirst(req, key) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) await cache.put(key, res.clone());
    return res;
  } catch (err) {
    const saved = await cache.match(key);
    if (saved) return saved;
    throw err;
  }
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') e.respondWith(networkFirst(e.request, '/'));
  else if (PUBLIC_API.test(url.pathname)) e.respondWith(networkFirst(e.request, url.pathname));
  else if (url.pathname.startsWith('/assets/')) e.respondWith(caches.match(e.request).then((hit) => hit || networkFirst(e.request, url.pathname)));
});
