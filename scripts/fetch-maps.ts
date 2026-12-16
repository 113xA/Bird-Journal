/// <reference types="node" />
/**
 * Downloads the offline basemap (world, zoom 0–5), its fonts and sprites from the public maps
 * site into public/maps/<build>/, plus public/maps/manifest.json. The web app serves them from
 * its own origin, so the service worker can keep them for offline use.
 *
 * Run: `npm run maps:fetch` (deploy:web runs it). public/maps/ is not in git.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const MAPS_SITE = 'https://113xa.github.io/Bird-Journal-Maps';
const FONTS = ['Noto Sans Regular', 'Noto Sans Medium', 'Noto Sans Italic'];
const out = join(process.cwd(), 'public', 'maps');

interface Manifest {
  basemap: { build: string; path: string };
  glyphs: string;
  sprites: Record<string, string>;
}

async function download(path: string, to: string): Promise<void> {
  if (existsSync(to)) return; // files are versioned by build: never change in place
  const url = `${MAPS_SITE}/${path.split('/').map(encodeURIComponent).join('/')}`;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url);
    if (res.ok) {
      mkdirSync(dirname(to), { recursive: true });
      writeFileSync(to, Buffer.from(await res.arrayBuffer()));
      return;
    }
    if (res.status < 500 || attempt === 5) throw new Error(`${path}: HTTP ${res.status}`);
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
}

async function pool<T>(items: T[], n: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (next < items.length) await fn(items[next++] as T);
    }),
  );
}

async function main(): Promise<void> {
  const res = await fetch(`${MAPS_SITE}/manifest.json`);
  if (!res.ok) throw new Error(`manifest.json: HTTP ${res.status}`);
  const manifest = (await res.json()) as Manifest;
  const build = manifest.basemap.build;
  const files: string[] = [manifest.basemap.path];
  for (const font of FONTS)
    for (let start = 0; start < 65536; start += 256)
      files.push(
        manifest.glyphs.replace('{fontstack}', font).replace('{range}', `${start}-${start + 255}`),
      );
  for (const base of Object.values(manifest.sprites))
    for (const suffix of ['.json', '.png', '@2x.json', '@2x.png']) files.push(base + suffix);

  let done = 0;
  await pool(files, 16, async (path) => {
    await download(path, join(out, build, path));
    if (++done % 200 === 0) console.log(`${done}/${files.length}`);
  });
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Offline basemap ${build}: ${files.length} files in public/maps/`);
}

void main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
