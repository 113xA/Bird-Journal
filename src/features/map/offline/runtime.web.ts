import { addProtocol } from 'maplibre-gl';
import { FileSource, PMTiles, Protocol } from 'pmtiles';

import { installedPacks } from './packs.web';
import { isManifest, type MapsManifest } from './manifest';
import { offlineStyle } from './style';

const protocol = new Protocol();
let registered = false;
const opened = new Map<string, string>(); // file key -> pmtiles:// url

function register() {
  if (registered) return;
  addProtocol('pmtiles', protocol.tile);
  registered = true;
}

function open(file: File): string {
  const key = file.name;
  const known = opened.get(key);
  if (known) return known;
  const archive = new PMTiles(new FileSource(file));
  protocol.add(archive);
  const url = `pmtiles://${archive.source.getKey()}`;
  opened.set(key, url);
  return url;
}

/** The offline maps manifest this deploy ships (scripts/fetch-maps.ts), or null without one. */
export async function localManifest(): Promise<MapsManifest | null> {
  try {
    const res = await fetch('/maps/manifest.json');
    if (!res.ok) return null;
    const json: unknown = await res.json();
    return isManifest(json) ? json : null;
  } catch {
    return null;
  }
}

const base = (m: MapsManifest) => `${location.origin}/maps/${m.basemap.build}/`;

/**
 * Builds the offline style: the bundled world basemap plus every installed pack. The world
 * archive is read whole (15 MB) so it works from the service worker cache without range
 * requests.
 */
export async function buildOfflineStyle(m: MapsManifest, dark: boolean, lang: 'fr' | 'en') {
  register();
  const res = await fetch(base(m) + m.basemap.path);
  if (!res.ok) throw new Error(`basemap: HTTP ${res.status}`);
  const world = open(new File([await res.blob()], `world-${m.basemap.build}.pmtiles`));
  const packs = (await installedPacks()).map((p) => ({ id: `pack-${p.id}`, url: open(p.file) }));
  return offlineStyle({
    world: { id: 'world', url: world },
    packs,
    glyphs: base(m) + m.glyphs,
    sprite: base(m) + (dark ? m.sprites.dark : m.sprites.light),
    dark,
    lang,
    attribution: m.attribution,
  });
}

/**
 * Fetches what the offline style needs at first, so the service worker has it before the
 * network goes: the world archive, Latin glyph ranges and both sprites.
 */
export async function warmOfflineCache(m: MapsManifest): Promise<void> {
  const paths = [m.basemap.path];
  for (const font of ['Noto Sans Regular', 'Noto Sans Medium', 'Noto Sans Italic'])
    for (const range of ['0-255', '256-511', '512-767', '8192-8447'])
      paths.push(m.glyphs.replace('{fontstack}', font).replace('{range}', range));
  for (const s of [m.sprites.light, m.sprites.dark])
    for (const ext of ['.json', '.png', '@2x.json', '@2x.png']) paths.push(s + ext);
  for (const p of paths)
    await fetch(base(m) + p.split('/').map(encodeURIComponent).join('/')).catch(() => undefined);
}
