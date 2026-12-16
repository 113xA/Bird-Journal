/** The public maps site (GitHub Pages repo 113xA/Bird-Journal-Maps). */
export const MAPS_SITE = 'https://113xa.github.io/Bird-Journal-Maps';

export interface PackInfo {
  id: string;
  name: { fr: string; en: string };
  /** [west, south, east, north] */
  bbox: [number, number, number, number];
  maxzoom: number;
  build: string;
  path: string;
  bytes: number;
}

export interface MapsManifest {
  version: number;
  basemap: { build: string; path: string; maxzoom: number; bytes: number };
  glyphs: string;
  sprites: { light: string; dark: string };
  attribution: string;
  packs: PackInfo[];
}

export function isManifest(x: unknown): x is MapsManifest {
  if (typeof x !== 'object' || x === null) return false;
  const m = x as Partial<MapsManifest>;
  return (
    typeof m.basemap?.build === 'string' &&
    typeof m.basemap.path === 'string' &&
    typeof m.glyphs === 'string' &&
    typeof m.sprites?.light === 'string' &&
    Array.isArray(m.packs)
  );
}
