/* Bird Journal service worker (web/PWA only).
 * 1. Adds COOP/COEP to same-origin responses: expo-sqlite on web needs SharedArrayBuffer,
 *    which needs cross-origin isolation, and static hosts or the dev server may not send them.
 *    COEP is 'credentialless' where supported. WebKit (Safari, every iOS browser) has no
 *    'credentialless', so there documents get 'require-corp' and cross-origin media is
 *    re-fetched with CORS and marked 'Cross-Origin-Resource-Policy: cross-origin'.
 * 2. Caches versioned reference data (/data/...?v=) forever, dropping other versions.
 * 3. Caches the offline basemap (/maps/<build>/...) as fetched, dropping other builds.
 * 4. Network-first for everything else on this origin, with the cache as offline fallback.
 *    Every page response is kept under '/' (offline fallback for any route); old /_expo
 *    bundles are dropped when a new deploy's page arrives.
 */
const DATA = 'bj-data';
const MAPS = 'bj-maps';
const SHELL = 'bj-shell-v4'; // bump when this file's caching logic changes

// Chromium and Firefox support COEP 'credentialless'; WebKit-only engines do not.
const UA = self.navigator.userAgent;
const REQUIRE_CORP = /AppleWebKit\//.test(UA) && !/(Chrome|Chromium)\//.test(UA);

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('bj-') && ![DATA, MAPS, SHELL].includes(name))
          await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);

function isolate(res) {
  if (!res || res.status === 0 || res.type === 'opaque') return res;
  const headers = new Headers(res.headers);
  headers.set('Cross-Origin-Embedder-Policy', REQUIRE_CORP ? 'require-corp' : 'credentialless');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

let dataVersion = null; // the ?v= this worker last stored; other versions are deleted

async function dataFirst(req) {
  const cache = await caches.open(DATA);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    const v = new URL(req.url).searchParams.get('v');
    if (v !== dataVersion) {
      for (const old of await cache.keys())
        if (new URL(old.url).searchParams.get('v') !== v) await cache.delete(old);
      dataVersion = v;
    }
    await cache.put(req, res.clone());
  }
  return res;
}

// /maps/<build>/... never changes for a build; keep one build only.
async function mapsFirst(req) {
  const cache = await caches.open(MAPS);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.status === 200) {
    const build = new URL(req.url).pathname.split('/')[2];
    for (const old of await cache.keys())
      if (new URL(old.url).pathname.split('/')[2] !== build) await cache.delete(old);
    await cache.put(req, res.clone());
  }
  return res;
}

const expoRefs = (html) => new Set(html.match(/\/_expo\/[^"'\s)?#]+/g) ?? []);

// Keeps the page under '/' and, when a new deploy's page arrives (its /_expo references
// changed), drops the /_expo files it does not reference. Lazy route chunks are not in the
// page, so pruning only on a deploy change keeps them; they are cached again as they load.
async function saveShell(cache, res) {
  const now = expoRefs(await res.clone().text());
  const old = await cache.match('/');
  const before = old ? expoRefs(await old.text()) : new Set();
  await cache.put('/', res);
  if (before.size === now.size && [...now].every((ref) => before.has(ref))) return;
  for (const key of await cache.keys()) {
    const path = new URL(key.url).pathname;
    if (path.startsWith('/_expo/') && !now.has(path)) await cache.delete(key);
  }
}

async function networkFirst(e) {
  const req = e.request;
  const page = req.mode === 'navigate';
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(req);
    if (res.ok) {
      if (page) e.waitUntil(saveShell(cache, res.clone()));
      else await cache.put(req, res.clone());
    }
    return res;
  } catch (err) {
    const hit = await cache.match(page ? '/' : req);
    if (hit) return hit;
    throw err;
  }
}

// Commons Special:FilePath redirects without CORS headers; the API (origin=*) gives the
// final upload/thumb URL, which does send them.
const FILE_PATH = /^https:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\/([^?#]+)/;

// xeno-canto sends no CORS headers at all: on Vercel, /xc/ proxies it same-origin
// (Vercel route in scripts/vercel-output.ts), so no CORP is needed. The licence and recordist stay shown.
const XENO_CANTO = 'https://xeno-canto.org/';

async function corsUrl(url) {
  if (url.startsWith(XENO_CANTO))
    return `${self.location.origin}/xc/${url.slice(XENO_CANTO.length)}`;
  const m = FILE_PATH.exec(url);
  if (!m) return url;
  const width = new URL(url).searchParams.get('width');
  const api = new URL('https://commons.wikimedia.org/w/api.php');
  api.search = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    origin: '*',
    prop: 'imageinfo',
    iiprop: 'url',
    titles: `File:${decodeURIComponent(m[1])}`,
    ...(width ? { iiurlwidth: width } : {}),
  }).toString();
  const info = (await (await fetch(api)).json()).query?.pages?.[0]?.imageinfo?.[0];
  return info?.thumburl ?? info?.url ?? url;
}

// Under 'require-corp' a cross-origin no-cors response needs CORP, which most hosts do not
// send: fetch it with CORS instead and add the header. Range is forwarded so audio can seek.
async function corsify(req) {
  const headers = new Headers();
  const range = req.headers.get('Range');
  if (range) headers.set('Range', range);
  let res;
  try {
    res = await fetch(await corsUrl(req.url), { mode: 'cors', credentials: 'omit', headers });
  } catch {
    return fetch(req); // host without CORS: the browser will block this opaque response
  }
  const out = new Headers(res.headers);
  out.set('Cross-Origin-Resource-Policy', 'cross-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    if (REQUIRE_CORP && req.mode === 'no-cors') e.respondWith(corsify(req));
    return;
  }
  if (url.pathname.startsWith('/xc/')) return; // recordings are streamed, never kept
  const versioned = url.pathname.startsWith('/data/') && url.searchParams.has('v');
  const maps = /^\/maps\/\d+\//.test(url.pathname);
  e.respondWith(
    (versioned ? dataFirst(req) : maps ? mapsFirst(req) : networkFirst(e)).then(isolate),
  );
});
