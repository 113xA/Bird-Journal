import { layers, namedFlavor } from '@protomaps/basemaps';

/** Zoom from which a detailed pack draws over the world basemap. */
export const PACK_MINZOOM = 6;

export interface OfflineSource {
  id: string;
  /** A pmtiles:// URL the map library can open. */
  url: string;
}

export interface OfflineStyleInput {
  world: OfflineSource;
  packs: OfflineSource[];
  /** Absolute URL template with {fontstack} and {range}. */
  glyphs: string;
  /** Absolute sprite base URL (without .json/.png). */
  sprite: string;
  dark: boolean;
  lang: 'fr' | 'en';
  attribution: string;
}

/**
 * A MapLibre style for the Protomaps basemap schema, with the world archive underneath and
 * each detailed pack drawn over it from PACK_MINZOOM. Plain JSON, valid for both map
 * libraries' style specs.
 */
export function offlineStyle(input: OfflineStyleInput) {
  const flavor = namedFlavor(input.dark ? 'dark' : 'light');
  const sources: Record<string, { type: 'vector'; url: string; attribution: string }> = {};
  const all = [input.world, ...input.packs];
  for (const s of all)
    sources[s.id] = { type: 'vector', url: s.url, attribution: input.attribution };

  const worldLayers = layers(input.world.id, flavor, { lang: input.lang });
  const packLayers = input.packs.flatMap((p) =>
    layers(p.id, flavor, { lang: input.lang })
      // The background layer is not tied to a source: the world's one is enough.
      .filter((l) => l.type !== 'background')
      .map((l) => ({
        ...l,
        id: `${p.id}:${l.id}`,
        minzoom: Math.max(l.minzoom ?? 0, PACK_MINZOOM),
      })),
  );
  return {
    version: 8 as const,
    glyphs: input.glyphs,
    sprite: input.sprite,
    sources,
    layers: [...worldLayers, ...packLayers],
  };
}
