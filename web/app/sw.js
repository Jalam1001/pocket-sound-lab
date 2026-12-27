// Offline support. The asset list and version are filled in by
// tools/stage_web.py when the site is built; samples are cached when first used.
const VERSION = '__VERSION__';
const ASSETS = __ASSETS__;
const CACHE = 'psl-' + VERSION;
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('psl-') && k !== CACHE && k !== 'psl-samples').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const sample = u.pathname.includes('/samples/');
  e.respondWith((async () => {
    const hit = await caches.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const r = await fetch(e.request);
      if (r.ok && sample) (await caches.open('psl-samples')).put(e.request, r.clone());
      return r;
    } catch (err) {
      if (e.request.mode === 'navigate') { const idx = await caches.match('./index.html'); if (idx) return idx; }
      throw err;
    }
  })());
});
