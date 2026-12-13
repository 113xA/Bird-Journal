/* Bird Journal service worker (web/PWA only).
 * 1. Adds COOP/COEP to same-origin responses: expo-sqlite on web needs SharedArrayBuffer,
 *    which needs cross-origin isolation, and static hosts or the dev server may not send them.
 * 2. Caches versioned reference data (/data/...?v=) forever, dropping older versions.
 * 3. Network-first for everything else on this origin, with the cache as offline fallback.
 */
const DATA = 'bj-data';
const SHELL = 'bj-shell';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

function isolate(res) {
  if (!res || res.status === 0 || res.type === 'opaque') return res;
  const headers = new Headers(res.headers);
  headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

async function dataFirst(req) {
  const cache = await caches.open(DATA);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    const path = new URL(req.url).pathname;
    for (const old of await cache.keys())
      if (new URL(old.url).pathname === path) await cache.delete(old);
    await cache.put(req, res.clone());
  }
  return res;
}

async function networkFirst(req) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(req);
    if (res.ok && req.method === 'GET') await cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit =
      (await cache.match(req)) ?? (req.mode === 'navigate' ? await cache.match('/') : undefined);
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || e.request.method !== 'GET') return;
  const versioned = url.pathname.startsWith('/data/') && url.searchParams.has('v');
  e.respondWith((versioned ? dataFirst(e.request) : networkFirst(e.request)).then(isolate));
});
