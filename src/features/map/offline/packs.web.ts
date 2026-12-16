import type { PackInfo } from './manifest';
import { MAPS_SITE } from './manifest';

/**
 * Downloaded packs live in the Cache API: it works in every browser (OPFS writes do not on
 * Safari's main thread) and keeps files across visits. Not named bj-*: the service worker
 * deletes old bj-* caches.
 */
const CACHE = 'map-packs';
const KEY = (p: Pick<PackInfo, 'id' | 'build'>) => `/map-packs/${p.build}/${p.id}.pmtiles`;

export interface InstalledPack {
  id: string;
  build: string;
  bytes: number;
  file: File;
}

/** Packs stored in this browser. */
export async function installedPacks(): Promise<InstalledPack[]> {
  const cache = await caches.open(CACHE);
  const out: InstalledPack[] = [];
  for (const req of await cache.keys()) {
    const m = /\/map-packs\/([^/]+)\/([^/]+)\.pmtiles$/.exec(new URL(req.url).pathname);
    const res = m && (await cache.match(req));
    if (!m || !res) continue;
    const blob = await res.blob();
    out.push({
      build: m[1]!,
      id: m[2]!,
      bytes: blob.size,
      file: new File([blob], `${m[1]}--${m[2]}.pmtiles`),
    });
  }
  return out;
}

/** Downloads a pack, replacing any older build of it. */
export async function downloadPack(
  pack: PackInfo,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`${MAPS_SITE}/${pack.path}`, { signal });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  let received = 0;
  const counted = res.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        received += chunk.byteLength;
        onProgress(Math.min(1, received / pack.bytes));
        controller.enqueue(chunk);
      },
    }),
  );
  const cache = await caches.open(CACHE);
  await cache.put(
    KEY(pack),
    new Response(counted, { headers: { 'Content-Type': 'application/octet-stream' } }),
  );
  for (const req of await cache.keys())
    if (req.url.endsWith(`/${pack.id}.pmtiles`) && !req.url.endsWith(KEY(pack)))
      await cache.delete(req);
}

export async function removePack(id: string): Promise<void> {
  const cache = await caches.open(CACHE);
  for (const req of await cache.keys())
    if (req.url.endsWith(`/${id}.pmtiles`)) await cache.delete(req);
}
