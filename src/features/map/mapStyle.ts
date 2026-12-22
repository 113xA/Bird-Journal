import type { Theme } from '@/ui/tokens';

/**
 * Online basemap: OpenFreeMap "Liberty" (OpenStreetMap data, OpenMapTiles schema). The style
 * carries its own attribution, which both map libraries show.
 */
export const ONLINE_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

/** The same map in the blue of the night sky. */
export const ONLINE_NIGHT_STYLE_URL = 'https://tiles.openfreemap.org/styles/fiord';

export const SOURCE_ID = 'sightings';
export const CLUSTER_LAYER = 'sighting-clusters';
export const COUNT_LAYER = 'sighting-count';
export const POINT_LAYER = 'sighting-points';

/** Cluster settings shared by the web and native sources. */
export const CLUSTER = { radius: 50, maxZoom: 14 } as const;

/**
 * Layer values shared by both maps. Each map writes its layers inline so the expressions are
 * typed by its own style-spec version (maplibre-gl and MapLibre Native pin different majors).
 */
export function sightingColors(theme: Theme) {
  return {
    cluster: theme.action,
    point: theme.action,
    lifer: theme.lifer,
    ring: theme.surface,
    count: theme.onAction,
  };
}

/** What a press on the sighting layers resolves to. */
export type MapPress =
  | { kind: 'cluster'; clusterId: number; coordinates: [number, number] }
  | { kind: 'sighting'; speciesId: string; id: string };

interface PressedFeature {
  properties?: Record<string, unknown> | null;
  geometry?: { type: string; coordinates?: unknown } | null;
}

/** Reads the top pressed feature of either library into a MapPress. */
export function readPress(features: readonly PressedFeature[]): MapPress | null {
  const f = features[0];
  const p = f?.properties;
  if (!p) return null;
  if (typeof p.cluster_id === 'number') {
    const c = f.geometry?.type === 'Point' ? f.geometry.coordinates : null;
    if (!Array.isArray(c) || typeof c[0] !== 'number' || typeof c[1] !== 'number') return null;
    return { kind: 'cluster', clusterId: p.cluster_id, coordinates: [c[0], c[1]] };
  }
  if (typeof p.speciesId === 'string' && typeof p.id === 'string') {
    return { kind: 'sighting', speciesId: p.speciesId, id: p.id };
  }
  return null;
}
